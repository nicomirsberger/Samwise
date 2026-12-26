import { describe, expect, it } from 'vitest';
import { DEFAULT_GRADING_KEY } from '../domain/curriculum';
import { pointsToGrade } from '../domain/grading';
import { buildPointsTable, parseGermanNumber, validatePointsInput } from '../domain/pointsTable';
import { sanitizeGradePoints } from '../services/gradeRepository';

const ranges = (m: number, s: 0.5 | 1) =>
  buildPointsTable(m, DEFAULT_GRADING_KEY, s).map((r) => [r.minPoints, r.maxPoints]);

describe('buildPointsTable', () => {
  it('gives the range of every grade with half points', () => {
    expect(ranges(50, 0.5)).toEqual([[46, 50], [40.5, 45.5], [33.5, 40], [25, 33], [15, 24.5], [0, 14.5]]);
  });

  it('gives the range of every grade with whole points', () => {
    expect(ranges(50, 1)).toEqual([[46, 50], [41, 45], [34, 40], [25, 33], [15, 24], [0, 14]]);
  });

  it('marks grades that cannot be reached', () => {
    expect(ranges(3, 1)).toEqual([[3, 3], [null, null], [null, null], [2, 2], [1, 1], [0, 0]]);
  });

  it('lists grades 1 to 6 with the lower percent bound', () => {
    const rows = buildPointsTable(50, DEFAULT_GRADING_KEY, 0.5);
    expect(rows.map((r) => r.grade)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(rows.map((r) => r.fromPercent)).toEqual([92, 81, 67, 50, 30, null]);
  });

  it('uses the given grading key', () => {
    expect(buildPointsTable(50, { ...DEFAULT_GRADING_KEY, grade1: 90 }, 0.5)[0].minPoints).toBe(45);
  });

  it('always reaches the maximum, even if it is not a multiple of the step', () => {
    expect(buildPointsTable(40.5, DEFAULT_GRADING_KEY, 1)[0].maxPoints).toBe(40.5);
  });

  it('agrees with pointsToGrade for every reachable value', () => {
    const rows = buildPointsTable(37, DEFAULT_GRADING_KEY, 0.5);
    for (let p = 0; p <= 37; p += 0.5) {
      const row = rows[pointsToGrade(p, 37, DEFAULT_GRADING_KEY)!.grade - 1];
      expect(p).toBeGreaterThanOrEqual(row.minPoints!);
      expect(p).toBeLessThanOrEqual(row.maxPoints!);
    }
  });

  it('returns nothing for a maximum outside 0.5 to 10000', () => {
    for (const max of [0, 0.4, 10000.5, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(buildPointsTable(max, DEFAULT_GRADING_KEY, 1)).toEqual([]);
    }
    expect(buildPointsTable(0.5, DEFAULT_GRADING_KEY, 0.5)).toHaveLength(6);
    expect(buildPointsTable(10000, DEFAULT_GRADING_KEY, 0.5)).toHaveLength(6);
  });
});

describe('parseGermanNumber', () => {
  it('accepts a decimal comma or point', () => {
    expect(parseGermanNumber('40,5')).toBe(40.5);
    expect(parseGermanNumber('40.5')).toBe(40.5);
    expect(parseGermanNumber(' 50 ')).toBe(50);
    expect(parseGermanNumber('40,')).toBe(40);
    expect(parseGermanNumber(',5')).toBe(0.5);
  });

  it('returns null for empty or invalid text', () => {
    for (const raw of ['', '   ', 'abc', '4,5,6', '-3', '1e3', '0x10', ',']) {
      expect(parseGermanNumber(raw)).toBeNull();
    }
  });
});

describe('validatePointsInput', () => {
  const achievedError = 'Prüfe die erreichten Punkte: Erlaubt ist eine Zahl von 0 bis 10000.';
  const maxError = 'Prüfe die Maximalpunkte: Erlaubt ist eine Zahl von 0,5 bis 10000.';

  it('accepts empty fields and bonus points', () => {
    for (const [achieved, max] of [
      ['', ''],
      ['  ', ''],
      ['0', '0,5'],
      ['55', '50'],
      ['10000', '10000'],
    ]) {
      expect(validatePointsInput(achieved, max)).toBeNull();
    }
  });

  it('names the achieved points when they are unreadable or out of range', () => {
    for (const achieved of ['45 P', '4,5,6', '-3', '20000', '10000,5']) {
      expect(validatePointsInput(achieved, '50')).toBe(achievedError);
      expect(validatePointsInput(achieved, '')).toBe(achievedError);
    }
  });

  it('names the maximum when it is unreadable or out of range', () => {
    for (const max of ['abc', '0', '0,2', '10000,5']) {
      expect(validatePointsInput('40', max)).toBe(maxError);
      expect(validatePointsInput('', max)).toBe(maxError);
    }
  });

  it('asks for the other value when only one field is filled', () => {
    const pairError = 'Gib erreichte und maximale Punkte an oder lass beide Felder leer.';
    for (const [achieved, max] of [['40,5', ''], ['', '50'], ['0', '  '], [' ', '0,5']]) {
      expect(validatePointsInput(achieved, max)).toBe(pairError);
    }
  });

  it('names both values when both are wrong', () => {
    expect(validatePointsInput('-3', '0')).toBe(`${achievedError} ${maxError}`);
  });

  it('only accepts pairs that are also stored', () => {
    for (const [achieved, max] of [[0, 0.5], [55, 50], [10000, 10000]]) {
      expect(sanitizeGradePoints(achieved, max).achievedPoints).toBe(achieved);
      expect(validatePointsInput(String(achieved), String(max))).toBeNull();
    }
  });
});
