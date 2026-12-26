import { schoolShort } from './subjectShort';
import { hhmmToMinutes } from './attendance';
import type { CalendarEvent } from './calendarTypes';
import type { WebUntisLesson } from './webuntisTypes';

export type TimedGridEntry =
  | { kind: 'lesson'; key: string; startMin: number; endMin: number; lesson: WebUntisLesson }
  | { kind: 'event'; key: string; startMin: number; endMin: number; event: CalendarEvent };

export interface PositionedGridEntry {
  entry: TimedGridEntry;
  col: number;
  colCount: number;
  /** All entries of the group share the same times, so they may also stand below each other. */
  sameTimes: boolean;
}

/**
 * Lays out timed lessons and timed calendar events into equal-width side-by-side columns
 * whenever they overlap (e.g. a 50/50 split between a school lesson and a timed event).
 */
export function layoutDayEntries(
  lessons: WebUntisLesson[],
  timedEvents: CalendarEvent[]
): PositionedGridEntry[] {
  const entries: TimedGridEntry[] = [];

  lessons.forEach((lesson, idx) => {
    const startMin = hhmmToMinutes(lesson.startTime);
    entries.push({
      kind: 'lesson',
      key: `l_${idx}_${lesson.id}_${lesson.startTime}_${lesson.endTime}_${lesson.status}_${lesson.subjectShort}`,
      startMin,
      endMin: Math.max(hhmmToMinutes(lesson.endTime), startMin + 30),
      lesson,
    });
  });

  for (const event of timedEvents) {
    if (event.allDay || event.startTime === null || event.endTime === null) continue;
    const startMin = hhmmToMinutes(event.startTime);
    entries.push({
      kind: 'event',
      key: `e_${event.id}`,
      startMin,
      endMin: Math.max(hhmmToMinutes(event.endTime), startMin + 30),
      event,
    });
  }

  entries.sort(
    (a, b) =>
      a.startMin - b.startMin ||
      (a.kind === b.kind ? 0 : a.kind === 'lesson' ? -1 : 1) ||
      b.endMin - a.endMin
  );

  const result: PositionedGridEntry[] = [];
  let cluster: TimedGridEntry[] = [];
  let clusterEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const [first] = cluster;
    const sameTimes = cluster.every(
      (entry) => entry.startMin === first.startMin && entry.endMin === first.endMin
    );
    const colEnds: number[] = [];
    const assigned = cluster.map((entry) => {
      let col = colEnds.findIndex((end) => end <= entry.startMin);
      if (col === -1) col = colEnds.length;
      colEnds[col] = entry.endMin;
      return { entry, col };
    });
    for (const { entry, col } of assigned) {
      result.push({ entry, col, colCount: colEnds.length, sameTimes });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const entry of entries) {
    if (cluster.length > 0 && entry.startMin >= clusterEnd) flushCluster();
    cluster.push(entry);
    clusterEnd = Math.max(clusterEnd, entry.endMin);
  }
  flushCluster();
  return result;
}

export function lessonName(lesson: WebUntisLesson): string {
  return schoolShort(lesson.subjectLong) || schoolShort(lesson.subjectShort) || 'Unterricht';
}

function lessonKey(lesson: WebUntisLesson): string {
  return (lesson.subjectShort.trim() || lesson.subjectLong.trim()).toLowerCase();
}

function parts(list: string): string[] {
  return list
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

/** Teachers and rooms a subject has in its regular lessons. */
export type UsualPlan = Map<string, { teachers: Set<string>; rooms: Set<string> }>;

export function buildUsualPlan(lessons: WebUntisLesson[]): UsualPlan {
  const usual: UsualPlan = new Map();
  for (const lesson of lessons) {
    if (lesson.status !== 'regular') continue;
    const key = lessonKey(lesson);
    const entry = usual.get(key) ?? { teachers: new Set<string>(), rooms: new Set<string>() };
    parts(lesson.teacher).forEach((teacher) => entry.teachers.add(teacher));
    parts(lesson.room).forEach((room) => entry.rooms.add(room));
    usual.set(key, entry);
  }
  return usual;
}

/** Lessons that `mergeConsecutiveLessons` may join: same subject, same status. */
export function sameChain(a: WebUntisLesson, b: WebUntisLesson): boolean {
  return a.status === b.status && lessonKey(a) === lessonKey(b);
}

/** Whether one of the single lessons in a merged block is on, and not the break between them. */
export function isRunningAt(
  block: WebUntisLesson,
  singleLessons: WebUntisLesson[],
  time: number
): boolean {
  return singleLessons.some(
    (lesson) =>
      lesson.date === block.date &&
      lesson.status !== 'cancelled' &&
      sameChain(block, lesson) &&
      lesson.startTime >= block.startTime &&
      lesson.endTime <= block.endTime &&
      lesson.startTime <= time &&
      lesson.endTime > time
  );
}

export type LessonChange = {
  /** For the margin of the day list. */
  note: string;
  /** For the narrow cells of the week. */
  short: string;
} & (
  | { kind: 'cancelled' | 'room' | 'changed' }
  /** `by`: teachers the subject does not have otherwise. Empty if that is not known. */
  | { kind: 'substitution'; by: string[] }
);

/**
 * WebUntis only says that a lesson is irregular. What changed follows from its text or from the
 * comparison with the regular lessons of the subject; otherwise it stays "geändert".
 */
export function lessonChange(lesson: WebUntisLesson, usual: UsualPlan): LessonChange | null {
  if (lesson.status === 'cancelled') {
    return { kind: 'cancelled', note: 'fällt aus', short: 'fällt aus' };
  }
  if (lesson.status !== 'irregular') return null;
  const known = usual.get(lessonKey(lesson));
  const newParts = (list: string, before: Set<string> | undefined) =>
    before && before.size > 0 ? parts(list).filter((part) => !before.has(part)) : [];
  const allNew = (list: string, before: Set<string> | undefined) =>
    parts(list).length > 0 && newParts(list, before).length === parts(list).length;
  // "Raumvertretung" is only about the room.
  const saysSubstitution = /vertret/i.test(lesson.info.replace(/raum[\s-]*vertret/gi, ''));
  if (saysSubstitution || allNew(lesson.teacher, known?.teachers)) {
    return {
      kind: 'substitution',
      note: 'Vertre\u00adtung',
      short: 'Vertr.',
      by: newParts(lesson.teacher, known?.teachers),
    };
  }
  if (allNew(lesson.room, known?.rooms)) {
    return {
      kind: 'room',
      note: `Raum ${lesson.room}`,
      short: lesson.room.length <= 6 ? lesson.room : 'Raum',
    };
  }
  return { kind: 'changed', note: 'geän\u00addert', short: 'geänd.' };
}

/** How a teacher would write the kind of exam into the cell. */
export function examMark(title: string): string {
  if (/schulaufgabe|\bSA\b/i.test(title)) return 'SA';
  if (/stegreif|\bEx\b/i.test(title)) return 'Ex';
  return 'Prüf.';
}
