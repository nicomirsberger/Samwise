import { describe, expect, it } from 'vitest';
import {
  classifyAbsenceStatus,
  computeAttendanceReport,
  computeLessonUnits,
  findUnmatchedWebUntisSubjects,
  isValidWebUntisSecret,
  isValidWebUntisServer,
  mergeConsecutiveLessons,
  parseUntisQrUri,
  resolveWebUntisSubjectInfo,
} from '../domain/attendance';
import type {
  DiscoveredWebUntisSubject,
  WebUntisAbsence,
  WebUntisLesson,
  WebUntisTimeUnit,
} from '../domain/webuntisTypes';
import type { Subject as SchoolSubject } from '../domain/types';

const SAMPLE_GRID: WebUntisTimeUnit[] = [
  { name: '1', startTime: 800, endTime: 845 },
  { name: '2', startTime: 845, endTime: 930 },
  { name: '3', startTime: 945, endTime: 1030 },
  { name: '4', startTime: 1030, endTime: 1115 },
];

function makeLesson(overrides: Partial<WebUntisLesson>): WebUntisLesson {
  return {
    id: 1,
    date: 20261109,
    startTime: 800,
    endTime: 930,
    units: 2,
    status: 'regular',
    subjectShort: 'GES',
    subjectLong: 'Geschichte',
    room: 'E104',
    teacher: 'MUE',
    info: '',
    ...overrides,
  };
}

function makeSchoolSubject(overrides: Partial<SchoolSubject>): SchoolSubject {
  return {
    id: overrides.id ?? 'sub-1',
    ownerId: 'u1',
    templateKey: null,
    schoolYear: 2,
    name: 'Geschichte',
    shortName: 'GES',
    category: 'pflicht',
    weeklyHours: 4,
    closesInYear1: false,
    isPromotionSubject: true,
    isExamEligible: true,
    isExamSubject: false,
    weightSA: 2,
    weightEx: 1,
    sortOrder: 1,
    archived: false,
    examWrittenGrade: null,
    examOralGrade: null,
    computedSaAvg: null,
    computedExAvg: null,
    computedExactAvg: null,
    computedFinalGrade: null,
    computedExamFinalGrade: null,
    gradeCount: 0,
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
    ...overrides,
  };
}

describe('parseUntisQrUri & server validation', () => {
  it('parses untis://setschool QR URIs cleanly', () => {
    const parsed = parseUntisQrUri(
      'untis://setschool?url=https://schule.webuntis.com/&school=demo-schule&user=max.muster&key=ab23-cd45 ef67&schoolNumber=123456'
    );
    expect(parsed).toEqual({
      server: 'schule.webuntis.com',
      school: 'demo-schule',
      username: 'max.muster',
      secret: 'AB23CD45EF67',
    });
  });

  it('accepts only base32 keys with at least 8 characters', () => {
    expect(isValidWebUntisSecret('JBSWY3DPEHPK3PXP')).toBe(true);
    expect(isValidWebUntisSecret('ABCDEFG=')).toBe(true);
    expect(isValidWebUntisSecret('ABCDEFG')).toBe(false);
    expect(isValidWebUntisSecret('01890189')).toBe(false);
    expect(isValidWebUntisSecret('abcdefgh')).toBe(false);
    expect(
      parseUntisQrUri('untis://setschool?url=schule.webuntis.com&school=a&user=b&key=01890189')
    ).toBeNull();
  });

  it('rejects non-webuntis hosts to prevent SSRF', () => {
    expect(isValidWebUntisServer('schule.webuntis.com')).toBe(true);
    expect(isValidWebUntisServer('neilo.webuntis.com')).toBe(true);
    expect(isValidWebUntisServer('169.254.169.254')).toBe(false);
    expect(isValidWebUntisServer('evil.com')).toBe(false);
    expect(isValidWebUntisServer('webuntis.com.evil.com')).toBe(false);
    expect(
      parseUntisQrUri('untis://setschool?url=evil.com&school=a&user=b&key=CDEF')
    ).toBeNull();
  });
});

describe('computeLessonUnits', () => {
  it('maps single and double periods accurately via timegrid and 45-min fallback', () => {
    expect(computeLessonUnits(800, 845, SAMPLE_GRID)).toBe(1);
    expect(computeLessonUnits(800, 930, SAMPLE_GRID)).toBe(2);
    expect(computeLessonUnits(800, 1115, SAMPLE_GRID)).toBe(4);
    expect(computeLessonUnits(800, 930, [])).toBe(2);
    expect(computeLessonUnits(800, 845, [])).toBe(1);
  });
});

describe('classifyAbsenceStatus', () => {
  it('classifies absences according to explicit status, illness keywords, and excuse reasons', () => {
    // Explicit excused flag or status
    expect(
      classifyAbsenceStatus({ isExcused: true, excuseStatus: 'entschuldigt', reason: '', text: '' })
    ).toBe('excused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'entschuldigt', reason: '', text: '' })
    ).toBe('excused');

    // Illness keyword in reason or text counts as excused even when status is empty or "offen"
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: '', reason: 'Krank', text: '' })
    ).toBe('excused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'offen', reason: 'Krankheit', text: '' })
    ).toBe('excused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'offen', reason: '', text: 'krankgemeldet per Mail' })
    ).toBe('excused');

    // Substantive excuse reason counts as excused
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'offen', reason: 'Arzttermin', text: '' })
    ).toBe('excused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: '', reason: 'Führerscheinprüfung', text: '' })
    ).toBe('excused');

    // Explicit excused status with non-negating "nicht" stays excused
    expect(
      classifyAbsenceStatus({
        isExcused: false,
        excuseStatus: 'entschuldigt (Attest nicht nötig)',
        reason: '',
        text: '',
      })
    ).toBe('excused');

    // "offen" or empty status with no reason, whitespace/placeholder, or plain text note counts as unexcused
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'offen', reason: '', text: '' })
    ).toBe('unexcused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: '', reason: '', text: '' })
    ).toBe('unexcused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'offen', reason: '  Offen  ', text: '' })
    ).toBe('unexcused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'offen', reason: 'Fehlend', text: '' })
    ).toBe('unexcused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'offen', reason: 'ohne Grund', text: '' })
    ).toBe('unexcused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: '', reason: '-', text: '' })
    ).toBe('unexcused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'offen', reason: 'k.A.', text: '' })
    ).toBe('unexcused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'offen', reason: 'nicht angegeben', text: '' })
    ).toBe('unexcused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'offen', reason: '', text: 'Verschlafen' })
    ).toBe('unexcused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'offen', reason: '', text: 'nicht krankgemeldet' })
    ).toBe('unexcused');
    expect(
      classifyAbsenceStatus({
        isExcused: false,
        excuseStatus: 'offen',
        reason: 'unentschuldigt',
        text: 'nicht krankgemeldet',
      })
    ).toBe('unexcused');

    // Explicit unexcused/rejected status always wins even when reason or isExcused is set
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'unentschuldigt', reason: 'Krank', text: '' })
    ).toBe('unexcused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'unentschuldigt', reason: 'Arzttermin', text: '' })
    ).toBe('unexcused');
    expect(
      classifyAbsenceStatus({ isExcused: true, excuseStatus: 'unentschuldigt', reason: 'Krankheit', text: '' })
    ).toBe('unexcused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'nicht entschuldigt', reason: 'Arzt', text: '' })
    ).toBe('unexcused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'abgelehnt', reason: 'Krank', text: '' })
    ).toBe('unexcused');
    expect(
      classifyAbsenceStatus({ isExcused: false, excuseStatus: 'u', reason: 'Krank', text: '' })
    ).toBe('unexcused');
  });
});

describe('computeAttendanceReport', () => {
  const fixedNow = new Date('2026-11-20T12:00:00Z'); // 13:00 Europe/Berlin

  it('drops cancelled lessons completely even when covered by a full-day absence', () => {
    const lessons: WebUntisLesson[] = [
      makeLesson({ id: 1, date: 20261110, startTime: 800, endTime: 930, units: 2, subjectShort: 'GES' }),
      makeLesson({
        id: 2,
        date: 20261110,
        startTime: 945,
        endTime: 1115,
        units: 2,
        status: 'cancelled',
        subjectShort: 'NET',
        subjectLong: 'Netzwerktechnik',
      }),
      makeLesson({ id: 3, date: 20261111, startTime: 800, endTime: 930, units: 2, subjectShort: 'GES' }),
      makeLesson({ id: 4, date: 20261125, startTime: 800, endTime: 930, units: 2, subjectShort: 'GES' }),
    ];

    const absences: WebUntisAbsence[] = [
      {
        id: 100,
        startDate: 20261110,
        endDate: 20261110,
        startTime: 800,
        endTime: 1600,
        isExcused: true,
        excuseStatus: 'entschuldigt',
        reason: 'Krankheit',
        text: '',
      },
    ];

    const report = computeAttendanceReport(lessons, absences, {
      timeframe: 'schoolyear',
      targetPercent: 70,
      now: fixedNow,
    });

    expect(report.heldHours).toBe(4);
    expect(report.cancelledHours).toBe(2);
    expect(report.absentHours).toBe(2);
    expect(report.excusedHours).toBe(2);
    expect(report.openHours).toBe(0);
    expect(report.unexcusedHours).toBe(0);
    expect(report.presentHours).toBe(2);
    expect(report.attendancePercent).toBe(50);

    expect(report.annotatedAbsences[0].statusCategory).toBe('excused');
    expect(report.annotatedAbsences[0].countedHours).toBe(2);
    expect(report.annotatedAbsences[0].cancelledOverlapHours).toBe(2);
  });

  it('splits excused and unexcused hours without double-counting overlapping absences and respects school breaks', () => {
    const lessons: WebUntisLesson[] = [
      makeLesson({ id: 1, date: 20261112, startTime: 800, endTime: 930, units: 2, subjectShort: 'BWL', subjectLong: 'Betriebswirtschaftslehre' }),
      makeLesson({ id: 2, date: 20261113, startTime: 800, endTime: 1115, units: 4, subjectShort: 'BWL', subjectLong: 'Betriebswirtschaftslehre' }),
      makeLesson({ id: 3, date: 20261116, startTime: 800, endTime: 1115, units: 4, subjectShort: 'ENG', subjectLong: 'Englisch' }),
    ];

    const absences: WebUntisAbsence[] = [
      {
        id: 201,
        startDate: 20261112,
        endDate: 20261112,
        startTime: 800,
        endTime: 845,
        isExcused: true,
        excuseStatus: 'entschuldigt',
        reason: 'Arzt',
        text: '',
      },
      {
        id: 202,
        startDate: 20261112,
        endDate: 20261112,
        startTime: 800,
        endTime: 930,
        isExcused: false,
        excuseStatus: 'offen',
        reason: 'Fehlend',
        text: '',
      },
      {
        id: 203,
        startDate: 20261116,
        endDate: 20261116,
        startTime: 800,
        endTime: 845,
        isExcused: false,
        excuseStatus: 'unentschuldigt',
        reason: 'Verschlafen',
        text: '',
      },
    ];

    const report = computeAttendanceReport(lessons, absences, {
      timeframe: 'schoolyear',
      targetPercent: 70,
      timegrid: SAMPLE_GRID,
      now: fixedNow,
    });

    // Total held: 10h; absent: 2h on Nov 12 (1h excused + 1h unexcused) + 1.0h on Nov 16 (break-aware!) = 3h
    expect(report.heldHours).toBe(10);
    expect(report.absentHours).toBe(3);
    expect(report.excusedHours).toBe(1);
    expect(report.openHours).toBe(0);
    expect(report.unexcusedHours).toBe(2);
    expect(report.presentHours).toBe(7);
    expect(report.attendancePercent).toBe(70);
  });

  it('filters timeframes correctly (month vs last30days vs schoolyear)', () => {
    const lessons: WebUntisLesson[] = [
      makeLesson({ id: 1, date: 20260920, startTime: 800, endTime: 930, units: 2 }),
      makeLesson({ id: 2, date: 20261028, startTime: 800, endTime: 930, units: 2 }),
      makeLesson({ id: 3, date: 20261110, startTime: 800, endTime: 930, units: 2 }),
    ];

    const sy = computeAttendanceReport(lessons, [], { timeframe: 'schoolyear', targetPercent: 70, now: fixedNow });
    const l30 = computeAttendanceReport(lessons, [], { timeframe: 'last30days', targetPercent: 70, now: fixedNow });
    const mo = computeAttendanceReport(lessons, [], { timeframe: 'month', targetPercent: 70, now: fixedNow });

    expect(sy.heldHours).toBe(6);
    expect(l30.heldHours).toBe(4);
    expect(mo.heldHours).toBe(2);
  });
});

describe('resolveWebUntisSubjectInfo & findUnmatchedWebUntisSubjects', () => {
  it('resolves generic WebUntis subject names cleanly without hardcoded school tables', () => {
    expect(resolveWebUntisSubjectInfo('GES', 'Geschichte')).toEqual({
      shortName: 'GES',
      fullName: 'Geschichte',
      officialWeeklyHours: null,
      category: null,
      template: null,
    });
    expect(resolveWebUntisSubjectInfo('MAT', '')).toEqual({
      shortName: 'MAT',
      fullName: 'MAT',
      officialWeeklyHours: null,
      category: null,
      template: null,
    });
  });

  it('filters out subjects that already exist (matching shortName or fullName) and ignores archived subjects', () => {
    const existing: SchoolSubject[] = [
      makeSchoolSubject({ id: 's1', shortName: 'ENG', name: 'Englisch' }),
      makeSchoolSubject({ id: 's2', shortName: 'GES', name: 'Geschichte' }),
      makeSchoolSubject({ id: 's3', shortName: 'NET', name: 'Netzwerktechnik', archived: true }),
    ];

    const discovered: DiscoveredWebUntisSubject[] = [
      { shortName: 'ENG', longName: 'Englisch', estimatedWeeklyHours: 2, lessonCount: 20 },
      { shortName: 'SW', longName: 'Geschichte', estimatedWeeklyHours: 4, lessonCount: 40 },
      { shortName: 'NET', longName: 'Netzwerktechnik', estimatedWeeklyHours: 3, lessonCount: 30 },
      { shortName: 'GEO', longName: 'Geografie', estimatedWeeklyHours: 2, lessonCount: 15 },
    ];

    const unmatched = findUnmatchedWebUntisSubjects(discovered, existing);
    expect(unmatched.map((u) => u.discovered.shortName)).toEqual(['NET', 'GEO']);
    expect(unmatched.every((u) => u.matchedTemplate === null)).toBe(true);
  });

  it('enforces schoolYearStart cutoff and records held lesson occurrences per subject', () => {
    const lessons: WebUntisLesson[] = [
      {
        id: 1,
        date: 20260728,
        startTime: 800,
        endTime: 1030,
        units: 3,
        status: 'regular',
        subjectShort: 'OLD',
        subjectLong: 'Altes Schuljahr',
        room: 'R101',
        teacher: 'MUE',
        info: '',
      },
      {
        id: 2,
        date: 20260915,
        startTime: 800,
        endTime: 930,
        units: 2,
        status: 'regular',
        subjectShort: 'MAT',
        subjectLong: 'Mathematik',
        room: 'R102',
        teacher: 'SCH',
        info: '',
      },
    ];

    const report = computeAttendanceReport(lessons, [], {
      timeframe: 'schoolyear',
      targetPercent: 70,
      schoolYearStart: '2026-09-01',
      now: new Date('2026-12-25T10:00:00Z'),
    });

    expect(report.heldHours).toBe(2);
    expect(report.bySubject).toHaveLength(1);
    expect(report.bySubject[0].shortName).toBe('MAT');
    expect(report.bySubject[0].occurrences).toEqual([
      { date: 20260915, startTime: 800, endTime: 930, units: 2, absentUnits: 0 },
    ]);
  });
});

describe('computeAttendanceReport subject order', () => {
  it('lists the most missed subject first and breaks ties by name', () => {
    const subject = (date: number, shortName: string, longName: string) =>
      makeLesson({ id: date, date, subjectShort: shortName, subjectLong: longName });
    const lessons = [
      subject(20261109, 'ZZT', 'Zeichnen'),
      subject(20261110, 'MAT', 'Mathematik'),
      subject(20261111, 'BIO', 'Biologie'),
      subject(20261112, 'ART', 'Astronomie'),
      // Mehr Zeichnen-Stunden: höhere Quote trotz der meisten Fehlstunden.
      subject(20261116, 'ZZT', 'Zeichnen'),
      subject(20261117, 'ZZT', 'Zeichnen'),
      subject(20261118, 'ZZT', 'Zeichnen'),
      subject(20261119, 'ZZT', 'Zeichnen'),
    ];
    const absence = (id: number, date: number, endTime: number): WebUntisAbsence => ({
      id,
      startDate: date,
      endDate: date,
      startTime: 800,
      endTime,
      isExcused: true,
      excuseStatus: 'entschuldigt',
      reason: '',
      text: '',
    });

    const report = computeAttendanceReport(
      lessons,
      // Zeichnen fehlt zwei Stunden, Mathematik und Biologie je eine, Astronomie keine.
      [absence(1, 20261109, 930), absence(2, 20261110, 845), absence(3, 20261111, 845)],
      { timeframe: 'schoolyear', targetPercent: 70, timegrid: SAMPLE_GRID, now: new Date('2026-12-25T10:00:00Z') }
    );

    expect(report.bySubject.map((row) => [row.longName, row.absentHours])).toEqual([
      ['Zeichnen', 2],
      ['Biologie', 1],
      ['Mathematik', 1],
      ['Astronomie', 0],
    ]);
  });
});

describe('mergeConsecutiveLessons', () => {
  it('merges touching 45-min blocks of the same subject and status with deduplicated metadata', () => {
    const input: WebUntisLesson[] = [
      makeLesson({
        id: 2,
        startTime: 845,
        endTime: 930,
        units: 1,
        subjectShort: 'GES',
        subjectLong: 'Geschichte',
        room: 'E104, E105',
        teacher: 'MUE, SCH',
        info: 'Raumwechsel · Laptop mitbringen',
      }),
      makeLesson({
        id: 1,
        startTime: 800,
        endTime: 845,
        units: 1,
        subjectShort: 'GES',
        subjectLong: 'Geschichte',
        room: 'E104',
        teacher: 'MUE',
        info: 'Raumwechsel',
      }),
    ];
    const snapshot = input.map((l) => ({ ...l }));

    const merged = mergeConsecutiveLessons(input);

    // Input array and items must not be mutated
    expect(input).toEqual(snapshot);

    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      id: 1,
      startTime: 800,
      endTime: 930,
      units: 2,
      status: 'regular',
      subjectShort: 'GES',
      room: 'E104, E105',
      teacher: 'MUE, SCH',
      info: 'Raumwechsel · Laptop mitbringen',
    });
  });

  it('merges consecutive blocks across a short 15-min break', () => {
    const input: WebUntisLesson[] = [
      makeLesson({
        id: 10,
        startTime: 845,
        endTime: 930,
        units: 1,
        subjectShort: 'MAT',
        subjectLong: 'Mathematik',
        room: 'A201',
        teacher: 'WE',
      }),
      makeLesson({
        id: 11,
        startTime: 945,
        endTime: 1115,
        units: 2,
        subjectShort: 'MAT',
        subjectLong: 'Mathematik',
        room: 'A201',
        teacher: 'WE',
      }),
    ];

    const merged = mergeConsecutiveLessons(input);

    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      startTime: 845,
      endTime: 1115,
      units: 3,
      subjectShort: 'MAT',
      room: 'A201',
      teacher: 'WE',
    });
  });

  it('does not merge across a long lunch break (> 20 min)', () => {
    const input: WebUntisLesson[] = [
      makeLesson({
        id: 20,
        startTime: 945,
        endTime: 1115,
        units: 2,
        subjectShort: 'GES',
      }),
      makeLesson({
        id: 21,
        startTime: 1300,
        endTime: 1430,
        units: 2,
        subjectShort: 'GES',
      }),
    ];

    const merged = mergeConsecutiveLessons(input);

    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({ startTime: 945, endTime: 1115, units: 2 });
    expect(merged[1]).toMatchObject({ startTime: 1300, endTime: 1430, units: 2 });
  });

  it('does not merge lessons with different statuses (e.g. regular + cancelled)', () => {
    const input: WebUntisLesson[] = [
      makeLesson({
        id: 30,
        startTime: 800,
        endTime: 845,
        units: 1,
        status: 'regular',
        subjectShort: 'NET',
        subjectLong: 'Netzwerktechnik',
      }),
      makeLesson({
        id: 31,
        startTime: 845,
        endTime: 930,
        units: 1,
        status: 'cancelled',
        subjectShort: 'NET',
        subjectLong: 'Netzwerktechnik',
      }),
    ];

    const merged = mergeConsecutiveLessons(input);

    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({ startTime: 800, endTime: 845, status: 'regular', units: 1 });
    expect(merged[1]).toMatchObject({ startTime: 845, endTime: 930, status: 'cancelled', units: 1 });
  });

  it('does not merge different subjects or across an intervening lesson in the gap', () => {
    const input: WebUntisLesson[] = [
      makeLesson({
        id: 40,
        startTime: 800,
        endTime: 845,
        units: 1,
        subjectShort: 'E',
        subjectLong: 'Englisch',
      }),
      makeLesson({
        id: 41,
        startTime: 845,
        endTime: 930,
        units: 1,
        subjectShort: 'BWL',
        subjectLong: 'Betriebswirtschaft',
      }),
      makeLesson({
        id: 42,
        startTime: 945,
        endTime: 1030,
        units: 1,
        subjectShort: 'MAT',
        subjectLong: 'Mathematik',
      }),
      makeLesson({
        id: 43,
        startTime: 1035,
        endTime: 1045,
        units: 1,
        subjectShort: 'KL',
        subjectLong: 'Klassenleitung',
      }),
      makeLesson({
        id: 44,
        startTime: 1045,
        endTime: 1130,
        units: 1,
        subjectShort: 'MAT',
        subjectLong: 'Mathematik',
      }),
    ];

    const merged = mergeConsecutiveLessons(input);

    expect(merged).toHaveLength(5);
    expect(merged.map((l) => l.subjectShort)).toEqual(['E', 'BWL', 'MAT', 'KL', 'MAT']);
  });

  it('merges parallel subject A across overlapping B without breaking chain', () => {
    const input: WebUntisLesson[] = [
      makeLesson({
        id: 50,
        startTime: 800,
        endTime: 845,
        units: 1,
        subjectShort: 'A',
        subjectLong: 'Fach A',
      }),
      makeLesson({
        id: 51,
        startTime: 800,
        endTime: 845,
        units: 1,
        subjectShort: 'B',
        subjectLong: 'Fach B',
      }),
      makeLesson({
        id: 52,
        startTime: 845,
        endTime: 930,
        units: 1,
        subjectShort: 'A',
        subjectLong: 'Fach A',
      }),
    ];

    const merged = mergeConsecutiveLessons(input);

    expect(merged).toHaveLength(2);
    expect(merged.find((l) => l.subjectShort === 'A')).toMatchObject({
      startTime: 800,
      endTime: 930,
      units: 2,
    });
    expect(merged.find((l) => l.subjectShort === 'B')).toMatchObject({
      startTime: 800,
      endTime: 845,
      units: 1,
    });
  });

  it('enforces exact 20 min vs 21 min gap boundary and merges 3-block chains', () => {
    const exact20 = mergeConsecutiveLessons([
      makeLesson({ id: 60, startTime: 800, endTime: 845, units: 1, subjectShort: 'GES' }),
      makeLesson({ id: 61, startTime: 905, endTime: 950, units: 1, subjectShort: 'GES' }),
    ]);
    expect(exact20).toHaveLength(1);
    expect(exact20[0]).toMatchObject({ startTime: 800, endTime: 950, units: 2 });

    const gap21 = mergeConsecutiveLessons([
      makeLesson({ id: 62, startTime: 800, endTime: 845, units: 1, subjectShort: 'GES' }),
      makeLesson({ id: 63, startTime: 906, endTime: 951, units: 1, subjectShort: 'GES' }),
    ]);
    expect(gap21).toHaveLength(2);

    const threeBlockChain = mergeConsecutiveLessons([
      makeLesson({ id: 70, startTime: 800, endTime: 845, units: 1, subjectShort: 'MAT', room: 'R1' }),
      makeLesson({ id: 71, startTime: 845, endTime: 930, units: 1, subjectShort: 'MAT', room: 'R1' }),
      makeLesson({ id: 72, startTime: 945, endTime: 1030, units: 1, subjectShort: 'MAT', room: 'R2' }),
    ]);
    expect(threeBlockChain).toHaveLength(1);
    expect(threeBlockChain[0]).toMatchObject({
      startTime: 800,
      endTime: 1030,
      units: 3,
      room: 'R1, R2',
    });
  });
});
