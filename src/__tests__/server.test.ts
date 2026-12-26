import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error server.js is a plain ESM Node.js entrypoint
import { createApp } from '../../server.js';

const mockSyncWebUntis = async (creds: { server: string; school: string }) => ({
  serverHost: creds.server,
  schoolName: creds.school,
  schoolYearName: '2026/2027',
  schoolYearStart: '2026-09-14',
  schoolYearEnd: '2027-07-31',
  timegrid: [],
  lessons: [],
  absences: [],
  discoveredSubjects: [],
  absencesStatus: 'ok',
  absencesNote: null,
  syncedAt: '2026-12-24T00:00:00.000Z',
});

describe('Express PWA server & Cloud Auth API mode', () => {
  let tmpDist: string;
  let server: import('node:http').Server;
  let baseUrl: string;

  beforeAll(async () => {
    tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'samwise-dist-'));
    fs.writeFileSync(
      path.join(tmpDist, 'index.html'),
      '<!doctype html><html><body>Samwise SPA</body></html>'
    );

    const app = createApp({
      distDir: tmpDist,
      verifyToken: async (token: string) => {
        if (token === 'valid-token') {
          return { uid: 'user-42', email: 'student@example.de' };
        }
        throw new Error('invalid token');
      },
      syncWebUntis: mockSyncWebUntis,
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDist, { recursive: true, force: true });
  });

  it('serves GET /api/health with 200 status and cloudAuthEnabled: true', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      status: 'ok',
      service: 'samwise',
      cloudAuthEnabled: true,
    });
  });

  it('rejects GET /api/me without Authorization header with 401', async () => {
    const res = await fetch(`${baseUrl}/api/me`);
    expect(res.status).toBe(401);
  });

  it('rejects GET /api/me with invalid Bearer token with 401', async () => {
    const res = await fetch(`${baseUrl}/api/me`, {
      headers: { Authorization: 'Bearer bad-token' },
    });
    expect(res.status).toBe(401);
  });

  it('returns verified identity on GET /api/me with valid Bearer token', async () => {
    const res = await fetch(`${baseUrl}/api/me`, {
      headers: { Authorization: 'Bearer valid-token' },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ uid: 'user-42', email: 'student@example.de' });
  });

  it('rejects POST /api/webuntis/sync without Bearer token (401) and non-webuntis host (400)', async () => {
    const unauth = await fetch(`${baseUrl}/api/webuntis/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(unauth.status).toBe(401);

    const ssrf = await fetch(`${baseUrl}/api/webuntis/sync`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer valid-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        server: '169.254.169.254',
        school: 'x',
        username: 'y',
        secret: 'JBSWY3DPEHPK3PXP',
      }),
    });
    expect(ssrf.status).toBe(400);
  });

  it('returns synced payload on authenticated POST /api/webuntis/sync', async () => {
    const ok = await fetch(`${baseUrl}/api/webuntis/sync`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer valid-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        server: 'schule.webuntis.com',
        school: 'demo-schule',
        username: 'max',
        secret: 'JBSWY3DPEHPK3PXP',
      }),
    });
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body.serverHost).toBe('schule.webuntis.com');
    expect(body.absencesStatus).toBe('ok');
  });

  it('serves SPA index.html fallback with no-cache header for client routes', async () => {
    const res = await fetch(`${baseUrl}/noten/fach-1`);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('no-cache');
    expect(await res.text()).toContain('Samwise SPA');
  });
});

describe('Express PWA server in Local Mode (without Firebase Cloud Auth)', () => {
  let tmpDist: string;
  let server: import('node:http').Server;
  let baseUrl: string;
  let savedProjectEnv: string | undefined;
  let savedKServiceEnv: string | undefined;

  beforeAll(async () => {
    savedProjectEnv = process.env.GOOGLE_CLOUD_PROJECT;
    savedKServiceEnv = process.env.K_SERVICE;
    // Even if a developer has GOOGLE_CLOUD_PROJECT set locally, Local Mode must stay active unless K_SERVICE is also set
    process.env.GOOGLE_CLOUD_PROJECT = 'stray-local-gcp-project';
    delete process.env.K_SERVICE;

    tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'samwise-local-dist-'));
    fs.writeFileSync(
      path.join(tmpDist, 'index.html'),
      '<!doctype html><html><body>Samwise Local SPA</body></html>'
    );

    const app = createApp({
      distDir: tmpDist,
      syncWebUntis: mockSyncWebUntis,
    });

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDist, { recursive: true, force: true });
    if (savedProjectEnv !== undefined) {
      process.env.GOOGLE_CLOUD_PROJECT = savedProjectEnv;
    } else {
      delete process.env.GOOGLE_CLOUD_PROJECT;
    }
    if (savedKServiceEnv !== undefined) {
      process.env.K_SERVICE = savedKServiceEnv;
    }
  });

  it('reports cloudAuthEnabled: false on GET /api/health and returns local identity on GET /api/me', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({
      status: 'ok',
      service: 'samwise',
      cloudAuthEnabled: false,
    });

    const meRes = await fetch(`${baseUrl}/api/me`);
    expect(meRes.status).toBe(200);
    expect(await meRes.json()).toEqual({
      uid: 'local',
      email: null,
      localMode: true,
    });
  });

  it('allows POST /api/webuntis/sync without Bearer token while still rejecting non-webuntis hosts', async () => {
    const ssrf = await fetch(`${baseUrl}/api/webuntis/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        server: '169.254.169.254',
        school: 'demo-schule',
        username: 'max',
        secret: 'JBSWY3DPEHPK3PXP',
      }),
    });
    expect(ssrf.status).toBe(400);

    const ok = await fetch(`${baseUrl}/api/webuntis/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        server: 'schule.webuntis.com',
        school: 'demo-schule',
        username: 'max',
        secret: 'JBSWY3DPEHPK3PXP',
      }),
    });
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body.serverHost).toBe('schule.webuntis.com');
    expect(body.schoolName).toBe('demo-schule');
    expect(body.absencesStatus).toBe('ok');
  });
});

describe('private installation', () => {
  it('lets only the allowed user in', async () => {
    const app = createApp({
      allowedUid: 'owner',
      verifyToken: async (token: string) => ({ uid: token, email: null }),
      syncWebUntis: mockSyncWebUntis,
    });
    const server = await new Promise<import('node:http').Server>((resolve) => {
      const started = app.listen(0, '127.0.0.1', () => resolve(started));
    });
    const { port } = server.address() as AddressInfo;
    const status = async (uid: string) =>
      (await fetch(`http://127.0.0.1:${port}/api/me`, { headers: { authorization: `Bearer ${uid}` } }))
        .status;
    expect(await status('owner')).toBe(200);
    expect(await status('someone-else')).toBe(403);
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
});
