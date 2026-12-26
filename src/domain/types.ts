import type { SchoolSettings } from './schoolSettings';

export type SchoolYear = 1 | 2;
export type ViewScope = '1' | '2' | 'all';
export type GradeType = 'SA' | 'EX';
export type SubjectCategory = 'pflicht' | 'wahlpflicht' | 'zusatz';

export interface GradingKeyThresholds {
  grade1: number;
  grade2: number;
  grade3: number;
  grade4: number;
  grade5: number;
}

export interface SubjectTemplate {
  templateKey: string;
  schoolYear: SchoolYear;
  name: string;
  shortName: string;
  category: SubjectCategory;
  weeklyHours: number;
  closesInYear1: boolean;
  isPromotionSubject: boolean;
  isExamEligible: boolean;
  weightSA: number;
  weightEx: number;
  sortOrder: number;
}

export interface Subject {
  id: string;
  ownerId: string;
  templateKey: string | null;
  schoolYear: SchoolYear;
  name: string;
  shortName: string;
  category: SubjectCategory;
  weeklyHours: number;
  closesInYear1: boolean;
  isPromotionSubject: boolean;
  isExamEligible: boolean;
  isExamSubject: boolean;
  weightSA: number;
  weightEx: number;
  sortOrder: number;
  archived: boolean;
  examWrittenGrade: number | null;
  examOralGrade: number | null;
  computedSaAvg: number | null;
  computedExAvg: number | null;
  computedExactAvg: number | null;
  computedFinalGrade: number | null;
  computedExamFinalGrade: number | null;
  gradeCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface GradeEntry {
  id: string;
  ownerId: string;
  subjectId: string;
  schoolYear: SchoolYear;
  type: GradeType;
  value: number;
  title: string;
  date: string;
  achievedPoints: number | null;
  maxPoints: number | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export type WordVerdict =
  | 'sehr gut'
  | 'gut'
  | 'befriedigend'
  | 'ausreichend'
  | 'nicht bestanden';

export interface SummaryMetrics {
  scope: ViewScope;
  overallAvg: number | null;
  exactTrendAvg: number | null;
  wordVerdict: WordVerdict | null;
  examSubjectsAvg: number | null;
  ratedSubjectCount: number;
  totalSubjectCount: number;
  ratedExamSubjectCount: number;
  totalExamSubjectCount: number;
  usedPrognosisCount: number;
}

export interface AcademicProfile {
  ownerId: string;
  activeSchoolYear: ViewScope;
  gradingKeyThresholds: GradingKeyThresholds;
  seededYears: SchoolYear[];
  seededCalendarPacks?: string[];
  summaryYear1: SummaryMetrics | null;
  summaryYear2: SummaryMetrics | null;
  summaryCertificate: SummaryMetrics | null;
  /** Only once changed in the setup; until then the defaults apply. */
  school?: SchoolSettings;
  updatedAt: string;
}

export type TieBreakerMode = 'none' | 'pruefungsnote' | 'jfn_confirmed_by_oral';

export interface SubjectComputation {
  saAvg: number | null;
  exAvg: number | null;
  exactAvg: number | null;
  finalGrade: number | null;
  pruefungsNote: number | null;
  examFinalGrade: number | null;
  effectiveGrade: number | null;
  tieBreakerApplied: TieBreakerMode;
  saCount: number;
  exCount: number;
  gradeCount: number;
  usedMode: 'empty' | 'sa_only' | 'ex_only' | 'weighted';
}

export interface ExamComplianceStatus {
  selectedCount: number;
  requiredCount: number;
  totalWeeklyHours: number;
  requiredWeeklyHours: number;
  nonEligibleNames: string[];
  isCompliant: boolean;
}

export interface PromotionStatus {
  level: 'ok' | 'warning' | 'danger' | 'empty';
  headline: string;
  reasons: string[];
}

export interface ScopeSubjectRow {
  subject: Subject;
  computation: SubjectComputation;
  /** Only year 1 has grades so far. */
  isPrognosis: boolean;
  /** Final view only, for a subject taught in both years: what its grade is made of. */
  yearAverages?: { year1: number | null; year2: number | null };
}
