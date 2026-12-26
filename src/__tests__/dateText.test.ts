import { describe, expect, it } from 'vitest';
import {
  clock,
  dayRangeText,
  dayText,
  listDate,
  listDateRange,
  marginDate,
  marginDateRange,
  relativeDay,
  schoolYearOf,
  timeRangeText,
  timestampText,
  weekdayText,
} from '../domain/dateText';

const YEAR = { start: '2026-09-15', end: '2027-07-30' };
const plain = (text: string) => text.replaceAll('\u00a0', ' ');

describe('dateText', () => {
  it('leaves out the year within the known year only', () => {
    expect(plain(dayText('2027-05-14', YEAR))).toBe('14. Mai');
    expect(plain(dayText('2027-09-01', YEAR))).toBe('1. September 2027');
    expect(plain(dayText('2027-05-14'))).toBe('14. Mai 2027');
  });

  it('names the weekday', () => {
    expect(plain(weekdayText('2027-01-28', YEAR))).toBe('Donnerstag, 28. Januar');
  });

  it('names the month once within one month', () => {
    expect(plain(dayRangeText('2027-01-26', '2027-01-28', YEAR))).toBe('26. bis 28. Januar');
    expect(plain(dayRangeText('2027-01-28', '2027-02-03', YEAR))).toBe('28. Januar bis 3. Februar');
    expect(plain(dayRangeText('2027-03-08', '2027-03-08', YEAR))).toBe('Montag, 8. März');
    expect(plain(dayRangeText('2026-01-28', '2027-01-29', YEAR))).toBe(
      '28. Januar 2026 bis 29. Januar'
    );
  });

  it('writes a short date and returns what is no date unchanged', () => {
    expect(marginDate('2027-01-08')).toBe('8.1.');
    expect(marginDate('bald')).toBe('bald');
    expect(dayText('bald', YEAR)).toBe('bald');
    expect(weekdayText('', YEAR)).toBe('');
  });

  it('shortens the weekday in lists', () => {
    expect(plain(listDate('2027-01-14', YEAR))).toBe('Do, 14. Januar');
    expect(plain(listDate('2027-09-14', YEAR))).toBe('Di, 14. September 2027');
    expect(listDate('bald')).toBe('bald');
    expect(plain(listDateRange('2027-01-14', '2027-01-14', YEAR))).toBe('Do, 14. Januar');
    expect(plain(listDateRange('2027-01-26', '2027-01-28', YEAR))).toBe('26. bis 28. Januar');
    expect(marginDateRange('2027-02-08', '2027-02-12')).toBe('8.2. bis 12.2.');
    expect(marginDateRange('2027-02-08', '2027-02-08')).toBe('8.2.');
  });

  it('starts the school year in August', () => {
    const year = { start: '2026-08-01', end: '2027-07-31' };
    expect(schoolYearOf('2026-08-01')).toEqual(year);
    expect(schoolYearOf('2027-07-31')).toEqual(year);
  });

  it('writes times without a leading zero', () => {
    expect(clock(945)).toBe('9:45');
    expect(clock(5)).toBe('0:05');
    expect(plain(timeRangeText(945, 1115))).toBe('9:45 bis 11:15');
  });

  it('writes a saved moment in the time of the school', () => {
    expect(plain(timestampText('2020-01-13T09:20:00Z'))).toBe('13. Januar 2020, 10:20');
    expect(timestampText('nie')).toBe('');
  });
});

describe('relativeDay', () => {
  it.each([
    ['2027-01-13', 'heute'],
    ['2027-01-14', 'morgen'],
    ['2027-01-12', 'gestern'],
    ['2027-03-30', 'in 76 Tagen'],
    ['2027-01-11', 'vor 2 Tagen'],
  ])('%s is "%s"', (iso, text) => {
    expect(relativeDay(iso, '2027-01-13')).toBe(text);
  });
});
