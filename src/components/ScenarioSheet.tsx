import { schoolSettings } from '../domain/schoolSettings';
import { useRef, useState } from 'react';
import { combineYears, computeSubjectGrades, examSubjectPairs, formatGermanDecimal } from '../domain/grading';
import type { GradeEntry, GradeType, Subject, ViewScope } from '../domain/types';
import {
  compareScenario,
  scenarioSubjects,
  worstSufficientGrade,
  type HypotheticalGrade,
  type ReverseResult,
} from '../domain/whatIf';
import { Button, GradeKeys, Hand, Highlight, Sheet, Squared, SquaredGap, SquaredLabel, SquaredText, softHyphens } from '../ui';
import { ExamSimulator } from './ExamSimulator';
import { ImagineKeys, ImaginedRow } from './PencilTools';

interface ScenarioSheetProps {
  open: boolean;
  scope: ViewScope;
  subjects: Subject[];
  grades: GradeEntry[];
  initialSubjectId: string;
  onClose: () => void;
}

const SCOPE_LABELS: Record<ViewScope, string> = {
  '1': '1. Schuljahr',
  '2': '2. Schuljahr',
  all: 'Abschlussfächer, beide Schuljahre',
};

const TARGETS = [1, 2, 3, 4, 5] as const;

function neededText(result: ReverseResult): string {
  if (result.kind === 'grade') {
    return result.worst === 1 ? 'eine 1' : `mindestens eine ${result.worst}`;
  }
  return result.kind === 'reached' ? 'jede Note reicht' : 'reicht allein nicht';
}

type CompareLine = {
  label: string;
  before: number | null;
  after: number | null;
  /** Grades are handwritten, averages printed. */
  isGrade?: boolean;
};

function CompareTable({ title, note, lines }: { title: string; note?: string; lines: CompareLine[] }) {
  const show = (value: number | null, isGrade = false) => {
    if (!isGrade) return formatGermanDecimal(value);
    return value === null ? '–' : <Hand className="inline-block translate-y-[3px] text-[30px]/[34px]">{value}</Hand>;
  };
  return (
    <>
      <SquaredGap />
      <table className="kaestchen-breit border-collapse bg-blatt text-bleistift">
        <caption lang="de" className="bg-blatt pb-1.5 text-left text-text/[18px] font-semibold wrap-break-word hyphens-auto text-druck">
          {softHyphens(title)}
          {note && <span className="block text-klein font-normal">{note}</span>}
        </caption>
        <thead>
          <tr className="h-[18px] text-klein/[18px]">
            <td />
            <th scope="col" className="w-[25%] px-[9px] py-0 text-right font-medium">
              vorher
            </th>
            <th scope="col" className="w-[25%] px-[9px] py-0 text-right font-medium">
              nachher
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map(({ label, before, after, isGrade }) => (
            <tr key={label} className="h-9 border-y border-dashed border-bleistift">
              <th scope="row" className="py-0 pl-[9px] text-left font-normal">
                {label}
              </th>
              <td className="px-[9px] py-0 text-right">{show(before, isGrade)}</td>
              <td className="px-[9px] py-0 text-right font-bold">{show(after, isGrade)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export function ScenarioSheet({ open, ...props }: ScenarioSheetProps) {
  // Unmounting on close discards every imagined grade.
  return open ? <ScenarioContent {...props} /> : null;
}

function ScenarioContent({
  scope,
  subjects,
  grades,
  initialSubjectId,
  onClose,
}: Omit<ScenarioSheetProps, 'open'>) {
  const [subjectId, setSubjectId] = useState(initialSubjectId);
  const [pickedTarget, setPickedTarget] = useState<number | null>(null);
  const [showExam, setShowExam] = useState(false);
  const [added, setAdded] = useState<HypotheticalGrade[]>([]);
  const nextId = useRef(0);

  const options = scenarioSubjects(scope, subjects);
  const selected = options.find((s) => s.id === subjectId) ?? options[0];
  const result = compareScenario(scope, subjects, grades, added);
  const promotion = result.after.promotion;

  const subjectLabel = (subject: Subject) => subject.name;

  const gradesOf = (id: string) => grades.filter((g) => g.subjectId === id);
  const imagined = selected ? added.filter((g) => g.subjectId === selected.id) : [];
  // In the final view a subject brings its grade from year 1 along.
  const year1 =
    scope === 'all' && selected
      ? (examSubjectPairs(subjects).find((pair) => pair.subject.id === selected.id)?.year1 ?? null)
      : null;
  const year1Result = year1 && computeSubjectGrades(year1, gradesOf(year1.id));
  const finalWith = (extra: HypotheticalGrade[]) =>
    selected
      ? combineYears(
          selected,
          year1Result,
          computeSubjectGrades(selected, [...gradesOf(selected.id), ...extra])
        ).finalGrade
      : null;
  const current = finalWith([]);
  const target = pickedTarget ?? (current === null ? 2 : Math.max(1, current - 1));
  const needed = (type: GradeType): ReverseResult =>
    worstSufficientGrade(
      selected,
      [...gradesOf(selected.id), ...imagined],
      target,
      type,
      year1Result
    );

  const add = (type: GradeType, value: number) => {
    if (!selected) return;
    nextId.current += 1;
    setAdded([
      ...added,
      { id: `scenario-${nextId.current}`, subjectId: selected.id, type, value },
    ]);
  };

  return (
    <Sheet
      open
      title="Notenrechner"
      intro={`${SCOPE_LABELS[scope]}. Nur gerechnet, nichts wird gespeichert.`}
      onClose={onClose}
    >
      {!selected ? (
        <p>In dieser Ansicht gibt es noch keine Fächer.</p>
      ) : (
        <Squared className="-mx-seite">
          <label>
            <SquaredLabel as="span">Fach</SquaredLabel>
            <select
              value={selected.id}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setPickedTarget(null);
              }}
              className="kaestchen-breit"
            >
              {options.map((s) => (
                <option key={s.id} value={s.id}>
                  {subjectLabel(s)}
                </option>
              ))}
            </select>
          </label>
          <SquaredGap />
          <SquaredLabel>Am Ende will ich eine</SquaredLabel>
          <div className="-mb-px">
            <GradeKeys
              label="Zielnote"
              grades={TARGETS}
              value={target}
              onChange={setPickedTarget}
            />
          </div>
          <div role="status">
            <SquaredText>
              Nächste Schulaufgabe: <strong>{neededText(needed('SA'))}</strong>
              <br />
              Nächste Ex: <strong>{neededText(needed('EX'))}</strong>
            </SquaredText>
          </div>
          <SquaredGap />
          <ImagineKeys onAdd={add} />

          {added.map((entry) => {
            const subject = options.find((s) => s.id === entry.subjectId);
            return (
              <ImaginedRow
                key={entry.id}
                subject={subject ? subjectLabel(subject) : '–'}
                type={entry.type}
                value={entry.value}
                onErase={() => setAdded(added.filter((g) => g.id !== entry.id))}
              />
            );
          })}

          {result.changed.map((change) => (
            <CompareTable
              key={change.subject.id}
              title={subjectLabel(change.subject)}
              note={change.beforeIsPrognosis ? 'vorher: Prognose aus dem 1. Schuljahr' : undefined}
              lines={[
                {
                  label: 'Fachschnitt',
                  before: change.before.exactAvg,
                  after: change.after.exactAvg,
                },
                {
                  label: 'Notenschluss',
                  before: change.before.finalGrade,
                  after: change.after.finalGrade,
                  isGrade: true,
                },
              ]}
            />
          ))}
          {added.length > 0 && result.changed.length === 0 && (
            <>
              <SquaredGap />
              <SquaredText>Fachschnitt und Notenschluss bleiben gleich.</SquaredText>
            </>
          )}

          <CompareTable
            title={SCOPE_LABELS[scope]}
            lines={[
              {
                label: 'Schnitt',
                before: result.before.summary.overallAvg,
                after: result.after.summary.overallAvg,
              },
            ]}
          />

          <div role="status">
            {result.promotionChanged && (
              <>
                <SquaredGap />
                <SquaredText>
                  {promotion.level === 'warning' || promotion.level === 'danger' ? (
                    <Highlight>{promotion.headline}</Highlight>
                  ) : (
                    <strong>{promotion.headline}</strong>
                  )}
                </SquaredText>
              </>
            )}
          </div>
        </Squared>
      )}
      {schoolSettings().finals && selected?.schoolYear === 2 && selected.isExamSubject && (
        <>
          <Button
            variant="text"
            aria-expanded={showExam}
            onClick={() => setShowExam((shown) => !shown)}
          >
            {showExam ? 'Abschlussprüfung ausblenden' : 'Abschlussprüfung durchspielen'}
          </Button>
          {showExam && (
            <ExamSimulator
              key={selected.id}
              currentJfn={current}
              imaginedJfn={imagined.length > 0 ? finalWith(imagined) : null}
            />
          )}
        </>
      )}
    </Sheet>
  );
}
