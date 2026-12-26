import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  saveWebUntisSnapshot,
  syncWebUntisViaBackend,
} from '../services/webuntisRepository';

vi.mock('../services/firebase', () => ({ auth: null, db: null, isFirebaseConfigured: false }));

const credentials = {
  server: 'schule.webuntis.com',
  school: 'demo-schule',
  username: 'max.muster',
  secret: 'JBSWY3DPEHPK3PXP',
};

const response = {
  serverHost: 'schule.webuntis.com',
  schoolName: 'demo-schule',
  schoolYearName: '2026/2027',
  schoolYearStart: '2026-09-14',
  schoolYearEnd: '2027-07-31',
  timegrid: [],
  lessons: [],
  absences: [],
  discoveredSubjects: [],
  absencesStatus: 'ok' as const,
  absencesNote: null,
  syncedAt: '2026-09-20T10:00:00.000Z',
};

const respondWith = (body: unknown) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body))));

afterEach(() => vi.unstubAllGlobals());

describe('failedRanges', () => {
  it('counts as empty when an older server does not send it', async () => {
    respondWith(response);

    expect((await syncWebUntisViaBackend(credentials)).failedRanges).toEqual([]);
  });

  it('never reaches the stored snapshot', async () => {
    const setItem = vi.fn();
    vi.stubGlobal('window', { localStorage: { setItem } });
    const failedRanges = [{ startDate: '2026-11-09', endDate: '2026-12-06' }];

    const saved = await saveWebUntisSnapshot('local', { ...response, failedRanges }, 70);

    expect(saved).not.toHaveProperty('failedRanges');
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(setItem.mock.calls[0][1]).not.toContain('failedRanges');
  });
});
