import { describe, expect, it } from 'vitest';
import { explainAverage, formatShortNumber, weightRule, weightWord, weightWords } from '../domain/gradeTexts';
import { computeSubjectGrades } from '../domain/grading';
import type { GradeType } from '../domain/types';

function explain(weightSA: number, weightEx: number, grades: [GradeType, number][]) {
  const subject = {
    weightSA,
    weightEx,
    isExamSubject: false,
    examWrittenGrade: null,
    examOralGrade: null,
  };
  return explainAverage(
    subject,
    computeSubjectGrades(subject, grades.map(([type, value]) => ({ type, value })))
  );
}

describe('weightWords', () => {
  it('names the weights the calculation uses, also for two zeros', () => {
    expect(weightWords({ weightSA: 2, weightEx: 1 })).toEqual({ SA: 'doppelt', EX: 'einfach' });
    expect(weightWords({ weightSA: 1, weightEx: 0 })).toEqual({ SA: 'einfach', EX: 'nicht' });
    expect(weightWords({ weightSA: 0, weightEx: 0 })).toEqual({ SA: 'einfach', EX: 'einfach' });
    expect(weightRule({ weightSA: 3, weightEx: 1 })).toBe(
      'Schulaufgaben zählen 3-fach, Exen einfach.'
    );
  });
});

describe('explainAverage', () => {
  it('shows the rule and the sum when both kinds are graded', () => {
    expect(explain(2, 1, [['SA', 3], ['EX', 2]])).toEqual({
      rule: 'Schulaufgaben zählen doppelt, Exen einfach.',
      formula: '(2 × 3,00 + 1 × 2,00) / 3 = 2,67, also Notenschluss 3',
    });
  });

  it('counts two zero weights as equal, like the calculation does', () => {
    expect(explain(0, 0, [['SA', 1], ['EX', 4]])).toEqual({
      rule: 'Schulaufgaben und Exen zählen gleich.',
      formula: '(1 × 1,00 + 1 × 4,00) / 2 = 2,50, also Notenschluss 2',
    });
  });

  it('names a kind that does not count', () => {
    expect(explain(1, 0, [['SA', 1], ['EX', 4]]).rule).toBe(
      'Schulaufgaben zählen einfach, Exen nicht.'
    );
  });

  it('explains the special case with only one kind', () => {
    expect(explain(2, 1, [['SA', 2], ['SA', 3]]).rule).toBe(
      'Sonderfall: Bisher gibt es nur Schulaufgaben. Ihr Durchschnitt 2,50 zählt allein und ergibt den Notenschluss 2.'
    );
    expect(explain(2, 1, [['EX', 4]]).rule).toContain('nur Exen. Ihr Durchschnitt 4,00');
  });

  it('keeps the rule and has no sum without grades', () => {
    expect(explain(3, 1, [])).toEqual({
      rule: 'Schulaufgaben zählen 3-fach, Exen einfach.',
      formula: null,
    });
  });
});

describe('formatShortNumber and weightWord', () => {
  it('drops trailing zeros and rounding noise', () => {
    expect(formatShortNumber(49)).toBe('49');
    expect(formatShortNumber(47.5)).toBe('47,5');
    expect(formatShortNumber(48.5 - 47.3)).toBe('1,2');
  });

  it('writes other weights as a multiple', () => {
    expect([0, 1, 2, 1.5].map(weightWord)).toEqual(['nicht', 'einfach', 'doppelt', '1,5-fach']);
  });
});
