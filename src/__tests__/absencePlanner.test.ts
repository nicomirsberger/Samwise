import { describe, expect, it } from 'vitest';
import {
  computeAbsenceForecast,
  suggestLastSchoolDay,
  type AbsencePlan,
  type PlannedAbsence,
} from '../domain/absencePlanner';
import { computeAttendanceReport, isoDateToUntis } from '../domain/attendance';
import type { CalendarEvent, CalendarEventCategory } from '../domain/calendarTypes';
import { eachIsoDate } from '../domain/dates';
import type { WebUntisAbsence, WebUntisLesson, WebUntisSnapshot } from '../domain/webuntisTypes';

/** 13.01.2027, 12:00 in Berlin: that day's lesson (until 12:15) is still ahead. */
const NOW = new Date('2027-01-13T11:00:00Z');

function weekdays(start: string, end: string): string[] {
  return eachIsoDate(start, end).filter((iso) => {
    const day = new Date(`${iso}T00:00:00Z`).getUTCDay();
    return day !== 0 && day !== 6;
  });
}

function lesson(iso: string, overrides: Partial<WebUntisLesson> = {}): WebUntisLesson {
  const date = isoDateToUntis(iso);
  return {
    id: date,
    date,
    startTime: 800,
    endTime: 1215,
    units: 5,
    status: 'regular',
    subjectShort: 'MAT',
    subjectLong: 'Mathematik',
    room: 'A1',
    teacher: 'MUE',
    info: '',
    ...overrides,
  };
}

function absence(iso: string, overrides: Partial<WebUntisAbsence> = {}): WebUntisAbsence {
  const date = isoDateToUntis(iso);
  return {
    id: date,
    startDate: date,
    endDate: date,
    startTime: 0,
    endTime: 2359,
    isExcused: true,
    excuseStatus: 'entschuldigt',
    reason: 'Krank',
    text: '',
    ...overrides,
  };
}

const BASE_LESSONS = weekdays('2027-01-11', '2027-01-22').map((iso) => lesson(iso));

function snapshot(overrides: Partial<WebUntisSnapshot> = {}): WebUntisSnapshot {
  return {
    ownerId: 'u1',
    serverHost: 'schule.webuntis.com',
    schoolName: 'demo-schule',
    schoolYearName: '2026/2027',
    schoolYearStart: '2027-01-11',
    schoolYearEnd: '2027-01-22',
    attendanceTargetPercent: 70,
    timegrid: [],
    lessons: BASE_LESSONS,
    absences: [absence('2027-01-11'), absence('2027-01-18')],
    holidays: [],
    discoveredSubjects: [],
    absencesStatus: 'ok',
    absencesNote: null,
    syncedAt: '2027-01-13T10:00:00Z',
    updatedAt: '2027-01-13T10:00:00Z',
    ...overrides,
  };
}

function range(startDate: string, endDate: string): PlannedAbsence {
  return { id: `${startDate}_${endDate}`, startDate, endDate };
}

const day = (iso: string) => range(iso, iso);

function plan(overrides: Partial<AbsencePlan> = {}): AbsencePlan {
  return {
    ownerId: 'u1',
    planned: [],
    sickBufferHours: 0,
    lastSchoolDay: null,
    updatedAt: '2027-01-13T10:00:00Z',
    ...overrides,
  };
}

function forecast(
  planOverrides: Partial<AbsencePlan> = {},
  snapshotOverrides: Partial<WebUntisSnapshot> = {},
  events: CalendarEvent[] = [],
  now: Date = NOW
) {
  return computeAbsenceForecast(snapshot(snapshotOverrides), plan(planOverrides), events, now);
}

function reasonFor(iso: string, snapshotOverrides: Partial<WebUntisSnapshot> = {}) {
  return forecast({ planned: [day(iso)] }, snapshotOverrides).costs[0].zeroReason;
}

function event(id: string, date: string, category: CalendarEventCategory, title = id): CalendarEvent {
  return {
    id,
    ownerId: 'u1',
    seedKey: null,
    title,
    description: '',
    date,
    allDay: true,
    startTime: null,
    endTime: null,
    timeLabel: null,
    category,
    createdAt: '2027-01-01T00:00:00Z',
    updatedAt: '2027-01-01T00:00:00Z',
  };
}

describe('computeAbsenceForecast', () => {
  it('adds up missed, registered and planned hours against the attendance target', () => {
    const result = forecast({ planned: [day('2027-01-19')] });
    expect(result).toMatchObject({
      rangeStart: '2027-01-11',
      rangeEnd: '2027-01-22',
      totalHours: 50,
      allowedHours: 15,
      missedHours: 5,
      registeredHours: 5,
      plannedHours: 5,
      remainingHours: 0,
      freeHours: 0,
      level: 'ok',
      gaps: [],
    });
    expect(result.costs).toEqual([
      {
        id: '2027-01-19_2027-01-19',
        hours: 5,
        unconfirmedHours: 0,
        subjects: [{ shortName: 'MAT', hours: 5 }],
        zeroReason: null,
        conflicts: [],
      },
    ]);
  });

  it('warns when the sick buffer is no longer covered', () => {
    const result = forecast({ planned: [day('2027-01-19')], sickBufferHours: 3 });
    expect(result).toMatchObject({ remainingHours: 0, freeHours: -3, level: 'buffer' });
  });

  it('reports over once more hours are used than allowed', () => {
    const result = forecast({ planned: [range('2027-01-19', '2027-01-20')] });
    expect(result).toMatchObject({ remainingHours: -5, level: 'over' });
  });

  it('counts each hour of overlapping plans only once', () => {
    const result = forecast({
      planned: [range('2027-01-19', '2027-01-20'), range('2027-01-20', '2027-01-21')],
    });
    expect(result.plannedHours).toBe(15);
    expect(result.costs.map((c) => c.hours)).toEqual([10, 5]);
  });

  it('explains a plan that costs nothing', () => {
    expect(reasonFor('2027-01-12')).toBe('past');
    expect(reasonFor('2027-01-18')).toBe('registered');
    expect(reasonFor('2027-01-16')).toBe('weekend');
    const repeated = forecast({ planned: [day('2027-01-19'), day('2027-01-19')] });
    expect(repeated.costs[1]).toMatchObject({ hours: 0, subjects: [], zeroReason: 'overlap' });
  });

  it('picks the first reason in order for a plan of several free days', () => {
    // Fri 22.01. cancelled, Sat and Sun: weekend comes before cancelled
    const result = forecast(
      { planned: [range('2027-01-22', '2027-01-24')] },
      { lessons: [lesson('2027-01-22', { status: 'cancelled' })] }
    );
    expect(result.costs[0]).toMatchObject({ hours: 0, zeroReason: 'weekend' });
  });

  it('leaves cancelled lessons out of every sum', () => {
    const lessons = BASE_LESSONS.map((l) =>
      l.date === 20270122 ? { ...l, status: 'cancelled' as const } : l
    );
    const result = forecast({}, { lessons });
    expect(result).toMatchObject({ totalHours: 45, allowedHours: 13 });
    expect(reasonFor('2027-01-22', { lessons })).toBe('cancelled');
  });

  it('knows holidays and does not report them as a gap', () => {
    const overrides: Partial<WebUntisSnapshot> = {
      lessons: BASE_LESSONS.filter((l) => l.date < 20270121),
      holidays: [
        { id: 1, name: 'Frei', longName: 'Frei', startDate: 20270121, endDate: 20270122 },
      ],
    };
    expect(reasonFor('2027-01-21', overrides)).toBe('holiday');
    expect(forecast({}, overrides).gaps).toEqual([]);
  });

  it('reports a week without any entry or holiday as a gap', () => {
    const lessons = BASE_LESSONS.filter((l) => l.date < 20270118);
    expect(forecast({}, { lessons }).gaps).toEqual([
      { startDate: '2027-01-18', endDate: '2027-01-22' },
    ]);
    expect(reasonFor('2027-01-19', { lessons })).toBe('no-data');
  });

  it('reports a week with a single holiday and no entry as a gap', () => {
    const result = forecast(
      {},
      {
        lessons: BASE_LESSONS.filter((l) => l.date < 20270118),
        holidays: [{ id: 1, name: 'Frei', longName: 'Frei', startDate: 20270120, endDate: 20270120 }],
      }
    );
    expect(result.gaps).toEqual([{ startDate: '2027-01-18', endDate: '2027-01-22' }]);
  });

  it('joins neighbouring gap weeks and limits them to the range', () => {
    const result = forecast(
      { lastSchoolDay: '2027-02-03' },
      { schoolYearStart: '2027-01-13', lessons: [], absences: [] }
    );
    expect(result.gaps).toEqual([{ startDate: '2027-01-13', endDate: '2027-02-03' }]);
  });

  it('counts only the part of a lesson that is not registered yet', () => {
    const result = forecast(
      { planned: [day('2027-01-19')] },
      {
        absences: [
          absence('2027-01-11'),
          absence('2027-01-18'),
          absence('2027-01-19', { startTime: 800, endTime: 845 }),
        ],
      }
    );
    expect(result).toMatchObject({ registeredHours: 6, plannedHours: 4 });
  });

  it('splits an absence running across now into missed and registered lessons', () => {
    const result = forecast(
      {},
      { absences: [absence('2027-01-12', { id: 7, endDate: 20270114 })] }
    );
    expect(result).toMatchObject({ missedHours: 5, registeredHours: 10 });
  });

  it('treats a lesson as past as soon as its end time is reached', () => {
    const result = forecast(
      { planned: [day('2027-01-13')] },
      {},
      [],
      new Date('2027-01-13T11:15:00Z')
    );
    expect(result.costs[0]).toMatchObject({ hours: 0, zeroReason: 'past' });
  });

  it('charges nothing after the last school day', () => {
    const result = forecast({
      planned: [day('2027-01-19'), range('2027-01-20', '2027-01-22')],
      lastSchoolDay: '2027-01-19',
    });
    expect(result).toMatchObject({ rangeEnd: '2027-01-19', totalHours: 35, allowedHours: 10 });
    expect(result.costs[1]).toMatchObject({ hours: 0, zeroReason: 'no-data' });
  });

  it('charges nothing before the school year', () => {
    const result = forecast(
      { planned: [day('2027-01-19')] },
      { schoolYearStart: '2027-01-20' }
    );
    expect(result.costs[0]).toMatchObject({ hours: 0, zeroReason: 'no-data' });
  });

  it('lists calendar events of the planned days, exams first', () => {
    const events = [
      event('fest', '2027-01-19', 'event'),
      event('klausur', '2027-01-19', 'exam'),
      event('woanders', '2027-01-21', 'exam'),
    ];
    const result = forecast({ planned: [day('2027-01-19')] }, {}, events);
    expect(result.costs[0].conflicts.map((e) => e.id)).toEqual(['klausur', 'fest']);
  });

  it('keeps every day across the change to summer time', () => {
    const result = forecast(
      { planned: [range('2027-03-26', '2027-03-29')] },
      {
        schoolYearStart: '2027-03-22',
        schoolYearEnd: '2027-04-02',
        lessons: weekdays('2027-03-22', '2027-04-02').map((iso) => lesson(iso)),
        absences: [],
      }
    );
    expect(result.plannedHours).toBe(10);
  });

  it('shows the same missed hours as the attendance report', () => {
    const timegrid = [
      { name: '1', startTime: 800, endTime: 845 },
      { name: '2', startTime: 845, endTime: 930 },
      { name: '3', startTime: 945, endTime: 1030 },
    ];
    const short = { endTime: 1030, units: 3 };
    const lessons = [
      lesson('2027-01-11', short),
      lesson('2027-01-11', short), // delivered twice
      lesson('2027-01-11', { startTime: 1100, endTime: 1230, units: 2, status: 'cancelled' }),
      lesson('2027-01-12', short),
      lesson('2027-01-13', short),
    ];
    const absences = [
      absence('2027-01-11', { id: 1, startTime: 800, endTime: 820 }),
      absence('2027-01-11', { id: 2, startTime: 810, endTime: 900 }),
      absence('2027-01-12', {
        id: 3,
        isExcused: false,
        excuseStatus: 'unentschuldigt',
        reason: '',
      }),
    ];
    const now = new Date('2027-01-14T11:00:00Z');
    const report = computeAttendanceReport(lessons, absences, {
      timeframe: 'schoolyear',
      targetPercent: 70,
      timegrid,
      schoolYearStart: '2027-01-11',
      now,
    });
    const result = forecast({}, { timegrid, lessons, absences }, [], now);
    expect(report.absentHours).toBeGreaterThan(3);
    expect(result.missedHours).toBe(report.absentHours);
    expect(result.totalHours).toBe(report.heldHours);
  });

  it('does not change its inputs', () => {
    const input = snapshot({ lessons: [...BASE_LESSONS].reverse() });
    const stored = plan({ planned: [range('2027-01-19', '2027-01-20')] });
    const events = [event('b', '2027-01-20', 'event'), event('a', '2027-01-19', 'exam')];
    const before = structuredClone({ input, stored, events });
    computeAbsenceForecast(input, stored, events, NOW);
    expect({ input, stored, events }).toEqual(before);
  });
});

describe('unconfirmed hours of planned days that have passed', () => {
  const trip = { planned: [range('2027-01-19', '2027-01-20')] };
  const thursday = new Date('2027-01-21T11:00:00Z');
  const later = (
    planOverrides: Partial<AbsencePlan>,
    snapshotOverrides: Partial<WebUntisSnapshot> = {},
    now: Date = thursday
  ) => forecast(planOverrides, { absences: [], ...snapshotOverrides }, [], now);

  it('shows them without taking them from the budget', () => {
    expect(forecast(trip, { absences: [] })).toMatchObject({
      plannedHours: 10,
      remainingHours: 5,
      unconfirmedHours: 0,
    });
    const result = later({ ...trip, sickBufferHours: 3 });
    expect(result).toMatchObject({
      missedHours: 0,
      plannedHours: 0,
      unconfirmedHours: 10,
      remainingHours: 15,
      freeHours: 12,
      level: 'ok',
    });
    expect(result.costs[0]).toMatchObject({ hours: 0, unconfirmedHours: 10, zeroReason: 'past' });
  });

  it('drops a day once WebUntis has the absence', () => {
    const result = later(trip, { absences: [absence('2027-01-19')] });
    expect(result).toMatchObject({ missedHours: 5, unconfirmedHours: 5 });
    expect(result.costs[0].unconfirmedHours).toBe(5);
  });

  it('keeps the part of a day that is not registered', () => {
    const result = later(trip, {
      absences: [absence('2027-01-19', { startTime: 800, endTime: 845 })],
    });
    expect(result).toMatchObject({ missedHours: 1, unconfirmedHours: 9 });
  });

  it('credits a lesson to the first plan that covers it', () => {
    const result = later(
      { planned: [range('2027-01-19', '2027-01-20'), range('2027-01-20', '2027-01-21')] },
      {},
      new Date('2027-01-22T11:00:00Z')
    );
    expect(result.unconfirmedHours).toBe(15);
    expect(result.costs.map((c) => c.unconfirmedHours)).toEqual([10, 5]);
  });

  it('ignores cancelled lessons', () => {
    const lessons = BASE_LESSONS.map((l) =>
      l.date === 20270119 ? { ...l, status: 'cancelled' as const } : l
    );
    expect(later(trip, { lessons }).unconfirmedHours).toBe(5);
  });

  it('splits today into the lesson that is over and the one still to come', () => {
    const lessons = [
      lesson('2027-01-13', { endTime: 930, units: 2 }),
      lesson('2027-01-13', { startTime: 1300, endTime: 1430, units: 2 }),
    ];
    const result = later({ planned: [day('2027-01-13')] }, { lessons }, NOW);
    expect(result).toMatchObject({ plannedHours: 2, unconfirmedHours: 2 });
    expect(result.costs[0]).toMatchObject({ hours: 2, unconfirmedHours: 2, zeroReason: null });
  });
});

describe('timetable gaps at the edges', () => {
  const gapsFor = (
    schoolYearStart: string,
    lessonDays: string[],
    planOverrides: Partial<AbsencePlan> = {},
    schoolYearEnd = '2027-02-05'
  ) =>
    forecast(planOverrides, {
      schoolYearStart,
      schoolYearEnd,
      lessons: lessonDays.map((iso) => lesson(iso)),
      absences: [],
    }).gaps;

  it('looks at the whole calendar week for entries', () => {
    const lessonDays = [...weekdays('2027-01-11', '2027-01-15'), '2027-01-21'];
    expect(gapsFor('2027-01-11', lessonDays, { lastSchoolDay: '2027-01-20' })).toEqual([]);
  });

  it('accepts an empty start of up to 14 days before the first lesson', () => {
    // Saturday 09.01. up to Friday 22.01. is 14 days
    expect(gapsFor('2027-01-09', weekdays('2027-01-25', '2027-02-05'))).toEqual([]);
  });

  it('reports a start that is empty for 15 days or more in full', () => {
    expect(gapsFor('2027-01-08', weekdays('2027-01-25', '2027-02-05'))).toEqual([
      { startDate: '2027-01-08', endDate: '2027-01-22' },
    ]);
    expect(gapsFor('2027-01-11', weekdays('2027-02-01', '2027-02-05'))).toEqual([
      { startDate: '2027-01-11', endDate: '2027-01-29' },
    ]);
  });

  it('still reports a short gap after the first lesson', () => {
    const lessonDays = ['2027-01-11', ...weekdays('2027-01-25', '2027-02-05')];
    expect(gapsFor('2027-01-11', lessonDays)).toEqual([
      { startDate: '2027-01-18', endDate: '2027-01-22' },
    ]);
  });

  it('reports the whole range when there are no lessons at all', () => {
    expect(gapsFor('2027-01-11', [], {}, '2027-01-22')).toEqual([
      { startDate: '2027-01-11', endDate: '2027-01-22' },
    ]);
  });
});

describe('suggestLastSchoolDay', () => {
  it('takes the latest event titled as last school day', () => {
    expect(
      suggestLastSchoolDay([
        event('1', '2027-07-30', 'event', 'Letzter Schultag'),
        event('2', '2027-07-02', 'event', 'Letzter Schultag der Abschlussklassen'),
        event('3', '2027-09-21', 'event', 'Erster Schultag'),
      ])
    ).toBe('2027-07-30');
    expect(suggestLastSchoolDay([event('3', '2027-09-21', 'event', 'Erster Schultag')])).toBeNull();
  });
});
