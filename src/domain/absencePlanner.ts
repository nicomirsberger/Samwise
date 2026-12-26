import {
  absentUnitsForLesson,
  dedupeLessons,
  getBerlinNowParts,
  isoDateToUntis,
  resolveWebUntisSubjectInfo,
  untisDateToIso,
} from './attendance';
import { getHolidaysForDate } from './calendarSeed';
import type { CalendarEvent, CalendarEventCategory } from './calendarTypes';
import { eachIsoDate } from './dates';
import type { WebUntisLesson, WebUntisSnapshot } from './webuntisTypes';

export type PlannedAbsence = { id: string; startDate: string; endDate: string };

export type AbsencePlan = {
  ownerId: string;
  planned: PlannedAbsence[];
  sickBufferHours: number;
  lastSchoolDay: string | null;
  updatedAt: string;
};

/** Ordered: the first reason that applies to any planned day explains a cost of 0. */
const ZERO_REASONS = [
  'past',
  'registered',
  'overlap',
  'holiday',
  'weekend',
  'cancelled',
  'no-data',
] as const;

export type ZeroReason = (typeof ZERO_REASONS)[number];

export type PlannedCost = {
  id: string;
  hours: number;
  /** Past planned units without an absence in WebUntis, credited to the first covering plan. */
  unconfirmedHours: number;
  subjects: { shortName: string; hours: number }[];
  zeroReason: ZeroReason | null;
  conflicts: CalendarEvent[];
};

export type AbsenceForecast = {
  rangeStart: string;
  rangeEnd: string;
  totalHours: number;
  allowedHours: number;
  missedHours: number;
  registeredHours: number;
  plannedHours: number;
  /** Not deducted from remaining or free hours: the user may have attended after all. */
  unconfirmedHours: number;
  remainingHours: number;
  freeHours: number;
  level: 'ok' | 'buffer' | 'over';
  costs: PlannedCost[];
  gaps: { startDate: string; endDate: string }[];
};

const CONFLICT_ORDER: Record<CalendarEventCategory, number> = {
  exam: 0,
  deadline: 1,
  class: 2,
  event: 3,
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function weekdayOf(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

export function computeAbsenceForecast(
  snapshot: WebUntisSnapshot,
  plan: AbsencePlan,
  events: CalendarEvent[],
  now: Date = new Date()
): AbsenceForecast {
  const berlinNow = getBerlinNowParts(now);
  const rangeStart = snapshot.schoolYearStart;
  const rangeEnd = plan.lastSchoolDay ?? snapshot.schoolYearEnd;
  const startNum = isoDateToUntis(rangeStart);
  const endNum = isoDateToUntis(rangeEnd);
  const holidays = snapshot.holidays ?? [];

  const isPast = (lesson: WebUntisLesson) =>
    lesson.date < berlinNow.date ||
    (lesson.date === berlinNow.date && lesson.endTime <= berlinNow.time);

  const lessonsByDate = new Map<number, WebUntisLesson[]>();
  let totalHours = 0;
  let missedHours = 0;
  let registeredHours = 0;
  /** Units of each held lesson that WebUntis has no absence for (yet). */
  const unregistered = new Map<WebUntisLesson, number>();

  const inRange = snapshot.lessons.filter((l) => l.date >= startNum && l.date <= endNum);
  for (const lesson of dedupeLessons(inRange)) {
    const sameDay = lessonsByDate.get(lesson.date);
    if (sameDay) sameDay.push(lesson);
    else lessonsByDate.set(lesson.date, [lesson]);
    if (lesson.status === 'cancelled') continue;

    const units = lesson.units > 0 ? lesson.units : 1;
    const absent = absentUnitsForLesson(lesson, snapshot.absences, snapshot.timegrid);
    totalHours += units;
    unregistered.set(lesson, Math.max(0, units - absent));
    if (isPast(lesson)) missedHours += absent;
    else registeredHours += absent;
  }

  let plannedUnits = 0;
  let unconfirmedUnits = 0;
  const claimed = new Set<WebUntisLesson>();
  const costs: PlannedCost[] = plan.planned.map((planned) => {
    let hours = 0;
    let unconfirmed = 0;
    const subjects = new Map<string, { shortName: string; hours: number }>();
    const reasons = new Set<ZeroReason>();

    for (const iso of eachIsoDate(planned.startDate, planned.endDate)) {
      const date = isoDateToUntis(iso);
      const lessons = lessonsByDate.get(date) ?? [];

      // After the last school day there is nothing to miss, not even in the past.
      if (date < berlinNow.date && date <= endNum) reasons.add('past');
      if (getHolidaysForDate(date, holidays).length > 0) reasons.add('holiday');
      if (weekdayOf(iso) === 0 || weekdayOf(iso) === 6) reasons.add('weekend');
      if (lessons.length === 0 && (date >= berlinNow.date || date > endNum)) {
        reasons.add('no-data');
      }

      for (const lesson of lessons) {
        if (lesson.status === 'cancelled') {
          reasons.add('cancelled');
          continue;
        }
        if (isPast(lesson)) {
          reasons.add('past');
          const units = unregistered.get(lesson) ?? 0;
          if (round1(units) > 0 && !claimed.has(lesson)) {
            claimed.add(lesson);
            unconfirmed += units;
          }
          continue;
        }
        const units = unregistered.get(lesson) ?? 0;
        // A remainder that would show as 0,0 counts as registered.
        if (round1(units) === 0) {
          reasons.add('registered');
          continue;
        }
        if (claimed.has(lesson)) {
          reasons.add('overlap');
          continue;
        }
        claimed.add(lesson);
        hours += units;
        const { shortName } = resolveWebUntisSubjectInfo(lesson.subjectShort, lesson.subjectLong);
        const key = shortName.toUpperCase();
        const subject = subjects.get(key) ?? { shortName, hours: 0 };
        subject.hours += units;
        subjects.set(key, subject);
      }
    }

    plannedUnits += hours;
    unconfirmedUnits += unconfirmed;
    return {
      id: planned.id,
      hours: round1(hours),
      unconfirmedHours: round1(unconfirmed),
      subjects: Array.from(subjects.values(), (s) => ({ ...s, hours: round1(s.hours) })).sort(
        (a, b) => b.hours - a.hours || a.shortName.localeCompare(b.shortName, 'de')
      ),
      zeroReason:
        round1(hours) > 0 ? null : (ZERO_REASONS.find((r) => reasons.has(r)) ?? 'no-data'),
      conflicts: events
        .filter((e) => e.date >= planned.startDate && e.date <= planned.endDate)
        .sort(
          (a, b) =>
            CONFLICT_ORDER[a.category] - CONFLICT_ORDER[b.category] || a.date.localeCompare(b.date)
        ),
    };
  });

  // Same limits for the target as in the attendance report.
  const target = Math.min(100, Math.max(50, snapshot.attendanceTargetPercent));
  const allowedHours = Math.floor((totalHours * (100 - target)) / 100 + 1e-9);
  const missed = round1(missedHours);
  const inAdvance = round1(registeredHours);
  const planned = round1(plannedUnits);
  // Computed from the rounded values, so the shown numbers add up.
  const remainingHours = round1(allowedHours - missed - inAdvance - planned);
  const freeHours = round1(remainingHours - plan.sickBufferHours);

  return {
    rangeStart,
    rangeEnd,
    totalHours: round1(totalHours),
    allowedHours,
    missedHours: missed,
    registeredHours: inAdvance,
    plannedHours: planned,
    unconfirmedHours: round1(unconfirmedUnits),
    remainingHours,
    freeHours,
    level: remainingHours < 0 ? 'over' : freeHours < 0 ? 'buffer' : 'ok',
    costs,
    gaps: findGaps(snapshot, rangeStart, rangeEnd),
  };
}

/**
 * Weeks without a single timetable entry that holidays do not explain. Up to 14 empty
 * days at the start of the range are normal before the first delivered lesson.
 */
function findGaps(
  snapshot: WebUntisSnapshot,
  rangeStart: string,
  rangeEnd: string
): AbsenceForecast['gaps'] {
  const lessonDates = new Set(snapshot.lessons.map((l) => untisDateToIso(l.date)));
  const firstLessonDate = [...lessonDates].sort()[0];
  const holidays = snapshot.holidays ?? [];

  // Monday to Friday within the range, grouped by the week's Monday (as UTC milliseconds).
  const weeks = new Map<number, string[]>();
  for (const iso of eachIsoDate(rangeStart, rangeEnd)) {
    const weekday = weekdayOf(iso);
    if (weekday === 0 || weekday === 6) continue;
    const monday = Date.parse(`${iso}T00:00:00Z`) - (weekday - 1) * 86_400_000;
    const days = weeks.get(monday);
    if (days) days.push(iso);
    else weeks.set(monday, [iso]);
  }

  const gaps: AbsenceForecast['gaps'] = [];
  let previousGapMonday: number | null = null;
  for (const [monday, days] of weeks) {
    // Entries count for the whole calendar week, even outside the range.
    const hasEntry = [0, 1, 2, 3, 4, 5, 6].some((offset) =>
      lessonDates.has(new Date(monday + offset * 86_400_000).toISOString().slice(0, 10))
    );
    const isGap =
      !hasEntry &&
      days.some((iso) => getHolidaysForDate(isoDateToUntis(iso), holidays).length === 0);
    if (!isGap) continue;
    const endDate = days[days.length - 1];
    if (previousGapMonday === monday - 7 * 86_400_000) gaps[gaps.length - 1].endDate = endDate;
    else gaps.push({ startDate: days[0], endDate });
    previousGapMonday = monday;
  }
  const lastAcceptedDay = Date.parse(`${rangeStart}T00:00:00Z`) + 13 * 86_400_000;
  return gaps.filter(
    (gap) =>
      !firstLessonDate ||
      gap.endDate >= firstLessonDate ||
      Date.parse(`${gap.endDate}T00:00:00Z`) > lastAcceptedDay
  );
}

/** The latest calendar event named "letzter Schultag", or null. */
export function suggestLastSchoolDay(events: CalendarEvent[]): string | null {
  const dates = events
    .filter((e) => e.title.toLowerCase().includes('letzter schultag'))
    .map((e) => e.date)
    .sort();
  return dates[dates.length - 1] ?? null;
}
