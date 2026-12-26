import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error webuntisService.js is a plain ESM Node.js service module
import { normalizeAndValidateCredentials, syncWebUntisAccount } from '../../webuntisService.js';

describe('webuntisService credentials validation', () => {
  it('accepts valid credentials and parses QR URIs', () => {
    const manual = normalizeAndValidateCredentials({
      server: 'https://schule.webuntis.com/',
      school: ' demo-schule ',
      username: ' max ',
      secret: 'ab23 cd45 ef67 gh23',
    });
    expect(manual).toEqual({
      server: 'schule.webuntis.com',
      school: 'demo-schule',
      username: 'max',
      secret: 'AB23CD45EF67GH23',
    });

    const fromQr = normalizeAndValidateCredentials({
      qrUri:
        'untis://setschool?url=schule.webuntis.com&school=demo-schule&user=max&key=JBSWY3DPEHPK3PXP',
    });
    expect(fromQr.server).toBe('schule.webuntis.com');
    expect(fromQr.secret).toBe('JBSWY3DPEHPK3PXP');
  });

  it('rejects non-webuntis hostnames and malformed base32 secrets', () => {
    expect(() =>
      normalizeAndValidateCredentials({
        server: '169.254.169.254',
        school: 'test',
        username: 'u',
        secret: 'JBSWY3DPEHPK3PXP',
      })
    ).toThrow(/webuntis\.com/i);

    expect(() =>
      normalizeAndValidateCredentials({
        server: 'schule.webuntis.com',
        school: 'demo-schule',
        username: 'u',
        secret: 'not-valid-base32!@#0189',
      })
    ).toThrow(/Schlüssel/i);
  });
});

describe('syncWebUntisAccount', () => {
  it('fetches schoolyear, timegrid, lessons, absences, discovers subjects, and always logs out', async () => {
    const logout = vi.fn().mockResolvedValue(true);
    const mockClient = {
      login: vi.fn().mockResolvedValue({ personId: 42, personType: 5 }),
      logout,
      getCurrentSchoolyear: vi.fn().mockResolvedValue({
        id: 10,
        name: '2026/2027',
        startDate: new Date('2026-09-14T00:00:00Z'),
        endDate: new Date('2027-07-31T00:00:00Z'),
      }),
      getTimegrid: vi.fn().mockResolvedValue([
        {
          day: 2,
          timeUnits: [
            { name: '1', startTime: 800, endTime: 845 },
            { name: '2', startTime: 845, endTime: 930 },
          ],
        },
      ]),
      getOwnTimetableForRange: vi.fn().mockResolvedValue([
        {
          id: 1,
          date: 20260914,
          startTime: 800,
          endTime: 930,
          su: [{ id: 1, name: 'INF', longname: 'Informatik' }],
          ro: [{ id: 1, name: 'R101', longname: 'Raum 101' }],
          te: [{ id: 1, name: 'MUE', longname: 'Müller' }],
          kl: [],
        },
        {
          id: 2,
          date: 20260915,
          startTime: 800,
          endTime: 845,
          code: 'cancelled',
          su: [{ id: 2, name: 'PHY', longname: 'Physik' }],
          ro: [],
          te: [],
          kl: [],
        },
      ]),
      getOwnTimetableForWeek: vi.fn(),
      getAbsentLesson: vi.fn().mockResolvedValue({
        absences: [
          {
            id: 77,
            startDate: 20260914,
            endDate: 20260914,
            startTime: 800,
            endTime: 930,
            isExcused: true,
            excuseStatus: 'entschuldigt',
            reason: 'Krankheit',
            text: 'Attest',
          },
        ],
      }),
      getHolidays: vi.fn().mockResolvedValue([
        {
          id: 1,
          name: 'Weihnachtsferien',
          longName: 'Weihnachtsferien 2026/27',
          startDate: 20261224,
          endDate: 20270106,
        },
        {
          id: 2,
          name: 'Alte Ferien',
          longName: 'Sommerferien 2025',
          startDate: 20250801,
          endDate: 20250910,
        },
      ]),
    };

    const result = await syncWebUntisAccount(
      {
        server: 'schule.webuntis.com',
        school: 'demo-schule',
        username: 'max',
        secret: 'JBSWY3DPEHPK3PXP',
      },
      {
        createClient: () => mockClient,
        now: new Date('2026-09-20T10:00:00Z'),
      }
    );

    expect(logout).toHaveBeenCalledTimes(1);
    expect(result.schoolYearName).toBe('2026/2027');
    expect(result.lessons).toHaveLength(2);
    expect(result.lessons[0]).toMatchObject({
      units: 2,
      status: 'regular',
      subjectShort: 'INF',
      subjectLong: 'Informatik',
      room: 'R101',
      teacher: 'MUE',
    });
    expect(result.lessons[1].status).toBe('cancelled');
    expect(result.absencesStatus).toBe('ok');
    expect(result.absences).toHaveLength(1);
    expect(result.holidays).toEqual([
      {
        id: 1,
        name: 'Weihnachtsferien',
        longName: 'Weihnachtsferien 2026/27',
        startDate: 20261224,
        endDate: 20270106,
      },
    ]);
    expect(
      result.discoveredSubjects.map((s: { shortName: string }) => s.shortName)
    ).toContain('INF');
  });

  it('degrades gracefully when getAbsentLesson fails and falls back to weekly WebAPI when getOwnTimetableForRange fails', async () => {
    const logout = vi.fn().mockResolvedValue(true);
    const mockClient = {
      login: vi.fn().mockResolvedValue({ personId: 42, personType: 5 }),
      logout,
      getCurrentSchoolyear: vi.fn().mockResolvedValue({
        id: 10,
        name: '2026/2027',
        startDate: new Date('2026-09-14T00:00:00Z'),
        endDate: new Date('2027-07-31T00:00:00Z'),
      }),
      getTimegrid: vi.fn().mockResolvedValue([]),
      getOwnTimetableForRange: vi.fn().mockRejectedValue(new Error('no right for getTimetable')),
      getOwnTimetableForWeek: vi.fn().mockResolvedValue([
        {
          id: 501,
          date: 20260914,
          startTime: 800,
          endTime: 930,
          cellState: 'STANDARD',
          is: { standard: true, event: false },
          subjects: [{ element: { name: 'TEC', longName: 'Technik' } }],
          rooms: [{ element: { name: 'R201' } }],
          teachers: [{ element: { name: 'BEC' } }],
          substText: '',
          periodText: '',
        },
      ]),
      getAbsentLesson: vi.fn().mockRejectedValue(new Error('403 forbidden')),
      getHolidays: vi.fn().mockRejectedValue(new Error('403 forbidden')),
    };

    const result = await syncWebUntisAccount(
      {
        server: 'schule.webuntis.com',
        school: 'demo-schule',
        username: 'max',
        secret: 'JBSWY3DPEHPK3PXP',
      },
      {
        createClient: () => mockClient,
        now: new Date('2026-09-16T10:00:00Z'),
      }
    );

    expect(logout).toHaveBeenCalledTimes(1);
    expect(result.lessons.length).toBeGreaterThanOrEqual(1);
    expect(result.lessons[0].subjectShort).toBe('TEC');
    expect(result.lessons[0].subjectLong).toBe('Technik');
    expect(result.absencesStatus).toBe('unavailable');
    expect(result.absences).toEqual([]);
    expect(result.holidays).toEqual([]);
    expect(result.absencesNote).toBeTruthy();
  });

  it('fetches timetable chunks through the full school year (including January-July 2027)', async () => {
    const requestedRanges: Array<[string, string]> = [];
    const mockClient = {
      login: vi.fn().mockResolvedValue({ personId: 42, personType: 5 }),
      logout: vi.fn().mockResolvedValue(true),
      getCurrentSchoolyear: vi.fn().mockResolvedValue({
        id: 10,
        name: '2026/2027',
        startDate: new Date('2026-09-14T00:00:00Z'),
        endDate: new Date('2027-07-31T00:00:00Z'),
      }),
      getTimegrid: vi.fn().mockResolvedValue([]),
      getOwnTimetableForRange: vi.fn().mockImplementation(async (s: Date, e: Date) => {
        requestedRanges.push([s.toISOString().slice(0, 10), e.toISOString().slice(0, 10)]);
        if (s.toISOString().startsWith('2027-01') || e.toISOString().startsWith('2027-01')) {
          return [
            {
              id: 901,
              date: 20270111,
              startTime: 800,
              endTime: 930,
              su: [{ id: 1, name: 'MAT', longname: 'Mathematik' }],
              ro: [{ id: 1, name: 'R102' }],
              te: [{ id: 1, name: 'MUE' }],
              kl: [],
            },
          ];
        }
        return [];
      }),
      getOwnTimetableForWeek: vi.fn(),
      getAbsentLesson: vi.fn().mockResolvedValue({ absences: [] }),
      getHolidays: vi.fn().mockResolvedValue([]),
    };

    const result = await syncWebUntisAccount(
      {
        server: 'schule.webuntis.com',
        school: 'demo-schule',
        username: 'max',
        secret: 'JBSWY3DPEHPK3PXP',
      },
      {
        createClient: () => mockClient,
        now: new Date('2026-12-25T10:00:00Z'),
      }
    );

    const lastEnd = requestedRanges[requestedRanges.length - 1]?.[1];
    expect(lastEnd).toBe('2027-07-31');
    expect(result.lessons.some((l: { date: number }) => l.date === 20270111)).toBe(true);
  });

  it('normalizes absences with empty excuseStatus/reason using nested excuse fields without leaking raw.text into reason', async () => {
    const mockClient = {
      login: vi.fn().mockResolvedValue({ personId: 42, personType: 5 }),
      logout: vi.fn().mockResolvedValue(true),
      getCurrentSchoolyear: vi.fn().mockResolvedValue({
        id: 10,
        name: '2026/2027',
        startDate: new Date('2026-09-14T00:00:00Z'),
        endDate: new Date('2027-07-31T00:00:00Z'),
      }),
      getTimegrid: vi.fn().mockResolvedValue([]),
      getOwnTimetableForRange: vi.fn().mockResolvedValue([]),
      getOwnTimetableForWeek: vi.fn(),
      getAbsentLesson: vi.fn().mockResolvedValue({
        absences: [
          {
            id: 301,
            startDate: 20261012,
            endDate: 20261012,
            startTime: 800,
            endTime: 930,
            isExcused: false,
            excuseStatus: '',
            reason: '',
            text: 'Notiz Lehrkraft',
            excuse: {
              excuseStatus: 'entschuldigt',
              text: 'Arzttermin',
            },
          },
          {
            id: 302,
            startDate: 20261011,
            endDate: 20261011,
            startTime: 800,
            endTime: 930,
            isExcused: false,
            excuseStatus: '',
            reason: '',
            text: '',
            excuse: {
              text: 'Arzttermin',
            },
          },
          {
            id: 303,
            startDate: 20261010,
            endDate: 20261010,
            startTime: 800,
            endTime: 930,
            isExcused: false,
            excuseStatus: 'offen',
            reason: '',
            text: 'Verschlafen',
          },
        ],
      }),
      getHolidays: vi.fn().mockResolvedValue([]),
    };

    const result = await syncWebUntisAccount(
      {
        server: 'schule.webuntis.com',
        school: 'demo-schule',
        username: 'max',
        secret: 'JBSWY3DPEHPK3PXP',
      },
      {
        createClient: () => mockClient,
        now: new Date('2026-10-20T10:00:00Z'),
      }
    );

    const a301 = result.absences.find((a: { id: number }) => a.id === 301);
    const a302 = result.absences.find((a: { id: number }) => a.id === 302);
    const a303 = result.absences.find((a: { id: number }) => a.id === 303);

    expect(a301).toMatchObject({
      excuseStatus: 'entschuldigt',
      reason: 'Arzttermin',
      text: 'Notiz Lehrkraft · Arzttermin',
    });
    expect(a302).toMatchObject({
      excuseStatus: '',
      reason: 'Arzttermin',
      text: 'Arzttermin',
    });
    expect(a303).toMatchObject({
      excuseStatus: 'offen',
      reason: '',
      text: 'Verschlafen',
    });
  });
});

describe('syncWebUntisAccount with failing timetable ranges', () => {
  const credentials = {
    server: 'schule.webuntis.com',
    school: 'demo-schule',
    username: 'max.muster',
    secret: 'JBSWY3DPEHPK3PXP',
  };
  const now = new Date('2026-09-20T10:00:00Z');
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const untis = (d: Date) => Number(iso(d).replace(/-/g, ''));

  const rangeLesson = (start: Date) => ({
    id: untis(start),
    date: untis(start),
    startTime: 800,
    endTime: 845,
    su: [{ id: 1, name: 'INF', longname: 'Informatik' }],
  });
  const weekLesson = (anchor: Date) => ({
    id: untis(anchor),
    date: untis(anchor),
    startTime: 800,
    endTime: 845,
    cellState: 'STANDARD',
    subjects: [{ element: { name: 'TEC', longName: 'Technik' } }],
  });

  /** Fails the first `failures[startIso]` calls for the range or week starting on that day. */
  function flaky<T>(failures: Record<string, number>, lesson: (start: Date) => T) {
    const calls: Record<string, number> = {};
    const fetch = vi.fn().mockImplementation(async (start: Date) => {
      const key = iso(start);
      calls[key] = (calls[key] ?? 0) + 1;
      if (calls[key] <= (failures[key] ?? 0)) throw new Error('timeout');
      return [lesson(start)];
    });
    return { fetch, calls };
  }

  function client(
    overrides: Record<string, unknown>,
    endDate = '2027-01-03',
    startDate = '2026-09-14'
  ) {
    return {
      login: vi.fn().mockResolvedValue({ personId: 42, personType: 5 }),
      logout: vi.fn().mockResolvedValue(true),
      getCurrentSchoolyear: vi.fn().mockResolvedValue({
        id: 10,
        name: '2026/2027',
        startDate: new Date(`${startDate}T00:00:00Z`),
        endDate: new Date(`${endDate}T00:00:00Z`),
      }),
      getTimegrid: vi.fn().mockResolvedValue([]),
      getOwnTimetableForRange: vi.fn().mockRejectedValue(new Error('no right for getTimetable')),
      getOwnTimetableForWeek: vi.fn().mockResolvedValue([]),
      getAbsentLesson: vi.fn().mockResolvedValue({ absences: [] }),
      getHolidays: vi.fn().mockResolvedValue([]),
      ...overrides,
    };
  }

  const sync = (mockClient: ReturnType<typeof client>) =>
    syncWebUntisAccount(credentials, { createClient: () => mockClient, now });
  const dates = (result: { lessons: { date: number }[] }) => result.lessons.map((l) => l.date);

  it('retries a failed block once and reports nothing when the retry succeeds', async () => {
    const range = flaky({ '2026-11-09': 1 }, rangeLesson);
    const result = await sync(client({ getOwnTimetableForRange: range.fetch }));

    expect(range.calls['2026-11-09']).toBe(2);
    expect(dates(result)).toEqual([20260914, 20261012, 20261109, 20261207]);
    expect(result.failedRanges).toEqual([]);
  });

  it('reports a block that fails twice and keeps the other lessons', async () => {
    const range = flaky({ '2026-11-09': 2 }, rangeLesson);
    const result = await sync(client({ getOwnTimetableForRange: range.fetch }));

    expect(range.calls['2026-11-09']).toBe(2);
    expect(result.failedRanges).toEqual([{ startDate: '2026-11-09', endDate: '2026-12-06' }]);
    expect(dates(result)).toEqual([20260914, 20261012, 20261207]);
  });

  it('merges adjacent failed blocks into one range', async () => {
    const range = flaky({ '2026-10-12': 2, '2026-11-09': 2 }, rangeLesson);
    const result = await sync(client({ getOwnTimetableForRange: range.fetch }));

    expect(result.failedRanges).toEqual([{ startDate: '2026-10-12', endDate: '2026-12-06' }]);
  });

  it('retries the first block before switching to the weekly fallback', async () => {
    const range = flaky({ '2026-09-14': 1 }, rangeLesson);
    const getOwnTimetableForWeek = vi.fn();
    const result = await sync(
      client({ getOwnTimetableForRange: range.fetch, getOwnTimetableForWeek })
    );

    expect(range.calls['2026-09-14']).toBe(2);
    expect(getOwnTimetableForWeek).not.toHaveBeenCalled();
    expect(result.failedRanges).toEqual([]);
  });

  it('reports a fallback week that fails twice', async () => {
    const week = flaky({ '2026-09-28': 2, '2026-10-12': 1 }, weekLesson);
    const mockClient = client({ getOwnTimetableForWeek: week.fetch }, '2026-10-18');
    const result = await sync(mockClient);

    expect(mockClient.getOwnTimetableForRange).toHaveBeenCalledTimes(2);
    expect(week.calls['2026-09-28']).toBe(2);
    expect(week.calls['2026-10-12']).toBe(2);
    expect(result.failedRanges).toEqual([{ startDate: '2026-09-28', endDate: '2026-10-04' }]);
    expect(dates(result)).toEqual([20260914, 20260921, 20261005, 20261012]);
  });

  it('requests every calendar week of the school year and reports a failed last week', async () => {
    // Wednesday to Monday, touching 53 calendar weeks.
    const week = flaky({ '2027-09-13': 2 }, weekLesson);
    const result = await sync(
      client({ getOwnTimetableForWeek: week.fetch }, '2027-09-13', '2026-09-16')
    );

    const requested = Object.keys(week.calls);
    expect(requested).toHaveLength(53);
    expect(requested.slice(0, 2)).toEqual(['2026-09-16', '2026-09-21']);
    expect(requested.at(-1)).toBe('2027-09-13');
    expect(result.failedRanges).toEqual([{ startDate: '2027-09-13', endDate: '2027-09-13' }]);
  });

  it('fails the sync after the first batch when every fallback week fails', async () => {
    const getOwnTimetableForWeek = vi.fn().mockRejectedValue(new Error('timeout'));
    const mockClient = client({ getOwnTimetableForWeek });

    await expect(sync(mockClient)).rejects.toThrow(/Stundenplan nicht geliefert/);
    expect(getOwnTimetableForWeek).toHaveBeenCalledTimes(10); // 5 weeks, one retry each
    expect(mockClient.logout).toHaveBeenCalledTimes(1);
  });

  it('requests all weeks when one week of the first batch succeeds', async () => {
    const failing = ['09-14', '09-21', '09-28', '10-05'].map((d) => [`2026-${d}`, 2]);
    const week = flaky(Object.fromEntries(failing), weekLesson);
    const result = await sync(client({ getOwnTimetableForWeek: week.fetch }));

    expect(Object.keys(week.calls)).toHaveLength(16);
    expect(result.failedRanges).toEqual([{ startDate: '2026-09-14', endDate: '2026-10-11' }]);
  });

  it('does not retry a failed login or turn it into failed ranges', async () => {
    const mockClient = client({ login: vi.fn().mockRejectedValue(new Error('bad credentials')) });

    await expect(sync(mockClient)).rejects.toThrow(/Anmeldung bei WebUntis fehlgeschlagen/);
    expect(mockClient.login).toHaveBeenCalledTimes(1);
    expect(mockClient.getOwnTimetableForRange).not.toHaveBeenCalled();
  });
});
