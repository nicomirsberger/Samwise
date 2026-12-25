import { Award, Plus } from 'lucide-react';
import { formatGermanDecimal } from '../domain/grading';
import type { ScopeSubjectRow } from '../domain/types';

export function gradeBadgeClasses(grade: number | null): string {
  switch (grade) {
    case 1:
      return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30';
    case 2:
      return 'bg-teal-50 text-teal-700 ring-1 ring-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:ring-teal-500/30';
    case 3:
      return 'bg-sky-50 text-sky-700 ring-1 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30';
    case 4:
      return 'bg-amber-50 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30';
    case 5:
      return 'bg-orange-50 text-orange-800 ring-1 ring-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-500/30';
    case 6:
      return 'bg-rose-50 text-rose-700 ring-1 ring-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30';
    default:
      return 'bg-slate-100 text-slate-400 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:ring-slate-700';
  }
}

interface SubjectCardProps {
  row: ScopeSubjectRow;
  showYearTag?: boolean;
  onSelect: () => void;
  onQuickAddGrade: () => void;
}

export function SubjectCard({
  row,
  showYearTag = false,
  onSelect,
  onQuickAddGrade,
}: SubjectCardProps) {
  const { subject, computation, isPrognosis } = row;

  return (
    <div className="group flex items-center gap-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 shadow-2xs transition">
      <button
        type="button"
        onClick={onSelect}
        className="flex-1 min-w-0 text-left px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
              {subject.name}
            </span>
            {subject.isExamSubject && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 ring-1 ring-indigo-200/80 dark:ring-indigo-500/30 px-2 py-0.5 text-[10px] font-semibold">
                <Award className="w-2.5 h-2.5" />
                Abschluss
              </span>
            )}
            {isPrognosis && (
              <span className="rounded-full bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 ring-1 ring-sky-200 dark:ring-sky-500/30 px-2 py-0.5 text-[10px] font-medium">
                Prognose 1. SJ
              </span>
            )}
            {showYearTag && !isPrognosis && (
              <span className="rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 text-[10px] font-medium">
                {subject.schoolYear}. SJ
              </span>
            )}
          </div>

          <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              {computation.saCount} SA · {computation.exCount} Ex
            </span>
            {computation.exactAvg !== null && (
              <>
                <span className="text-slate-300 dark:text-slate-600">•</span>
                <span>Schnitt {formatGermanDecimal(computation.exactAvg)}</span>
              </>
            )}
            {computation.examFinalGrade !== null && (
              <>
                <span className="text-slate-300 dark:text-slate-600">•</span>
                <span className="text-indigo-600 dark:text-indigo-400 font-medium">inkl. Prüfung</span>
              </>
            )}
          </div>
        </div>

        <div
          className={`w-11 h-11 rounded-xl flex items-center justify-center text-lg font-bold tabular-nums shrink-0 ${gradeBadgeClasses(
            computation.effectiveGrade
          )}`}
          aria-label={
            computation.effectiveGrade
              ? `Notenschluss ${computation.effectiveGrade}`
              : 'Noch keine Note'
          }
        >
          {computation.effectiveGrade ?? '–'}
        </div>
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onQuickAddGrade();
        }}
        title={`Note in ${subject.name} eintragen`}
        aria-label={`Note in ${subject.name} eintragen`}
        className="mr-3 w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 dark:hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 active:scale-95 transition cursor-pointer"
      >
        <Plus className="w-5 h-5" />
      </button>
    </div>
  );
}
