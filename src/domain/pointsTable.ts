import { pointsToGrade } from './grading';
import type { GradingKeyThresholds } from './types';

export type PointsRow = {
  grade: number;
  /** Lower bound in percent; `null` for grade 6, which has none. */
  fromPercent: number | null;
  /** `null` when no reachable point value yields this grade. */
  minPoints: number | null;
  maxPoints: number | null;
};

export const MIN_MAX_POINTS = 0.5;
export const MAX_MAX_POINTS = 10000;

/** Accepts a decimal comma or point. Empty, negative or invalid text gives `null`. */
export function parseGermanNumber(raw: string): number | null {
  const text = raw.trim().replace(',', '.');
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/**
 * Point range of every grade. Walks all reachable point values through
 * `pointsToGrade`, so the table never disagrees with the conversion.
 */
export function buildPointsTable(
  max: number,
  thresholds: GradingKeyThresholds,
  step: 0.5 | 1
): PointsRow[] {
  if (!(max >= MIN_MAX_POINTS && max <= MAX_MAX_POINTS)) return [];

  const { grade1, grade2, grade3, grade4, grade5 } = thresholds;
  const rows: PointsRow[] = [grade1, grade2, grade3, grade4, grade5, null].map(
    (fromPercent, i) => ({ grade: i + 1, fromPercent, minPoints: null, maxPoints: null })
  );

  const add = (points: number) => {
    const result = pointsToGrade(points, max, thresholds);
    if (!result) return;
    const row = rows[result.grade - 1];
    row.minPoints ??= points;
    row.maxPoints = points;
  };

  for (let i = 0; i * step < max; i++) add(i * step);
  // Full marks are always reachable, even if `max` is not a multiple of `step`.
  add(max);

  return rows;
}

/**
 * Message for point fields that would be lost on save, otherwise `null`. Points are only
 * stored as a pair, so a single filled field is reported too.
 * Limits match `sanitizeGradePoints`; bonus points above the maximum are valid.
 */
export function validatePointsInput(achievedRaw: string, maxRaw: string): string | null {
  const isWrong = (raw: string, lowest: number) => {
    if (raw.trim() === '') return false;
    const value = parseGermanNumber(raw);
    return value === null || value < lowest || value > MAX_MAX_POINTS;
  };

  const errors: string[] = [];
  if (isWrong(achievedRaw, 0)) {
    errors.push('Prüfe die erreichten Punkte: Erlaubt ist eine Zahl von 0 bis 10000.');
  }
  if (isWrong(maxRaw, MIN_MAX_POINTS)) {
    errors.push('Prüfe die Maximalpunkte: Erlaubt ist eine Zahl von 0,5 bis 10000.');
  }
  if (errors.length > 0) return errors.join(' ');
  if ((achievedRaw.trim() === '') !== (maxRaw.trim() === '')) {
    return 'Gib erreichte und maximale Punkte an oder lass beide Felder leer.';
  }
  return null;
}
