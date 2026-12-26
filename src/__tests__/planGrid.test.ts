import { describe, expect, it } from 'vitest';
import { mergeConsecutiveLessons } from '../domain/attendance';
import type { CalendarEvent } from '../domain/calendarTypes';
import {
  buildUsualPlan,
  examMark,
  isRunningAt,
  layoutDayEntries,
  lessonChange,
} from '../domain/planGrid';
import type { WebUntisLesson } from '../domain/webuntisTypes';

const lesson = (more: Partial<WebUntisLesson> = {}): WebUntisLesson => ({
  id: 1,
  date: 20270113,
  startTime: 800,
  endTime: 930,
  units: 2,
  status: 'regular',
  subjectShort: 'EN',
  subjectLong: 'Englisch',
  room: 'B1',
  teacher: 'Win',
  info: '',
  ...more,
});

describe('lessonChange', () => {
  const usual = buildUsualPlan([lesson(), lesson({ room: 'B2' })]);
  const irregular = (more: Partial<WebUntisLesson>) =>
    lessonChange(lesson({ status: 'irregular', ...more }), usual);

  it('leaves regular lessons alone and knows cancelled ones', () => {
    expect(lessonChange(lesson({ info: 'Buch mitbringen' }), usual)).toBeNull();
    expect(lessonChange(lesson({ status: 'cancelled' }), usual)?.kind).toBe('cancelled');
  });

  it('sees a substitution by the teacher or the text', () => {
    expect(irregular({ teacher: 'Hub', room: 'C1' })?.kind).toBe('substitution');
    expect(irregular({ info: 'Vertretung' })?.kind).toBe('substitution');
  });

  it('names only teachers who are new to the subject', () => {
    const by = (more: Partial<WebUntisLesson>) => {
      const change = irregular(more);
      return change?.kind === 'substitution' ? change.by : change?.kind;
    };
    expect(by({ teacher: 'Hub' })).toEqual(['Hub']);
    expect(by({ teacher: 'Hub, Kra' })).toEqual(['Hub', 'Kra']);
    expect(by({ info: 'Vertretung' })).toEqual([]);
    expect(by({ info: 'Vertretung', teacher: 'Win, Hub' })).toEqual(['Hub']);
    // Nothing to compare with.
    expect(by({ info: 'Vertretung', subjectShort: 'PH', teacher: 'Hub' })).toEqual([]);
  });

  it('takes a substitute room for a new room, not for a substitute teacher', () => {
    expect(irregular({ info: 'Raumvertretung', room: 'C9' })).toMatchObject({ kind: 'room', note: 'Raum C9' });
    expect(irregular({ info: 'Raum-Vertretung', room: 'B2' })?.kind).toBe('changed');
    expect(irregular({ info: 'Raumvertretung, Vertretung', room: 'C9' })?.kind).toBe('substitution');
  });

  it('names a new room, but not one the subject also uses otherwise', () => {
    expect(irregular({ room: 'C012' })).toMatchObject({ kind: 'room', note: 'Raum C012', short: 'C012' });
    expect(irregular({ room: 'B2' })?.kind).toBe('changed');
  });

  it('does not guess without regular lessons to compare with', () => {
    expect(irregular({ subjectShort: 'PH', teacher: 'Hub', room: 'C1' })?.kind).toBe('changed');
  });
});

describe('isRunningAt', () => {
  it('knows the break inside a merged block', () => {
    const single = [
      lesson({ startTime: 845, endTime: 930 }),
      lesson({ startTime: 945, endTime: 1030 }),
      lesson({ startTime: 930, endTime: 945, status: 'cancelled' }),
    ];
    const [block] = mergeConsecutiveLessons(single.slice(0, 2));
    expect([block.startTime, block.endTime]).toEqual([845, 1030]);
    expect([844, 845, 929, 930, 944, 945, 1030].map((t) => isRunningAt(block, single, t))).toEqual([
      false, true, true, false, false, true, false,
    ]);
    expect(isRunningAt({ ...block, date: 20270114 }, single, 850)).toBe(false);
  });
});

describe('layoutDayEntries', () => {
  it('puts overlapping entries into columns and marks equal times', () => {
    const event = { id: 'x', allDay: false, startTime: 900, endTime: 1000 } as CalendarEvent;
    const mixed = layoutDayEntries([lesson(), lesson({ startTime: 1015, endTime: 1100 })], [event]);
    expect(mixed.map((p) => [p.col, p.colCount, p.sameTimes])).toEqual([
      [0, 2, false],
      [1, 2, false],
      [0, 1, true],
    ]);
    const parallel = layoutDayEntries([lesson(), lesson({ subjectShort: 'PH' })], []);
    expect(parallel.every((p) => p.sameTimes && p.colCount === 2)).toBe(true);
  });
});

describe('examMark', () => {
  it.each([
    ['Schulaufgabe Physik', 'SA'],
    ['Ex Englisch', 'Ex'],
    ['Mündliche Prüfung', 'Prüf.'],
    ['Experiment', 'Prüf.'],
  ])('%s: %s', (title, mark) => {
    expect(examMark(title)).toBe(mark);
  });
});
