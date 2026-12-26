import type { User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  computeAttendanceReport,
  findUnmatchedWebUntisSubjects,
  type UnmatchedWebUntisSubject,
} from '../domain/attendance';
import { formatSyncWarning } from '../domain/dates';
import type { SchoolSettings } from '../domain/schoolSettings';
import type { Subject } from '../domain/types';
import type {
  AttendanceReport,
  AttendanceTimeframe,
  WebUntisCredentials,
  WebUntisSnapshot,
} from '../domain/webuntisTypes';
import { db, isFirebaseConfigured } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/firestoreErrors';
import { loadLocalWebUntisSnapshot } from '../services/localStore';
import {
  deleteWebUntisSnapshot,
  saveWebUntisSnapshot,
  syncWebUntisViaBackend,
  updateWebUntisTargetPercent,
} from '../services/webuntisRepository';
import {
  clearLocalWebUntisCredentials,
  loadDismissedWebUntisSubjects,
  loadLocalWebUntisCredentials,
  saveDismissedWebUntisSubjects,
  saveLocalWebUntisCredentials,
} from '../services/webuntisStorage';

const AUTO_SYNC_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const DEFAULT_TARGET_PERCENT = 70;
const LOCAL_OWNER_ID = 'local';

function formatSyncSummary(snapshot: WebUntisSnapshot): string {
  const report = computeAttendanceReport(snapshot.lessons, snapshot.absences, {
    timeframe: 'schoolyear',
    targetPercent: snapshot.attendanceTargetPercent,
    timegrid: snapshot.timegrid,
  });
  const absPart =
    snapshot.absencesStatus === 'ok'
      ? `${snapshot.absences.length} Fehlzeiten`
      : 'Fehlzeiten nicht verfügbar';
  return `Verbunden (${snapshot.schoolYearName}): ${report.heldHours} stattgefundene Std., ${report.cancelledHours} entfallen, ${absPart}.`;
}

export function useWebUntis(
  user: User | null,
  existingSubjects: Subject[],
  /** Not an argument of the calculation, but the short names in the report follow it. */
  school: SchoolSettings
) {
  const isLocalMode = !isFirebaseConfigured;
  const ownerId = isLocalMode ? LOCAL_OWNER_ID : (user?.uid ?? null);

  const [snapshot, setSnapshot] = useState<WebUntisSnapshot | null>(null);
  const [snapshotLoaded, setSnapshotLoaded] = useState(false);
  const [credentials, setCredentials] = useState<WebUntisCredentials | null>(null);
  const [dismissedKeys, setDismissedKeys] = useState<string[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [lastSyncSummary, setLastSyncSummary] = useState<string | null>(null);
  const [timeframe, setTimeframe] = useState<AttendanceTimeframe>('schoolyear');

  const autoSyncedUidRef = useRef<string | null>(null);
  const snapshotRef = useRef<WebUntisSnapshot | null>(null);
  snapshotRef.current = snapshot;

  // Hydrate device-local credentials & load local snapshot or subscribe to Firestore snapshot
  useEffect(() => {
    if (!ownerId) {
      setSnapshot(null);
      setSnapshotLoaded(true);
      setCredentials(null);
      setDismissedKeys([]);
      setSyncError(null);
      setSyncWarning(null);
      setLastSyncSummary(null);
      autoSyncedUidRef.current = null;
      return;
    }

    setCredentials(loadLocalWebUntisCredentials(ownerId));
    setDismissedKeys(loadDismissedWebUntisSubjects(ownerId));

    if (isLocalMode || !db) {
      setSnapshot(loadLocalWebUntisSnapshot());
      setSnapshotLoaded(true);
      return;
    }

    setSnapshotLoaded(false);
    const unsub = onSnapshot(
      doc(db, 'webuntisSnapshots', ownerId),
      (snap) => {
        if (snap.exists()) {
          setSnapshot(snap.data() as WebUntisSnapshot);
        } else {
          setSnapshot(null);
        }
        setSnapshotLoaded(true);
      },
      (err) => {
        setSnapshotLoaded(true);
        handleFirestoreError(err, OperationType.GET, `webuntisSnapshots/${ownerId}`);
      }
    );

    return () => unsub();
  }, [ownerId, isLocalMode]);

  const runSync = useCallback(
    async (
      uid: string,
      creds: WebUntisCredentials,
      persistCredentialsOnSuccess: boolean
    ): Promise<{ ok: boolean; error?: string; summary?: string }> => {
      setSyncing(true);
      setSyncError(null);
      setSyncWarning(null);
      try {
        const payload = await syncWebUntisViaBackend(creds);
        const target =
          snapshotRef.current?.attendanceTargetPercent ?? DEFAULT_TARGET_PERCENT;
        const saved = await saveWebUntisSnapshot(uid, payload, target);
        if (persistCredentialsOnSuccess) {
          saveLocalWebUntisCredentials(uid, creds);
          setCredentials(creds);
        }
        setSnapshot(saved);
        setSyncWarning(formatSyncWarning(payload.failedRanges));
        const summary = formatSyncSummary(saved);
        setLastSyncSummary(summary);
        return { ok: true, summary };
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'WebUntis konnte nicht aktualisiert werden.';
        setSyncError(message);
        return { ok: false, error: message };
      } finally {
        setSyncing(false);
      }
    },
    []
  );

  // Automatic throttled background sync on app start when device credentials exist
  useEffect(() => {
    if (!ownerId || !snapshotLoaded || !credentials) return;
    if (autoSyncedUidRef.current === ownerId) return;

    const syncedMs = snapshot?.syncedAt ? Date.parse(snapshot.syncedAt) : 0;
    const isStale = !snapshot || !syncedMs || Date.now() - syncedMs > AUTO_SYNC_INTERVAL_MS;
    autoSyncedUidRef.current = ownerId;

    if (isStale) {
      void runSync(ownerId, credentials, false);
    }
  }, [ownerId, snapshotLoaded, credentials, snapshot, runSync]);

  const connectAndSync = useCallback(
    async (
      creds: WebUntisCredentials
    ): Promise<{ ok: boolean; error?: string; summary?: string }> => {
      if (!ownerId) {
        return {
          ok: false,
          error: 'Bitte melde dich zuerst mit Google an, um WebUntis zu verbinden.',
        };
      }
      autoSyncedUidRef.current = ownerId;
      return runSync(ownerId, creds, true);
    },
    [ownerId, runSync]
  );

  const syncNow = useCallback(async (): Promise<boolean> => {
    if (!ownerId || !credentials) return false;
    const res = await runSync(ownerId, credentials, false);
    return res.ok;
  }, [ownerId, credentials, runSync]);

  const setTargetPercent = useCallback(
    async (pct: number): Promise<boolean> => {
      if (!ownerId || !snapshot) return false;
      try {
        const updated = await updateWebUntisTargetPercent(ownerId, snapshot, pct);
        setSnapshot(updated);
        return true;
      } catch {
        setSyncError('Zielgrenze konnte nicht gespeichert werden.');
        return false;
      }
    },
    [ownerId, snapshot]
  );

  const dismissSubjectSuggestion = useCallback(
    (shortName: string) => {
      if (!ownerId) return;
      const key = shortName.trim().toUpperCase();
      setDismissedKeys((prev) => {
        if (prev.includes(key)) return prev;
        const next = [...prev, key];
        saveDismissedWebUntisSubjects(ownerId, next);
        return next;
      });
    },
    [ownerId]
  );

  const disconnect = useCallback(
    async (clearStoredSnapshot: boolean): Promise<boolean> => {
      if (!ownerId) return false;
      clearLocalWebUntisCredentials(ownerId);
      setCredentials(null);
      setSyncError(null);
      setSyncWarning(null);
      setLastSyncSummary(null);
      if (clearStoredSnapshot) {
        try {
          await deleteWebUntisSnapshot(ownerId);
          setSnapshot(null);
        } catch {
          setSyncError('Gespeicherter WebUntis-Stand konnte nicht gelöscht werden.');
          return false;
        }
      }
      return true;
    },
    [ownerId]
  );

  const report: AttendanceReport | null = useMemo(() => {
    if (!snapshot) return null;
    return computeAttendanceReport(snapshot.lessons, snapshot.absences, {
      timeframe,
      targetPercent: snapshot.attendanceTargetPercent ?? DEFAULT_TARGET_PERCENT,
      timegrid: snapshot.timegrid,
      schoolYearStart: snapshot.schoolYearStart,
    });
  }, [snapshot, timeframe, school]);

  const unmatchedSubjects: UnmatchedWebUntisSubject[] = useMemo(() => {
    if (!snapshot) return [];
    const dismissedSet = new Set(dismissedKeys);
    return findUnmatchedWebUntisSubjects(
      snapshot.discoveredSubjects,
      existingSubjects
    ).filter((item) => !dismissedSet.has(item.discovered.shortName.trim().toUpperCase()));
  }, [snapshot, existingSubjects, dismissedKeys]);

  return {
    snapshot,
    snapshotLoading: Boolean(ownerId) && !snapshotLoaded,
    credentials,
    hasDeviceCredentials: Boolean(credentials),
    syncing,
    syncError,
    clearSyncError: () => setSyncError(null),
    syncWarning,
    lastSyncSummary,
    timeframe,
    setTimeframe,
    report,
    unmatchedSubjects,
    actions: {
      connectAndSync,
      syncNow,
      setTargetPercent,
      dismissSubjectSuggestion,
      disconnect,
    },
  };
}
