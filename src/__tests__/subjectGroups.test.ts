import { describe, expect, it } from 'vitest';
import { computeSubjectGrades } from '../domain/grading';
import {
  groupSubjectRows,
  hasYear2Grades,
  isFixedGrade,
} from '../domain/subjectGroups';
import type { GradeEntry, ScopeSubjectRow, Subject } from '../domain/types';

function row(id: string, overrides: Partial<Subject> = {}, grades = [2]): ScopeSubjectRow {
  const subject = {
    id,
    name: id,
    schoolYear: 2,
    isExamSubject: false,
    weightSA: 2,
    weightEx: 1,
    examWrittenGrade: null,
    examOralGrade: null,
    ...overrides,
  } as Subject;
  return {
    subject,
    computation: computeSubjectGrades(
      subject,
      grades.map((value) => ({ type: 'SA', value }))
    ),
    isPrognosis: false,
  };
}

const shape = (scope: '1' | '2' | 'all', rows: ScopeSubjectRow[]) =>
  groupSubjectRows(scope, rows).map((g) => [g.title, g.rows.map((r) => r.subject.id)]);

describe('groupSubjectRows', () => {
  it('does not mention exam subjects when none is marked', () => {
    expect(shape('1', [row('a', { schoolYear: 1 })])).toEqual([[null, ['a']]]);
  });

  it('lists exam subjects first', () => {
    expect(shape('2', [row('a'), row('b', { isExamSubject: true })])).toEqual([
      ['Abschlussfächer', ['b']],
      ['Weitere Fächer', ['a']],
    ]);
  });

  it('needs no title in the final view, which only has exam subjects', () => {
    const rows = [row('a', { isExamSubject: true }), row('b', { isExamSubject: true })];
    expect(shape('all', rows)).toEqual([[null, ['a', 'b']]]);
  });

  it('is empty without subjects', () => {
    expect(groupSubjectRows('2', [])).toEqual([]);
  });
});

describe('isFixedGrade', () => {
  it('closes year 1 once year 2 has grades', () => {
    expect(isFixedGrade(row('a', { schoolYear: 1 }), false)).toBe(false);
    expect(isFixedGrade(row('a', { schoolYear: 1 }), true)).toBe(true);
    expect(isFixedGrade(row('a', { schoolYear: 1 }, []), true)).toBe(false);
  });

  it('leaves a forecast from year 1 open', () => {
    const forecast = { ...row('a', { schoolYear: 1 }), isPrognosis: true };
    expect(isFixedGrade(forecast, true)).toBe(false);
  });

  it('closes a year 2 subject with its written and oral exam', () => {
    const exam = { isExamSubject: true, examWrittenGrade: 3 };
    expect(isFixedGrade(row('a'), true)).toBe(false);
    expect(isFixedGrade(row('a', exam), true)).toBe(false);
    expect(isFixedGrade(row('a', { ...exam, examOralGrade: 2 }), true)).toBe(true);
  });
});

describe('hasYear2Grades', () => {
  const grade = {} as GradeEntry;

  it('counts only grades of active subjects in year 2', () => {
    const year1 = row('a', { schoolYear: 1 }).subject;
    const active = row('b', { archived: false }).subject;
    const archived = row('c', { archived: true }).subject;
    expect(hasYear2Grades([year1, active], { a: [grade] })).toBe(false);
    expect(hasYear2Grades([year1, archived], { c: [grade] })).toBe(false);
    expect(hasYear2Grades([year1, active, archived], { b: [grade] })).toBe(true);
  });
});
