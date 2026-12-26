import { describe, expect, it } from 'vitest';
import { DEFAULT_GRADING_KEY } from '../domain/curriculum';
import type { AcademicProfile, GradeEntry, Subject } from '../domain/types';
import {
  buildExamSubjectSyncUpdates,
  buildRecomputedSubjectPatch,
  buildUpdatedProfileSnapshot,
  clampFinite,
  makeCustomSubjectId,
  makeSeededSubjectId,
  sanitizeGradePoints,
} from '../services/gradeRepository';

function makeSubject(overrides: Partial<Subject> = {}): Subject {
  return {
    id: overrides.id ?? 'sub-1',
    ownerId: 'uid-1',
    templateKey: overrides.templateKey ?? null,
    schoolYear: overrides.schoolYear ?? 1,
    name: overrides.name ?? 'BIO',
    shortName: overrides.shortName ?? 'BIO',
    category: 'pflicht',
    weeklyHours: 2,
    closesInYear1: overrides.closesInYear1 ?? false,
    isPromotionSubject: true,
    isExamEligible: true,
    isExamSubject: overrides.isExamSubject ?? false,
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
  };
}

function makeProfile(): AcademicProfile {
  return {
    ownerId: 'uid-1',
    activeSchoolYear: '1',
    gradingKeyThresholds: DEFAULT_GRADING_KEY,
    seededYears: [1, 2],
    summaryYear1: null,
    summaryYear2: null,
    summaryCertificate: null,
    updatedAt: '2026-12-23T00:00:00.000Z',
  };
}

describe('gradeRepository pure batch helpers', () => {
  it('recomputes persisted subject metrics on grade add and resets to null when last grade is deleted', () => {
    const sub = makeSubject({ id: 's1' });
    const grade: GradeEntry = {
      id: 'g1',
      ownerId: 'uid-1',
      subjectId: 's1',
      schoolYear: 1,
      type: 'SA',
      value: 2,
      title: '1. Schulaufgabe',
      date: '2026-12-20',
      achievedPoints: null,
      maxPoints: null,
      note: null,
      createdAt: '2026-12-23T00:00:00.000Z',
      updatedAt: '2026-12-23T00:00:00.000Z',
    };

    const withGrade = buildRecomputedSubjectPatch(sub, [grade], '2026-12-23T10:00:00.000Z');
    expect(withGrade.computedSaAvg).toBe(2);
    expect(withGrade.computedExactAvg).toBe(2);
    expect(withGrade.computedFinalGrade).toBe(2);
    expect(withGrade.gradeCount).toBe(1);

    const afterDelete = buildRecomputedSubjectPatch(sub, [], '2026-12-23T10:05:00.000Z');
    expect(afterDelete.computedSaAvg).toBeNull();
    expect(afterDelete.computedExAvg).toBeNull();
    expect(afterDelete.computedExactAvg).toBeNull();
    expect(afterDelete.computedFinalGrade).toBeNull();
    expect(afterDelete.computedExamFinalGrade).toBeNull();
    expect(afterDelete.gradeCount).toBe(0);
  });

  it('synchronizes isExamSubject across both Year 1 and Year 2 records sharing a templateKey', () => {
    const y1Bio = makeSubject({ id: 'bio-y1', templateKey: 'bio', schoolYear: 1, isExamSubject: false });
    const y2Bio = makeSubject({ id: 'bio-y2', templateKey: 'bio', schoolYear: 2, isExamSubject: false });
    const other = makeSubject({ id: 'ml-y1', templateKey: 'maschinelles-lernen', schoolYear: 1 });

    const targets = buildExamSubjectSyncUpdates('bio-y1', true, [y1Bio, y2Bio, other]);
    expect(targets.map((t) => ({ id: t.id, isExamSubject: t.isExamSubject }))).toEqual([
      { id: 'bio-y1', isExamSubject: true },
      { id: 'bio-y2', isExamSubject: true },
    ]);
  });

  it('persists updated Year 1, Year 2, and Certificate summary snapshots on AcademicProfile', () => {
    const sub1 = makeSubject({ id: 'de', schoolYear: 1, closesInYear1: true, isExamSubject: false });
    const sub2 = makeSubject({ id: 'bio-2', templateKey: 'bio', schoolYear: 2, isExamSubject: true });
    const grades: GradeEntry[] = [
      {
        id: 'g1',
        ownerId: 'uid-1',
        subjectId: 'de',
        schoolYear: 1,
        type: 'SA',
        value: 2,
        title: 'SA 1',
        date: '2026-12-20',
        achievedPoints: null,
        maxPoints: null,
        note: null,
        createdAt: '2026-12-23T00:00:00.000Z',
        updatedAt: '2026-12-23T00:00:00.000Z',
      },
      {
        id: 'g2',
        ownerId: 'uid-1',
        subjectId: 'bio-2',
        schoolYear: 2,
        type: 'SA',
        value: 1,
        title: 'SA 1',
        date: '2026-12-21',
        achievedPoints: null,
        maxPoints: null,
        note: null,
        createdAt: '2026-12-23T00:00:00.000Z',
        updatedAt: '2026-12-23T00:00:00.000Z',
      },
    ];

    const updated = buildUpdatedProfileSnapshot(
      'uid-1',
      makeProfile(),
      [sub1, sub2],
      grades,
      '2026-12-23T12:00:00.000Z'
    );
    expect(updated.ownerId).toBe('uid-1');
    expect(updated.summaryYear1?.overallAvg).toBe(2);
    expect(updated.summaryYear2?.overallAvg).toBe(1);
    expect(updated.summaryCertificate?.overallAvg).toBe(1);
    expect(updated.summaryCertificate?.wordVerdict).toBe('sehr gut');
  });

  it('namespaces both seeded and custom subject IDs under the owning UID', () => {
    expect(makeSeededSubjectId('uid-1', 1, 'bio')).toBe('uid-1_y1_bio');
    expect(makeCustomSubjectId('uid-1', 'abc123')).toBe('uid-1_custom_abc123');
  });

  it('sanitizes grade points to firestore.rules bounds and guards NaN clamps', () => {
    expect(sanitizeGradePoints(42, 50)).toEqual({ achievedPoints: 42, maxPoints: 50 });
    expect(sanitizeGradePoints(12000, 100)).toEqual({ achievedPoints: null, maxPoints: null });
    expect(sanitizeGradePoints(0.2, 0.2)).toEqual({ achievedPoints: null, maxPoints: null });
    expect(sanitizeGradePoints(Number.NaN, 50)).toEqual({ achievedPoints: null, maxPoints: null });
    expect(clampFinite(Number.NaN, 1, 6, 4)).toBe(4);
    expect(clampFinite(9, 1, 6, 4)).toBe(6);
  });
});
