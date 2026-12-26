import type { AbsencePlan, ZeroReason } from '../domain/absencePlanner';
import type { CalendarEvent } from '../domain/calendarTypes';
import { weekdayText, type KnownYear } from '../domain/dateText';

export type AbsencePlanPatch = Partial<
  Pick<AbsencePlan, 'planned' | 'sickBufferHours' | 'lastSchoolDay'>
>;
export type OnUpdatePlan = (patch: AbsencePlanPatch) => Promise<boolean>;

export const REASON_TEXT: Record<ZeroReason, string> = {
  past: 'Liegt in der Vergangenheit',
  registered: 'Schon in WebUntis eingetragen',
  overlap: 'Schon in einer anderen Planung enthalten',
  holiday: 'Ferien',
  weekend: 'Wochenende',
  cancelled: 'Unterricht entfällt',
  'no-data': 'Noch keine Plandaten',
};

export function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(value);
}

/** The warning for an exam on a planned day. In a plan over several days it names the day. */
export function examText(event: CalendarEvent, single: boolean, known: KnownYear): string {
  const day = single ? 'An dem Tag' : `Am ${weekdayText(event.date, known)},`;
  return `${day} ist Prüfung: ${event.title}`;
}
