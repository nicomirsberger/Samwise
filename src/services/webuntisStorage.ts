import { isValidWebUntisServer, normalizeWebUntisSecret, normalizeWebUntisServer } from '../domain/attendance';
import type { WebUntisCredentials } from '../domain/webuntisTypes';

const CREDS_PREFIX = 'samwise_webuntis_creds_v1_';
const DISMISSED_SUBJECTS_PREFIX = 'samwise_webuntis_dismissed_subjects_v1_';

export function loadLocalWebUntisCredentials(uid: string): WebUntisCredentials | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(`${CREDS_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WebUntisCredentials>;
    const server = normalizeWebUntisServer(parsed.server ?? '');
    const school = String(parsed.school ?? '').trim();
    const username = String(parsed.username ?? '').trim();
    const secret = normalizeWebUntisSecret(parsed.secret ?? '');
    if (!isValidWebUntisServer(server) || !school || !username || secret.length < 8) {
      return null;
    }
    return { server, school, username, secret };
  } catch {
    return null;
  }
}

export function saveLocalWebUntisCredentials(uid: string, creds: WebUntisCredentials): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    const clean: WebUntisCredentials = {
      server: normalizeWebUntisServer(creds.server),
      school: creds.school.trim(),
      username: creds.username.trim(),
      secret: normalizeWebUntisSecret(creds.secret),
    };
    window.localStorage.setItem(`${CREDS_PREFIX}${uid}`, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLocalWebUntisCredentials(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.removeItem(`${CREDS_PREFIX}${uid}`);
  } catch {
    // Ignore storage errors
  }
}

export function loadDismissedWebUntisSubjects(uid: string): string[] {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const raw = window.localStorage.getItem(`${DISMISSED_SUBJECTS_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveDismissedWebUntisSubjects(uid: string, keys: string[]): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${DISMISSED_SUBJECTS_PREFIX}${uid}`, JSON.stringify(keys));
  } catch {
    // Ignore storage errors
  }
}
