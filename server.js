import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  WebUntisAuthError,
  WebUntisValidationError,
  normalizeAndValidateCredentials,
  syncWebUntisAccount,
} from './webuntisService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function sanitizeProjectId(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed === 'your-firebase-project-id' ||
    trimmed.startsWith('YOUR_') ||
    trimmed.startsWith('your-')
  ) {
    return null;
  }
  return trimmed;
}

function loadProjectId() {
  try {
    const raw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return sanitizeProjectId(parsed.projectId);
  } catch {
    return null;
  }
}

function resolveCloudProjectId() {
  return (
    loadProjectId() ||
    (process.env.K_SERVICE ? sanitizeProjectId(process.env.GOOGLE_CLOUD_PROJECT) : null)
  );
}

async function defaultVerifyToken(idToken) {
  if (getApps().length === 0) {
    const projectId = resolveCloudProjectId();
    initializeApp(projectId ? { projectId } : undefined);
  }
  const decoded = await getAuth().verifyIdToken(idToken);
  return { uid: decoded.uid, email: decoded.email ?? null };
}

export function createApp(options = {}) {
  const distDir = options.distDir ?? path.join(__dirname, 'dist');
  const hasCloudAuth = Boolean(options.verifyToken || resolveCloudProjectId());
  const verifyToken = options.verifyToken ?? defaultVerifyToken;
  const syncWebUntis = options.syncWebUntis ?? syncWebUntisAccount;
  /** Set for a private installation: only this Firebase user may use the API. */
  const allowedUid = options.allowedUid ?? process.env.ALLOWED_UID ?? '';

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  async function requireAuth(req, res) {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return null;
    }
    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return null;
    }
    let identity;
    try {
      identity = await verifyToken(token);
    } catch {
      res.status(401).json({ error: 'Invalid or expired token' });
      return null;
    }
    if (allowedUid && identity.uid !== allowedUid) {
      res.status(403).json({ error: 'Dieses Samwise ist privat.' });
      return null;
    }
    return identity;
  }

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'samwise', cloudAuthEnabled: hasCloudAuth });
  });

  app.get('/api/me', async (req, res) => {
    if (!hasCloudAuth) {
      res.json({ uid: 'local', email: null, localMode: true });
      return;
    }
    const identity = await requireAuth(req, res);
    if (!identity) return;
    res.json(identity);
  });

  app.post('/api/webuntis/sync', async (req, res) => {
    if (hasCloudAuth) {
      const identity = await requireAuth(req, res);
      if (!identity) return;
    }

    let validated;
    try {
      validated = normalizeAndValidateCredentials(req.body);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Ungültige WebUntis-Eingabe.',
      });
      return;
    }

    try {
      const payload = await syncWebUntis(validated);
      res.json(payload);
    } catch (err) {
      if (err instanceof WebUntisValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err instanceof WebUntisAuthError) {
        res.status(422).json({ error: err.message });
        return;
      }
      res.status(502).json({
        error: 'WebUntis-Synchronisation fehlgeschlagen. Bitte später erneut versuchen.',
      });
    }
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Never cache service worker or HTML entrypoint so live updates arrive immediately on mobile
  app.use(
    express.static(distDir, {
      index: false,
      setHeaders(res, filePath) {
        if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
      },
    })
  );

  app.get('*', (_req, res, next) => {
    const indexPath = path.join(distDir, 'index.html');
    if (!fs.existsSync(indexPath)) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(indexPath);
  });

  return app;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const port = Number(process.env.PORT) || 8080;
  const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
  const app = createApp();
  app.listen(port, host, () => {
    console.log(`Samwise listening at http://localhost:${port}`);
  });
}
