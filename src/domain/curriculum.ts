import type { GradingKeyThresholds, Subject, SubjectTemplate } from './types';

export const DEFAULT_GRADING_KEY: GradingKeyThresholds = {
  grade1: 92,
  grade2: 81,
  grade3: 67,
  grade4: 50,
  grade5: 30,
};

/**
 * Public edition ships with no hardcoded school or class templates.
 * Students add their own subjects in Setup or import them from WebUntis.
 */
export const INITIAL_SUBJECT_TEMPLATES: SubjectTemplate[] = [];

export const WAHLPFLICHT_TARGET_HOURS = 18;

export function subjectFromTemplate(
  template: SubjectTemplate,
  ownerId: string,
  nowIso: string,
  overrides: Partial<Pick<Subject, 'weeklyHours' | 'isExamSubject' | 'archived'>> = {}
): Omit<Subject, 'id'> {
  return {
    ownerId,
    templateKey: template.templateKey,
    schoolYear: template.schoolYear,
    name: template.name,
    shortName: template.shortName,
    category: template.category,
    weeklyHours: overrides.weeklyHours ?? template.weeklyHours,
    closesInYear1: template.closesInYear1,
    isPromotionSubject: template.isPromotionSubject,
    isExamEligible: template.isExamEligible,
    isExamSubject: overrides.isExamSubject ?? false,
    weightSA: template.weightSA,
    weightEx: template.weightEx,
    sortOrder: template.sortOrder,
    archived: overrides.archived ?? false,
    examWrittenGrade: null,
    examOralGrade: null,
    computedSaAvg: null,
    computedExAvg: null,
    computedExactAvg: null,
    computedFinalGrade: null,
    computedExamFinalGrade: null,
    gradeCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function createInitialSubjectsForUser(
  ownerId: string,
  nowIso: string
): Omit<Subject, 'id'>[] {
  return INITIAL_SUBJECT_TEMPLATES.map((tpl) =>
    subjectFromTemplate(tpl, ownerId, nowIso)
  );
}
