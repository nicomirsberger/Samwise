import { formatGermanDecimal } from '../domain/grading';

/** `12`, `4,5` */
export function countText(value: number): string {
  return formatGermanDecimal(value, 1).replace(/,0$/, '');
}

/** For lists: `4,5 Std.` */
export function shortHours(value: number): string {
  return `${countText(value)}\u00a0Std.`;
}

/** For sentences: `1 Stunde`, `4,5 Stunden` */
export function hoursText(value: number): string {
  return `${countText(value)}\u00a0${value === 1 ? 'Stunde' : 'Stunden'}`;
}
