import { schoolSettings } from '../domain/schoolSettings';
import { Plus } from 'lucide-react';
import { formatGermanDecimal } from '../domain/grading';
import type { GradeEntry, ScopeSubjectRow } from '../domain/types';
import { Highlight, IconButton, MarginRow, Mark, RowTitle } from '../ui';

interface SubjectCardProps {
  row: ScopeSubjectRow;
  grades: GradeEntry[];
  /** Position in the whole list; varies the angle of the grade. */
  index: number;
  fixed: boolean;
  fresh: boolean;
  onSelect: () => void;
  onQuickAddGrade: () => void;
}

/** "SA 2, 3 und Ex 4" in the order the grades were written. */
function describeGrades(grades: GradeEntry[]): string {
  const byDate = [...grades].sort((a, b) => a.date.localeCompare(b.date));
  const part = (type: GradeEntry['type'], name: string) => {
    const values = byDate.filter((g) => g.type === type).map((g) => g.value);
    return values.length > 0 ? `${name}\u00a0${values.join(', ')}` : null;
  };
  return [part('SA', 'SA'), part('EX', 'Ex')].filter(Boolean).join(' und ');
}

function describeYears({ year1, year2 }: { year1: number | null; year2: number | null }): string {
  const part = (year: number, average: number | null) =>
    `${year}.\u00a0Schuljahr ${average === null ? 'noch offen' : formatGermanDecimal(average)}`;
  return `${part(1, year1)}, ${part(2, year2)}`;
}

export function SubjectCard({
  row,
  grades,
  index,
  fixed,
  fresh,
  onSelect,
  onQuickAddGrade,
}: SubjectCardProps) {
  const { subject, computation, yearAverages } = row;
  const grade = computation.effectiveGrade;
  const gradeName =
    computation.examFinalGrade !== null ? 'Gesamtnote' : fixed ? 'Endnote' : 'Notenschluss';

  return (
    <MarginRow
      onSelect={onSelect}
      note={
        <Mark
          value={grade}
          fixed={fixed}
          fresh={fresh}
          tilt={index}
          label={
            grade === null ? 'Noch keine Note' : `${gradeName} ${grade}`
          }
        />
      }
      action={
        <IconButton
          onClick={onQuickAddGrade}
          title={`Note in ${subject.name} eintragen`}
          aria-label={`Note in ${subject.name} eintragen`}
        >
          <Plus className="size-6" aria-hidden="true" />
        </IconButton>
      }
    >
      <RowTitle tappable>
        {subject.name}
      </RowTitle>
      <span className="mt-0.5 block text-klein">
        {computation.exactAvg === null
          ? 'Noch nichts geschrieben'
          : yearAverages
            ? describeYears(yearAverages)
            : `${formatGermanDecimal(computation.exactAvg)} aus ${describeGrades(grades)}`}
        {computation.examFinalGrade !== null && ', inkl. Prüfung'}
      </span>
      {grade !== null && grade >= 5 && (
        <span className="mt-1 block text-klein">
          <Highlight>
            {schoolSettings().fso && subject.isExamSubject && subject.schoolYear === 2
              ? `Steht auf ${grade}, im Abschlussfach brauchst du mindestens eine\u00a04.`
              : `Steht auf ${grade}.`}
          </Highlight>
        </span>
      )}
    </MarginRow>
  );
}
