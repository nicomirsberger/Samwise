import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { normalizeWebUntisServer } from '../domain/attendance';
import type {
  DiscoveredWebUntisSubject,
  WebUntisAbsence,
  WebUntisCredentials,
  WebUntisHoliday,
  WebUntisLesson,
  WebUntisSnapshot,
  WebUntisTimeUnit,
} from '../domain/webuntisTypes';
import { auth, db, isFirebaseConfigured } from './firebase';
import { OperationType, handleFirestoreError } from './firestoreErrors';
import { clampFinite } from './gradeRepository';
import {
  clearLocalWebUntisSnapshot,
  saveLocalWebUntisSnapshot,
} from './localStore';

export interface WebUntisSyncPayload {
  serverHost: string;
  schoolName: string;
  schoolYearName: string;
  schoolYearStart: string;
  schoolYearEnd: string;
  timegrid: WebUntisTimeUnit[];
  lessons: WebUntisLesson[];
  absences: WebUntisAbsence[];
  holidays?: WebUntisHoliday[];
  discoveredSubjects: DiscoveredWebUntisSubject[];
  absencesStatus: 'ok' | 'unavailable';
  absencesNote: string | null;
  syncedAt: string;
  /** ISO ranges WebUntis did not deliver; only reported, never stored. */
  failedRanges: { startDate: string; endDate: string }[];
}

export async function syncWebUntisViaBackend(
  credentials: WebUntisCredentials
): Promise<WebUntisSyncPayload> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (isFirebaseConfigured) {
    const currentUser = auth?.currentUser ?? null;
    if (!currentUser) {
      throw new Error('Bitte melde dich zuerst mit Google an, um WebUntis zu aktualisieren.');
    }
    const idToken = await currentUser.getIdToken();
    headers.Authorization = `Bearer ${idToken}`;
  }

  const res = await fetch('/api/webuntis/sync', {
    method: 'POST',
    headers,
    body: JSON.stringify(credentials),
  });

  const data = (await res.json().catch(() => null)) as
    | (WebUntisSyncPayload & { error?: string })
    | null;

  if (!res.ok) {
    throw new Error(
      data?.error ?? `WebUntis-Abruf fehlgeschlagen (Status ${res.status}).`
    );
  }
  if (!data || !Array.isArray(data.lessons)) {
    throw new Error('Unerwartete Antwort vom WebUntis-Server.');
  }
  return { ...data, failedRanges: data.failedRanges ?? [] };
}

function sanitizeDateStr(raw: string, fallback: string): string {
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(raw) ? raw : fallback;
}

export async function saveWebUntisSnapshot(
  ownerId: string,
  payload: WebUntisSyncPayload,
  attendanceTargetPercent: number
): Promise<WebUntisSnapshot> {
  const nowIso = new Date().toISOString();
  const snapshot: WebUntisSnapshot = {
    ownerId,
    serverHost: normalizeWebUntisServer(payload.serverHost).slice(0, 120),
    schoolName: payload.schoolName.trim().slice(0, 100) || 'WebUntis',
    schoolYearName: payload.schoolYearName.trim().slice(0, 64) || 'Aktuelles Schuljahr',
    schoolYearStart: sanitizeDateStr(payload.schoolYearStart, '2026-09-01'),
    schoolYearEnd: sanitizeDateStr(payload.schoolYearEnd, '2027-07-31'),
    attendanceTargetPercent: Math.round(clampFinite(attendanceTargetPercent, 50, 100, 70)),
    timegrid: (payload.timegrid ?? []).slice(0, 30),
    lessons: (payload.lessons ?? []).slice(0, 2500),
    absences: (payload.absences ?? []).slice(0, 500),
    holidays: (payload.holidays ?? []).slice(0, 50),
    discoveredSubjects: (payload.discoveredSubjects ?? []).slice(0, 80),
    absencesStatus: payload.absencesStatus === 'unavailable' ? 'unavailable' : 'ok',
    absencesNote: payload.absencesNote ? payload.absencesNote.slice(0, 300) : null,
    syncedAt: payload.syncedAt.slice(0, 40) || nowIso,
    updatedAt: nowIso,
  };

  if (!db) {
    saveLocalWebUntisSnapshot(snapshot);
    return snapshot;
  }

  try {
    await setDoc(doc(db, 'webuntisSnapshots', ownerId), snapshot);
    return snapshot;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `webuntisSnapshots/${ownerId}`);
  }
}

export async function updateWebUntisTargetPercent(
  ownerId: string,
  existing: WebUntisSnapshot,
  targetPercent: number
): Promise<WebUntisSnapshot> {
  const nowIso = new Date().toISOString();
  const next: WebUntisSnapshot = {
    ...existing,
    ownerId,
    holidays: (existing.holidays ?? []).slice(0, 50),
    attendanceTargetPercent: Math.round(clampFinite(targetPercent, 50, 100, 70)),
    updatedAt: nowIso,
  };

  if (!db) {
    saveLocalWebUntisSnapshot(next);
    return next;
  }

  try {
    await setDoc(doc(db, 'webuntisSnapshots', ownerId), next);
    return next;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `webuntisSnapshots/${ownerId}`);
  }
}

export async function deleteWebUntisSnapshot(ownerId: string): Promise<void> {
  if (!db) {
    clearLocalWebUntisSnapshot();
    return;
  }

  try {
    await deleteDoc(doc(db, 'webuntisSnapshots', ownerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `webuntisSnapshots/${ownerId}`);
  }
}
