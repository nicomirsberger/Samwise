import { schoolSettings } from './schoolSettings';
import type {
  GradeEntry,
  ScopeSubjectRow,
  Subject,
  ViewScope,
} from './types';

export type SubjectGroup = {
  id: 'exam' | 'other' | 'year2' | 'year1' | 'uncounted';
  title: string | null;
  rows: ScopeSubjectRow[];
};

/** The tabs above the grades. The certificate only exists on screen, it is not a stored view. */
export type GradesTab = ViewScope | 'certificate';

/**
 * The subject list in sections. The exam subjects need no title; the one named in the
 * setup follows them without counting, so that its grade can be found there too.
 */
export function groupSubjectRows(
  scope: ViewScope,
  rows: ScopeSubjectRow[],
  certificate: ScopeSubjectRow[] = []
): SubjectGroup[] {
  if (scope === 'all') {
    if (rows.length === 0) return [];
    const uncounted = schoolSettings().uncounted.trim().toLowerCase();
    const extra = certificate.filter(
      ({ subject }) =>
        subject.schoolYear === 2 &&
        uncounted !== '' &&
        subject.name.toLowerCase().startsWith(uncounted) &&
        !rows.some((row) => row.subject.id === subject.id)
    );
    const groups: SubjectGroup[] = [
      { id: 'exam', title: null, rows },
      { id: 'uncounted', title: 'Zählt nicht mit', rows: extra },
    ];
    return groups.filter((group) => group.rows.length > 0);
  }
  const { finals } = schoolSettings();
  const exam = rows.filter((row) => finals && row.subject.isExamSubject);
  const other = rows.filter((row) => !exam.includes(row));
  const groups: SubjectGroup[] = [
    { id: 'exam', title: 'Abschlussfächer', rows: exam },
    { id: 'other', title: exam.length > 0 ? 'Weitere Fächer' : null, rows: other },
  ];
  return groups.filter((group) => group.rows.length > 0);
}

/** The certificate: what year 2 ends with, and what was completed in year 1. */
export function groupCertificateRows(rows: ScopeSubjectRow[]): SubjectGroup[] {
  const counted = rows.filter((row) => row.subject.isPromotionSubject);
  const groups: SubjectGroup[] = [
    { id: 'year2', title: '2. Schuljahr', rows: counted.filter((r) => r.subject.schoolYear === 2) },
    {
      id: 'year1',
      title: 'Im 1. Jahr abgeschlossen',
      rows: counted.filter((r) => r.subject.schoolYear === 1),
    },
    {
      id: 'uncounted',
      title: 'Zählt nicht mit',
      rows: rows.filter((row) => !row.subject.isPromotionSubject),
    },
  ];
  return groups.filter((group) => group.rows.length > 0);
}

/** Year 1 is over as soon as a subject still in use has a grade in year 2. */
export function hasYear2Grades(
  subjects: Subject[],
  gradesBySubject: Record<string, GradeEntry[]>
): boolean {
  return subjects.some(
    (s) => !s.archived && s.schoolYear === 2 && (gradesBySubject[s.id]?.length ?? 0) > 0
  );
}

/**
 * The grade can no longer change: both parts of the exam are graded (an oral grade could still
 * change the result), or it belongs to year 1 and year 2 already has grades. A year 1 grade that
 * only stands in as a forecast is never fixed.
 */
export function isFixedGrade(row: ScopeSubjectRow, year2HasGrades: boolean): boolean {
  if (row.computation.effectiveGrade === null) return false;
  if (row.computation.examFinalGrade !== null && row.subject.examOralGrade !== null) return true;
  return !row.isPrognosis && row.subject.schoolYear === 1 && year2HasGrades;
}
