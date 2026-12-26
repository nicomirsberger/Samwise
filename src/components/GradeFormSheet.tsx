import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { getBerlinNowParts } from '../domain/attendance';
import { weightWords } from '../domain/gradeTexts';
import { formatGermanDecimal, pointsToGrade } from '../domain/grading';
import { parseGermanNumber, validatePointsInput } from '../domain/pointsTable';
import { resolveSubjectId } from '../domain/subjectChoice';
import type {
  GradeEntry,
  GradeType,
  GradingKeyThresholds,
  Subject,
} from '../domain/types';
import { getStandaloneUrl } from '../services/firebase';
import type { GradeInput } from '../services/gradeRepository';
import {
  Button,
  Field,
  GradeKeys,
  Highlight,
  Mark,
  Sheet,
  Squared,
  SquaredGap,
  SquaredLabel,
  SquaredRow,
  buttonClass,
} from '../ui';
import { ConfirmButton } from './ConfirmButton';
import { GRADE_TYPES } from './PencilTools';

export interface GradePrefill {
  achievedPoints: number;
  maxPoints: number;
  grade: number;
}

interface GradeFormSheetProps {
  open: boolean;
  subjects: Subject[];
  defaultSubjectId: string;
  editingGrade: GradeEntry | null;
  /** Starts a new entry with these points and grade. */
  prefill?: GradePrefill | null;
  gradingKey: GradingKeyThresholds;
  isSignedIn: boolean;
  saving: boolean;
  authError?: string | null;
  needsBrowserLink?: boolean;
  isEmbeddedFrame?: boolean;
  actionError?: string | null;
  onClose: () => void;
  onSave: (input: GradeInput) => Promise<boolean>;
  onDelete?: (gradeId: string) => Promise<boolean>;
}

function todayIso(): string {
  return getBerlinNowParts().isoDate;
}

function toPointsInput(points: number): string {
  return String(points).replace('.', ',');
}

export function GradeFormSheet({
  open,
  subjects,
  defaultSubjectId,
  editingGrade,
  prefill = null,
  gradingKey,
  isSignedIn,
  saving,
  authError = null,
  needsBrowserLink = false,
  isEmbeddedFrame = false,
  actionError = null,
  onClose,
  onSave,
  onDelete,
}: GradeFormSheetProps) {
  const activeSubjects = useMemo(
    () =>
      subjects
        .filter((s) => !s.archived)
        .sort((a, b) => a.schoolYear - b.schoolYear || a.sortOrder - b.sortOrder),
    [subjects]
  );

  const [pickedSubjectId, setPickedSubjectId] = useState<string | null>(null);
  const [type, setType] = useState<GradeType>('SA');
  const [value, setValue] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [showKeyCalc, setShowKeyCalc] = useState(false);
  const [achievedStr, setAchievedStr] = useState('');
  const [maxStr, setMaxStr] = useState('');
  const [askingDelete, setAskingDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPickedSubjectId(null);
    setAskingDelete(false);
    if (editingGrade) {
      setType(editingGrade.type);
      setValue(editingGrade.value);
      setTitle(editingGrade.title);
      setDate(editingGrade.date);
      setNote(editingGrade.note ?? '');
      const hasPts =
        editingGrade.achievedPoints !== null && editingGrade.maxPoints !== null;
      setShowKeyCalc(hasPts);
      setAchievedStr(hasPts ? toPointsInput(editingGrade.achievedPoints!) : '');
      setMaxStr(hasPts ? toPointsInput(editingGrade.maxPoints!) : '');
    } else {
      setType('SA');
      setValue(prefill?.grade ?? null);
      setTitle('');
      setDate(todayIso());
      setNote('');
      setShowKeyCalc(prefill !== null);
      setAchievedStr(prefill ? toPointsInput(prefill.achievedPoints) : '');
      setMaxStr(prefill ? toPointsInput(prefill.maxPoints) : '');
    }
  }, [open, editingGrade, defaultSubjectId, prefill]);

  const subjectId =
    editingGrade?.subjectId ??
    resolveSubjectId(
      pickedSubjectId,
      defaultSubjectId,
      activeSubjects.map((s) => s.id)
    );
  const selectedSubject = activeSubjects.find((s) => s.id === subjectId);
  const achievedNum = parseGermanNumber(achievedStr);
  const maxNum = parseGermanNumber(maxStr);
  const pointsError = validatePointsInput(achievedStr, maxStr);
  const keyResult =
    !pointsError && achievedNum !== null && maxNum !== null
      ? pointsToGrade(achievedNum, maxNum, gradingKey)
      : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedSubject || value === null || pointsError) return;
    const ok = await onSave({
      id: editingGrade?.id,
      subjectId: selectedSubject.id,
      schoolYear: selectedSubject.schoolYear,
      type,
      value,
      title: title.trim() || (type === 'SA' ? 'Schulaufgabe' : 'Ex'),
      date: date || todayIso(),
      achievedPoints: keyResult && achievedNum !== null ? achievedNum : null,
      maxPoints: keyResult && maxNum !== null ? maxNum : null,
      note: note.trim() || null,
    });
    if (ok) onClose();
  };

  const weights = weightWords(selectedSubject ?? { weightSA: 2, weightEx: 1 });

  return (
    <Sheet
      open={open}
      title={editingGrade ? 'Note bearbeiten' : 'Neue Note eintragen'}
      onClose={onClose}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        <Field label="Fach">
          <select
            value={subjectId}
            onChange={(e) => setPickedSubjectId(e.target.value)}
            disabled={Boolean(editingGrade)}
          >
            {([1, 2] as const).map((year) => (
              <optgroup key={year} label={`${year}. Schuljahr`}>
                {activeSubjects
                  .filter((s) => s.schoolYear === year)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </Field>

        <div role="group" aria-label="Art">
          <p className="mb-1 text-klein font-semibold">Art</p>
          <div className="grid grid-cols-2 gap-2.5">
            {GRADE_TYPES.map((option) => (
              <Button
                key={option.type}
                pressed={type === option.type}
                onClick={() => setType(option.type)}
                className="flex-col gap-0!"
              >
                {option.name}
                <span className="text-klein font-normal">
                  zählt {weights[option.type]}
                </span>
              </Button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1 text-klein font-semibold">Note</p>
          <GradeKeys label="Note" by="school" value={value} onChange={setValue} />
        </div>

        <div>
          <Button
            variant="text"
            aria-expanded={showKeyCalc}
            onClick={() => setShowKeyCalc((v) => !v)}
          >
            Punkte in Note umrechnen
          </Button>

          {showKeyCalc && (
            <Squared className="-mx-seite mt-2">
              <div className="kaestchen-breit grid grid-cols-2 gap-x-[18px]">
                <label>
                  <SquaredLabel as="span">Erreichte Punkte</SquaredLabel>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="z. B. 42"
                    value={achievedStr}
                    onChange={(e) => setAchievedStr(e.target.value)}
                  />
                </label>
                <label>
                  <SquaredLabel as="span">Maximalpunkte</SquaredLabel>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="z. B. 50"
                    value={maxStr}
                    onChange={(e) => setMaxStr(e.target.value)}
                  />
                </label>
              </div>
              <div role="status">
                {keyResult && (
                  <>
                    <SquaredGap />
                    <SquaredRow
                      result={
                        <span className="flex items-center gap-3">
                          <Mark
                            value={keyResult.grade}
                            by="calc"
                            size="sm"
                            label={`Note ${keyResult.grade}`}
                          />
                          <Button variant="text" onClick={() => setValue(keyResult.grade)}>
                            Übernehmen
                          </Button>
                        </span>
                      }
                    >
                      {formatGermanDecimal(keyResult.percent, 1)} % ergeben eine
                    </SquaredRow>
                  </>
                )}
              </div>
            </Squared>
          )}

          {/* Outside the collapsible part, so the reason for a disabled save stays visible */}
          {pointsError && (
            <p role="alert" className="mt-2">
              <Highlight>{pointsError}</Highlight>
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-5">
          <Field label="Bezeichnung (optional)">
            <input
              type="text"
              maxLength={100}
              placeholder={type === 'SA' ? 'z. B. 1. Schulaufgabe' : 'z. B. Stegreifaufgabe'}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <Field label="Datum">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>

        <Field label="Notiz (optional)">
          <input
            type="text"
            maxLength={300}
            placeholder="Thema oder Kommentar"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>

        {/* Inside the sheet, so that blocked popups or failed saves stay visible */}
        {(authError || actionError) && (
          <div role="alert" className="space-y-2">
            <p>
              <Highlight>{authError ?? actionError}</Highlight>
            </p>
            {authError && (needsBrowserLink || isEmbeddedFrame) && (
              <a
                href={getStandaloneUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClass('secondary')}
              >
                Im Browser öffnen zum Anmelden
              </a>
            )}
          </div>
        )}

        <div className="space-y-2">
          {/* One main action at a time: the question below has its own. */}
          {!askingDelete && (
            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={saving || !selectedSubject || value === null || Boolean(pointsError)}
            >
              {saving
                ? 'Speichert…'
                : isSignedIn
                  ? 'Speichern'
                  : 'Mit Google anmelden & speichern'}
            </Button>
          )}
          {value === null && !askingDelete && <p className="text-center text-klein">Wähle zuerst eine Note.</p>}
          {editingGrade && onDelete && (
            <div className="flex">
              <ConfirmButton
                key={editingGrade.id}
                label="Löschen"
                confirmLabel="Endgültig löschen"
                question="Diese Note löschen?"
                disabled={saving}
                onAsk={setAskingDelete}
                onConfirm={async () => {
                  const ok = await onDelete(editingGrade.id);
                  if (ok) onClose();
                  return ok;
                }}
              />
            </div>
          )}
        </div>
      </form>
    </Sheet>
  );
}
