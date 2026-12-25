import {
  AlertCircle,
  Calculator,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { formatGermanDecimal, pointsToGrade } from '../domain/grading';
import type {
  GradeEntry,
  GradeType,
  GradingKeyThresholds,
  Subject,
} from '../domain/types';
import { getStandaloneUrl } from '../services/firebase';
import type { GradeInput } from '../services/gradeRepository';

interface GradeFormSheetProps {
  open: boolean;
  subjects: Subject[];
  defaultSubjectId: string;
  editingGrade: GradeEntry | null;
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

const GRADE_BUTTONS = [1, 2, 3, 4, 5, 6] as const;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function GradeFormSheet({
  open,
  subjects,
  defaultSubjectId,
  editingGrade,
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

  const [subjectId, setSubjectId] = useState(defaultSubjectId);
  const [type, setType] = useState<GradeType>('SA');
  const [value, setValue] = useState<number>(2);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [showKeyCalc, setShowKeyCalc] = useState(false);
  const [achievedStr, setAchievedStr] = useState('');
  const [maxStr, setMaxStr] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingGrade) {
      setSubjectId(editingGrade.subjectId);
      setType(editingGrade.type);
      setValue(editingGrade.value);
      setTitle(editingGrade.title);
      setDate(editingGrade.date);
      setNote(editingGrade.note ?? '');
      const hasPts =
        editingGrade.achievedPoints !== null && editingGrade.maxPoints !== null;
      setShowKeyCalc(hasPts);
      setAchievedStr(hasPts ? String(editingGrade.achievedPoints) : '');
      setMaxStr(hasPts ? String(editingGrade.maxPoints) : '');
    } else {
      const initialId =
        activeSubjects.find((s) => s.id === defaultSubjectId)?.id ??
        activeSubjects[0]?.id ??
        '';
      setSubjectId(initialId);
      setType('SA');
      setValue(2);
      setTitle('');
      setDate(todayIso());
      setNote('');
      setShowKeyCalc(false);
      setAchievedStr('');
      setMaxStr('');
    }
  }, [open, editingGrade, defaultSubjectId]);

  useEffect(() => {
    if (!open || editingGrade) return;
    if (activeSubjects.some((s) => s.id === subjectId)) return;
    const suffix = subjectId.startsWith('preview_')
      ? subjectId.slice('preview'.length)
      : null;
    const remapped = suffix
      ? activeSubjects.find((s) => s.id.endsWith(suffix))
      : undefined;
    const fallbackId = remapped?.id ?? activeSubjects[0]?.id ?? '';
    if (fallbackId && fallbackId !== subjectId) {
      setSubjectId(fallbackId);
    }
  }, [open, editingGrade, subjectId, activeSubjects]);

  if (!open) return null;

  const selectedSubject = activeSubjects.find((s) => s.id === subjectId);
  const achievedNum = achievedStr.trim() === '' ? null : Number(achievedStr.replace(',', '.'));
  const maxNum = maxStr.trim() === '' ? null : Number(maxStr.replace(',', '.'));
  const keyResult =
    achievedNum !== null && maxNum !== null
      ? pointsToGrade(achievedNum, maxNum, gradingKey)
      : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedSubject) return;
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="grade-sheet-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 max-h-[92dvh] overflow-y-auto animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-100 dark:border-slate-800 px-5 py-4 flex items-center justify-between">
          <h2 id="grade-sheet-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
            {editingGrade ? 'Note bearbeiten' : 'Neue Note eintragen'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="w-9 h-9 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          {/* Subject */}
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Fach</span>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              disabled={Boolean(editingGrade)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none disabled:bg-slate-50 dark:disabled:bg-slate-800/60"
            >
              <optgroup label="1. Schuljahr">
                {activeSubjects
                  .filter((s) => s.schoolYear === 1)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="2. Schuljahr">
                {activeSubjects
                  .filter((s) => s.schoolYear === 2)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </optgroup>
            </select>
          </label>

          {/* Type: SA vs Ex */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Art</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setType('SA')}
                className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  type === 'SA'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                }`}
              >
                Schulaufgabe ({selectedSubject?.weightSA ?? 2}×)
              </button>
              <button
                type="button"
                onClick={() => setType('EX')}
                className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  type === 'EX'
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                }`}
              >
                Ex / Klein ({selectedSubject?.weightEx ?? 1}×)
              </button>
            </div>
          </div>

          {/* Grade 1-6 */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">Note (1–6)</span>
            <div className="grid grid-cols-6 gap-2">
              {GRADE_BUTTONS.map((g) => {
                const selected = value === g;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setValue(g)}
                    className={`h-12 rounded-2xl text-lg font-bold tabular-nums transition cursor-pointer ${
                      selected
                        ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-sm scale-[1.03]'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {g}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Points -> Grade converter */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowKeyCalc((v) => !v)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Calculator className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                Punkte in Note umrechnen (Notenschlüssel)
              </span>
              {showKeyCalc ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {showKeyCalc && (
              <div className="px-3.5 pb-3.5 pt-1 space-y-2.5 border-t border-slate-200/70 dark:border-slate-800">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
                    <span>Erreichte Punkte</span>
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      step="0.5"
                      inputMode="decimal"
                      placeholder="z. B. 42"
                      value={achievedStr}
                      onChange={(e) => setAchievedStr(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                    />
                  </label>
                  <label className="text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
                    <span>Maximalpunkte</span>
                    <input
                      type="number"
                      min={0.5}
                      max={10000}
                      step="0.5"
                      inputMode="decimal"
                      placeholder="z. B. 50"
                      value={maxStr}
                      onChange={(e) => setMaxStr(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                    />
                  </label>
                </div>

                {keyResult && (
                  <div className="flex items-center justify-between rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-500/30 px-3 py-2 text-xs">
                    <span className="tabular-nums text-slate-700 dark:text-slate-300">
                      <strong>{formatGermanDecimal(keyResult.percent, 1)} %</strong> → Note{' '}
                      <strong className="text-indigo-700 dark:text-indigo-300">{keyResult.grade}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setValue(keyResult.grade)}
                      className="rounded-lg bg-indigo-600 text-white px-2.5 py-1 text-[11px] font-semibold hover:bg-indigo-700 cursor-pointer"
                    >
                      Übernehmen
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Title & Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Bezeichnung (optional)
              </span>
              <input
                type="text"
                maxLength={100}
                placeholder={type === 'SA' ? 'z. B. 1. Schulaufgabe' : 'z. B. Stegreifaufgabe'}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Datum</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm tabular-nums focus:border-indigo-500 focus:outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Notiz (optional)</span>
            <input
              type="text"
              maxLength={300}
              placeholder="Thema oder Kommentar"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </label>

          {/* Inline auth / save errors so blocked popups or failed saves stay visible inside the sheet */}
          {(authError || actionError) && (
            <div
              role="alert"
              className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-3.5 py-3 text-xs text-rose-900 dark:text-rose-200 space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{authError ?? actionError}</p>
              </div>
              {authError && (needsBrowserLink || isEmbeddedFrame) && (
                <a
                  href={getStandaloneUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 text-white px-3 py-2 text-xs font-semibold hover:bg-rose-700 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Im Browser öffnen zum Anmelden
                </a>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center gap-2 pt-2 safe-bottom">
            {editingGrade && onDelete && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  const ok = await onDelete(editingGrade.id);
                  if (ok) onClose();
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 px-4 py-3 text-sm font-semibold hover:bg-rose-100 dark:hover:bg-rose-500/25 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Löschen
              </button>
            )}
            <button
              type="submit"
              disabled={saving || !selectedSubject}
              className="flex-1 rounded-2xl bg-indigo-600 text-white py-3 px-4 text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 active:scale-[0.99] transition cursor-pointer"
            >
              {saving
                ? 'Speichert…'
                : isSignedIn
                  ? 'Speichern'
                  : 'Mit Google anmelden & speichern'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
