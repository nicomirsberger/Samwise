import { deleteDoc, doc, setDoc, updateDoc } from 'firebase/firestore';
import type {
  CalendarEvent,
  CalendarEventCategory,
  CalendarEventInput,
} from '../domain/calendarTypes';
import { db } from './firebase';
import { OperationType, handleFirestoreError } from './firestoreErrors';

const VALID_CATEGORIES = new Set<CalendarEventCategory>([
  'exam',
  'event',
  'class',
  'deadline',
]);

function isValidHhmmInt(val: number | null): val is number {
  return (
    typeof val === 'number' &&
    Number.isInteger(val) &&
    val >= 0 &&
    val <= 2359 &&
    val % 100 < 60
  );
}

function makeCustomEventId(ownerId: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  return `${ownerId}_ev_${rand}`;
}

export function buildCalendarEventRecord(
  ownerId: string,
  input: CalendarEventInput,
  existingEvent?: CalendarEvent | null
): CalendarEvent {
  const nowIso = new Date().toISOString();
  const title = input.title.trim().slice(0, 60);
  if (!title) {
    throw new Error('Bitte gib ein Stichwort / einen Titel für den Termin ein.');
  }
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.date)) {
    throw new Error('Bitte wähle ein gültiges Datum (JJJJ-MM-TT).');
  }

  const allDay = Boolean(input.allDay);
  let startTime: number | null = null;
  let endTime: number | null = null;
  if (!allDay) {
    if (!isValidHhmmInt(input.startTime) || !isValidHhmmInt(input.endTime)) {
      throw new Error('Bitte gib gültige Start- und Endzeiten an.');
    }
    if (input.endTime <= input.startTime) {
      throw new Error('Die Endzeit muss nach der Startzeit liegen.');
    }
    startTime = input.startTime;
    endTime = input.endTime;
  }

  const category: CalendarEventCategory = VALID_CATEGORIES.has(input.category)
    ? input.category
    : 'event';
  const description = input.description.trim().slice(0, 600);
  const timeLabel = input.timeLabel?.trim() ? input.timeLabel.trim().slice(0, 40) : null;

  if (existingEvent) {
    return {
      ...existingEvent,
      title,
      description,
      date: input.date,
      allDay,
      startTime,
      endTime,
      timeLabel,
      category,
      updatedAt: nowIso,
    };
  }

  return {
    id: makeCustomEventId(ownerId),
    ownerId,
    seedKey: null,
    title,
    description,
    date: input.date,
    allDay,
    startTime,
    endTime,
    timeLabel,
    category,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function saveCalendarEvent(
  ownerId: string,
  input: CalendarEventInput,
  existingEvent?: CalendarEvent | null
): Promise<string> {
  if (!db) {
    throw new Error('Firebase nicht konfiguriert.');
  }

  const built = buildCalendarEventRecord(ownerId, input, existingEvent);

  if (existingEvent) {
    const ref = doc(db, 'calendarEvents', existingEvent.id);
    try {
      await updateDoc(ref, {
        title: built.title,
        description: built.description,
        date: built.date,
        allDay: built.allDay,
        startTime: built.startTime,
        endTime: built.endTime,
        timeLabel: built.timeLabel,
        category: built.category,
        updatedAt: built.updatedAt,
      });
      return existingEvent.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `calendarEvents/${existingEvent.id}`);
    }
  }

  const { id: eventId, ...record } = built;

  try {
    await setDoc(doc(db, 'calendarEvents', eventId), record);
    return eventId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `calendarEvents/${eventId}`);
  }
}

export async function deleteCalendarEvent(eventId: string): Promise<void> {
  if (!db) {
    throw new Error('Firebase nicht konfiguriert.');
  }

  try {
    await deleteDoc(doc(db, 'calendarEvents', eventId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `calendarEvents/${eventId}`);
  }
}
