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

  // Scope 'all' (Σ): Y1-closed + Y2 subjects; for continuing subjects without Y2 grades yet,
  // fall back to Y1 grades labeled clearly as prognosis (never double-counted).
  const y2Active = active.filter((s) => s.schoolYear === 2);
  const y2ByKey = new Map<string, Subject>();
  for (const s of y2Active) {
    if (s.templateKey) y2ByKey.set(s.templateKey, s);
  }

  const rows: ScopeSubjectRow[] = [];

  for (const s of active) {
    if (s.schoolYear === 1) {
      if (s.closesInYear1) {
        rows.push({ subject: s, computation: getComp(s), isPrognosis: false });
      } else if (s.templateKey && y2ByKey.has(s.templateKey)) {
        const y2Sub = y2ByKey.get(s.templateKey)!;
        const y2Comp = getComp(y2Sub);
        const y1Comp = getComp(s);
        if (y2Comp.effectiveGrade === null && y1Comp.effectiveGrade !== null) {
          rows.push({ subject: s, computation: y1Comp, isPrognosis: true });
        }
      } else {
        rows.push({ subject: s, computation: getComp(s), isPrognosis: false });
      }
    } else {
      // Year 2 subject: skip only if a Y1 prognosis row already took its slot
      if (s.templateKey) {
        const y2Comp = getComp(s);
        const matchingY1 = active.find(
          (cand) => cand.schoolYear === 1 && !cand.closesInYear1 && cand.templateKey === s.templateKey
        );
        if (
          y2Comp.effectiveGrade === null &&
          matchingY1 &&
          getComp(matchingY1).effectiveGrade !== null
        ) {
          continue;
        }
      }
      rows.push({ subject: s, computation: getComp(s), isPrognosis: false });
    }
  }

  return rows;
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

  const rows = resolveScopeSubjectRows(scope, subjects, computations);
  const promotionRows = rows.filter((r) => r.subject.isPromotionSubject);
  const ratedPromotion = promotionRows.filter((r) => r.computation.effectiveGrade !== null);
  const examRows = rows.filter((r) => r.subject.isExamSubject);
  const ratedExam = examRows.filter((r) => r.computation.effectiveGrade !== null);

  const overallAvg =
    ratedPromotion.length > 0
      ? truncateTwoDecimals(
          ratedPromotion.reduce((sum, r) => sum + (r.computation.effectiveGrade ?? 0), 0) /
            ratedPromotion.length
        )
      : null;

  const exactTrendAvg =
    ratedPromotion.length > 0
      ? truncateTwoDecimals(
          ratedPromotion.reduce((sum, r) => sum + (r.computation.exactAvg ?? 0), 0) /
            ratedPromotion.length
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
    ratedSubjectCount: ratedPromotion.length,
    totalSubjectCount: promotionRows.length,
    ratedExamSubjectCount: ratedExam.length,
    totalExamSubjectCount: examRows.length,
    usedPrognosisCount: rows.filter((r) => r.isPrognosis).length,
  };
}

/**
 * Prüft die Technikerschulen-Vorgabe: 4 schriftliche Abschlussprüfungsfächer im 2. Schuljahr
 * aus den zugelassenen Fächern mit zusammen mindestens 10 Wochenstunden.
 */
export function evaluateExamCompliance(subjects: Subject[]): ExamComplianceStatus {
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
    requiredCount: 4,
    totalWeeklyHours,
    requiredWeeklyHours: 10,
    nonEligibleNames,
    isCompliant:
      selectedCount === 4 && totalWeeklyHours >= 10 && nonEligibleNames.length === 0,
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
  const rows = resolveScopeSubjectRows(scope, subjects, computationsBySubjectId).filter(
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
    return { level: 'ok', headline: 'Vorrücken im 1. SJ gesichert', reasons: [] };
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
