import { describe, expect, it } from 'vitest';
import { computeSubjectGrades } from '../domain/grading';
import type { GradeEntry, Subject } from '../domain/types';
import {
  buildExamTable,
  compareScenario,
  scenarioSubjects,
  worstSufficientGrade,
} from '../domain/whatIf';

const s: Subject = {
  id: 'sub-1',
  ownerId: 'u1',
  templateKey: null,
  schoolYear: 1,
  name: 'Testfach',
  shortName: 'TF',
  category: 'pflicht',
  weeklyHours: 2,
  closesInYear1: false,
  isPromotionSubject: true,
  isExamEligible: false,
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
  createdAt: '2026-09-21T00:00:00.000Z',
  updatedAt: '2026-09-21T00:00:00.000Z',
};

const g: Pick<GradeEntry, 'type' | 'value'>[] = [
  { type: 'SA', value: 2 },
  { type: 'EX', value: 4 },
];

describe('worstSufficientGrade', () => {
  it('meldet unmöglich, wenn auch eine 1 nicht reicht', () => {
    expect(worstSufficientGrade(s, g, 1, 'SA')).toEqual({ kind: 'impossible' });
    expect(worstSufficientGrade(s, g, 1, 'EX')).toEqual({ kind: 'impossible' });
  });

  it('nennt die schlechteste Note, die noch reicht', () => {
    expect(worstSufficientGrade(s, g, 2, 'SA')).toEqual({ kind: 'grade', worst: 1 });
    expect(worstSufficientGrade(s, g, 2, 'EX')).toEqual({ kind: 'grade', worst: 3 });
    expect(worstSufficientGrade(s, g, 3, 'SA')).toEqual({ kind: 'grade', worst: 4 });
  });

  it('meldet erreicht, wenn selbst eine 6 reicht', () => {
    expect(worstSufficientGrade(s, g, 3, 'EX')).toEqual({ kind: 'reached' });
  });

  it('rechnet auch ohne vorhandene Noten', () => {
    expect(worstSufficientGrade(s, [], 2, 'SA')).toEqual({ kind: 'grade', worst: 2 });
  });

  it('bezieht sich trotz Prüfungsnote auf den Jahresfortgang', () => {
    const exam = { ...s, isExamSubject: true, examWrittenGrade: 6 };
    expect(worstSufficientGrade(exam, g, 2, 'EX')).toEqual({ kind: 'grade', worst: 3 });
  });
});

describe('worstSufficientGrade mit dem 1. Schuljahr', () => {
  it('rechnet den Schnitt des 1. Schuljahrs zur Hälfte ein', () => {
    const year1 = computeSubjectGrades(s, [{ type: 'SA', value: 3 }]);
    expect(worstSufficientGrade(s, [], 2, 'SA')).toEqual({ kind: 'grade', worst: 2 });
    expect(worstSufficientGrade(s, [], 2, 'SA', year1)).toEqual({ kind: 'grade', worst: 2 });
    expect(worstSufficientGrade(s, [], 3, 'SA', year1)).toEqual({ kind: 'grade', worst: 4 });
  });
});

const a: Subject = { ...s, id: 'a', schoolYear: 2, name: 'Fach A' };
const b: Subject = { ...s, id: 'b', schoolYear: 2, name: 'Fach B', sortOrder: 2 };

function grade(id: string, subject: Subject, type: GradeEntry['type'], value: number): GradeEntry {
  return {
    id,
    ownerId: 'u1',
    subjectId: subject.id,
    schoolYear: subject.schoolYear,
    type,
    value,
    title: 'Test',
    date: '2026-11-02',
    achievedPoints: null,
    maxPoints: null,
    note: null,
    createdAt: '2026-11-02T00:00:00.000Z',
    updatedAt: '2026-11-02T00:00:00.000Z',
  };
}

const grades = [grade('1', a, 'SA', 2), grade('2', a, 'EX', 4), grade('3', b, 'SA', 4)];

const y1Continuing: Subject = { ...s, id: 'y1', name: 'Fortlaufend', isExamSubject: true };
const y2Partner: Subject = { ...y1Continuing, id: 'y2', schoolYear: 2 };

describe('compareScenario', () => {
  it('rechnet vorher und nachher, ohne echte Noten zu ändern', () => {
    const before = structuredClone(grades);
    const r = compareScenario('2', [a, b], grades, [
      { id: 'h1', subjectId: a.id, type: 'EX', value: 2 },
    ]);
    expect(r.before.summary.overallAvg).toBe(3.5);
    expect(r.after.summary.overallAvg).toBe(3);
    expect(r.changed.map((c) => [c.subject.id, c.before.finalGrade, c.after.finalGrade])).toEqual([
      [a.id, 3, 2],
    ]);
    expect(r.promotionChanged).toBe(false);
    expect(grades).toEqual(before);
  });

  it('meldet eine neue Ampelstufe, auch wenn sie besser wird', () => {
    const worse = compareScenario('2', [a, b], grades, [
      { id: 'h', subjectId: b.id, type: 'SA', value: 6 },
    ]);
    expect(worse.promotionChanged).toBe(true);
    expect(worse.after.promotion.level).toBe('warning');

    const better = compareScenario('2', [a], [grade('4', a, 'SA', 5)], [
      { id: 'h', subjectId: a.id, type: 'SA', value: 1 },
    ]);
    expect(better.promotionChanged).toBe(true);
    expect(better.after.promotion.level).toBe('ok');
  });

  it('führt ein Fach auch auf, wenn sich nur der genaue Schnitt ändert', () => {
    const r = compareScenario('2', [a, b], grades, [
      { id: 'h', subjectId: b.id, type: 'SA', value: 3 },
    ]);
    expect(r.changed.map((c) => [c.subject.id, c.before.exactAvg, c.after.exactAvg])).toEqual([
      [b.id, 4, 3.5],
    ]);
    expect(r.changed[0].after.finalGrade).toBe(3);

    const same = compareScenario('2', [a, b], grades, [
      { id: 'h', subjectId: b.id, type: 'SA', value: 4 },
    ]);
    expect(same.changed).toEqual([]);
  });

  it('rechnet im Abschluss eine Note mit dem 1. Schuljahr zusammen', () => {
    const r = compareScenario('all', [y1Continuing, y2Partner], [grade('5', y1Continuing, 'SA', 3)], [
      { id: 'h', subjectId: y2Partner.id, type: 'SA', value: 1 },
    ]);
    expect(r.before.summary.overallAvg).toBe(3);
    expect(r.after.summary.overallAvg).toBe(2);
    expect(r.changed.map((c) => [c.subject.id, c.before.finalGrade, c.after.finalGrade])).toEqual([
      [y2Partner.id, 3, 2],
    ]);
    expect(r.changed[0].beforeIsPrognosis).toBe(true);
  });

  it('führt im Abschluss kein Fach auf, dessen Schnitt sich nicht ändert', () => {
    const r = compareScenario('all', [y1Continuing, y2Partner], [grade('5', y1Continuing, 'SA', 3)], [
      { id: 'h', subjectId: y2Partner.id, type: 'SA', value: 3 },
    ]);
    expect(r.changed).toEqual([]);
  });

  it('zählt im Abschluss beide Schuljahre gleich', () => {
    const real = [grade('5', y1Continuing, 'SA', 5), grade('6', y2Partner, 'SA', 2)];
    const r = compareScenario('all', [y1Continuing, y2Partner], real, [
      { id: 'h', subjectId: y2Partner.id, type: 'SA', value: 4 },
    ]);
    expect(r.changed.map((c) => [c.subject.id, c.before.exactAvg, c.after.exactAvg])).toEqual([
      [y2Partner.id, 3.5, 4],
    ]);
    expect(r.changed[0].beforeIsPrognosis).toBe(false);
  });
});

describe('scenarioSubjects', () => {
  it('bietet im Abschluss ein weiterlaufendes Fach nur einmal an', () => {
    expect(scenarioSubjects('all', [y1Continuing, y2Partner]).map((x) => x.id)).toEqual([
      y2Partner.id,
    ]);
  });

  it('bietet nur aktive Fächer der Ansicht an, sortiert', () => {
    const archived = { ...a, id: 'alt', archived: true };
    const all = [b, archived, a, y1Continuing];
    expect(scenarioSubjects('2', all).map((x) => x.id)).toEqual(['a', 'b']);
    expect(scenarioSubjects('1', all).map((x) => x.id)).toEqual(['y1']);
    expect(scenarioSubjects('all', all).map((x) => x.id)).toEqual(['y1']);
  });
});

describe('buildExamTable', () => {
  it('führt jede schriftliche Note von 1 bis 6 zur Endnote', () => {
    expect(buildExamTable(3, null).map((r) => r.written)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(buildExamTable(3, null).map((r) => r.finalGrade)).toEqual([2, 2, 3, 4, 4, 5]);
    expect(buildExamTable(3, 3).map((r) => r.finalGrade)).toEqual([3, 3, 3, 3, 3, 4]);
  });

  it('sagt je Zeile, ob und wie der Gleichstand entscheidet', () => {
    expect(buildExamTable(3, null).map((r) => r.tieBreakerApplied)).toEqual([
      'none',
      'pruefungsnote',
      'none',
      'pruefungsnote',
      'none',
      'pruefungsnote',
    ]);
    expect(buildExamTable(3, 3)[2].tieBreakerApplied).toBe('none');
    expect(buildExamTable(3, 3)[4]).toEqual({
      written: 5,
      pruefungsNote: 4,
      finalGrade: 3,
      tieBreakerApplied: 'jfn_confirmed_by_oral',
    });
  });
});
