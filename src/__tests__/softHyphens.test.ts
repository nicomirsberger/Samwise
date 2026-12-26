import { describe, expect, it } from 'vitest';
import { softHyphens } from '../ui/softHyphens';

describe('softHyphens', () => {
  it.each([
    ['Betriebswirtschaftslehre', 'Betriebswirt|schaftslehre'],
    ['Stadtentwicklung', 'Stadt|entwicklung'],
    ['Facharbeit', 'Fach|arbeit'],
    ['Weihnachtsferien', 'Weihnachts|ferien'],
    ['Englisch', 'Englisch'],
    ['Informatik', 'Informatik'],
  ])('%s', (name, expected) => {
    expect(softHyphens(name).replaceAll('\u00ad', '|')).toBe(expected);
  });
});
