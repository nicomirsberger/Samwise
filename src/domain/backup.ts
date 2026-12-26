import type { AbsencePlan } from './absencePlanner';
import { getBerlinNowParts } from './attendance';
import type { CalendarEvent } from './calendarTypes';
import type { GradeEntry, GradingKeyThresholds, Subject } from './types';

export type BackupInput = {
  subjects: Subject[];
  grades: GradeEntry[];
  gradingKey: GradingKeyThresholds;
  events: CalendarEvent[];
  /** null: the plan is not loaded and therefore missing from the file. */
  plan: AbsencePlan | null;
};

export type Backup = { app: 'samwise'; version: 1; exportedAt: string } & BackupInput;

/**
 * null while something is still loading: a backup must not look complete when it is not.
 * Only a plan that failed to load is left out.
 */
export function loadedBackupInput(
  data: Omit<BackupInput, 'plan'> & { dataReady: boolean; eventsReady: boolean },
  absence: { plan: AbsencePlan; ready: boolean; error: string | null }
): BackupInput | null {
  const { dataReady, eventsReady, subjects, grades, gradingKey, events } = data;
  if (!dataReady || !eventsReady || !(absence.ready || absence.error)) return null;
  return { subjects, grades, gradingKey, events, plan: absence.ready ? absence.plan : null };
}

/** Picks each field by name: nothing else that is passed in may reach the file. */
export function buildBackup(input: BackupInput, nowIso: string): Backup {
  const { subjects, grades, gradingKey, events, plan } = input;
  return { app: 'samwise', version: 1, exportedAt: nowIso, subjects, grades, gradingKey, events, plan };
}

export function backupFileName(now: Date): string {
  return `samwise-sicherung-${getBerlinNowParts(now).isoDate}.json`;
}
