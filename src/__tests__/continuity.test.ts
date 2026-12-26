import { describe, expect, it } from 'vitest';
import { findContinuation, isContinuationPair } from '../domain/continuity';
import { computeSubjectGrades, resolveScopeSubjectRows } from '../domain/grading';
import type { GradeEntry, Subject, SubjectComputation } from '../domain/types';
import { buildExamSubjectSyncUpdates } from '../services/gradeRepository';

function makeSubject(overrides: Partial<Subject>): Subject {
  return {
    id: 'sub',
    ownerId: 'uid-1',
    templateKey: null,
    schoolYear: 1,
    name: 'Englisch',
    shortName: 'EN',
    category: 'pflicht',
    weeklyHours: 2,
    closesInYear1: false,
    isPromotionSubject: true,
    isExamEligible: true,
    isExamSubject: false,
    weightSA: 2,
    weightEx: 1,
    sortOrder: 1,
    archived: false,
    examWrittenGrade: null,
    examOralGrade: null,
    computedSaAvg: null,
    computedExAvg: null,
    computedExactAvg: null,
    computedFinalGrade: null,
    computedExamFinalGrade: null,
    gradeCount: 0,
    createdAt: '2026-12-23T00:00:00.000Z',
    updatedAt: '2026-12-23T00:00:00.000Z',
    ...overrides,
  };
}

function makeGrade(subject: Subject, value: number): GradeEntry {
  return {
    id: `g-${subject.id}`,
    ownerId: 'uid-1',
    subjectId: subject.id,
    schoolYear: subject.schoolYear,
    type: 'SA',
    value,
    title: 'Schulaufgabe',
    date: '2026-12-20',
    achievedPoints: null,
    maxPoints: null,
    note: null,
    createdAt: '2026-12-23T00:00:00.000Z',
    updatedAt: '2026-12-23T00:00:00.000Z',
  };
}

const y1 = makeSubject({ id: 'en-1' });
const y2 = makeSubject({ id: 'en-2', schoolYear: 2, name: ' englisch ' });
const closedY1 = { ...y1, closesInYear1: true };
const g = { [y1.id]: [makeGrade(y1, 5)], [y2.id]: [makeGrade(y2, 2)] };
const onlyY1: Record<string, SubjectComputation> = {
  [y1.id]: computeSubjectGrades(y1, g[y1.id]),
};
const bothYears: Record<string, SubjectComputation> = {
  ...onlyY1,
  [y2.id]: computeSubjectGrades(y2, g[y2.id]),
};

describe('isContinuationPair', () => {
  it('matches normalised names across year 1 and year 2', () => {
    const spaced = { ...y1, name: 'Deutsch   als  Zweitsprache' };
    const other = { ...y2, name: ' deutsch als zweitsprache' };
    expect(isContinuationPair(spaced, other)).toBe(true);
    expect(isContinuationPair(y1, y2)).toBe(true);
  });

  it('matches an equal templateKey despite different names', () => {
    expect(
      isContinuationPair(
        { ...y1, templateKey: 'en', name: 'A' },
        { ...y2, templateKey: 'en', name: 'B' }
      )
    ).toBe(true);
  });

  it('links by name when only one side has a templateKey', () => {
    expect(isContinuationPair({ ...y1, templateKey: 'en' }, y2)).toBe(true);
    expect(isContinuationPair(y1, { ...y2, templateKey: 'en' })).toBe(true);
  });

  it('never links two different templateKeys, even with the same name', () => {
    expect(isContinuationPair({ ...y1, templateKey: 'en' }, { ...y2, templateKey: 'en2' })).toBe(false);
  });

  it('does not link empty names', () => {
    expect(isContinuationPair({ ...y1, name: '' }, { ...y2, name: '   ' })).toBe(false);
  });

  it('rejects closing subjects, wrong years and different subjects', () => {
    expect(isContinuationPair(closedY1, y2)).toBe(false);
    expect(isContinuationPair(y2, y1)).toBe(false);
    expect(isContinuationPair(y1, { ...y2, name: 'Deutsch' })).toBe(false);
  });
});

describe('continuing subjects', () => {
  const exam = [
    { ...y1, isExamSubject: true },
    { ...y2, isExamSubject: true },
  ];

  it('averages both years of an exam subject', () => {
    const rows = resolveScopeSubjectRows('all', exam, bothYears);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      subject: { id: y2.id },
      isPrognosis: false,
      yearAverages: { year1: 5, year2: 2 },
      computation: { exactAvg: 3.5, finalGrade: 3 },
    });
  });

  it('uses year 1 alone while year 2 has no grades', () => {
    expect(resolveScopeSubjectRows('all', exam, onlyY1)).toMatchObject([
      { isPrognosis: true, computation: { exactAvg: 5 } },
    ]);
  });

  it('takes year 1 along although it was entered as closing', () => {
    const rows = resolveScopeSubjectRows('all', [closedY1, exam[1]], bothYears);
    expect(rows.map((row) => row.computation.exactAvg)).toEqual([3.5]);
  });

  it('leaves out every other subject', () => {
    expect(resolveScopeSubjectRows('all', [y1, y2], bothYears)).toEqual([]);
  });

  it('ignores archived subjects', () => {
    expect(findContinuation(y1, [y1, y2])).toEqual(y2);
    expect(findContinuation(y2, [y1, y2])).toEqual(y1);
    expect(findContinuation(y1, [y1, { ...y2, archived: true }])).toBeNull();
  });

  it('prefers the templateKey partner over a namesake', () => {
    const keyed1 = { ...y1, templateKey: 'en' };
    const keyed2 = { ...y2, id: 'keyed', templateKey: 'en', name: 'English' };
    expect(findContinuation(keyed1, [keyed1, y2, keyed2])).toEqual(keyed2);
  });

  it('synchronizes the exam flag across a pair linked by name', () => {
    expect(buildExamSubjectSyncUpdates(y2.id, true, [y1, y2])).toHaveLength(2);
    expect(buildExamSubjectSyncUpdates(y1.id, true, [y1, y2])).toHaveLength(2);
    expect(buildExamSubjectSyncUpdates(y2.id, true, [closedY1, y2])).toHaveLength(1);
  });
});
