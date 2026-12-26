import { schoolSettings } from '../domain/schoolSettings';
import { useId, useState } from 'react';
import { getBerlinNowParts } from '../domain/attendance';
import { listDate, schoolYearOf } from '../domain/dateText';
import { GRADE_WORDS, explainAverage, formatShortNumber } from '../domain/gradeTexts';
import { formatGermanDecimal } from '../domain/grading';
import type { GradeEntry, Subject, SubjectComputation } from '../domain/types';
import type { CustomSubjectInput } from '../services/gradeRepository';
import {
  Button,
  MarginList,
  MarginRow,
  MarginSection,
  MarginText,
  Mark,
  RowTitle,
  softHyphens,
} from '../ui';
import { ExamGrades } from './ExamGrades';
import { gradeTypeName } from './PencilTools';
import { SubjectSettings } from './SubjectSettings';

interface SubjectDetailViewProps {
  subject: Subject;
  hasContinuation: boolean;
  computation: SubjectComputation;
  grades: GradeEntry[];
  saving: boolean;
  /** Year 1 is over (see isFixedGrade); a complete exam is checked here. */
  fixed?: boolean;
  onBack: () => void;
  onAddGrade: () => void;
  onEditGrade: (grade: GradeEntry) => void;
  onToggleExam: (isExam: boolean) => Promise<boolean>;
  onSaveExamGrades: (written: number | null, oral: number | null) => Promise<boolean>;
  onUpdateSubject: (input: CustomSubjectInput) => Promise<boolean>;
  onToggleArchive: (archived: boolean) => Promise<boolean>;
  onOpenScenario: () => void;
}

export function SubjectDetailView({
  subject,
  hasContinuation,
  computation,
  grades,
  saving,
  fixed = false,
  onBack,
  onAddGrade,
  onEditGrade,
  onToggleExam,
  onSaveExamGrades,
  onUpdateSubject,
  onToggleArchive,
  onOpenScenario,
}: SubjectDetailViewProps) {
  const [showSettings, setShowSettings] = useState(false);
  const settingsId = useId();
  // A grade entered while this page is open writes itself once.
  const [openedAt] = useState(() => new Date().toISOString());

  const sortedGrades = [...grades].sort((a, b) => b.date.localeCompare(a.date));
  const { effectiveGrade, exactAvg, finalGrade, examFinalGrade } = computation;
  const isFixed = effectiveGrade !== null && (fixed || (examFinalGrade !== null && subject.examOralGrade !== null));
  const gradeName = examFinalGrade !== null ? 'Gesamtnote' : isFixed ? 'Endnote' : 'Notenschluss';
  const average = explainAverage(subject, computation);
  const { finals } = schoolSettings();
  const takesExam = finals && subject.schoolYear === 2 && subject.isExamSubject;

  return (
    <div className="flex min-h-full flex-col">
      <div className="px-seite pt-1">
        <Button variant="text" onClick={onBack}>
          Zurück zu allen Fächern
        </Button>
      </div>

      <MarginSection wide>
        <div className="grid min-h-[150px] grid-cols-[minmax(0,1fr)_var(--rand)] items-start pb-[18px]">
          <div className="min-w-0 pt-3 pr-3 pl-seite">
            <h2
              lang="de"
              className={
                subject.name.length > 22
                  ? 'text-[1.625rem]/[1.12] font-bold tracking-[-0.02em] hyphens-auto wrap-break-word'
                  : 'text-fach hyphens-auto wrap-break-word'
              }
            >
              {softHyphens(subject.name)}
            </h2>
            <p className="mt-[9px]">
              {effectiveGrade === null || finalGrade === null ? (
                'Noch keine Note.'
              ) : (
                <>
                  {gradeName} {effectiveGrade}, {GRADE_WORDS[effectiveGrade]}.
                  <br />
                  {examFinalGrade === null
                    ? 'Genau '
                    : `Mit Prüfung, Jahresfortgang ${finalGrade}, genau `}
                  {formatGermanDecimal(exactAvg)}.
                </>
              )}
            </p>
            <p className="mt-1.5 text-klein text-pretty">
              {finals && subject.isExamSubject ? 'Abschlussfach' : 'Fach'} im {subject.schoolYear}. Schuljahr
              mit {`${formatShortNumber(subject.weeklyHours)}\u00a0Std.`} pro Woche
              {subject.closesInYear1 && ', schließt im 1. Schuljahr ab'}
            </p>
          </div>
          <div className="grid justify-items-center px-1 pt-2 text-center">
            <Mark
              value={effectiveGrade}
              size="xl"
              fixed={isFixed}
              label={
                effectiveGrade === null
                  ? 'Noch keine Note'
                  : `${gradeName} ${effectiveGrade}`
              }
            />
          </div>
        </div>
      </MarginSection>

      <MarginSection wide>
        {sortedGrades.length === 0 ? (
          <div className="border-t border-kaestchen">
            <MarginText>
              <p className="font-semibold wrap-break-word">
                Noch keine Noten in {softHyphens(subject.name)}
              </p>
              <p className="text-klein">
                Trage deine erste Schulaufgabe oder Ex ein, um den Notenschluss zu berechnen.
              </p>
            </MarginText>
          </div>
        ) : (
          <div className="border-t border-kaestchen">
            <MarginList label={`Leistungsnachweise (${sortedGrades.length})`}>
              {sortedGrades.map((grade, index) => (
                <MarginRow
                  key={grade.id}
                  compact
                  onSelect={() => onEditGrade(grade)}
                  note={
                    <Mark
                      value={grade.value}
                      size="sm"
                      tilt={index}
                      fresh={grade.createdAt > openedAt}
                      label={`Note ${grade.value}, bearbeiten`}
                    />
                  }
                >
                  <GradeText grade={grade} />
                </MarginRow>
              ))}
            </MarginList>
          </div>
        )}
        <MarginText>
          <p className="text-klein">{average.rule}</p>
          {average.formula && <p className="mt-0.5 text-klein">{average.formula}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1">
            <Button onClick={onAddGrade}>Note eintragen</Button>
            {!subject.archived && (
              <Button variant="text" onClick={onOpenScenario}>
                Notenrechner
              </Button>
            )}
            <Button
              variant="text"
              aria-expanded={showSettings}
              aria-controls={showSettings ? settingsId : undefined}
              onClick={() => setShowSettings((open) => !open)}
            >
              {showSettings ? 'Einstellungen schließen' : 'Fach einstellen'}
            </Button>
          </div>
        </MarginText>
      </MarginSection>

      {showSettings && (
        <SubjectSettings
          id={settingsId}
          subject={subject}
          hasContinuation={hasContinuation}
          saving={saving}
          onToggleExam={onToggleExam}
          onUpdateSubject={onUpdateSubject}
          onToggleArchive={onToggleArchive}
          onSaved={() => setShowSettings(false)}
        />
      )}

      {takesExam && (
        <ExamGrades
          subject={subject}
          computation={computation}
          saving={saving}
          onSave={onSaveExamGrades}
        />
      )}
    </div>
  );
}

/** Title, kind and date of a grade; the kind is left out if the title already says it. */
function GradeText({ grade }: { grade: GradeEntry }) {
  const kind = gradeTypeName(grade.type);
  const date = listDate(grade.date, schoolYearOf(getBerlinNowParts().isoDate));
  const hasPoints =
    grade.achievedPoints !== null && grade.maxPoints !== null && grade.maxPoints > 0;
  return (
    <>
      <RowTitle tappable>{grade.title}</RowTitle>
      <span className="block text-klein">
        {new RegExp(`(^|[\\s.])${kind}\\b`).test(grade.title) ? date : `${kind} am ${date}`}
      </span>
      {hasPoints && (
        <span className="block text-klein">
          {formatShortNumber(grade.achievedPoints!)} von {formatShortNumber(grade.maxPoints!)}{' '}
          Punkten, {formatGermanDecimal((grade.achievedPoints! / grade.maxPoints!) * 100, 1)} %
        </span>
      )}
      {grade.note && <span className="line-clamp-2 text-klein">{grade.note}</span>}
    </>
  );
}
