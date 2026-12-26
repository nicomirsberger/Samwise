import { schoolSettings } from '../domain/schoolSettings';
import { weightRule } from '../domain/gradeTexts';
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { findContinuation } from '../domain/continuity';
import { schoolShort } from '../domain/subjectShort';
import type { ExamComplianceStatus, GradeEntry, SchoolYear, Subject } from '../domain/types';
import { Button, Highlight, Info, RowTitle, cx } from '../ui';
import { ConfirmButton } from './ConfirmButton';
import { SetupSection } from './SetupSection';

const hoursText = (hours: number) => String(hours).replace('.', ',');
const gradesText = (count: number) => (count === 1 ? '1 Note' : `${count} Noten`);

interface SetupSubjectsProps {
  subjects: Subject[];
  /** The loaded grades; null falls back to the count stored with the subject. */
  grades: GradeEntry[] | null;
  examCompliance: ExamComplianceStatus;
  saving: boolean;
  onToggleExam: (subjectId: string, isExam: boolean) => Promise<boolean>;
  onToggleArchive: (subjectId: string, archived: boolean) => Promise<boolean>;
  onDeleteSubject: (subjectId: string) => Promise<boolean>;
}

/** The active subjects per school year; a row opens to archive or delete the subject. */
export function SetupSubjects({
  subjects,
  grades,
  examCompliance,
  saving,
  onToggleExam,
  onToggleArchive,
  onDeleteSubject,
}: SetupSubjectsProps) {
  const [openId, setOpenId] = useState<string | null>(null);

  const ofYear = (year: SchoolYear) =>
    subjects
      .filter((s) => !s.archived && s.schoolYear === year)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'de'));
  const year1 = ofYear(1);
  const year2 = ofYear(2);
  if (year1.length + year2.length === 0) return null;

  const school = schoolSettings();
  const canBeExam = (s: Subject) => school.finals && (s.isExamEligible || s.isExamSubject);
  const hasCandidates = year2.some(canBeExam);

  const row = (subject: Subject) => (
    <SubjectRow
      key={subject.id}
      subject={subject}
      gradeCount={
        grades ? grades.filter((g) => g.subjectId === subject.id).length : subject.gradeCount
      }
      continued={subject.schoolYear === 1 && findContinuation(subject, subjects) !== null}
      examChoice={subject.schoolYear === 2 && canBeExam(subject)}
      open={openId === subject.id}
      saving={saving}
      onToggleOpen={() => setOpenId((id) => (id === subject.id ? null : subject.id))}
      onToggleExam={() => void onToggleExam(subject.id, !subject.isExamSubject)}
      onArchive={() => void onToggleArchive(subject.id, true)}
      onDelete={() => onDeleteSubject(subject.id)}
    />
  );

  const info = (
    <Info label="Wie Noten zählen">
      {weightRule(school)} Stunden und Gewichtung änderst du unter Noten beim Fach.
    </Info>
  );

  return (
    <>
      {year2.length > 0 && (
        <SetupSection
          title="Fächer im 2. Schuljahr"
          info={info}
          intro={
            !school.finals ? undefined : hasCandidates ? (
              <ExamChoiceState status={examCompliance} />
            ) : (
              <p>
                Keines dieser Fächer ist als Abschlussfach zugelassen. Das legst du beim Anlegen
                eines Fachs fest.
              </p>
            )
          }
        >
          <div>
            {hasCandidates && (
              <p aria-hidden="true" className="pb-1.5 text-right text-klein font-semibold">
                Abschlussfach
              </p>
            )}
            <ul>{year2.map(row)}</ul>
          </div>
        </SetupSection>
      )}
      {year1.length > 0 && (
        <SetupSection title="Fächer im 1. Schuljahr" info={year2.length === 0 && info}>
          <ul>{year1.map(row)}</ul>
        </SetupSection>
      )}
      {year2.length === 0 && (
        <SetupSection
          title="Fächer im 2. Schuljahr"
          intro={
            <p>
              Noch keine.
              {school.finals &&
                ` Wenn du sie anlegst, wählst du hier deine ${school.examCount} Abschlussfächer. Bis dahin musst du nichts tun.`}
            </p>
          }
        />
      )}
    </>
  );
}

function ExamChoiceState({ status }: { status: ExamComplianceStatus }) {
  const { selectedCount, requiredCount, totalWeeklyHours, requiredWeeklyHours } = status;
  if (selectedCount === 0) {
    return (
      <p>
        Wähle deine {requiredCount} schriftlichen Abschlussfächer
        {requiredWeeklyHours > 0 && `, zusammen mindestens ${requiredWeeklyHours} Wochenstunden`}.
      </p>
    );
  }
  const chosen = `${selectedCount} ${selectedCount === 1 ? 'Abschlussfach' : 'Abschlussfächer'} mit ${hoursText(totalWeeklyHours)} Wochenstunden gewählt`;
  if (status.isCompliant) {
    return (
      <p>
        {chosen}
        {requiredWeeklyHours > 0 && `, nötig sind ${requiredWeeklyHours}`}.
      </p>
    );
  }
  return (
    <p>
      <Highlight>
        {chosen}, nötig sind {requiredCount}
        {requiredWeeklyHours > 0 && ` mit mindestens ${requiredWeeklyHours}`}.
        {status.nonEligibleNames.length > 0 &&
          ` Nicht als Abschlussfach zugelassen: ${status.nonEligibleNames.join(', ')}.`}
      </Highlight>
    </p>
  );
}

interface SubjectRowProps {
  subject: Subject;
  gradeCount: number;
  /** A year 1 subject with its partner in year 2, where the exam choice is made. */
  continued: boolean;
  /** Shows the checkbox in the row itself. */
  examChoice: boolean;
  open: boolean;
  saving: boolean;
  onToggleOpen: () => void;
  onToggleExam: () => void;
  onArchive: () => void;
  onDelete: () => Promise<boolean>;
}

function SubjectRow({
  subject,
  gradeCount,
  continued,
  examChoice,
  open,
  saving,
  onToggleOpen,
  onToggleExam,
  onArchive,
  onDelete,
}: SubjectRowProps) {
  const { name, shortName } = subject;
  const detailsId = `setup-fach-${subject.id}`;
  const year1 = subject.schoolYear === 1;
  const quietExamChoice =
    schoolSettings().finals &&
    year1 &&
    !continued &&
    (subject.isExamSubject || (subject.closesInYear1 && subject.isExamEligible));

  return (
    <li className="border-t border-kaestchen last:border-b">
      <div className="flex items-stretch">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? detailsId : undefined}
          onClick={onToggleOpen}
          className="flex min-h-[63px] min-w-0 flex-1 items-center gap-2 py-[9px] text-left transition-colors duration-[120ms] active:bg-taste pointer-fine:hover:bg-taste focus-visible:-outline-offset-3"
        >
          <ChevronDown
            aria-hidden="true"
            className={cx('size-5 shrink-0 text-tinte', open && 'rotate-180')}
          />
          <span className="min-w-0 flex-1">
            <RowTitle tappable>{name}</RowTitle>
            <span className="block text-klein wrap-break-word">
              {shortName && `${schoolShort(shortName)}, `}
              {hoursText(subject.weeklyHours)} Std. pro Woche
              {year1 && !subject.closesInYear1 && ', läuft weiter'}
              {schoolSettings().finals && year1 && subject.isExamSubject && ', Abschlussfach'}
            </span>
          </span>
        </button>
        {examChoice && (
          <label className="flex w-14 shrink-0 cursor-pointer items-center justify-end">
            <input
              type="checkbox"
              checked={subject.isExamSubject}
              disabled={saving}
              onChange={onToggleExam}
              aria-label={`${name} als Abschlussfach`}
            />
          </label>
        )}
      </div>

      {open && (
        <div id={detailsId} className="space-y-3 pt-1 pb-[18px] pl-7">
          {continued && schoolSettings().finals && (
            <p className="text-klein text-pretty">
              Das Fach läuft im 2. Schuljahr weiter. Ob es Abschlussfach ist, wählst du dort.
            </p>
          )}
          {quietExamChoice && (
            <div>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={subject.isExamSubject}
                  disabled={saving}
                  onChange={onToggleExam}
                />
                Als Abschlussfach werten
              </label>
              <p className="text-klein text-pretty">
                Das brauchst du nur, wenn deine Schule das Fach schon nach dem 1. Schuljahr als
                Abschlussfach wertet.
              </p>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            <Button disabled={saving} aria-label={`${name} archivieren`} onClick={onArchive}>
              Archivieren
            </Button>
            <ConfirmButton
              label="Löschen"
              confirmLabel="Endgültig löschen"
              question={
                gradeCount > 0
                  ? `${name} mit ${gradesText(gradeCount)} löschen? Das lässt sich nicht rückgängig machen.`
                  : `${name} löschen? Das lässt sich nicht rückgängig machen.`
              }
              disabled={saving}
              onConfirm={onDelete}
            />
          </div>
        </div>
      )}
    </li>
  );
}
