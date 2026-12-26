import { formatUntisTime, getBerlinNowParts } from './attendance';
import { eachIsoDate, formatIsoDateGerman } from './dates';

const MONTHS = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];
const WEEKDAYS = [
  'Sonntag',
  'Montag',
  'Dienstag',
  'Mittwoch',
  'Donnerstag',
  'Freitag',
  'Samstag',
];

/** Within these dates a day needs no year. */
export type KnownYear = { start: string; end: string };

function yearSuffix(iso: string, known?: KnownYear): string {
  return known && iso >= known.start && iso <= known.end ? '' : ` ${iso.slice(0, 4)}`;
}

function isIsoDate(iso: string): boolean {
  return eachIsoDate(iso, iso).length === 1;
}

/** `2027-05-14` -> `14. Mai`, with the year if it lies outside `known`. */
export function dayText(iso: string, known?: KnownYear): string {
  if (!isIsoDate(iso)) return formatIsoDateGerman(iso);
  const month = MONTHS[Number(iso.slice(5, 7)) - 1];
  return `${Number(iso.slice(8, 10))}.\u00a0${month}${yearSuffix(iso, known)}`;
}

/** `2027-05-14` -> `Freitag` */
export function longWeekday(iso: string): string {
  return isIsoDate(iso) ? WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()] : '';
}

/** `2027-05-14` -> `Fr` */
export function shortWeekday(iso: string): string {
  return longWeekday(iso).slice(0, 2);
}

/** For sentences and headings: `2027-05-14` -> `Freitag, 14. Mai` */
export function weekdayText(iso: string, known?: KnownYear): string {
  return isIsoDate(iso) ? `${longWeekday(iso)}, ${dayText(iso, known)}` : formatIsoDateGerman(iso);
}

/** For lists: `2027-05-14` -> `Fr, 14. Mai` */
export function listDate(iso: string, known?: KnownYear): string {
  return isIsoDate(iso) ? `${shortWeekday(iso)}, ${dayText(iso, known)}` : formatIsoDateGerman(iso);
}

/** The school year a day belongs to, for places that do not know the dates of the school. */
export function schoolYearOf(iso: string): KnownYear {
  const start = Number(iso.slice(0, 4)) - (iso.slice(5, 7) < '08' ? 1 : 0);
  return { start: `${start}-08-01`, end: `${start + 1}-07-31` };
}

/** `26. bis 28. Januar`, `28. Januar bis 3. Februar`; a single day comes with its weekday. */
export function dayRangeText(startIso: string, endIso: string, known?: KnownYear): string {
  if (startIso === endIso) return weekdayText(startIso, known);
  const end = dayText(endIso, known);
  if (startIso.slice(0, 7) === endIso.slice(0, 7) && isIsoDate(startIso)) {
    return `${Number(startIso.slice(8, 10))}. bis ${end}`;
  }
  return `${dayText(startIso, known)} bis ${end}`;
}

/** As `dayRangeText`, but a single day as in lists: `Do, 14. Januar`. */
export function listDateRange(startIso: string, endIso: string, known?: KnownYear): string {
  return startIso === endIso ? listDate(startIso, known) : dayRangeText(startIso, endIso, known);
}

/** `2027-01-28` -> `28.1.`, for the margin. */
export function marginDate(iso: string): string {
  return isIsoDate(iso) ? `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}.` : iso;
}

/** `14.1.` or `8.2. bis 12.2.`, for the margin. */
export function marginDateRange(startIso: string, endIso: string): string {
  return startIso === endIso
    ? marginDate(startIso)
    : `${marginDate(startIso)} bis ${marginDate(endIso)}`;
}

/** `heute`, `morgen`, `in 5 Tagen`, `vor 2 Tagen` */
export function relativeDay(iso: string, todayIso: string): string {
  const day = (value: string) => Date.parse(`${value}T00:00:00Z`);
  const days = Math.round((day(iso) - day(todayIso)) / 86_400_000);
  if (days === 0) return 'heute';
  if (days === 1) return 'morgen';
  if (days === -1) return 'gestern';
  return days > 0 ? `in ${days} Tagen` : `vor ${-days} Tagen`;
}

/** `945` -> `9:45` */
export function clock(hhmm: number): string {
  return formatUntisTime(hhmm).replace(/^0/, '');
}

/** `945, 1115` -> `9:45 bis 11:15` */
export function timeRangeText(start: number, end: number): string {
  return `${clock(start)} bis\u00a0${clock(end)}`;
}

/** A saved point in time, as at the school: `13. Januar, 10:20`. Empty if it is none. */
export function timestampText(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const { isoDate, time } = getBerlinNowParts(date);
  return `${dayText(isoDate, schoolYearOf(getBerlinNowParts().isoDate))}, ${clock(time)}`;
}
