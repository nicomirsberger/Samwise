import { describe, expect, it } from 'vitest';
import {
  computeExamFinalGrade,
  computeSubjectGrades,
  computeViewSummary,
  evaluateExamCompliance,
  evaluatePromotionStatus,
  getWordVerdict,
  pointsToGrade,
  roundBayFsoGrade,
  truncateTwoDecimals,
} from '../domain/grading';
import type { GradeEntry, Subject } from '../domain/types';

function makeSubject(overrides: Partial<Subject> = {}): Subject {
  return {
    id: overrides.id ?? 'sub-1',
    ownerId: 'u1',
    templateKey: overrides.templateKey ?? null,
    schoolYear: overrides.schoolYear ?? 1,
    name: overrides.name ?? 'Testfach',
    shortName: overrides.shortName ?? 'TF',
    category: overrides.category ?? 'pflicht',
    weeklyHours: overrides.weeklyHours ?? 2,
    closesInYear1: overrides.closesInYear1 ?? false,
    isPromotionSubject: overrides.isPromotionSubject ?? true,
    isExamEligible: overrides.isExamEligible ?? false,
    isExamSubject: overrides.isExamSubject ?? false,
    weightSA: overrides.weightSA ?? 2,
    weightEx: overrides.weightEx ?? 1,
    sortOrder: overrides.sortOrder ?? 1,
    archived: overrides.archived ?? false,
    examWrittenGrade: overrides.examWrittenGrade ?? null,
    examOralGrade: overrides.examOralGrade ?? null,
    computedSaAvg: null,
    computedExAvg: null,
    computedExactAvg: null,
    computedFinalGrade: null,
    computedExamFinalGrade: null,
    gradeCount: 0,
    createdAt: '2026-12-23T00:00:00.000Z',
    updatedAt: '2026-12-23T00:00:00.000Z',
  };
}

function makeGrade(subjectId: string, type: 'SA' | 'EX', value: number, id = 'g'): GradeEntry {
  return {
    id,
    ownerId: 'u1',
    subjectId,
    schoolYear: 1,
    type,
    value,
    title: type === 'SA' ? 'Schulaufgabe' : 'Ex',
    date: '2026-12-20',
    achievedPoints: null,
    maxPoints: null,
    note: null,
    createdAt: '2026-12-23T00:00:00.000Z',
    updatedAt: '2026-12-23T00:00:00.000Z',
  };
}

describe('BayFSO rounding and truncation', () => {
  it('rounds <= n,50 down to the better grade and > n,50 up (incl. IEEE-754 drift)', () => {
    expect(roundBayFsoGrade(1.5)).toBe(1);
    expect(roundBayFsoGrade(2.5)).toBe(2);
    expect(roundBayFsoGrade(2.5 + 1e-12)).toBe(2);
    expect(roundBayFsoGrade(2.5000000000000004)).toBe(2);
    expect(roundBayFsoGrade(2.51)).toBe(3);
    expect(roundBayFsoGrade(3.501)).toBe(4);
    expect(roundBayFsoGrade(5.5)).toBe(5);
    expect(roundBayFsoGrade(5.51)).toBe(6);
    expect(roundBayFsoGrade(0.9)).toBe(1);
    expect(roundBayFsoGrade(6.4)).toBe(6);
  });

  it('truncates averages to 2 decimal places per BayFSO § 36 Abs. 2 without float under-truncation', () => {
    expect(truncateTwoDecimals((1 + 2 + 2) / 3)).toBe(1.66);
    expect(truncateTwoDecimals(1.509)).toBe(1.5);
    expect(truncateTwoDecimals(1.4999999999999998)).toBe(1.5);
    expect(truncateTwoDecimals(2.999)).toBe(2.99);
  });

  it('maps Prüfungsgesamtnote to official BayFSO word verdicts', () => {
    expect(getWordVerdict(1.0)).toBe('sehr gut');
    expect(getWordVerdict(1.5)).toBe('sehr gut');
    expect(getWordVerdict(1.51)).toBe('gut');
    expect(getWordVerdict(2.5)).toBe('gut');
    expect(getWordVerdict(2.51)).toBe('befriedigend');
    expect(getWordVerdict(3.5)).toBe('befriedigend');
    expect(getWordVerdict(3.51)).toBe('ausreichend');
    expect(getWordVerdict(4.5)).toBe('ausreichend');
    expect(getWordVerdict(4.51)).toBe('nicht bestanden');
  });
});

describe('Subject grade computation (category 2:1 + edge cases)', () => {
  it('applies category 2:1 weighting ((2 * avg(SA) + avg(Ex)) / 3), not individual grade weighting', () => {
    const sub = makeSubject({ weightSA: 2, weightEx: 1 });
    // avg(SA)=2, avg(Ex)=3 -> (2*2 + 3)/3 = 2.3333... -> rounded 2
    // (Individual weighting would be (2*2 + 2*2 + 1 + 3 + 5)/7 = 2.428...)
    const res = computeSubjectGrades(sub, [
      { type: 'SA', value: 2 },
      { type: 'SA', value: 2 },
      { type: 'EX', value: 1 },
      { type: 'EX', value: 3 },
      { type: 'EX', value: 5 },
    ]);
    expect(res.saAvg).toBeCloseTo(2, 6);
    expect(res.exAvg).toBeCloseTo(3, 6);
    expect(res.exactAvg).toBeCloseTo(7 / 3, 6);
    expect(res.finalGrade).toBe(2);
    expect(res.usedMode).toBe('weighted');
  });

  it('handles repeating thirds totaling exact 2.5 without float bump to 3', () => {
    const sub = makeSubject({ weightSA: 2, weightEx: 1 });
    // avg(SA) = 7/3, avg(Ex) = 17/6? Simpler: SA=[2, 2, 3] (7/3), Ex=[3, 3, 2.5]? Use integers:
    // SA=[2, 2, 3] (7/3), Ex=[2, 3, 3, 3, 3, 3]? Exact 2.5 with thirds:
    // 2*(avgSA) + avgEx = 7.5 -> avgSA = 7/3, avgEx = 7.5 - 14/3 = 17/6 (e.g. [2,3,3,3,3,3] -> 17/6)
    const res = computeSubjectGrades(sub, [
      { type: 'SA', value: 2 },
      { type: 'SA', value: 2 },
      { type: 'SA', value: 3 },
      { type: 'EX', value: 2 },
      { type: 'EX', value: 3 },
      { type: 'EX', value: 3 },
      { type: 'EX', value: 3 },
      { type: 'EX', value: 3 },
      { type: 'EX', value: 3 },
    ]);
    expect(res.exactAvg).toBeCloseTo(2.5, 10);
    expect(res.finalGrade).toBe(2);
  });

  it('uses single-category fallback when only SA or only Ex grades exist', () => {
    const sub = makeSubject({ weightSA: 2, weightEx: 1 });
    const saOnly = computeSubjectGrades(sub, [
      { type: 'SA', value: 2 },
      { type: 'SA', value: 3 },
    ]);
    expect(saOnly.exactAvg).toBe(2.5);
    expect(saOnly.finalGrade).toBe(2);
    expect(saOnly.exAvg).toBeNull();
    expect(saOnly.usedMode).toBe('sa_only');

    const exOnly = computeSubjectGrades(sub, [
      { type: 'EX', value: 3 },
      { type: 'EX', value: 4 },
    ]);
    expect(exOnly.exactAvg).toBe(3.5);
    expect(exOnly.finalGrade).toBe(3);
    expect(exOnly.saAvg).toBeNull();
    expect(exOnly.usedMode).toBe('ex_only');
  });

  it('returns null metrics cleanly when a subject has zero grades (e.g. after deleting last grade)', () => {
    const res = computeSubjectGrades(makeSubject(), []);
    expect(res.saAvg).toBeNull();
    expect(res.exAvg).toBeNull();
    expect(res.exactAvg).toBeNull();
    expect(res.finalGrade).toBeNull();
    expect(res.effectiveGrade).toBeNull();
    expect(res.gradeCount).toBe(0);
    expect(res.usedMode).toBe('empty');
  });

  it('safely falls back when custom weights are degenerate (0:0)', () => {
    const sub = makeSubject({ weightSA: 0, weightEx: 0 });
    const res = computeSubjectGrades(sub, [
      { type: 'SA', value: 2 },
      { type: 'EX', value: 4 },
    ]);
    expect(Number.isNaN(res.exactAvg)).toBe(false);
    expect(res.exactAvg).toBe(3);
    expect(res.finalGrade).toBe(3);
  });
});

describe('BayFSO § 35 Abs. 1 Abschlussprüfung calculation', () => {
  it('favors Prüfungsnote on n,5 tie when no oral exam confirms JFN', () => {
    const res = computeExamFinalGrade(2, 3, null);
    expect(res.pruefungsNote).toBe(3);
    expect(res.finalGrade).toBe(3);
    expect(res.tieBreakerApplied).toBe('pruefungsnote');
  });

  it('rounds Prüfungsnote first and lets JFN win on n,5 tie when oral === JFN', () => {
    // JFN=2, schriftlich=4, mündlich=2 -> PN = round((8+2)/3 = 3.333) = 3 -> avg(2,3)=2.5 -> oral===JFN -> 2
    const r1 = computeExamFinalGrade(2, 4, 2);
    expect(r1.pruefungsNote).toBe(3);
    expect(r1.finalGrade).toBe(2);
    expect(r1.tieBreakerApplied).toBe('jfn_confirmed_by_oral');

    // JFN=4, schriftlich=2, mündlich=4 -> PN = round((4+4)/3 = 2.667) = 3 -> avg(4,3)=3.5 -> oral===JFN -> 4
    const r2 = computeExamFinalGrade(4, 2, 4);
    expect(r2.pruefungsNote).toBe(3);
    expect(r2.finalGrade).toBe(4);
    expect(r2.tieBreakerApplied).toBe('jfn_confirmed_by_oral');
  });

  it('computes exact integer mean when JFN + PN is even', () => {
    // JFN=2, schriftlich=4, mündlich=3 -> PN = round(11/3 = 3.667) = 4 -> avg(2,4) = 3
    const res = computeExamFinalGrade(2, 4, 3);
    expect(res.pruefungsNote).toBe(4);
    expect(res.finalGrade).toBe(3);
    expect(res.tieBreakerApplied).toBe('none');
  });

  it('rounds the n,5 midpoint toward the deciding grade when |JFN - PN| >= 3 and odd', () => {
    // (2 + 5)/2 = 3.5 -> PN (5) tips 3.5 to 4 (NOT 5!)
    expect(computeExamFinalGrade(2, 5, null)).toEqual({
      pruefungsNote: 5,
      finalGrade: 4,
      tieBreakerApplied: 'pruefungsnote',
    });
    // (4 + 1)/2 = 2.5 -> PN (1) tips 2.5 to 2 (NOT 1!)
    expect(computeExamFinalGrade(4, 1, null)).toEqual({
      pruefungsNote: 1,
      finalGrade: 2,
      tieBreakerApplied: 'pruefungsnote',
    });
    // (1 + 6)/2 = 3.5 -> PN (6) tips 3.5 to 4
    expect(computeExamFinalGrade(1, 6, null)).toEqual({
      pruefungsNote: 6,
      finalGrade: 4,
      tieBreakerApplied: 'pruefungsnote',
    });
    // JFN=1, written=6, oral=1 -> PN = round(13/3 = 4.333) = 4 -> (1+4)/2 = 2.5 -> oral===JFN tips 2.5 to 2 (NOT 1!)
    expect(computeExamFinalGrade(1, 6, 1)).toEqual({
      pruefungsNote: 4,
      finalGrade: 2,
      tieBreakerApplied: 'jfn_confirmed_by_oral',
    });
  });
});

describe('View summaries, cross-year Σ deduplication, exam compliance & promotion checks', () => {
  it('deduplicates continuing subjects in Σ (Y2 supersedes Y1; Y1 acts as labeled prognosis if Y2 empty)', () => {
    const y1Closed = makeSubject({ id: 'de', schoolYear: 1, name: 'Deutsch', closesInYear1: true });
    const bwpY1 = makeSubject({ id: 'bwp-1', templateKey: 'bwp', schoolYear: 1, name: 'BWP', isExamEligible: true, isExamSubject: true, weeklyHours: 2 });
    const bwpY2 = makeSubject({ id: 'bwp-2', templateKey: 'bwp', schoolYear: 2, name: 'BWP', isExamEligible: true, isExamSubject: true, weeklyHours: 2 });
    const datY1 = makeSubject({ id: 'dat-1', templateKey: 'datenanalyse', schoolYear: 1, name: 'Datenanalyse', isExamEligible: true, isExamSubject: true, weeklyHours: 3 });
    const datY2 = makeSubject({ id: 'dat-2', templateKey: 'datenanalyse', schoolYear: 2, name: 'Datenanalyse', isExamEligible: true, isExamSubject: true, weeklyHours: 2 });

    const subjects = [y1Closed, bwpY1, bwpY2, datY1, datY2];
    const gradesBySubject: Record<string, GradeEntry[]> = {
      de: [makeGrade('de', 'SA', 2)],
      'bwp-1': [makeGrade('bwp-1', 'SA', 4)], // superseded by bwp-2
      'bwp-2': [makeGrade('bwp-2', 'SA', 1)],
      'dat-1': [makeGrade('dat-1', 'SA', 2)], // prognosis fallback since dat-2 empty
      'dat-2': [],
    };

    const summary = computeViewSummary('all', subjects, gradesBySubject);
    // Counted subjects in Σ: de(2), bwp-2(1), dat-1(2, prognosis) -> (2+1+2)/3 = 1.666 -> truncated 1.66
    expect(summary.ratedSubjectCount).toBe(3);
    expect(summary.overallAvg).toBe(1.66);
    expect(summary.wordVerdict).toBe('gut');
    // Exam subjects in Σ: bwp-2(1), dat-1(2) -> 1.50
    expect(summary.examSubjectsAvg).toBe(1.5);
    expect(summary.ratedExamSubjectCount).toBe(2);
    expect(summary.usedPrognosisCount).toBe(1);
  });

  it('evaluates 4 Fächer / min. 10h exam compliance on Year-2 graduation subjects', () => {
    const subjects = [
      makeSubject({ id: 'bwp-1', templateKey: 'bwp', schoolYear: 1, weeklyHours: 2, isExamEligible: true, isExamSubject: true }),
      makeSubject({ id: 'bwp-2', templateKey: 'bwp', schoolYear: 2, weeklyHours: 2, isExamEligible: true, isExamSubject: true }),
      makeSubject({ id: 'dat-2', templateKey: 'datenanalyse', schoolYear: 2, weeklyHours: 2, isExamEligible: true, isExamSubject: true }),
      makeSubject({ id: 'kis-2', templateKey: 'ki-systementwicklung', schoolYear: 2, weeklyHours: 4, isExamEligible: true, isExamSubject: true }),
      makeSubject({ id: 'swe-2', templateKey: 'softwareentwicklung', schoolYear: 2, weeklyHours: 3, isExamEligible: true, isExamSubject: true }),
    ];

    const compliance = evaluateExamCompliance(subjects);
    expect(compliance.selectedCount).toBe(4);
    expect(compliance.totalWeeklyHours).toBe(11);
    expect(compliance.isCompliant).toBe(true);
  });

  it('applies § 20 promotion rules in 1. SJ and § 35 graduation rules (incl. Y1-closed) in 2. SJ & Σ', () => {
    const y1Closed = makeSubject({ id: 'm1', schoolYear: 1, closesInYear1: true, name: 'Mathe I' });
    const y1Exam = makeSubject({ id: 'bwp-1', templateKey: 'bwp', schoolYear: 1, isExamSubject: true, name: 'BWP' });
    const y2Exam = makeSubject({ id: 'bwp-2', templateKey: 'bwp', schoolYear: 2, isExamSubject: true, name: 'BWP' });
    const y2Other = makeSubject({ id: 'bp-2', schoolYear: 2, name: 'Betriebspsychologie' });
    const mathe2Archived = makeSubject({ id: 'm2', templateKey: 'mathematik-2', schoolYear: 2, archived: true, name: 'Mathe II' });

    const subjects = [y1Closed, y1Exam, y2Exam, y2Other, mathe2Archived];
    const comps = {
      m1: computeSubjectGrades(y1Closed, [{ type: 'SA', value: 5 }]),
      'bwp-1': computeSubjectGrades(y1Exam, [{ type: 'SA', value: 5 }]),
      'bwp-2': computeSubjectGrades(y2Exam, [{ type: 'SA', value: 5 }]),
      'bp-2': computeSubjectGrades(y2Other, [{ type: 'SA', value: 5 }]),
      m2: computeSubjectGrades(mathe2Archived, [{ type: 'SA', value: 6 }]),
    };

    // In 1. SJ: only m1 (5) & bwp-1 (5) -> 2x Note 5 -> endangered
    expect(evaluatePromotionStatus('1', subjects, comps).level).toBe('danger');

    // If only bwp-1 has 5 and m1 has 2 in 1. SJ -> warning only, NOT danger (exam > 4 rule does NOT fail 1. SJ!)
    const compsY1Single5 = {
      ...comps,
      m1: computeSubjectGrades(y1Closed, [{ type: 'SA', value: 2 }]),
    };
    expect(evaluatePromotionStatus('1', subjects, compsY1Single5).level).toBe('warning');

    // All grades <= 4 in 1. SJ -> ok
    const compsY1AllGood = {
      ...compsY1Single5,
      'bwp-1': computeSubjectGrades(y1Exam, [{ type: 'SA', value: 4 }]),
    };
    expect(evaluatePromotionStatus('1', subjects, compsY1AllGood).level).toBe('ok');

    // In 2. SJ: bwp-2 is an exam subject with 5 -> danger even though archived Mathe II (6) is ignored
    const compsY2Exam5 = {
      ...comps,
      'bp-2': computeSubjectGrades(y2Other, [{ type: 'SA', value: 2 }]),
    };
    const y2Status = evaluatePromotionStatus('2', subjects, compsY2Exam5);
    expect(y2Status.level).toBe('danger');
    expect(y2Status.reasons.some((r) => r.includes('Abschlussfach'))).toBe(true);

    // In Σ: m1 (Y1-closed, 5) + bp-2 (Y2, 5) combined -> 2x Note 5 -> danger even when bwp-2 is 2
    const compsCombinedTwo5 = {
      ...comps,
      'bwp-2': computeSubjectGrades(y2Exam, [{ type: 'SA', value: 2 }]),
    };
    expect(evaluatePromotionStatus('all', subjects, compsCombinedTwo5).level).toBe('danger');
  });
});

describe('pointsToGrade (Technikerschule percentage key)', () => {
  it('converts achieved/max points with default 92/81/67/50/30 thresholds', () => {
    expect(pointsToGrade(92, 100)).toEqual({ percent: 92, grade: 1 });
    expect(pointsToGrade(91.9, 100)).toEqual({ percent: 91.9, grade: 2 });
    expect(pointsToGrade(81, 100)).toEqual({ percent: 81, grade: 2 });
    expect(pointsToGrade(67, 100)).toEqual({ percent: 67, grade: 3 });
    expect(pointsToGrade(50, 100)).toEqual({ percent: 50, grade: 4 });
    expect(pointsToGrade(30, 100)).toEqual({ percent: 30, grade: 5 });
    expect(pointsToGrade(29, 100)).toEqual({ percent: 29, grade: 6 });
  });

  it('guards against degenerate inputs (max <= 0, negative achieved, bonus > 100%)', () => {
    expect(pointsToGrade(10, 0)).toBeNull();
    expect(pointsToGrade(10, -20)).toBeNull();
    expect(pointsToGrade(-1, 50)).toBeNull();
    expect(pointsToGrade(55, 50)).toEqual({ percent: 110, grade: 1 });
  });

  it('compares raw percentage against thresholds before rounding for display', () => {
    // 80 / 87 = 91.9540...% (< 92%) -> must be grade 2, not grade 1
    const res = pointsToGrade(80, 87);
    expect(res?.grade).toBe(2);
  });
});
