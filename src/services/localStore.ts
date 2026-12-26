import type { AbsencePlan } from '../domain/absencePlanner';
import type { CalendarEvent } from '../domain/calendarTypes';
import type { AcademicProfile, GradeEntry, Subject } from '../domain/types';
import type { WebUntisSnapshot } from '../domain/webuntisTypes';

const PREFIX = 'samwise_local_';

const STORAGE_KEYS = {
  subjects: `${PREFIX}subjects`,
  grades: `${PREFIX}grades`,
  profile: `${PREFIX}profile`,
  webuntisSnapshot: `${PREFIX}webuntis_snapshot`,
  calendarEvents: `${PREFIX}calendar_events`,
  absencePlan: `${PREFIX}absence_plan`,
} as const;

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** False if the value was not stored (storage quota, private browsing). */
function writeJson(key: string, value: unknown): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function removeItem(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export function loadLocalSubjects(): Subject[] {
  const parsed = readJson<unknown>(STORAGE_KEYS.subjects, []);
  return Array.isArray(parsed) ? (parsed as Subject[]) : [];
}

export function saveLocalSubjects(subjects: Subject[]): void {
  writeJson(STORAGE_KEYS.subjects, subjects);
}

export function loadLocalGrades(): GradeEntry[] {
  const parsed = readJson<unknown>(STORAGE_KEYS.grades, []);
  return Array.isArray(parsed) ? (parsed as GradeEntry[]) : [];
}

export function saveLocalGrades(grades: GradeEntry[]): void {
  writeJson(STORAGE_KEYS.grades, grades);
}

export function loadLocalProfile(): AcademicProfile | null {
  const parsed = readJson<unknown>(STORAGE_KEYS.profile, null);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as AcademicProfile)
    : null;
}

export function saveLocalProfile(profile: AcademicProfile | null): void {
  if (!profile) {
    removeItem(STORAGE_KEYS.profile);
    return;
  }
  writeJson(STORAGE_KEYS.profile, profile);
}

export function loadLocalWebUntisSnapshot(): WebUntisSnapshot | null {
  const parsed = readJson<unknown>(STORAGE_KEYS.webuntisSnapshot, null);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as WebUntisSnapshot)
    : null;
}

export function saveLocalWebUntisSnapshot(snapshot: WebUntisSnapshot | null): void {
  if (!snapshot) {
    removeItem(STORAGE_KEYS.webuntisSnapshot);
    return;
  }
  writeJson(STORAGE_KEYS.webuntisSnapshot, snapshot);
}

export function clearLocalWebUntisSnapshot(): void {
  removeItem(STORAGE_KEYS.webuntisSnapshot);
}

export function loadLocalCalendarEvents(): CalendarEvent[] {
  const parsed = readJson<unknown>(STORAGE_KEYS.calendarEvents, []);
  return Array.isArray(parsed) ? (parsed as CalendarEvent[]) : [];
}

export function saveLocalCalendarEvents(events: CalendarEvent[]): void {
  writeJson(STORAGE_KEYS.calendarEvents, events);
}

export function loadLocalAbsencePlan(): AbsencePlan | null {
  const parsed = readJson<unknown>(STORAGE_KEYS.absencePlan, null);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as AbsencePlan)
    : null;
}

export function saveLocalAbsencePlan(plan: AbsencePlan): boolean {
  return writeJson(STORAGE_KEYS.absencePlan, plan);
}
