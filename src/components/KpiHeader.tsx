import { AlertTriangle, Award, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { formatGermanDecimal } from '../domain/grading';
import type {
  ExamComplianceStatus,
  PromotionStatus,
  SummaryMetrics,
  ViewScope,
} from '../domain/types';

interface KpiHeaderProps {
  scope: ViewScope;
  summary: SummaryMetrics;
  examCompliance: ExamComplianceStatus;
  promotionStatus: PromotionStatus;
  onOpenSetup: () => void;
}

export function KpiHeader({
  scope,
  summary,
  examCompliance,
  promotionStatus,
  onOpenSetup,
}: KpiHeaderProps) {
  const scopeLabel =
    scope === '1'
      ? 'Gesamtschnitt · 1. SJ'
      : scope === '2'
        ? 'Gesamtschnitt · 2. SJ'
        : 'Abschluss-Gesamtschnitt';

  const showComplianceHint = scope === '2' || scope === 'all';

  return (
    <section className="space-y-3 mb-5">
      <div className="grid grid-cols-2 gap-3">
        {/* Gesamtschnitt */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-900 dark:text-white p-4 shadow-xs flex flex-col justify-between min-h-[124px]">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {scopeLabel}
            </span>
          </div>
          <div className="mt-2">
            <div className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums leading-none">
              {formatGermanDecimal(summary.overallAvg)}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              {summary.wordVerdict ? (
                <span className="text-slate-800 dark:text-slate-200 font-medium capitalize">
                  {summary.wordVerdict}
                </span>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">Noch keine Noten</span>
              )}
              {summary.ratedSubjectCount > 0 && (
                <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                  · {summary.ratedSubjectCount}/{summary.totalSubjectCount} Fächer
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Abschlussfächer */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 shadow-xs flex flex-col justify-between min-h-[124px]">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
              <Award className="w-3.5 h-3.5" />
              Abschlussfächer
            </span>
          </div>
          <div className="mt-2">
            <div className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums leading-none">
              {formatGermanDecimal(summary.examSubjectsAvg)}
            </div>
            <div className="mt-2 text-xs text-slate-600 dark:text-slate-400">
              {summary.totalExamSubjectCount === 0 ? (
                <button
                  type="button"
                  onClick={onOpenSetup}
                  className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline cursor-pointer"
                >
                  Im Setup markieren →
                </button>
              ) : (
                <span className="tabular-nums">
                  {summary.ratedExamSubjectCount}/{summary.totalExamSubjectCount} bewertet
                </span>
              )}
              {showComplianceHint && examCompliance.selectedCount > 0 && (
                <p
                  className={`mt-0.5 text-[11px] tabular-nums ${
                    examCompliance.isCompliant
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {examCompliance.selectedCount}/4 Fächer · {examCompliance.totalWeeklyHours}/10h
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Prognosis notice in Σ view when Year 1 continues into Year 2 */}
      {scope === 'all' && summary.usedPrognosisCount > 0 && (
        <div className="flex items-center gap-2 rounded-xl bg-sky-50 dark:bg-sky-500/15 border border-sky-200/80 dark:border-sky-500/30 px-3.5 py-2 text-xs text-sky-900 dark:text-sky-200">
          <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
          <span>
            Enthält {summary.usedPrognosisCount} durchlaufende{' '}
            {summary.usedPrognosisCount === 1 ? 'Fach-Prognose' : 'Fächer als Prognose'} aus dem
            1. SJ (bis Noten im 2. SJ vorliegen).
          </span>
        </div>
      )}

      {/* Vorrückungs- / Bestehens-Ampel */}
      {promotionStatus.level !== 'empty' && (
        <div
          className={`rounded-2xl px-4 py-2.5 border text-xs flex items-start gap-2.5 ${
            promotionStatus.level === 'ok'
              ? 'bg-emerald-50/70 dark:bg-emerald-500/15 border-emerald-200/80 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
              : promotionStatus.level === 'warning'
                ? 'bg-amber-50/90 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-950 dark:text-amber-200'
                : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-950 dark:text-rose-200'
          }`}
        >
          {promotionStatus.level === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          ) : promotionStatus.level === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0">
            <p className="font-semibold">{promotionStatus.headline}</p>
            {promotionStatus.reasons.length > 0 && (
              <ul className="mt-0.5 space-y-0.5 text-[11px] opacity-90">
                {promotionStatus.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
