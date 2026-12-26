import { describe, expect, it } from 'vitest';
import {
  certificateRows,
  computeCertificateSummary,
  computeSubjectGrades,
} from '../domain/grading';
import { groupCertificateRows, groupSubjectRows } from '../domain/subjectGroups';
import { schoolShort } from '../domain/subjectShort';
import { NEUTRAL_SCHOOL, applySchoolSettings, sanitizeSchool } from '../domain/schoolSettings';
import { evaluateExamCompliance, evaluatePromotionStatus } from '../domain/grading';
import type { GradeEntry, Subject } from '../domain/types';

const subject = (id: string, name: string, schoolYear: 1 | 2, more: Partial<Subject> = {}) =>
  ({
    id,
    name,
    schoolYear,
    shortName: id,
    archived: false,
    closesInYear1: false,
    isExamSubject: false,
    isExamEligible: true,
    isPromotionSubject: true,
    examWrittenGrade: null,
    examOralGrade: null,
    weightSA: 2,
    weightEx: 1,
    weeklyHours: 2,
    sortOrder: 0,
    ...more,
  }) as Subject;

const subjects = [
  subject('en1', 'Englisch', 1),
  subject('en2', 'Englisch', 2),
  subject('de1', 'Deutsch', 1, { closesInYear1: true }),
  subject('ma2', 'Mathematik II', 2),
  subject('ph2', 'Physik', 2, { isExamSubject: true }),
  subject('wf2', 'Wahlfach', 2, { isPromotionSubject: false }),
];
const values: Record<string, number> = { en1: 2, en2: 4, de1: 1, ma2: 3, ph2: 2, wf2: 6 };
const computations = Object.fromEntries(
  subjects.map((s) => [
    s.id,
    computeSubjectGrades(s, [{ type: 'SA', value: values[s.id] } as GradeEntry]),
  ])
);
const rows = certificateRows(subjects, computations);
const ids = (groups: ReturnType<typeof groupCertificateRows>) =>
  groups.map((g) => [g.id, g.rows.map((r) => r.subject.id).sort()]);

describe('certificate', () => {
  it('lists every subject once, those of both years with half of each', () => {
    expect(ids(groupCertificateRows(rows))).toEqual([
      ['year2', ['en2', 'ma2', 'ph2']],
      ['year1', ['de1']],
      ['uncounted', ['wf2']],
    ]);
    const english = rows.find((r) => r.subject.id === 'en2')!;
    expect(english.computation.exactAvg).toBe(3);
    expect(english.yearAverages).toEqual({ year1: 2, year2: 4 });
  });

  it('averages all Vorrückungsfächer, German included', () => {
    // 3, 3, 2 and 1
    expect(computeCertificateSummary(rows)).toMatchObject({
      overallAvg: 2.25,
      ratedSubjectCount: 4,
      totalSubjectCount: 4,
    });
  });

  it('shows the subject named in the setup below the exam subjects without counting it', () => {
    applySchoolSettings({ ...NEUTRAL_SCHOOL, uncounted: 'Mathematik' });
    const exam = rows.filter((r) => r.subject.isExamSubject);
    expect(ids(groupSubjectRows('all', exam, rows))).toEqual([
      ['exam', ['ph2']],
      ['uncounted', ['ma2']],
    ]);
    expect(groupSubjectRows('all', [], rows)).toEqual([]);
  });
});

describe('schoolShort', () => {
  const names = (shortNames: string, list: string[]) => {
    applySchoolSettings({ ...NEUTRAL_SCHOOL, shortNames });
    return list.map(schoolShort);
  };

  it('replaces the names from the setup, also in the title of an event', () => {
    expect(
      names('PHY_1 = Physik\nP2 = PH\nLAB (Gr *) = LAB', [
        'phy_1', 'P2', 'BP2', 'LAB (Gr 2)', 'LAB(Gr 4)', 'Samstag: LAB (Gr 2)', 'EN',
      ])
    ).toEqual(['Physik', 'PH', 'BP2', 'LAB', 'LAB', 'Samstag: LAB', 'EN']);
  });

  it('ignores lines that say nothing and changes nothing without rules', () => {
    expect(names('=\n* = X\nEN =\nEN', ['EN', 'P2'])).toEqual(['EN', 'P2']);
    expect(names('', ['PHY_1'])).toEqual(['PHY_1']);
  });
});

describe('school settings', () => {
  it('takes only valid values and the defaults for the rest', () => {
    expect(
      sanitizeSchool({ finals: false, examCount: 99, weightSA: '3', fso: 'ja' }, NEUTRAL_SCHOOL)
    ).toEqual({ ...NEUTRAL_SCHOOL, finals: false });
    expect(sanitizeSchool(null, NEUTRAL_SCHOOL)).toEqual(NEUTRAL_SCHOOL);
  });

  it('checks the exam subjects against the rules of the school', () => {
    applySchoolSettings({ ...NEUTRAL_SCHOOL, examCount: 1 });
    expect(evaluateExamCompliance(subjects).isCompliant).toBe(true);
    applySchoolSettings({ ...NEUTRAL_SCHOOL, examCount: 1, examMinHours: 3 });
    expect(evaluateExamCompliance(subjects).isCompliant).toBe(false);
    applySchoolSettings({ ...NEUTRAL_SCHOOL, finals: false });
    expect(evaluateExamCompliance(subjects).isCompliant).toBe(true);
  });

  it('says nothing about passing without the rules of the FSO', () => {
    applySchoolSettings(NEUTRAL_SCHOOL);
    expect(evaluatePromotionStatus('all', subjects, computations).level).toBe('empty');
  });
});
