import { schoolSettings } from './schoolSettings';
import { findContinuation } from './continuity';
import { DEFAULT_GRADING_KEY } from './curriculum';
import type {
  ExamComplianceStatus,
  GradeEntry,
  GradingKeyThresholds,
  PromotionStatus,
  ScopeSubjectRow,
  Subject,
  SubjectComputation,
  SummaryMetrics,
  TieBreakerMode,
  ViewScope,
  WordVerdict,
} from './types';

const EPS = 1e-9;

/**
 * BayFSO § 17 Abs. 4 Satz 3:
 * Nachkommastellen bis einschließlich n,50 werden auf die bessere Note abgerundet,
 * Nachkommastellen darüber aufgerundet.
 */
export function roundBayFsoGrade(exact: number): number {
  const floor = Math.floor(exact + EPS);
  const frac = exact - floor;
  const rounded = frac <= 0.5 + EPS ? floor : floor + 1;
  return Math.min(6, Math.max(1, rounded));
}

/**
 * BayFSO § 36 Abs. 2 Satz 1:
 * Durchschnitt wird auf zwei Dezimalstellen errechnet; übrige Dezimalstellen
 * bleiben unberücksichtigt (abgeschnitten, nicht gerundet).
 */
export function truncateTwoDecimals(value: number): number {
  return Math.floor((value + EPS) * 100) / 100;
}

export function formatGermanDecimal(value: number | null, digits = 2): string {
  if (value === null || Number.isNaN(value)) return '–';
  return value.toFixed(digits).replace('.', ',');
}

export function getWordVerdict(avg: number): WordVerdict {
  if (avg <= 1.5 + EPS) return 'sehr gut';
  if (avg <= 2.5 + EPS) return 'gut';
  if (avg <= 3.5 + EPS) return 'befriedigend';
  if (avg <= 4.5 + EPS) return 'ausreichend';
  return 'nicht bestanden';
}

/**
 * BayFSO § 35 Abs. 1:
 * - Prüfungsnote = schriftlich (oder bei mündlicher Prüfung: roundBayFso((2*schriftlich + mündlich)/3))
 * - Jahresfortgangsnote (JFN) und Prüfungsnote (PN) sind gleichwertig (1:1).
 * - Bei genau n,5 gibt die Prüfungsnote den Ausschlag, es sei denn,
 *   die mündliche Prüfung bestätigt exakt die Jahresfortgangsnote (oral === jfn).
 */
export function computeExamFinalGrade(
  jfn: number,
  written: number,
  oral: number | null
): { pruefungsNote: number; finalGrade: number; tieBreakerApplied: TieBreakerMode } {
  const pruefungsNote =
    oral === null ? written : roundBayFsoGrade((2 * written + oral) / 3);
  const sum = jfn + pruefungsNote;

  if (sum % 2 === 1) {
    const low = Math.floor(sum / 2);
    const high = low + 1;
    const jfnConfirmed = oral !== null && oral === jfn;
    const decider = jfnConfirmed ? jfn : pruefungsNote;
    const finalGrade = decider <= low ? low : high;

    return {
      pruefungsNote,
      finalGrade,
      tieBreakerApplied: jfnConfirmed ? 'jfn_confirmed_by_oral' : 'pruefungsnote',
    };
  }

  return {
    pruefungsNote,
    finalGrade: sum / 2,
    tieBreakerApplied: 'none',
  };
}

/**
 * Berechnet den exakten Fachschnitt nach der bestätigten Kategorie-Formel
 * (weightSA * ØSA + weightEx * ØEx) / (weightSA + weightEx), Sonderfall Einzelkategorie,
 * gerundet auf den BayFSO-Notenschluss sowie optional inkl. Abschlussprüfung (§ 35 FSO).
 */
export function computeSubjectGrades(
  subject: Pick<
    Subject,
    'weightSA' | 'weightEx' | 'isExamSubject' | 'examWrittenGrade' | 'examOralGrade'
  >,
  grades: Pick<GradeEntry, 'type' | 'value'>[]
): SubjectComputation {
  const saGrades = grades.filter((g) => g.type === 'SA').map((g) => g.value);
  const exGrades = grades.filter((g) => g.type === 'EX').map((g) => g.value);
  const saCount = saGrades.length;
  const exCount = exGrades.length;
  const gradeCount = saCount + exCount;

  if (gradeCount === 0) {
    return {
      saAvg: null,
      exAvg: null,
      exactAvg: null,
      finalGrade: null,
      pruefungsNote: null,
      examFinalGrade: null,
      effectiveGrade: null,
      tieBreakerApplied: 'none',
      saCount: 0,
      exCount: 0,
      gradeCount: 0,
      usedMode: 'empty',
    };
  }

  const saAvg = saCount > 0 ? saGrades.reduce((a, b) => a + b, 0) / saCount : null;
  const exAvg = exCount > 0 ? exGrades.reduce((a, b) => a + b, 0) / exCount : null;

  let exactAvg: number;
  let usedMode: SubjectComputation['usedMode'];

  if (saAvg !== null && exAvg !== null) {
    const wSA = Number.isFinite(subject.weightSA) && subject.weightSA > 0 ? subject.weightSA : 0;
    const wEx = Number.isFinite(subject.weightEx) && subject.weightEx > 0 ? subject.weightEx : 0;
    const weightSum = wSA + wEx;
    exactAvg = weightSum > 0 ? (wSA * saAvg + wEx * exAvg) / weightSum : (saAvg + exAvg) / 2;
    usedMode = 'weighted';
  } else if (saAvg !== null) {
    exactAvg = saAvg;
    usedMode = 'sa_only';
  } else {
    exactAvg = exAvg!;
    usedMode = 'ex_only';
  }

  const finalGrade = roundBayFsoGrade(exactAvg);

  if (subject.isExamSubject && subject.examWrittenGrade !== null) {
    const exam = computeExamFinalGrade(
      finalGrade,
      subject.examWrittenGrade,
      subject.examOralGrade
    );
    return {
      saAvg,
      exAvg,
      exactAvg,
      finalGrade,
      pruefungsNote: exam.pruefungsNote,
      examFinalGrade: exam.finalGrade,
      effectiveGrade: exam.finalGrade,
      tieBreakerApplied: exam.tieBreakerApplied,
      saCount,
      exCount,
      gradeCount,
      usedMode,
    };
  }

  return {
    saAvg,
    exAvg,
    exactAvg,
    finalGrade,
    pruefungsNote: null,
    examFinalGrade: null,
    effectiveGrade: finalGrade,
    tieBreakerApplied: 'none',
    saCount,
    exCount,
    gradeCount,
    usedMode,
  };
}

export function groupGradesBySubject(grades: GradeEntry[]): Record<string, GradeEntry[]> {
  const map: Record<string, GradeEntry[]> = {};
  for (const g of grades) {
    (map[g.subjectId] ??= []).push(g);
  }
  return map;
}

export function resolveScopeSubjectRows(
  scope: ViewScope,
  subjects: Subject[],
  computationsBySubjectId: Record<string, SubjectComputation>
): ScopeSubjectRow[] {
  const active = subjects
    .filter((s) => !s.archived)
    .sort((a, b) => a.schoolYear - b.schoolYear || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'de'));

  const getComp = (s: Subject): SubjectComputation =>
    computationsBySubjectId[s.id] ?? computeSubjectGrades(s, []);

  if (scope === '1') {
    return active
      .filter((s) => s.schoolYear === 1)
      .map((subject) => ({ subject, computation: getComp(subject), isPrognosis: false }));
  }

  if (scope === '2') {
    return active
      .filter((s) => s.schoolYear === 2)
      .map((subject) => ({ subject, computation: getComp(subject), isPrognosis: false }));
  }

  return examSubjectPairs(active).map((pair) => pairRow(pair, getComp));
}

type SubjectPair = { subject: Subject; year1: Subject | null };

function pairRow(
  { subject, year1 }: SubjectPair,
  getComp: (s: Subject) => SubjectComputation
): ScopeSubjectRow {
  const own = getComp(subject);
  const before = year1 ? getComp(year1) : null;
  return {
    subject,
    computation: combineYears(subject, before, own),
    isPrognosis: own.exactAvg === null && before !== null && before.exactAvg !== null,
    yearAverages: year1 ? { year1: before?.exactAvg ?? null, year2: own.exactAvg } : undefined,
  };
}

/** Every subject once: those of year 2 with their year 1 subject, then those only in year 1. */
function subjectPairs(subjects: Subject[]): SubjectPair[] {
  const active = subjects.filter((s) => !s.archived);
  const partnerOf = (y1: Subject) => findContinuation({ ...y1, closesInYear1: false }, active);
  const year1 = active.filter((s) => s.schoolYear === 1);
  return [
    ...active
      .filter((s) => s.schoolYear === 2)
      .map((subject) => ({
        subject,
        year1: year1.find((y1) => partnerOf(y1)?.id === subject.id) ?? null,
      })),
    ...year1
      .filter((y1) => partnerOf(y1) === null)
      .map((subject) => ({ subject, year1: null })),
  ];
}

/**
 * The subjects of the final exam, each once: its year 2 subject together with the same subject of
 * year 1. A marked year 1 subject without a partner stands for itself.
 */
export function examSubjectPairs(subjects: Subject[]): SubjectPair[] {
  return subjectPairs(subjects).filter(
    ({ subject, year1 }) => subject.isExamSubject || year1?.isExamSubject
  );
}

/**
 * One grade from both school years: each year counts the same, and the averages are not rounded
 * before (BayFSO § 17 Abs. 4). While one year has no grades, the other one counts alone.
 */
export function combineYears(
  subject: Pick<Subject, 'isExamSubject' | 'examWrittenGrade' | 'examOralGrade'>,
  year1: SubjectComputation | null,
  year2: SubjectComputation
): SubjectComputation {
  if (!year1 || year1.exactAvg === null) return year2;
  const exactAvg = year2.exactAvg === null ? year1.exactAvg : (year1.exactAvg + year2.exactAvg) / 2;
  const finalGrade = roundBayFsoGrade(exactAvg);
  const exam =
    subject.isExamSubject && subject.examWrittenGrade !== null
      ? computeExamFinalGrade(finalGrade, subject.examWrittenGrade, subject.examOralGrade)
      : null;
  return {
    ...year2,
    exactAvg,
    finalGrade,
    pruefungsNote: exam?.pruefungsNote ?? null,
    examFinalGrade: exam?.finalGrade ?? null,
    effectiveGrade: exam?.finalGrade ?? finalGrade,
    tieBreakerApplied: exam?.tieBreakerApplied ?? 'none',
  };
}

/**
 * Everything the certificate lists (BayFSO § 36): the subjects of year 2, together with year 1
 * where they were taught in both, and those completed in year 1. Whether the exam is passed
 * depends on all of them, not only on the exam subjects.
 */
export function certificateRows(
  subjects: Subject[],
  computationsBySubjectId: Record<string, SubjectComputation>
): ScopeSubjectRow[] {
  const sorted = [...subjects].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'de')
  );
  return subjectPairs(sorted).map((pair) =>
    pairRow(pair, (s) => computationsBySubjectId[s.id] ?? computeSubjectGrades(s, []))
  );
}

export function computeViewSummary(
  scope: ViewScope,
  subjects: Subject[],
  gradesBySubject: Record<string, GradeEntry[]>
): SummaryMetrics {
  const computations: Record<string, SubjectComputation> = {};
  for (const s of subjects) {
    computations[s.id] = computeSubjectGrades(s, gradesBySubject[s.id] ?? []);
  }

  return summarizeRows(scope, resolveScopeSubjectRows(scope, subjects, computations));
}

/** The average of the certificate: every Vorrückungsfach counts the same. Only shown, not stored. */
export function computeCertificateSummary(rows: ScopeSubjectRow[]): SummaryMetrics {
  return summarizeRows(
    'all',
    rows.filter((row) => row.subject.isPromotionSubject)
  );
}

function summarizeRows(scope: ViewScope, rows: ScopeSubjectRow[]): SummaryMetrics {
  const rated = rows.filter((r) => r.computation.effectiveGrade !== null);
  const examRows = rows.filter((r) => r.subject.isExamSubject);
  const ratedExam = examRows.filter((r) => r.computation.effectiveGrade !== null);

  const overallAvg =
    rated.length > 0
      ? truncateTwoDecimals(
          rated.reduce((sum, r) => sum + (r.computation.effectiveGrade ?? 0), 0) /
            rated.length
        )
      : null;

  const exactTrendAvg =
    rated.length > 0
      ? truncateTwoDecimals(
          rated.reduce((sum, r) => sum + (r.computation.exactAvg ?? 0), 0) /
            rated.length
        )
      : null;

  const examSubjectsAvg =
    ratedExam.length > 0
      ? truncateTwoDecimals(
          ratedExam.reduce((sum, r) => sum + (r.computation.effectiveGrade ?? 0), 0) /
            ratedExam.length
        )
      : null;

  return {
    scope,
    overallAvg,
    exactTrendAvg,
    wordVerdict: overallAvg !== null ? getWordVerdict(overallAvg) : null,
    examSubjectsAvg,
    ratedSubjectCount: rated.length,
    totalSubjectCount: rows.length,
    ratedExamSubjectCount: ratedExam.length,
    totalExamSubjectCount: examRows.length,
    usedPrognosisCount: rows.filter((r) => r.isPrognosis).length,
  };
}

/**
 * Prüft die Wahl der schriftlichen Abschlussprüfungsfächer im 2. Schuljahr gegen die Vorgabe der
 * Schule: Anzahl und Wochenstunden zusammen, nur aus den zugelassenen Fächern.
 */
export function evaluateExamCompliance(subjects: Subject[]): ExamComplianceStatus {
  const { finals, examCount, examMinHours } = schoolSettings();
  const y2ExamSubjects = subjects.filter(
    (s) => !s.archived && s.schoolYear === 2 && s.isExamSubject
  );
  const selectedCount = y2ExamSubjects.length;
  const totalWeeklyHours = y2ExamSubjects.reduce((sum, s) => sum + s.weeklyHours, 0);
  const nonEligibleNames = y2ExamSubjects
    .filter((s) => !s.isExamEligible)
    .map((s) => s.name);

  return {
    selectedCount,
    requiredCount: examCount,
    totalWeeklyHours,
    requiredWeeklyHours: examMinHours,
    nonEligibleNames,
    isCompliant:
      !finals ||
      (selectedCount === examCount &&
        totalWeeklyHours >= examMinHours &&
        nonEligibleNames.length === 0),
  };
}

/**
 * Ansichtsspezifische Ampel nach BayFSO:
 * - 1. SJ (§ 20 Abs. 1): 1× Note 6 oder 2× Note 5 in Vorrückungsfächern gefährdet das Vorrücken.
 * - 2. SJ & Σ (§ 35 Abs. 2): Abschlussfach > 4 ODER in anderen Vorrückungsfächern 1× Note 6 / 2× Note 5.
 */
export function evaluatePromotionStatus(
  scope: ViewScope,
  subjects: Subject[],
  computationsBySubjectId: Record<string, SubjectComputation>
): PromotionStatus {
  if (!schoolSettings().fso) return { level: 'empty', headline: '', reasons: [] };
  const all =
    scope === 'all'
      ? certificateRows(subjects, computationsBySubjectId)
      : resolveScopeSubjectRows(scope, subjects, computationsBySubjectId);
  const rows = all.filter(
    (r) => r.subject.isPromotionSubject && r.computation.effectiveGrade !== null
  );

  if (rows.length === 0) {
    return {
      level: 'empty',
      headline: 'Noch keine Noten eingetragen',
      reasons: [],
    };
  }

  const reasons: string[] = [];

  if (scope === '1') {
    const sixes = rows.filter((r) => r.computation.effectiveGrade === 6);
    const fives = rows.filter((r) => r.computation.effectiveGrade === 5);

    if (sixes.length >= 1) {
      reasons.push(`Note 6 in ${sixes.map((r) => r.subject.name).join(', ')} (§ 20 FSO)`);
    }
    if (fives.length >= 2) {
      reasons.push(`${fives.length}× Note 5 in ${fives.map((r) => r.subject.name).join(', ')} (§ 20 FSO)`);
    }

    if (reasons.length > 0) {
      return { level: 'danger', headline: 'Vorrücken gefährdet', reasons };
    }
    if (fives.length === 1) {
      return {
        level: 'warning',
        headline: 'Achtung: 1× Note 5 im 1. Schuljahr',
        reasons: [`${fives[0].subject.name} steht auf 5 (ab zwei 5ern ist das Vorrücken gefährdet).`],
      };
    }
    return { level: 'ok', headline: 'Das Vorrücken ist sicher', reasons: [] };
  }

  // 2. SJ or Σ (§ 35 Abs. 2 FSO)
  const failedExams = rows.filter(
    (r) => r.subject.isExamSubject && (r.computation.effectiveGrade ?? 0) > 4
  );
  const nonExamRows = rows.filter((r) => !r.subject.isExamSubject);
  const sixes = nonExamRows.filter((r) => r.computation.effectiveGrade === 6);
  const fives = nonExamRows.filter((r) => r.computation.effectiveGrade === 5);

  if (failedExams.length > 0) {
    reasons.push(
      `Abschlussfach schlechter als 4: ${failedExams
        .map((r) => `${r.subject.name} (${r.computation.effectiveGrade})`)
        .join(', ')}`
    );
  }
  if (sixes.length >= 1) {
    reasons.push(`Note 6 in ${sixes.map((r) => r.subject.name).join(', ')}`);
  }
  if (fives.length >= 2) {
    reasons.push(`${fives.length}× Note 5 in ${fives.map((r) => r.subject.name).join(', ')}`);
  }

  if (reasons.length > 0) {
    return {
      level: 'danger',
      headline: scope === 'all' ? 'Abschluss gefährdet (§ 35 FSO)' : 'Bestehen gefährdet (§ 35 FSO)',
      reasons,
    };
  }
  if (fives.length === 1) {
    return {
      level: 'warning',
      headline: 'Achtung: 1× Note 5 in einem Vorrückungsfach',
      reasons: [`${fives[0].subject.name} steht auf 5.`],
    };
  }
  return {
    level: 'ok',
    headline: scope === 'all' ? 'Abschluss auf Kurs' : '2. Schuljahr auf Kurs',
    reasons: [],
  };
}

export function pointsToGrade(
  achieved: number,
  max: number,
  thresholds: GradingKeyThresholds = DEFAULT_GRADING_KEY
): { percent: number; grade: number } | null {
  if (!Number.isFinite(achieved) || !Number.isFinite(max) || max <= 0 || achieved < 0) {
    return null;
  }
  const rawPercent = (achieved / max) * 100;
  const percent = Math.round(rawPercent * 10) / 10;
  let grade = 6;
  if (rawPercent + EPS >= thresholds.grade1) grade = 1;
  else if (rawPercent + EPS >= thresholds.grade2) grade = 2;
  else if (rawPercent + EPS >= thresholds.grade3) grade = 3;
  else if (rawPercent + EPS >= thresholds.grade4) grade = 4;
  else if (rawPercent + EPS >= thresholds.grade5) grade = 5;
  return { percent, grade };
}
