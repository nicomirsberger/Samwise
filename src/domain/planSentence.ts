import {
  dedupeLessons,
  getSchoolWeekDates,
  isoDateToUntis,
  mergeConsecutiveLessons,
  shiftIsoDate,
  untisDateToIso,
} from './attendance';
import { getHolidaysForDate } from './calendarSeed';
import { clock, dayText, longWeekday, schoolYearOf, weekdayText } from './dateText';
import {
  buildUsualPlan,
  isRunningAt,
  lessonChange,
  lessonName,
  sameChain,
  type UsualPlan,
} from './planGrid';
import type { WebUntisHoliday, WebUntisLesson, WebUntisSnapshot } from './webuntisTypes';

export interface BerlinNow {
  date: number;
  time: number;
  isoDate: string;
}

/** What the timetable says about this moment. The navigation and the plan page both use it. */
export type TimetableMoment =
  | { kind: 'none' }
  /** A week without any lesson or holiday: data is missing, it is not a day off. */
  | { kind: 'unknown' }
  | { kind: 'holiday'; holiday: WebUntisHoliday }
  | { kind: 'weekend' }
  | { kind: 'dayOff' }
  | { kind: 'allCancelled' }
  | { kind: 'running'; running: WebUntisLesson[]; end: number; next: WebUntisLesson[] }
  | { kind: 'before' | 'between'; start: number; next: WebUntisLesson[]; then: WebUntisLesson[] }
  | { kind: 'over' };

function firstOf(lessons: WebUntisLesson[]): WebUntisLesson[] {
  const start = Math.min(...lessons.map((lesson) => lesson.startTime));
  return lessons.filter((lesson) => lesson.startTime === start);
}

export function timetableMoment(
  snapshot: WebUntisSnapshot | null,
  { date, time, isoDate }: BerlinNow
): TimetableMoment {
  if (!snapshot || snapshot.lessons.length === 0) return { kind: 'none' };

  const today = dedupeLessons(snapshot.lessons.filter((lesson) => lesson.date === date));
  if (today.length === 0) {
    const holidays = getHolidaysForDate(date, snapshot.holidays ?? []);
    if (holidays.length > 0) {
      const last = holidays.reduce((a, b) => (b.endDate > a.endDate ? b : a));
      return { kind: 'holiday', holiday: last };
    }
    if (/^S/.test(longWeekday(isoDate))) return { kind: 'weekend' };
    const week = getSchoolWeekDates(isoDate);
    return snapshot.lessons.some((lesson) => week.includes(lesson.date))
      ? { kind: 'dayOff' }
      : { kind: 'unknown' };
  }

  const held = today.filter((lesson) => lesson.status !== 'cancelled');
  if (held.length === 0) return { kind: 'allCancelled' };
  // Merged lessons bridge short breaks, but in the break nothing is running.
  const running = mergeConsecutiveLessons(held).filter((block) => isRunningAt(block, held, time));
  const later = mergeConsecutiveLessons(
    held.filter(
      (lesson) =>
        lesson.startTime > time &&
        !running.some((block) => sameChain(block, lesson) && lesson.startTime < block.endTime)
    )
  );
  if (running.length > 0) {
    const end = Math.max(...running.map((block) => block.endTime));
    return { kind: 'running', running, end, next: later.length > 0 ? firstOf(later) : [] };
  }
  if (later.length === 0) return { kind: 'over' };
  const next = firstOf(later);
  const rest = later.filter((block) => !next.includes(block));
  return {
    kind: held.every((lesson) => lesson.startTime > time) ? 'before' : 'between',
    start: next[0].startTime,
    next,
    then: rest.length > 0 ? firstOf(rest) : [],
  };
}

export interface PlanSentence {
  /** Parts that should not be torn apart at the end of a line. Joined by spaces. */
  title: string[];
  details: string[];
}

function joinAnd(parts: string[]): string {
  return parts.length < 2
    ? (parts[0] ?? '')
    : `${parts.slice(0, -1).join(', ')} und ${parts[parts.length - 1]}`;
}

function names(lessons: WebUntisLesson[]): string[] {
  return [...new Set(lessons.map(lessonName))];
}

/** Title parts: up to two names, else how many there are at once. `end` closes the last one. */
function titleNames(lessons: WebUntisLesson[], end: string): string[] {
  const all = names(lessons);
  if (all.length > 2) return [`${all.length} Fächer gleichzeitig${end}`];
  return all.flatMap((name, i) =>
    i < all.length - 1 ? [name, 'und'] : [`${name}${end}`]
  );
}

function changeText(lesson: WebUntisLesson, usual: UsualPlan): string {
  const change = lessonChange(lesson, usual);
  if (!change || change.kind === 'cancelled') return '';
  if (change.kind === 'substitution') {
    const { by } = change;
    if (by.length === 0) return ', Vertretung';
    return `, ${joinAnd(by)} ${by.length === 1 ? 'vertritt' : 'vertreten'}`;
  }
  return change.kind === 'room' ? ', neuer Raum' : ', geändert';
}

/** `Raum B114, Hub vertritt.` or, for parallel lessons, `Englisch in B1, Physik in B2.` */
function whereText(lessons: WebUntisLesson[], usual: UsualPlan): string | null {
  if (lessons.length === 1) {
    const text = `${lessons[0].room ? `Raum ${lessons[0].room}` : ''}${changeText(lessons[0], usual)}`;
    return text ? `${text.replace(/^, ./, (start) => start.slice(2).toUpperCase())}.` : null;
  }
  const parts = lessons.map(
    (lesson) =>
      `${lessonName(lesson)}${lesson.room ? ` in ${lesson.room}` : ''}${changeText(lesson, usual)}`
  );
  return lessons.some((lesson) => lesson.room) || names(lessons).length > 2
    ? `${parts.join('; ')}.`
    : null;
}

/** `Geschichte um 11:30 in C012, Hub vertritt` */
function lessonAt(lessons: WebUntisLesson[], usual: UsualPlan): string {
  const time = `um ${clock(lessons[0].startTime)}`;
  if (lessons.length > 1) return `${joinAnd(names(lessons))} ${time}`;
  const [lesson] = lessons;
  return `${lessonName(lesson)} ${time}${lesson.room ? ` in ${lesson.room}` : ''}${changeText(lesson, usual)}`;
}

function nextSchoolDay(
  snapshot: WebUntisSnapshot,
  now: BerlinNow,
  usual: UsualPlan
): string | null {
  const later = snapshot.lessons.filter(
    (lesson) => lesson.date > now.date && lesson.status !== 'cancelled'
  );
  if (later.length === 0) return null;
  const date = Math.min(...later.map((lesson) => lesson.date));
  const first = firstOf(
    mergeConsecutiveLessons(dedupeLessons(later.filter((lesson) => lesson.date === date)))
  );
  const iso = untisDateToIso(date);
  const day =
    iso === shiftIsoDate(now.isoDate, 1)
      ? 'morgen'
      : date < isoDateToUntis(shiftIsoDate(now.isoDate, 7))
        ? `am ${longWeekday(iso)}`
        : `am ${weekdayText(iso, schoolYearOf(now.isoDate))},`;
  const room = first.length === 1 && first[0].room ? ` in ${first[0].room}` : '';
  const change = first.length === 1 ? changeText(first[0], usual) : '';
  return `Weiter geht es ${day} um ${clock(first[0].startTime)} mit ${joinAnd(names(first))}${room}${change}.`;
}

/** Lessons of today that are still ahead, but cancelled. */
function cancelledToday(snapshot: WebUntisSnapshot, now: BerlinNow): string | null {
  const cancelled = mergeConsecutiveLessons(
    dedupeLessons(
      snapshot.lessons.filter(
        (lesson) =>
          lesson.date === now.date && lesson.status === 'cancelled' && lesson.endTime > now.time
      )
    )
  );
  if (cancelled.length === 0) return null;
  const parts = cancelled.map((lesson) => `${lessonName(lesson)} um ${clock(lesson.startTime)}`);
  return `${joinAnd(parts)} ${cancelled.length === 1 ? 'fällt' : 'fallen'} aus.`;
}

/** The sentence at the top of the plan page and what comes next. */
export function planSentence(snapshot: WebUntisSnapshot | null, now: BerlinNow): PlanSentence {
  const moment = timetableMoment(snapshot, now);
  if (!snapshot) {
    return {
      title: ['Noch kein', 'Stundenplan.'],
      details: [
        'Verbinde WebUntis, dann kommen Stundenplan, Ferien und Fächer von dort. Deine Termine siehst du schon jetzt.',
      ],
    };
  }

  const usual = buildUsualPlan(snapshot.lessons);
  const some = (...details: (string | null)[]) =>
    details.filter((detail): detail is string => detail !== null);
  const next = nextSchoolDay(snapshot, now, usual);

  switch (moment.kind) {
    case 'none':
      return {
        title: ['Noch keine', 'Stunden.'],
        details: ['WebUntis hat keinen Unterricht geliefert.'],
      };
    case 'unknown':
      return {
        title: ['Diese Woche ist', 'kein Unterricht', 'bekannt.'],
        details: some('WebUntis hat für diese Woche weder Stunden noch Ferien geliefert.', next),
      };
    case 'holiday': {
      const { holiday } = moment;
      const name = (holiday.longName || holiday.name).trim() || 'Ferien';
      const rest =
        holiday.startDate === holiday.endDate
          ? ['heute ist frei.']
          : holiday.endDate === now.date
            ? ['nur noch heute.']
            : ['noch bis', `${dayText(untisDateToIso(holiday.endDate), schoolYearOf(now.isoDate))}.`];
      return { title: [`${name},`, ...rest], details: some(next) };
    }
    case 'weekend':
      return { title: ['Heute ist', 'Wochenende.'], details: some(next) };
    case 'dayOff':
      return { title: ['Heute ist', 'kein Unterricht.'], details: some(next) };
    case 'allCancelled':
      return { title: ['Heute fällt', 'alles aus.'], details: some(next) };
    case 'over':
      return {
        title: ['Für heute', 'ist Schluss.'],
        details: some(cancelledToday(snapshot, now), next),
      };
    case 'running': {
      const early = moment.running.filter((lesson) => lesson.endTime < moment.end);
      const following =
        moment.next.length === 0
          ? 'Danach ist Schluss.'
          : `${moment.next[0].startTime < moment.end ? 'Dazu kommt' : 'Danach'} ${lessonAt(moment.next, usual)}.`;
      return {
        title: ['Jetzt', ...titleNames(moment.running, ','), `bis ${clock(moment.end)}.`],
        details: some(
          whereText(moment.running, usual),
          early.length > 0
            ? `${joinAnd(early.map((lesson) => `${lessonName(lesson)} nur bis ${clock(lesson.endTime)}`))}.`
            : null,
          following,
          cancelledToday(snapshot, now)
        ),
      };
    }
    default: {
      const verb = moment.next.length > 1 && names(moment.next).length > 1 ? 'beginnen' : 'beginnt';
      return {
        title: [
          `Um ${clock(moment.start)}`,
          ...(moment.kind === 'before' ? [verb] : ['geht es', 'weiter mit']),
          ...titleNames(moment.next, '.'),
        ],
        details: some(
          whereText(moment.next, usual),
          moment.then.length > 0 ? `Danach ${lessonAt(moment.then, usual)}.` : null,
          cancelledToday(snapshot, now)
        ),
      };
    }
  }
}
