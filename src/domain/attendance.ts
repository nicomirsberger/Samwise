import { schoolShort } from './subjectShort';
import type { Subject, SubjectCategory, SubjectTemplate } from './types';
import type {
  AbsenceStatusCategory,
  AnnotatedAbsence,
  AttendanceReport,
  AttendanceTimeframe,
  DiscoveredWebUntisSubject,
  SubjectAttendanceRow,
  WebUntisAbsence,
  WebUntisCredentials,
  WebUntisLesson,
  WebUntisTimeUnit,
} from './webuntisTypes';

const WEBUNTIS_HOST_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.webuntis\.com$/i;

export function normalizeWebUntisServer(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withScheme);
    return parsed.hostname.toLowerCase();
  } catch {
    return trimmed
      .replace(/^https?:\/\//i, '')
      .split('/')[0]
      .split(':')[0]
      .toLowerCase();
  }
}

export function isValidWebUntisServer(raw: string): boolean {
  const host = normalizeWebUntisServer(raw);
  return host.length > 0 && host.length <= 120 && WEBUNTIS_HOST_RE.test(host);
}

export function normalizeWebUntisSecret(raw: string): string {
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

/** A WebUntis app key is base32: at least 8 characters of A-Z, 2-7 and `=`. */
export function isValidWebUntisSecret(secret: string): boolean {
  return secret.length >= 8 && /^[A-Z2-7=]+$/.test(secret);
}

export function parseUntisQrUri(uri: string): WebUntisCredentials | null {
  const trimmed = uri.trim();
  if (!trimmed.toLowerCase().startsWith('untis://')) return null;
  try {
    const parsed = new URL(trimmed);
    const rawUrl = parsed.searchParams.get('url') ?? '';
    const school = (parsed.searchParams.get('school') ?? '').trim();
    const username = (parsed.searchParams.get('user') ?? '').trim();
    const secret = normalizeWebUntisSecret(parsed.searchParams.get('key') ?? '');
    const server = normalizeWebUntisServer(rawUrl);

    if (!isValidWebUntisServer(server) || !school || !username || !isValidWebUntisSecret(secret)) {
      return null;
    }
    return { server, school, username, secret };
  } catch {
    return null;
  }
}

export function hhmmToMinutes(hhmm: number): number {
  const hours = Math.floor(hhmm / 100);
  const mins = hhmm % 100;
  return hours * 60 + mins;
}

export function formatUntisTime(hhmm: number): string {
  const h = Math.floor(hhmm / 100);
  const m = hhmm % 100;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function untisDateToIso(dateNum: number): string {
  const s = String(dateNum).padStart(8, '0');
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}

export function isoDateToUntis(iso: string): number {
  return Number(iso.replace(/-/g, '').slice(0, 8));
}

export function getBerlinNowParts(now: Date = new Date()): {
  date: number;
  time: number;
  isoDate: string;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const hour = get('hour') === '24' ? '00' : get('hour');
  const minute = get('minute');

  return {
    date: Number(`${year}${month}${day}`),
    time: Number(`${hour}${minute}`),
    isoDate: `${year}-${month}-${day}`,
  };
}

export function computeLessonUnits(
  startTime: number,
  endTime: number,
  timegrid: WebUntisTimeUnit[] = []
): number {
  const startMin = hhmmToMinutes(startTime);
  const endMin = hhmmToMinutes(endTime);
  const duration = Math.max(0, endMin - startMin);
  if (duration === 0) return 1;

  if (timegrid.length > 0) {
    let covered = 0;
    for (const unit of timegrid) {
      const uStart = hhmmToMinutes(unit.startTime);
      const uEnd = hhmmToMinutes(unit.endTime);
      const uDur = Math.max(1, uEnd - uStart);
      const overlap = Math.max(0, Math.min(endMin, uEnd) - Math.max(startMin, uStart));
      if (overlap >= uDur * 0.5 || overlap >= 20) {
        covered += 1;
      }
    }
    if (covered > 0) return covered;
  }

  return Math.max(1, Math.round(duration / 45));
}

const NON_EXCUSE_REASON_PLACEHOLDERS = new Set([
  'offen',
  'unentschuldigt',
  'nicht entschuldigt',
  'unbekannt',
  'ohne grund',
  'kein grund',
  'keine angabe',
  'keine',
  'k.a.',
  'nicht angegeben',
  'fehlend',
  'abwesend',
  '-',
  '–',
  '—',
  '--',
  '/',
  '?',
  'n/a',
]);

export function classifyAbsenceStatus(
  absence: Pick<WebUntisAbsence, 'isExcused' | 'excuseStatus' | 'reason' | 'text'>
): AbsenceStatusCategory {
  const status = (absence.excuseStatus || '').trim().toLowerCase();
  if (
    status.includes('unentsch') ||
    status.includes('nicht entsch') ||
    status.includes('abgelehnt') ||
    status.includes('unexcused') ||
    status === 'u'
  ) {
    return 'unexcused';
  }
  if (
    absence.isExcused ||
    (status.includes('entsch') &&
      !status.includes('unentsch') &&
      !status.includes('nicht entsch')) ||
    status === 'excused'
  ) {
    return 'excused';
  }

  const reasonLower = (absence.reason || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (
    reasonLower === 'unentschuldigt' ||
    reasonLower === 'nicht entschuldigt' ||
    reasonLower === 'abgelehnt'
  ) {
    return 'unexcused';
  }

  const textLower = (absence.text || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  const textWithoutNegatedIllness = textLower.replace(/\bnicht\s+krank\w*/g, '');

  if (reasonLower.includes('krank') || textWithoutNegatedIllness.includes('krank')) {
    return 'excused';
  }
  if (reasonLower && !NON_EXCUSE_REASON_PLACEHOLDERS.has(reasonLower)) {
    return 'excused';
  }

  return 'unexcused';
}

function normalizeMatchToken(value: string): string {
  return value
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]/g, '');
}

export interface ResolvedWebUntisSubjectInfo {
  shortName: string;
  fullName: string;
  officialWeeklyHours: number | null;
  category: SubjectCategory | null;
  template: SubjectTemplate | null;
}

export function resolveWebUntisSubjectInfo(
  shortName: string,
  webuntisLongName: string
): ResolvedWebUntisSubjectInfo {
  const cleanShort = shortName.trim() || webuntisLongName.trim() || 'Unterricht';
  const cleanLong = webuntisLongName.trim();

  return {
    shortName: schoolShort(cleanShort),
    fullName: schoolShort(cleanLong || cleanShort),
    officialWeeklyHours: null,
    category: null,
    template: null,
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

type Interval = [number, number];

function mergeIntervalsLength(intervals: Interval[]): number {
  if (intervals.length === 0) return 0;
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  let total = 0;
  let [curStart, curEnd] = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const [nextStart, nextEnd] = sorted[i];
    if (nextStart <= curEnd) {
      curEnd = Math.max(curEnd, nextEnd);
    } else {
      total += curEnd - curStart;
      curStart = nextStart;
      curEnd = nextEnd;
    }
  }
  total += curEnd - curStart;
  return total;
}

function absenceIntervalOnDate(
  absence: WebUntisAbsence,
  dateNum: number
): Interval | null {
  if (dateNum < absence.startDate || dateNum > absence.endDate) return null;
  const startMin =
    dateNum === absence.startDate ? hhmmToMinutes(absence.startTime) : 0;
  const endMin =
    dateNum === absence.endDate ? hhmmToMinutes(absence.endTime) : 24 * 60;
  if (endMin <= startMin) return null;
  return [startMin, endMin];
}

/**
 * Converts merged overlap intervals inside a lesson into Schulstunden, respecting
 * school breaks via `timegrid` when available so a 45-min absence inside a 4-period
 * break-spanning block (e.g. 08:00–11:15) counts as exactly 1.0 Std., not 0.9 Std.
 */
function intervalsToLessonUnits(
  intervals: Interval[],
  lStart: number,
  lEnd: number,
  lessonUnits: number,
  timegrid: WebUntisTimeUnit[]
): number {
  if (intervals.length === 0) return 0;

  if (timegrid.length > 0) {
    const matchingUnits = timegrid.filter((u) => {
      const uS = hhmmToMinutes(u.startTime);
      const uE = hhmmToMinutes(u.endTime);
      const uD = Math.max(1, uE - uS);
      const ov = Math.max(0, Math.min(lEnd, uE) - Math.max(lStart, uS));
      return ov >= uD * 0.5 || ov >= 20;
    });
    if (matchingUnits.length > 0) {
      let sum = 0;
      for (const u of matchingUnits) {
        const uS = hhmmToMinutes(u.startTime);
        const uE = hhmmToMinutes(u.endTime);
        const uD = Math.max(1, uE - uS);
        const clipped: Interval[] = [];
        for (const [a, b] of intervals) {
          const s = Math.max(uS, a);
          const e = Math.min(uE, b);
          if (e > s) clipped.push([s, e]);
        }
        sum += mergeIntervalsLength(clipped) / uD;
      }
      return Math.min(lessonUnits, (sum / matchingUnits.length) * lessonUnits);
    }
  }

  const lDur = Math.max(1, lEnd - lStart);
  const overlapMin = mergeIntervalsLength(intervals);
  if (overlapMin >= lDur) return lessonUnits;

  // Break-aware fallback when clock duration exceeds instructional units * 45 min
  if (lDur > lessonUnits * 45) {
    return Math.min(lessonUnits, overlapMin / 45);
  }
  return (overlapMin / lDur) * lessonUnits;
}

function absenceOverlapWithLesson(
  absence: WebUntisAbsence,
  lesson: WebUntisLesson
): Interval | null {
  const win = absenceIntervalOnDate(absence, lesson.date);
  if (!win) return null;
  const start = Math.max(hhmmToMinutes(lesson.startTime), win[0]);
  const end = Math.min(hhmmToMinutes(lesson.endTime), win[1]);
  return end > start ? [start, end] : null;
}

/** Schulstunden of one lesson covered by the absences (excused or not), unrounded. */
export function absentUnitsForLesson(
  lesson: WebUntisLesson,
  absences: WebUntisAbsence[],
  timegrid: WebUntisTimeUnit[]
): number {
  const intervals: Interval[] = [];
  for (const absence of absences) {
    const overlap = absenceOverlapWithLesson(absence, lesson);
    if (overlap) intervals.push(overlap);
  }
  return intervalsToLessonUnits(
    intervals,
    hhmmToMinutes(lesson.startTime),
    hhmmToMinutes(lesson.endTime),
    lesson.units > 0 ? lesson.units : 1,
    timegrid
  );
}

/** Drops entries WebUntis delivered more than once; the first one stays. */
export function dedupeLessons(lessons: WebUntisLesson[]): WebUntisLesson[] {
  const seen = new Set<string>();
  return lessons.filter((lesson) => {
    const key = `${lesson.date}|${lesson.startTime}|${lesson.endTime}|${lesson.subjectShort}|${lesson.status}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function computeTimeframeStartDate(
  timeframe: AttendanceTimeframe,
  berlinNow: { date: number; isoDate: string },
  schoolYearStartIso?: string
): number {
  if (timeframe === 'schoolyear') {
    if (schoolYearStartIso && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(schoolYearStartIso)) {
      return isoDateToUntis(schoolYearStartIso);
    }
    return 0;
  }
  if (timeframe === 'month') {
    const prefix = Math.floor(berlinNow.date / 100);
    return prefix * 100 + 1;
  }
  const [y, m, d] = berlinNow.isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 29);
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return Number(`${yyyy}${mm}${dd}`);
}

export function computeAttendanceReport(
  lessons: WebUntisLesson[],
  absences: WebUntisAbsence[],
  options: {
    timeframe: AttendanceTimeframe;
    targetPercent: number;
    timegrid?: WebUntisTimeUnit[];
    schoolYearStart?: string;
    now?: Date;
  }
): AttendanceReport {
  const targetPercent = Math.min(100, Math.max(50, options.targetPercent));
  const timegrid = options.timegrid ?? [];
  const berlinNow = getBerlinNowParts(options.now);
  const startDateCutoff = computeTimeframeStartDate(
    options.timeframe,
    berlinNow,
    options.schoolYearStart
  );

  const pastLessons = dedupeLessons(
    lessons.filter(
      (lesson) =>
        lesson.date >= startDateCutoff &&
        (lesson.date < berlinNow.date ||
          (lesson.date === berlinNow.date && lesson.endTime <= berlinNow.time))
    )
  );

  let heldHours = 0;
  let cancelledHours = 0;
  let absentHours = 0;
  let excusedHours = 0;
  let openHours = 0;
  let unexcusedHours = 0;

  const subjectMap = new Map<string, SubjectAttendanceRow>();
  const ensureSubjectRow = (lesson: WebUntisLesson) => {
    const resolved = resolveWebUntisSubjectInfo(lesson.subjectShort, lesson.subjectLong);
    const key = resolved.shortName.toUpperCase();
    let row = subjectMap.get(key);
    if (!row) {
      row = {
        subjectKey: key,
        shortName: resolved.shortName,
        longName: resolved.fullName,
        officialWeeklyHours: resolved.officialWeeklyHours,
        heldHours: 0,
        presentHours: 0,
        absentHours: 0,
        excusedHours: 0,
        openHours: 0,
        unexcusedHours: 0,
        cancelledHours: 0,
        attendancePercent: null,
        occurrences: [],
      };
      subjectMap.set(key, row);
    }
    return row;
  };

  const absenceStats = new Map<
    number,
    { countedHours: number; cancelledOverlapHours: number; subjects: Set<string> }
  >();
  for (const abs of absences) {
    absenceStats.set(abs.id, {
      countedHours: 0,
      cancelledOverlapHours: 0,
      subjects: new Set<string>(),
    });
  }

  for (const lesson of pastLessons) {
    const row = ensureSubjectRow(lesson);

    const lStart = hhmmToMinutes(lesson.startTime);
    const lEnd = hhmmToMinutes(lesson.endTime);
    const effectiveUnits = lesson.units > 0 ? lesson.units : 1;

    if (lesson.status === 'cancelled') {
      cancelledHours += effectiveUnits;
      row.cancelledHours += effectiveUnits;

      for (const abs of absences) {
        const stat = absenceStats.get(abs.id);
        if (stat) {
          stat.cancelledOverlapHours += absentUnitsForLesson(lesson, [abs], timegrid);
        }
      }
      continue;
    }

    heldHours += effectiveUnits;
    row.heldHours += effectiveUnits;

    const allIntervals: Interval[] = [];
    const excusedIntervals: Interval[] = [];
    const unexcusedIntervals: Interval[] = [];

    for (const abs of absences) {
      const iv = absenceOverlapWithLesson(abs, lesson);
      if (iv) {
        allIntervals.push(iv);
        const cat = classifyAbsenceStatus(abs);
        if (cat === 'excused') {
          excusedIntervals.push(iv);
        } else if (cat === 'unexcused') {
          unexcusedIntervals.push(iv);
        }
        const stat = absenceStats.get(abs.id);
        if (stat) {
          stat.countedHours += intervalsToLessonUnits(
            [iv],
            lStart,
            lEnd,
            effectiveUnits,
            timegrid
          );
          stat.subjects.add(row.shortName);
        }
      }
    }

    let lAbsent = 0;
    if (allIntervals.length > 0) {
      lAbsent = absentUnitsForLesson(lesson, absences, timegrid);
      const lExcused = intervalsToLessonUnits(
        excusedIntervals,
        lStart,
        lEnd,
        effectiveUnits,
        timegrid
      );
      const lExcusedPlusUnexcused = intervalsToLessonUnits(
        [...excusedIntervals, ...unexcusedIntervals],
        lStart,
        lEnd,
        effectiveUnits,
        timegrid
      );
      const lUnexcused = Math.max(0, lExcusedPlusUnexcused - lExcused);
      const lOpen = Math.max(0, lAbsent - lExcusedPlusUnexcused);

      absentHours += lAbsent;
      excusedHours += lExcused;
      unexcusedHours += lUnexcused;
      openHours += lOpen;

      row.absentHours += lAbsent;
      row.excusedHours += lExcused;
      row.unexcusedHours += lUnexcused;
      row.openHours += lOpen;
    }

    row.occurrences.push({
      date: lesson.date,
      startTime: lesson.startTime,
      endTime: lesson.endTime,
      units: round1(effectiveUnits),
      absentUnits: round1(lAbsent),
    });
  }

  heldHours = round1(heldHours);
  cancelledHours = round1(cancelledHours);
  absentHours = round1(absentHours);
  excusedHours = round1(excusedHours);
  openHours = round1(openHours);
  unexcusedHours = round1(unexcusedHours);
  const presentHours = round1(Math.max(0, heldHours - absentHours));

  const attendancePercent =
    heldHours > 0 ? round1((presentHours / heldHours) * 100) : null;

  const bySubject: SubjectAttendanceRow[] = Array.from(subjectMap.values())
    .filter((r) => r.heldHours > 0 || r.cancelledHours > 0)
    .map((r) => {
      const sHeld = round1(r.heldHours);
      const sAbsent = round1(r.absentHours);
      const sExcused = round1(r.excusedHours);
      const sOpen = round1(r.openHours);
      const sUnexcused = round1(r.unexcusedHours);
      const sPresent = round1(Math.max(0, sHeld - sAbsent));
      return {
        ...r,
        heldHours: sHeld,
        presentHours: sPresent,
        absentHours: sAbsent,
        excusedHours: sExcused,
        openHours: sOpen,
        unexcusedHours: sUnexcused,
        cancelledHours: round1(r.cancelledHours),
        attendancePercent: sHeld > 0 ? round1((sPresent / sHeld) * 100) : null,
      };
    })
    .sort((a, b) => b.absentHours - a.absentHours || a.longName.localeCompare(b.longName, 'de'));

  const annotatedAbsences: AnnotatedAbsence[] = absences
    .filter((abs) => abs.endDate >= startDateCutoff && abs.startDate <= berlinNow.date)
    .map((abs) => {
      const stat = absenceStats.get(abs.id);
      return {
        absence: abs,
        statusCategory: classifyAbsenceStatus(abs),
        countedHours: round1(stat?.countedHours ?? 0),
        cancelledOverlapHours: round1(stat?.cancelledOverlapHours ?? 0),
        subjects: Array.from(stat?.subjects ?? []).sort((a, b) => a.localeCompare(b, 'de')),
      };
    })
    .sort(
      (a, b) =>
        b.absence.startDate - a.absence.startDate ||
        b.absence.startTime - a.absence.startTime
    );

  return {
    timeframe: options.timeframe,
    targetPercent,
    heldHours,
    presentHours,
    absentHours,
    excusedHours,
    openHours,
    unexcusedHours,
    cancelledHours,
    attendancePercent,
    bySubject,
    annotatedAbsences,
  };
}

const TIMEFRAME_TEXT: Record<AttendanceTimeframe, string> = {
  schoolyear: 'Stand heute',
  month: 'In diesem Monat',
  last30days: 'In den letzten 30 Tagen',
};

/**
 * Where the attendance up to today stands against the limit. Names no hours that may still be
 * missed: that depends on the rest of the school year, which only the planner looks at.
 */
export function describeLimitStatus(
  report: Pick<AttendanceReport, 'timeframe' | 'targetPercent' | 'heldHours' | 'presentHours'>
): { met: boolean; text: string } {
  const { timeframe, targetPercent, heldHours, presentHours } = report;
  // Compared in hours: the rounded percentage can reach the limit when the hours do not.
  const margin = presentHours * 100 - heldHours * targetPercent;
  const start = `${TIMEFRAME_TEXT[timeframe]} liegst du`;
  const limit = `der Grenze von ${targetPercent} %.`;
  if (Math.abs(margin) < 1e-6) {
    return { met: true, text: `${start} genau auf ${limit} Sie ist damit eingehalten.` };
  }
  return margin > 0
    ? { met: true, text: `${start} über ${limit}` }
    : { met: false, text: `${start} unter ${limit}` };
}

export interface UnmatchedWebUntisSubject {
  discovered: DiscoveredWebUntisSubject;
  matchedTemplate: SubjectTemplate | null;
}

export function findUnmatchedWebUntisSubjects(
  discovered: DiscoveredWebUntisSubject[],
  existingSubjects: Subject[]
): UnmatchedWebUntisSubject[] {
  const activeSubjects = existingSubjects.filter((s) => !s.archived);
  const activeTokens = new Set<string>();
  for (const s of activeSubjects) {
    const shortTok = normalizeMatchToken(s.shortName);
    const nameTok = normalizeMatchToken(s.name);
    if (shortTok) activeTokens.add(shortTok);
    if (nameTok) activeTokens.add(nameTok);
  }

  const unmatched: UnmatchedWebUntisSubject[] = [];
  for (const item of discovered) {
    const shortTok = normalizeMatchToken(item.shortName);
    const longTok = normalizeMatchToken(item.longName);
    if (!shortTok && !longTok) continue;

    if (
      (shortTok && activeTokens.has(shortTok)) ||
      (longTok && activeTokens.has(longTok))
    ) {
      continue;
    }

    unmatched.push({
      discovered: item,
      matchedTemplate: null,
    });
  }

  return unmatched.sort((a, b) => b.discovered.lessonCount - a.discovered.lessonCount);
}

/**
 * Returns the 5 Monday-Friday Untis dates (YYYYMMDD) for the week containing `anchorIsoDate`.
 */
export function getSchoolWeekDates(anchorIsoDate: string): number[] {
  const [y, m, d] = anchorIsoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay();
  const offsetToMonday = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + offsetToMonday);

  const dates: number[] = [];
  for (let i = 0; i < 5; i++) {
    const yyyy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    dates.push(Number(`${yyyy}${mm}${dd}`));
    dt.setUTCDate(dt.getUTCDate() + 1);
  }
  return dates;
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getLessonSubjectKey(lesson: WebUntisLesson): string {
  const shortTok = normalizeMatchToken(lesson.subjectShort || '');
  if (shortTok) return shortTok;
  return normalizeMatchToken(lesson.subjectLong || '');
}

function mergeDelimitedParts(
  first: string,
  second: string,
  separator: string,
  splitPattern: RegExp
): string {
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const raw of [first, second]) {
    if (!raw) continue;
    for (const token of raw.split(splitPattern)) {
      const clean = token.trim();
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      parts.push(clean);
    }
  }
  return parts.join(separator);
}

function compareDayLessons(a: WebUntisLesson, b: WebUntisLesson): number {
  return (
    a.startTime - b.startTime ||
    a.endTime - b.endTime ||
    a.subjectShort.localeCompare(b.subjectShort) ||
    a.id - b.id
  );
}

export function mergeConsecutiveLessons(
  dayLessons: WebUntisLesson[]
): WebUntisLesson[] {
  if (dayLessons.length <= 1) {
    return dayLessons.map((lesson) => ({ ...lesson }));
  }

  const sorted = [...dayLessons].sort(compareDayLessons);
  const merged: WebUntisLesson[] = [];
  const activeChains = new Map<string, WebUntisLesson>();

  for (const lesson of sorted) {
    const subjectKey = getLessonSubjectKey(lesson);
    if (!subjectKey) {
      merged.push({ ...lesson });
      continue;
    }

    const chainKey = `${subjectKey}|${lesson.status}`;
    const prev = activeChains.get(chainKey);

    if (prev) {
      const chainEndMin = hhmmToMinutes(prev.endTime);
      const nextStartMin = hhmmToMinutes(lesson.startTime);
      const gapMin = nextStartMin - chainEndMin;

      if (gapMin >= 0 && gapMin <= 20) {
        const hasInterveningOtherSubject = sorted.some((other) => {
          if (other === lesson) return false;
          const otherSubjectKey = getLessonSubjectKey(other);
          if (otherSubjectKey === subjectKey && other.status === lesson.status) {
            return false;
          }
          const otherStartMin = hhmmToMinutes(other.startTime);
          return otherStartMin >= chainEndMin && otherStartMin < nextStartMin;
        });

        if (!hasInterveningOtherSubject) {
          prev.startTime = Math.min(prev.startTime, lesson.startTime);
          prev.endTime = Math.max(prev.endTime, lesson.endTime);
          prev.units += lesson.units;
          if (!prev.subjectShort && lesson.subjectShort) {
            prev.subjectShort = lesson.subjectShort;
          }
          if (lesson.subjectLong.trim().length > prev.subjectLong.trim().length) {
            prev.subjectLong = lesson.subjectLong;
          }
          prev.room = mergeDelimitedParts(prev.room, lesson.room, ', ', /,/);
          prev.teacher = mergeDelimitedParts(prev.teacher, lesson.teacher, ', ', /,/);
          prev.info = mergeDelimitedParts(prev.info, lesson.info, ' · ', /\s*·\s*/);
          continue;
        }
      }
    }

    const nextEntry: WebUntisLesson = { ...lesson };
    merged.push(nextEntry);
    if (!prev || nextEntry.endTime >= prev.endTime) {
      activeChains.set(chainKey, nextEntry);
    }
  }

  return merged.sort(compareDayLessons);
}
