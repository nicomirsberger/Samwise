import { formatGermanDecimal } from './grading';
import type { Subject, SubjectComputation } from './types';

/** The words of the school report for the grades 1 to 6. */
export const GRADE_WORDS: Record<number, string> = {
  1: 'sehr gut',
  2: 'gut',
  3: 'befriedigend',
  4: 'ausreichend',
  5: 'mangelhaft',
  6: 'ungenügend',
};

/** German decimal comma, at most two decimals and no trailing zeros. */
export function formatShortNumber(value: number): string {
  return String(Math.round(value * 100) / 100).replace('.', ',');
}

/** "doppelt" for 2, so that it fits into "Schulaufgaben zählen doppelt". */
export function weightWord(weight: number): string {
  if (!(weight > 0)) return 'nicht';
  if (weight === 1) return 'einfach';
  if (weight === 2) return 'doppelt';
  return `${formatShortNumber(weight)}-fach`;
}

/** "Schulaufgaben zählen doppelt, Exen einfach." */
export function weightRule(subject: Pick<Subject, 'weightSA' | 'weightEx'>): string {
  const words = weightWords(subject);
  return `Schulaufgaben zählen ${words.SA}, Exen ${words.EX}.`;
}

/** The weights that the calculation really uses: two zeros count as 1 : 1. */
function usedWeights({ weightSA, weightEx }: Pick<Subject, 'weightSA' | 'weightEx'>) {
  const sa = weightSA > 0 ? weightSA : 0;
  const ex = weightEx > 0 ? weightEx : 0;
  return sa + ex > 0 ? { sa, ex } : { sa: 1, ex: 1 };
}

/** How much each kind counts in the calculation, in words. */
export function weightWords(subject: Pick<Subject, 'weightSA' | 'weightEx'>) {
  const { sa, ex } = usedWeights(subject);
  return { SA: weightWord(sa), EX: weightWord(ex) };
}

/** How the average of a subject comes about: the rule in words and, with both kinds, the sum. */
export function explainAverage(
  subject: Pick<Subject, 'weightSA' | 'weightEx'>,
  computation: SubjectComputation
): { rule: string; formula: string | null } {
  const { sa, ex } = usedWeights(subject);
  const { usedMode, saAvg, exAvg, exactAvg, finalGrade } = computation;
  const rule =
    sa === ex
      ? 'Schulaufgaben und Exen zählen gleich.'
      : weightRule(subject);

  if (usedMode === 'sa_only' || usedMode === 'ex_only') {
    const kind = usedMode === 'sa_only' ? 'Schulaufgaben' : 'Exen';
    return {
      rule: `Sonderfall: Bisher gibt es nur ${kind}. Ihr Durchschnitt ${formatGermanDecimal(exactAvg)} zählt allein und ergibt den Notenschluss ${finalGrade}.`,
      formula: null,
    };
  }
  if (usedMode === 'empty') return { rule, formula: null };
  return {
    rule,
    formula: `(${formatShortNumber(sa)} × ${formatGermanDecimal(saAvg)} + ${formatShortNumber(ex)} × ${formatGermanDecimal(exAvg)}) / ${formatShortNumber(sa + ex)} = ${formatGermanDecimal(exactAvg)}, also Notenschluss ${finalGrade}`,
  };
}
