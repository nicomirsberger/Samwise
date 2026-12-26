import { describe, expect, it } from 'vitest';
import { getBerlinNowParts } from '../domain/attendance';
import {
  eachIsoDate,
  followToday,
  formatIsoDateGerman,
  formatSyncWarning,
} from '../domain/dates';

describe('formatIsoDateGerman', () => {
  it('formats an ISO date as TT.MM.JJJJ', () => {
    expect(formatIsoDateGerman('2026-11-13')).toBe('13.11.2026');
  });

  it('returns invalid input unchanged', () => {
    expect(formatIsoDateGerman('kaputt')).toBe('kaputt');
    expect(formatIsoDateGerman('')).toBe('');
  });
});

describe('eachIsoDate', () => {
  it('lists every day inclusively across the DST change', () => {
    expect(eachIsoDate('2027-03-27', '2027-03-29')).toEqual([
      '2027-03-27',
      '2027-03-28',
      '2027-03-29',
    ]);
  });

  it('returns one day when start equals end', () => {
    expect(eachIsoDate('2027-03-27', '2027-03-27')).toEqual(['2027-03-27']);
  });

  it('is empty when the end is before the start or a date is invalid', () => {
    expect(eachIsoDate('2027-03-29', '2027-03-27')).toEqual([]);
    expect(eachIsoDate('kaputt', '2027-03-27')).toEqual([]);
  });
});

describe('Berlin today', () => {
  it('is already the next day at 23:30 UTC in winter', () => {
    expect(getBerlinNowParts(new Date('2026-12-25T23:30:00Z')).isoDate).toBe('2026-12-26');
  });
});

describe('followToday', () => {
  // 2026-12-25 is a Friday, 2026-12-28 the following Monday.
  it('moves a day view that shows the old today', () => {
    expect(
      followToday(
        { anchorIsoDate: '2026-12-25', selectedDayNum: 20261225 },
        '2026-12-25',
        '2026-12-26'
      )
    ).toEqual({ anchorIsoDate: '2026-12-26', selectedDayNum: 20261226 });
  });

  it('keeps a day view that shows another day', () => {
    const view = { anchorIsoDate: '2026-12-23', selectedDayNum: 20261223 };
    expect(followToday(view, '2026-12-25', '2026-12-26')).toBe(view);
  });

  it('moves a week view that shows the week of the old today', () => {
    expect(
      followToday(
        { anchorIsoDate: '2026-12-22', selectedDayNum: null },
        '2026-12-27',
        '2026-12-28'
      )
    ).toEqual({ anchorIsoDate: '2026-12-28', selectedDayNum: null });
  });

  it('keeps a week view that shows another week', () => {
    const view = { anchorIsoDate: '2027-01-11', selectedDayNum: null };
    expect(followToday(view, '2026-12-27', '2026-12-28')).toBe(view);
  });
});

describe('formatSyncWarning', () => {
  it('is null when every range was delivered', () => {
    expect(formatSyncWarning([])).toBeNull();
  });

  it('names a single missing range', () => {
    expect(formatSyncWarning([{ startDate: '2026-11-09', endDate: '2026-12-06' }])).toBe(
      'WebUntis hat einen Zeitraum nicht geliefert: 9.11. bis 6.12. Aktualisiere später noch einmal.'
    );
  });

  it('counts and lists several missing ranges', () => {
    expect(
      formatSyncWarning([
        { startDate: '2026-09-28', endDate: '2026-10-04' },
        { startDate: '2027-01-04', endDate: '2027-01-10' },
      ])
    ).toBe(
      'WebUntis hat 2 Zeiträume nicht geliefert: 28.9. bis 4.10., 4.1. bis 10.1. Aktualisiere später noch einmal.'
    );
  });
});
