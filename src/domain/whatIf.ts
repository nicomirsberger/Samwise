import {
  combineYears,
  computeExamFinalGrade,
  computeSubjectGrades,
  computeViewSummary,
  evaluatePromotionStatus,
  examSubjectPairs,
  groupGradesBySubject,
  resolveScopeSubjectRows,
} from './grading';
import type {
  GradeEntry,
  GradeType,
  PromotionStatus,
  ScopeSubjectRow,
  Subject,
  SubjectComputation,
  SummaryMetrics,
  TieBreakerMode,
  ViewScope,
} from './types';

export type ReverseResult =
  | { kind: 'grade'; worst: number }
  | { kind: 'reached' }
  | { kind: 'impossible' };

/** Schlechteste nächste Note, mit der die Jahresfortgangsnote noch `target` oder besser ist. */
export function worstSufficientGrade(
  subject: Subject,
  grades: Pick<GradeEntry, 'type' | 'value'>[],
  target: number,
  type: GradeType,
  /** The same subject in year 1, if both years count together. */
  year1: SubjectComputation | null = null
): ReverseResult {
  for (let value = 6; value >= 1; value--) {
    const own = computeSubjectGrades(subject, [...grades, { type, value }]);
    const { finalGrade } = combineYears(subject, year1, own);
    if (finalGrade !== null && finalGrade <= target) {
      return value === 6 ? { kind: 'reached' } : { kind: 'grade', worst: value };
    }
  }
  return { kind: 'impossible' };
}

export type HypotheticalGrade = { id: string; subjectId: string; type: GradeType; value: number };

export type ScenarioState = { summary: SummaryMetrics; promotion: PromotionStatus };

export type ScenarioComparison = {
  before: ScenarioState;
  after: ScenarioState;
  changed: {
    subject: Subject;
    before: SubjectComputation;
    after: SubjectComputation;
    /** Final view only: `before` is the year 1 result, because year 2 has no grades yet. */
    beforeIsPrognosis: boolean;
  }[];
  promotionChanged: boolean;
};

/** Subjects of the view that can take an imagined grade; in the final view only exam subjects. */
export function scenarioSubjects(scope: ViewScope, subjects: Subject[]): Subject[] {
  const inView =
    scope === 'all'
      ? examSubjectPairs(subjects).map(({ subject }) => subject)
      : subjects.filter((s) => !s.archived && String(s.schoolYear) === scope);
  return inView
    .sort(
      (a, b) =>
        a.schoolYear - b.schoolYear ||
        a.sortOrder - b.sortOrder ||
        a.name.localeCompare(b.name, 'de')
    );
}

function evaluateScenario(
  scope: ViewScope,
  subjects: Subject[],
  gradesBySubject: Record<string, GradeEntry[]>
): ScenarioState & { rows: ScopeSubjectRow[] } {
  const computations = Object.fromEntries(
    subjects.map((s) => [s.id, computeSubjectGrades(s, gradesBySubject[s.id] ?? [])])
  );
  return {
    rows: resolveScopeSubjectRows(scope, subjects, computations),
    summary: computeViewSummary(scope, subjects, gradesBySubject),
    promotion: evaluatePromotionStatus(scope, subjects, computations),
  };
}

/** Compares the view without and with the imagined grades. The real grades stay untouched. */
export function compareScenario(
  scope: ViewScope,
  subjects: Subject[],
  grades: GradeEntry[],
  added: HypotheticalGrade[]
): ScenarioComparison {
  const realBySubject = groupGradesBySubject(grades);
  const imagined: GradeEntry[] = added.map((g) => ({
    ...g,
    ownerId: '',
    schoolYear: subjects.find((s) => s.id === g.subjectId)?.schoolYear ?? 1,
    title: '',
    date: '',
    achievedPoints: null,
    maxPoints: null,
    note: null,
    createdAt: '',
    updatedAt: '',
  }));
  const scenarioBySubject = groupGradesBySubject([...grades, ...imagined]);

  const before = evaluateScenario(scope, subjects, realBySubject);
  const after = evaluateScenario(scope, subjects, scenarioBySubject);

  const changed = scenarioSubjects(scope, subjects)
    .map((subject) => {
      const rowOf = (rows: ScopeSubjectRow[]) => rows.find((r) => r.subject.id === subject.id)!;
      const row = rowOf(before.rows);
      return {
        subject,
        before: row.computation,
        after: rowOf(after.rows).computation,
        beforeIsPrognosis: row.isPrognosis,
      };
    })
    .filter(
      (c) => c.before.exactAvg !== c.after.exactAvg || c.before.finalGrade !== c.after.finalGrade
    );

  return {
    before: { summary: before.summary, promotion: before.promotion },
    after: { summary: after.summary, promotion: after.promotion },
    changed,
    promotionChanged: before.promotion.level !== after.promotion.level,
  };
}

export type ExamRow = {
  written: number;
  pruefungsNote: number;
  finalGrade: number;
  tieBreakerApplied: TieBreakerMode;
};

/** Endnote je schriftlicher Prüfungsnote 1 bis 6. */
export function buildExamTable(jfn: number, oral: number | null): ExamRow[] {
  return [1, 2, 3, 4, 5, 6].map((written) => ({
    written,
    ...computeExamFinalGrade(jfn, written, oral),
  }));
}
