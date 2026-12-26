import type { User } from 'firebase/auth';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CalendarEvent, CalendarEventInput } from '../domain/calendarTypes';
import { isListLoaded } from '../domain/listLoaded';
import {
  buildCalendarEventRecord,
  deleteCalendarEvent,
  saveCalendarEvent,
} from '../services/calendarRepository';
import { auth, db, isFirebaseConfigured } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/firestoreErrors';
import {
  loadLocalCalendarEvents,
  saveLocalCalendarEvents,
} from '../services/localStore';

const LOCAL_OWNER_ID = 'local';

function sortCalendarEvents(list: CalendarEvent[]): CalendarEvent[] {
  return [...list].sort((a, b) => {
    const cmp = a.date.localeCompare(b.date);
    if (cmp !== 0) return cmp;
    return (
      (a.startTime ?? -1) - (b.startTime ?? -1) ||
      a.title.localeCompare(b.title, 'de')
    );
  });
}

export function useCalendarEvents(user: User | null, _workspaceReady?: boolean) {
  void _workspaceReady;
  const isLocalMode = !isFirebaseConfigured;

  const [events, setEvents] = useState<CalendarEvent[]>(() =>
    isLocalMode ? sortCalendarEvents(loadLocalCalendarEvents()) : []
  );
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const localEventsRef = useRef<CalendarEvent[]>(events);
  localEventsRef.current = events;

  useEffect(() => {
    if (isLocalMode) {
      const loaded = sortCalendarEvents(loadLocalCalendarEvents());
      localEventsRef.current = loaded;
      setEvents(loaded);
      setLoading(false);
      return;
    }

    if (!user || !db) {
      setEvents([]);
      setLoadedFor(null);
      setFailedFor(null);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    const q = query(
      collection(db, 'calendarEvents'),
      where('ownerId', '==', user.uid)
    );
    let first = true;
    setLoadedFor(null);
    setFailedFor(null);
    const unsub = onSnapshot(
      q,
      // Needed to hear the server confirm what the cache already said.
      { includeMetadataChanges: true },
      (snap) => {
        // docChanges() leaves out metadata-only events: those keep the list as it is.
        if (first || snap.docChanges().length > 0) {
          first = false;
          const list = sortCalendarEvents(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<CalendarEvent, 'id'>),
            }))
          );
          setEvents(list);
        }
        // Stays set once complete: going offline later takes nothing away.
        if (isListLoaded(snap, user.uid, auth?.currentUser?.uid)) setLoadedFor(user.uid);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        setLoadedFor(null);
        setFailedFor(user.uid);
        handleFirestoreError(err, OperationType.LIST, 'calendarEvents');
      }
    );

    return () => unsub();
  }, [user, isLocalMode]);

  const saveEvent = useCallback(
    async (
      input: CalendarEventInput,
      existing?: CalendarEvent | null
    ): Promise<boolean> => {
      if (isLocalMode) {
        setSaving(true);
        setError(null);
        try {
          const built = buildCalendarEventRecord(LOCAL_OWNER_ID, input, existing);
          const next = sortCalendarEvents(
            existing
              ? localEventsRef.current.map((ev) => (ev.id === existing.id ? built : ev))
              : [...localEventsRef.current, built]
          );
          localEventsRef.current = next;
          setEvents(next);
          saveLocalCalendarEvents(next);
          return true;
        } catch (err) {
          setError(
            err instanceof Error ? err.message : 'Termin konnte nicht gespeichert werden.'
          );
          return false;
        } finally {
          setSaving(false);
        }
      }

      if (!user) return false;
      setSaving(true);
      setError(null);
      try {
        await saveCalendarEvent(user.uid, input, existing);
        return true;
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Termin konnte nicht gespeichert werden.'
        );
        return false;
      } finally {
        setSaving(false);
      }
    },
    [user, isLocalMode]
  );

  const removeEvent = useCallback(
    async (eventId: string): Promise<boolean> => {
      if (isLocalMode) {
        setSaving(true);
        setError(null);
        try {
          const next = localEventsRef.current.filter((ev) => ev.id !== eventId);
          localEventsRef.current = next;
          setEvents(next);
          saveLocalCalendarEvents(next);
          return true;
        } catch (err) {
          setError(
            err instanceof Error ? err.message : 'Termin konnte nicht gelöscht werden.'
          );
          return false;
        } finally {
          setSaving(false);
        }
      }

      if (!user) return false;
      setSaving(true);
      setError(null);
      try {
        await deleteCalendarEvent(eventId);
        return true;
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Termin konnte nicht gelöscht werden.'
        );
        return false;
      } finally {
        setSaving(false);
      }
    },
    [user, isLocalMode]
  );

  return {
    events,
    loading,
    ready: isLocalMode || (user !== null && loadedFor === user.uid),
    /** The listener ended with an error; false while the list is still loading. */
    loadFailed: user !== null && failedFor === user.uid,
    saving,
    error,
    clearError: () => setError(null),
    actions: {
      saveEvent,
      removeEvent,
    },
  };
}
