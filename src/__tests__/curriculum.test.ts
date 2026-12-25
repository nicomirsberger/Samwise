import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GRADING_KEY,
  INITIAL_SUBJECT_TEMPLATES,
  createInitialSubjectsForUser,
  subjectFromTemplate,
} from '../domain/curriculum';
import type { SubjectTemplate } from '../domain/types';

describe('Public curriculum defaults & subject helpers', () => {
  it('provides classic Technikerschule percentage grading key defaults', () => {
    expect(DEFAULT_GRADING_KEY).toEqual({
      grade1: 92,
      grade2: 81,
      grade3: 67,
      grade4: 50,
      grade5: 30,
    });
  });

  it('ships with an empty initial subject list for the public edition', () => {
    const now = '2026-12-23T12:00:00.000Z';
    expect(INITIAL_SUBJECT_TEMPLATES).toEqual([]);
    expect(createInitialSubjectsForUser('user-123', now)).toEqual([]);
  });

  it('builds a full subject record from a template and applies optional overrides', () => {
    const template: SubjectTemplate = {
      templateKey: 'softwareentwicklung',
      schoolYear: 2,
      name: 'Softwareentwicklung',
      shortName: 'SWE',
      category: 'pflicht',
      weeklyHours: 4,
      closesInYear1: false,
      isPromotionSubject: true,
      isExamEligible: true,
      weightSA: 2,
      weightEx: 1,
      sortOrder: 10,
    };

    const now = '2026-12-23T12:00:00.000Z';
    const created = subjectFromTemplate(template, 'user-123', now, {
      weeklyHours: 3,
      isExamSubject: true,
      archived: false,
    });

    expect(created).toEqual({
      ownerId: 'user-123',
      templateKey: 'softwareentwicklung',
      schoolYear: 2,
      name: 'Softwareentwicklung',
      shortName: 'SWE',
      category: 'pflicht',
      weeklyHours: 3,
      closesInYear1: false,
      isPromotionSubject: true,
      isExamEligible: true,
      isExamSubject: true,
      weightSA: 2,
      weightEx: 1,
      sortOrder: 10,
      archived: false,
      examWrittenGrade: null,
      examOralGrade: null,
      computedSaAvg: null,
      computedExAvg: null,
      computedExactAvg: null,
      computedFinalGrade: null,
      computedExamFinalGrade: null,
      gradeCount: 0,
      createdAt: now,
      updatedAt: now,
    });
  });
});
