import {
  Archive,
  ArrowLeft,
  Award,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { useState } from 'react';
import { formatGermanDecimal } from '../domain/grading';
import type { GradeEntry, Subject, SubjectComputation } from '../domain/types';
import type { CustomSubjectInput } from '../services/gradeRepository';
import { gradeBadgeClasses } from './SubjectCard';

interface SubjectDetailViewProps {
  subject: Subject;
  computation: SubjectComputation;
  grades: GradeEntry[];
  saving: boolean;
  onBack: () => void;
  onAddGrade: () => void;
  onEditGrade: (grade: GradeEntry) => void;
  onToggleExam: (isExam: boolean) => Promise<boolean>;
  onSaveExamGrades: (written: number | null, oral: number | null) => Promise<boolean>;
  onUpdateSubject: (input: CustomSubjectInput) => Promise<boolean>;
  onToggleArchive: (archived: boolean) => Promise<boolean>;
}

const GRADE_CHOICES = [1, 2, 3, 4, 5, 6] as const;

export function SubjectDetailView({
  subject,
  computation,
  grades,
  saving,
  onBack,
  onAddGrade,
  onEditGrade,
  onToggleExam,
  onSaveExamGrades,
  onUpdateSubject,
  onToggleArchive,
}: SubjectDetailViewProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [weightSA, setWeightSA] = useState(subject.weightSA);
  const [weightEx, setWeightEx] = useState(subject.weightEx);
  const [weeklyHours, setWeeklyHours] = useState(subject.weeklyHours);
  const [isPromotionSubject, setIsPromotionSubject] = useState(subject.isPromotionSubject);

  const sortedGrades = [...grades].sort((a, b) => b.date.localeCompare(a.date));

  const formulaText = (() => {
    if (computation.usedMode === 'empty') {
      return 'Noch keine Leistungsnachweise eingetragen.';
    }
    if (computation.usedMode === 'sa_only') {
      return `Sonderfall (nur Schulaufgaben): Ø SA = ${formatGermanDecimal(
        computation.exactAvg
      )} → Notenschluss ${computation.finalGrade}`;
    }
    if (computation.usedMode === 'ex_only') {
      return `Sonderfall (nur Exen): Ø Ex = ${formatGermanDecimal(
        computation.exactAvg
      )} → Notenschluss ${computation.finalGrade}`;
    }
    const sumW = subject.weightSA + subject.weightEx || 2;
    const wSA = subject.weightSA + subject.weightEx > 0 ? subject.weightSA : 1;
    const wEx = subject.weightSA + subject.weightEx > 0 ? subject.weightEx : 1;
    return `(${wSA} × ${formatGermanDecimal(computation.saAvg)} + ${wEx} × ${formatGermanDecimal(
      computation.exAvg
    )}) / ${sumW} = ${formatGermanDecimal(computation.exactAvg)} → Notenschluss ${
      computation.finalGrade
    }`;
  })();

  const handleSaveSettings = async () => {
    const ok = await onUpdateSubject({
      id: subject.id,
      schoolYear: subject.schoolYear,
      name: subject.name,
      shortName: subject.shortName,
      category: subject.category,
      weeklyHours,
      closesInYear1: subject.closesInYear1,
      isPromotionSubject,
      isExamEligible: subject.isExamEligible,
      isExamSubject: subject.isExamSubject,
      weightSA,
      weightEx,
    });
    if (ok) setShowSettings(false);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 py-1.5 pr-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Alle Fächer
        </button>

        <button
          type="button"
          onClick={() => {
            setWeightSA(subject.weightSA);
            setWeightEx(subject.weightEx);
            setWeeklyHours(subject.weeklyHours);
            setIsPromotionSubject(subject.isPromotionSubject);
            setShowSettings((v) => !v);
          }}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition cursor-pointer ${
            showSettings
              ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-500'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/80'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Fach
        </button>
      </div>

      {/* Title + Meta */}
      <div>
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{subject.name}</h2>
          {subject.isExamSubject && (
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-200 dark:ring-indigo-500/30 px-2.5 py-0.5 text-xs font-semibold">
              <Award className="w-3 h-3" />
              Abschlussfach
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {subject.schoolYear}. Schuljahr · {subject.weeklyHours} Std./Woche · Gewichtung{' '}
          {subject.weightSA}:{subject.weightEx} (SA:Ex)
          {subject.closesInYear1 ? ' · schließt im 1. SJ ab' : ''}
        </p>
      </div>

      {/* Expandable subject settings */}
      {showSettings && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-4 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Fach-Einstellungen</h3>

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">Abschlussfach</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {subject.templateKey
                  ? 'Wird automatisch zwischen 1. und 2. Schuljahr synchronisiert.'
                  : 'Fließt in den Schnitt der Abschlussfächer ein.'}
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void onToggleExam(!subject.isExamSubject)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                subject.isExamSubject
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {subject.isExamSubject ? 'Aktiv' : 'Aktivieren'}
            </button>
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">Gewichtung (SA : Ex)</p>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setWeightSA(2);
                  setWeightEx(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  weightSA === 2 && weightEx === 1
                    ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-500'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                }`}
              >
                2 : 1 (Standard)
              </button>
              <button
                type="button"
                onClick={() => {
                  setWeightSA(1);
                  setWeightEx(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  weightSA === 1 && weightEx === 1
                    ? 'bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-500'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                }`}
              >
                1 : 1
              </button>
              <div className="flex items-center gap-1.5 text-xs">
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={weightSA}
                  onChange={(e) => setWeightSA(Number(e.target.value))}
                  aria-label="Gewicht Schulaufgaben"
                  className="w-14 rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-center tabular-nums"
                />
                <span>:</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={weightEx}
                  onChange={(e) => setWeightEx(Number(e.target.value))}
                  aria-label="Gewicht Exen"
                  className="w-14 rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-center tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-slate-100 dark:border-slate-800 pt-3">
            <label className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
              <span className="font-semibold block">Wochenstunden</span>
              <input
                type="number"
                min={0.5}
                max={20}
                step={0.5}
                value={weeklyHours}
                onChange={(e) => setWeeklyHours(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm tabular-nums"
              />
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={isPromotionSubject}
                onChange={(e) => setIsPromotionSubject(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700 text-indigo-600 dark:text-indigo-400 focus:ring-indigo-500"
              />
              <span className="font-medium">Vorrückungsfach</span>
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => void onToggleArchive(!subject.archived)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:text-rose-700 cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5" />
              {subject.archived ? 'Wieder aktivieren' : 'Fach ausblenden'}
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveSettings()}
              className="rounded-xl bg-slate-900 dark:bg-indigo-600 text-white px-4 py-2 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-indigo-500 cursor-pointer"
            >
              Speichern
            </button>
          </div>
        </div>
      )}

      {/* Calculation Summary Card */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {computation.examFinalGrade !== null
                ? 'Fach-Gesamtnote (inkl. Prüfung)'
                : 'Notenschluss (gerundet)'}
            </p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span
                className={`inline-flex items-center justify-center w-12 h-12 rounded-2xl text-2xl font-bold tabular-nums ${gradeBadgeClasses(
                  computation.effectiveGrade
                )}`}
              >
                {computation.effectiveGrade ?? '–'}
              </span>
              {computation.exactAvg !== null && (
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <p>
                    Exakter Schnitt:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {formatGermanDecimal(computation.exactAvg)}
                    </strong>
                  </p>
                  {computation.examFinalGrade !== null && (
                    <p>
                      Jahresfortgang:{' '}
                      <strong className="text-slate-800 dark:text-slate-200">{computation.finalGrade}</strong>
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 px-3 py-2 min-w-[78px]">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Ø SA ({subject.weightSA}×)
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatGermanDecimal(computation.saAvg)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 px-3 py-2 min-w-[78px]">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Ø Ex ({subject.weightEx}×)
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatGermanDecimal(computation.exAvg)}
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 rounded-xl px-3 py-2 tabular-nums">
          {formulaText}
        </p>
      </div>

      {/* Grades List */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Leistungsnachweise ({sortedGrades.length})
          </h3>
          <button
            type="button"
            onClick={onAddGrade}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-3.5 py-2 text-xs font-semibold hover:bg-indigo-700 active:scale-[0.98] transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Note eintragen
          </button>
        </div>

        {sortedGrades.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-900/60 p-8 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Noch keine Noten in {subject.name}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Trage deine erste Schulaufgabe oder Ex ein, um den Notenschluss zu berechnen.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {sortedGrades.map((grade) => {
              const pct =
                grade.achievedPoints !== null &&
                grade.maxPoints !== null &&
                grade.maxPoints > 0
                  ? Math.round((grade.achievedPoints / grade.maxPoints) * 1000) / 10
                  : null;
              return (
                <button
                  key={grade.id}
                  type="button"
                  onClick={() => onEditGrade(grade)}
                  className="w-full text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 px-4 py-3 flex items-center justify-between gap-3 transition cursor-pointer"
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <span
                      className={`shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold tracking-wide ${
                        grade.type === 'SA'
                          ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-200/80 dark:ring-indigo-500/30'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 ring-1 ring-slate-200 dark:ring-slate-700'
                      }`}
                    >
                      {grade.type === 'SA' ? 'SA' : 'Ex'}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {grade.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {grade.date}
                        {pct !== null
                          ? ` · ${grade.achievedPoints}/${grade.maxPoints} Pkt. (${formatGermanDecimal(
                              pct,
                              1
                            )} %)`
                          : ''}
                      </p>
                      {grade.note && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">{grade.note}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center text-base font-bold tabular-nums ${gradeBadgeClasses(
                        grade.value
                      )}`}
                    >
                      {grade.value}
                    </span>
                    <Pencil className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* BayFSO § 35 Abschlussprüfung Card (Year 2 Exam Subjects) */}
      {subject.schoolYear === 2 && subject.isExamSubject && (
        <div className="rounded-2xl bg-indigo-50/60 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-500/30 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-indigo-950 dark:text-indigo-100 flex items-center gap-1.5">
                <Award className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Abschlussprüfung (§ 35 FSO)
              </h3>
              <p className="text-[11px] text-indigo-800/80 dark:text-indigo-200/80">
                Jahresfortgang und Prüfungsnote zählen 1:1. Mündlich optional (schriftlich 2:1).
              </p>
            </div>
            {(subject.examWrittenGrade !== null || subject.examOralGrade !== null) && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void onSaveExamGrades(null, null)}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Leeren
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            <div>
              <p className="text-xs font-semibold text-indigo-950 dark:text-indigo-100 mb-1.5">
                Schriftliche Prüfungsnote
              </p>
              <div className="grid grid-cols-6 gap-1.5">
                {GRADE_CHOICES.map((g) => {
                  const active = subject.examWrittenGrade === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void onSaveExamGrades(
                          active ? null : g,
                          active ? null : subject.examOralGrade
                        )
                      }
                      className={`h-10 rounded-xl text-sm font-bold tabular-nums transition cursor-pointer ${
                        active
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-indigo-200/80 dark:border-indigo-500/30 hover:bg-indigo-50 dark:hover:bg-indigo-500/20'
                      }`}
                    >
                      {g}
                    </button>
                  );
                })}
              </div>
            </div>

            {subject.examWrittenGrade !== null && (
              <div>
                <p className="text-xs font-semibold text-indigo-950 dark:text-indigo-100 mb-1.5">
                  Mündliche Prüfungsnote (optional)
                </p>
                <div className="grid grid-cols-6 gap-1.5">
                  {GRADE_CHOICES.map((g) => {
                    const active = subject.examOralGrade === g;
                    return (
                      <button
                        key={g}
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          void onSaveExamGrades(subject.examWrittenGrade, active ? null : g)
                        }
                        className={`h-10 rounded-xl text-sm font-bold tabular-nums transition cursor-pointer ${
                          active
                            ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-xs'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-indigo-200/80 dark:border-indigo-500/30 hover:bg-indigo-50 dark:hover:bg-indigo-500/20'
                        }`}
                      >
                        {g}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {computation.examFinalGrade !== null && (
            <div className="rounded-xl bg-white/90 dark:bg-slate-900/90 border border-indigo-200/70 dark:border-indigo-500/30 px-3 py-2 text-xs text-indigo-950 dark:text-indigo-100 space-y-0.5 tabular-nums">
              <p>
                Prüfungsnote: <strong>{computation.pruefungsNote}</strong> · Jahresfortgang:{' '}
                <strong>{computation.finalGrade}</strong> → Gesamtnote:{' '}
                <strong>{computation.examFinalGrade}</strong>
              </p>
              {computation.tieBreakerApplied === 'pruefungsnote' && (
                <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                  Bei Gleichstand (n,5) gibt die Prüfungsnote den Ausschlag.
                </p>
              )}
              {computation.tieBreakerApplied === 'jfn_confirmed_by_oral' && (
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  Mündliche Note bestätigt die Jahresfortgangsnote – sie gibt bei n,5 den
                  Ausschlag.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
