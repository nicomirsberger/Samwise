import { getSchoolWeekDates, isoDateToUntis } from './attendance';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `2026-11-13` -> `13.11.2026`; anything else is returned unchanged. */
export function formatIsoDateGerman(iso: string): string {
  const match = ISO_DATE.exec(iso);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : iso;
}

function isoToUtcMs(iso: string): number {
  const match = ISO_DATE.exec(iso);
  return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : NaN;
}

/** Every day from start to end (inclusive), counted in UTC so DST cannot skip or repeat one. */
export function eachIsoDate(startIso: string, endIso: string): string[] {
  const end = isoToUtcMs(endIso);
  const days: string[] = [];
  for (let ms = isoToUtcMs(startIso); ms <= end; ms += 86_400_000) {
    days.push(new Date(ms).toISOString().slice(0, 10));
  }
  return days;
}

/** Warning for timetable ranges a sync did not deliver, or null if none is missing. */
export function formatSyncWarning(
  failedRanges: { startDate: string; endDate: string }[]
): string | null {
  if (failedRanges.length === 0) return null;
  const dayMonth = (iso: string) => `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}.`;
  const count = failedRanges.length === 1 ? 'einen Zeitraum' : `${failedRanges.length} Zeiträume`;
  const ranges = failedRanges
    .map((r) => `${dayMonth(r.startDate)} bis ${dayMonth(r.endDate)}`)
    .join(', ');
  // The closing dot of the last date also ends the sentence.
  return `WebUntis hat ${count} nicht geliefert: ${ranges} Aktualisiere später noch einmal.`;
}

export interface TimetableViewPosition {
  anchorIsoDate: string;
  selectedDayNum: number | null;
}

/**
 * Moves the timetable to the new day, but only if it was showing the old "today"
 * (that day in day view, its week in week view). Otherwise returns `view` itself.
 */
export function followToday(
  view: TimetableViewPosition,
  previousIso: string,
  todayIso: string
): TimetableViewPosition {
  if (view.selectedDayNum !== null) {
    if (view.selectedDayNum !== isoDateToUntis(previousIso)) return view;
    return { anchorIsoDate: todayIso, selectedDayNum: isoDateToUntis(todayIso) };
  }
  if (getSchoolWeekDates(view.anchorIsoDate)[0] !== getSchoolWeekDates(previousIso)[0]) {
    return view;
  }
  return { anchorIsoDate: todayIso, selectedDayNum: null };
}
