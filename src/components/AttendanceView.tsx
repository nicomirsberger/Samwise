import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  Link2,
  RefreshCw,
  ShieldAlert,
  Target,
} from 'lucide-react';
import { useState } from 'react';
import { formatUntisDateGerman, formatUntisTime } from '../domain/attendance';
import { formatGermanDecimal } from '../domain/grading';
import type {
  AbsenceStatusCategory,
  AttendanceReport,
  AttendanceTimeframe,
  WebUntisSnapshot,
} from '../domain/webuntisTypes';

interface AttendanceViewProps {
  snapshot: WebUntisSnapshot | null;
  report: AttendanceReport | null;
  snapshotLoading: boolean;
  hasDeviceCredentials: boolean;
  syncing: boolean;
  syncError: string | null;
  timeframe: AttendanceTimeframe;
  onChangeTimeframe: (tf: AttendanceTimeframe) => void;
  onChangeTargetPercent: (pct: number) => Promise<boolean>;
  onOpenConnect: () => void;
  onSyncNow: () => Promise<boolean>;
}

const TARGET_PRESETS = [70, 75, 80, 85, 90] as const;

type AbsenceFilter = 'all' | AbsenceStatusCategory;

function formatHours(value: number): string {
  if (Math.abs(value - Math.round(value)) < 0.05) {
    return String(Math.round(value));
  }
  return formatGermanDecimal(value, 1);
}

function formatSyncedAt(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt);
}

function statusBadgeLabel(cat: AbsenceStatusCategory, rawStatus: string, reason?: string): string {
  if (cat === 'excused') return 'Entschuldigt';
  if (cat === 'open') return 'Offen';
  const normalizedStatus = rawStatus.trim().toLowerCase();
  const normalizedReason = (reason ?? '').trim().toLowerCase();
  if (
    normalizedStatus.includes('offen') ||
    (normalizedStatus === '' && (normalizedReason === '' || normalizedReason === 'offen'))
  ) {
    return 'Unentschuldigt (Offen)';
  }
  return 'Unentschuldigt';
}

export function AttendanceView({
  snapshot,
  report,
  snapshotLoading,
  hasDeviceCredentials,
  syncing,
  syncError,
  timeframe,
  onChangeTimeframe,
  onChangeTargetPercent,
  onOpenConnect,
  onSyncNow,
}: AttendanceViewProps) {
  const [showTargetPicker, setShowTargetPicker] = useState(false);
  const [absenceFilter, setAbsenceFilter] = useState<AbsenceFilter>('all');
  const [expandedSubjectKey, setExpandedSubjectKey] = useState<string | null>(null);

  if (snapshotLoading) {
    return (
      <div className="space-y-3">
        <div className="h-44 rounded-3xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
      </div>
    );
  }

  if (!snapshot || !report) {
    return (
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-6 shadow-xs space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
            <CalendarClock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Anwesenheitsquote &amp; Fehlzeiten
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              Verbinde einmalig dein WebUntis-Konto (per App-Schlüssel, ohne Passwort) für
              automatische Auswertung beim App-Start.
            </p>
          </div>
        </div>

        <ul className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 border border-slate-200/70 dark:border-slate-800">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
            <span>
              <strong>Entfallene Stunden fallen sauber weg</strong> — zählen weder als anwesend
              noch als abwesend.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
            <span>
              <strong>Quote in % &amp; Unterrichtsstunden</strong> (stattgefunden, anwesend,
              entschuldigt, offen &amp; unentschuldigt) — gesamt und pro Fach.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
            <span>
              <strong>Anpassbare Zielgrenze</strong> (Standard 70 % wie bei Aufstiegs-BAföG)
              mit Rest-Puffer in Stunden.
            </span>
          </li>
        </ul>

        <button
          type="button"
          onClick={onOpenConnect}
          className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 text-white py-3.5 px-4 text-sm font-semibold hover:bg-indigo-700 active:scale-[0.99] transition cursor-pointer shadow-sm"
        >
          <Link2 className="w-4 h-4" />
          WebUntis verbinden
        </button>
      </div>
    );
  }

  const pct = report.attendancePercent;
  const target = report.targetPercent;
  const isBelowTarget = pct !== null && pct < target;

  const excusedCount = report.annotatedAbsences.filter(
    (a) => a.statusCategory === 'excused'
  ).length;
  const openCount = report.annotatedAbsences.filter(
    (a) => a.statusCategory === 'open'
  ).length;
  const unexcusedCount = report.annotatedAbsences.filter(
    (a) => a.statusCategory === 'unexcused'
  ).length;

  const syncedLabel = formatSyncedAt(snapshot.syncedAt);
  const effectiveFilter: AbsenceFilter =
    absenceFilter === 'open' && openCount === 0 ? 'all' : absenceFilter;

  const filteredAbsences =
    effectiveFilter === 'all'
      ? report.annotatedAbsences
      : report.annotatedAbsences.filter((a) => a.statusCategory === effectiveFilter);

  return (
    <div className="space-y-5">
      {syncError && (
        <div
          role="alert"
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-4 py-3 text-xs text-slate-800 dark:text-slate-200 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
          <span>{syncError}</span>
        </div>
      )}

      {/* Hero Attendance KPI Card — clean monochrome surface, zero traffic-light fills */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 text-slate-900 dark:text-white p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {snapshot.schoolYearName}
              {syncedLabel ? ` · Stand ${syncedLabel}` : ''}
            </span>
          </div>
          {hasDeviceCredentials ? (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void onSyncNow()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-800 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] dark:border-white/10 dark:text-slate-100 px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Synct…' : 'Sync'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenConnect}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              Gerät verbinden
            </button>
          )}
        </div>

        {/* Big Percentage + Target Button */}
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Anwesenheitsquote</p>
            <p className="text-4xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white mt-0.5">
              {pct !== null ? `${formatGermanDecimal(pct, 1)} %` : '–'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowTargetPicker((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-800 dark:bg-white/[0.07] dark:hover:bg-white/[0.13] dark:border-white/10 dark:text-slate-200 px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            <Target className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            Ziel: {target} %
          </button>
        </div>

        {/* Progress Bar with Target Marker */}
        <div className="space-y-1.5">
          <div className="relative h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-slate-900 dark:bg-slate-100 transition-all"
              style={{ width: `${Math.min(100, Math.max(0, pct ?? 0))}%` }}
            />
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-indigo-600 dark:bg-indigo-400"
              style={{ left: `${target}%` }}
              title={`Zielgrenze ${target} %`}
            />
          </div>

          {showTargetPicker && (
            <div className="pt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">
                Zielgrenze:
              </span>
              {TARGET_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={async () => {
                    await onChangeTargetPercent(preset);
                    setShowTargetPicker(false);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums cursor-pointer transition ${
                    target === preset
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-white/[0.08] dark:text-slate-300 dark:hover:bg-white/[0.15]'
                  }`}
                >
                  {preset} %
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Clean Neutral Buffer Status Strip */}
        {report.heldHours > 0 && (
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 text-slate-700 dark:bg-white/[0.05] dark:border-white/10 dark:text-slate-200 px-3.5 py-2.5 text-xs font-medium flex items-center gap-2">
            {isBelowTarget ? (
              <>
                <ShieldAlert className="w-4 h-4 shrink-0 text-slate-500 dark:text-slate-400" />
                <span>
                  Unter der {target}%-Grenze
                  {report.hoursNeededToRecover !== null
                    ? ` — noch ${report.hoursNeededToRecover} Std. in Folge anwesend zum Aufholen.`
                    : '.'}
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 shrink-0 text-slate-500 dark:text-slate-400" />
                <span>
                  Du darfst aktuell noch{' '}
                  <strong className="text-slate-900 dark:text-white tabular-nums">
                    {report.remainingBufferHours} Std.
                  </strong>{' '}
                  fehlen bis zur {target}%-Grenze.
                </span>
              </>
            )}
          </div>
        )}

        {/* 3-Column Hours Breakdown — clean uniform neutral tiles */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 dark:bg-white/[0.04] dark:border-white/[0.08] px-3 py-2.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Stattgefunden</p>
            <p className="text-lg font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
              {formatHours(report.heldHours)}{' '}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">Std.</span>
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 dark:bg-white/[0.04] dark:border-white/[0.08] px-3 py-2.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Anwesend</p>
            <p className="text-lg font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
              {formatHours(report.presentHours)}{' '}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">Std.</span>
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 dark:bg-white/[0.04] dark:border-white/[0.08] px-3 py-2.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Abwesend</p>
            <p className="text-lg font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
              {formatHours(report.absentHours)}{' '}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">Std.</span>
            </p>
          </div>
        </div>

        {/* Absence Status Breakdown — clean neutral surface */}
        <div
          className={`grid ${report.openHours > 0 ? 'grid-cols-3' : 'grid-cols-2'} gap-2 text-[11px] tabular-nums`}
        >
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 dark:bg-white/[0.03] dark:border-white/[0.08] px-2.5 py-1.5 flex items-center justify-between gap-1">
            <span className="text-slate-500 dark:text-slate-400 truncate">Entschuldigt</span>
            <strong className="text-slate-900 dark:text-slate-100 shrink-0">
              {formatHours(report.excusedHours)} Std.
            </strong>
          </div>
          {report.openHours > 0 && (
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 dark:bg-white/[0.03] dark:border-white/[0.08] px-2.5 py-1.5 flex items-center justify-between gap-1">
              <span className="text-slate-500 dark:text-slate-400 truncate">Offen</span>
              <strong className="text-slate-900 dark:text-slate-100 shrink-0">
                {formatHours(report.openHours)} Std.
              </strong>
            </div>
          )}
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 dark:bg-white/[0.03] dark:border-white/[0.08] px-2.5 py-1.5 flex items-center justify-between gap-1">
            <span className="text-slate-500 dark:text-slate-400 truncate">
              {report.openHours > 0 ? 'Unentsch.' : 'Unentschuldigt'}
            </span>
            <strong className="text-slate-900 dark:text-slate-100 shrink-0">
              {formatHours(report.unexcusedHours)} Std.
            </strong>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 tabular-nums">
          <Clock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
          {formatHours(report.cancelledHours)} Std. entfallen (aus der Berechnung herausgenommen)
        </p>
      </section>

      {snapshot.absencesStatus === 'unavailable' && snapshot.absencesNote && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">{snapshot.absencesNote}</p>
        </div>
      )}

      {/* Timeframe Switcher */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-200/70 dark:bg-slate-800/80 p-1">
        {(
          [
            ['schoolyear', 'Schuljahr'],
            ['month', 'Dieser Monat'],
            ['last30days', 'Letzte 30 Tage'],
          ] as const
        ).map(([tf, label]) => (
          <button
            key={tf}
            type="button"
            onClick={() => onChangeTimeframe(tf)}
            className={`rounded-xl py-2 text-xs font-semibold transition cursor-pointer ${
              timeframe === tf
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Per-Subject Breakdown — crisp monochrome percentages + expandable exact WebUntis dates */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Pro Fach ({report.bySubject.length})
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Tippen für Termine · Niedrigste Quote zuerst
          </span>
        </div>

        {report.bySubject.length === 0 ? (
          <p className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 text-xs text-slate-500 dark:text-slate-400 text-center">
            Keine stattgefundenen Stunden in diesem Zeitraum.
          </p>
        ) : (
          <div className="space-y-2">
            {report.bySubject.map((row) => {
              const isExpanded = expandedSubjectKey === row.subjectKey;
              const sortedOcc = [...row.occurrences].sort(
                (a, b) => b.date - a.date || b.startTime - a.startTime
              );

              return (
                <div
                  key={row.subjectKey}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-2xs overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSubjectKey((prev) =>
                        prev === row.subjectKey ? null : row.subjectKey
                      )
                    }
                    className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:text-slate-300 shrink-0">
                          {row.shortName}
                        </span>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {row.longName}
                        </p>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-1">
                        {formatHours(row.presentHours)} / {formatHours(row.heldHours)} Std. anwesend
                        {row.absentHours > 0 && ` · ${formatHours(row.absentHours)} fehlend`}
                        {row.openHours > 0 && ` (${formatHours(row.openHours)} offen)`}
                        {row.unexcusedHours > 0 && ` (${formatHours(row.unexcusedHours)} unent.)`}
                        {row.cancelledHours > 0 && ` · ${formatHours(row.cancelledHours)} entf.`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 px-2.5 py-1 text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                        {row.attendancePercent !== null
                          ? `${formatGermanDecimal(row.attendancePercent, 1)} %`
                          : '–'}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 transition-transform ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 px-4 py-2.5 space-y-1.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Stattgefundene WebUntis-Einträge ({sortedOcc.length})
                      </p>
                      <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                        {sortedOcc.map((occ, idx) => (
                          <div
                            key={`${occ.date}_${occ.startTime}_${idx}`}
                            className="py-1.5 flex items-center justify-between gap-2 text-xs tabular-nums"
                          >
                            <span className="text-slate-700 dark:text-slate-300">
                              <strong className="font-semibold text-slate-900 dark:text-slate-100">
                                {formatUntisDateGerman(occ.date)}
                              </strong>{' '}
                              · {formatUntisTime(occ.startTime)}–{formatUntisTime(occ.endTime)}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                              {formatHours(occ.units)} Std.
                              {occ.absentUnits > 0 ? ` (${formatHours(occ.absentUnits)} fehlend)` : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Absences List with Clean Monochrome Filter */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Eingetragene Abwesenheiten ({report.annotatedAbsences.length})
          </h3>
        </div>

        {/* Status Filter Pills — unified monochrome active state */}
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', `Alle (${report.annotatedAbsences.length})`],
              ['excused', `Entschuldigt (${excusedCount})`],
              ...(openCount > 0 ? ([['open', `Offen (${openCount})`]] as const) : []),
              ['unexcused', `Unentschuldigt (${unexcusedCount})`],
            ] as readonly [AbsenceFilter, string][]
          ).map(([key, label]) => {
            const active = effectiveFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setAbsenceFilter(key)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold tabular-nums transition cursor-pointer ${
                  active
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {filteredAbsences.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 text-xs text-slate-500 dark:text-slate-400 text-center">
            {effectiveFilter === 'all'
              ? 'Keine Abwesenheiten in diesem Zeitraum.'
              : 'Keine Abwesenheiten mit diesem Status in diesem Zeitraum.'}
          </div>
        ) : (
          <div className="space-y-2">
            {filteredAbsences.map(
              ({ absence, statusCategory, countedHours, cancelledOverlapHours, subjects }) => (
                <div
                  key={absence.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 px-4 py-3 space-y-1.5 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatUntisDateGerman(absence.startDate)}
                      {absence.endDate !== absence.startDate
                        ? ` – ${formatUntisDateGerman(absence.endDate)}`
                        : ''}{' '}
                      <span className="font-normal text-slate-500 dark:text-slate-400">
                        ({formatUntisTime(absence.startTime)}–{formatUntisTime(absence.endTime)})
                      </span>
                    </div>
                    <span className="shrink-0 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      {statusBadgeLabel(statusCategory, absence.excuseStatus, absence.reason)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <span className="truncate">
                      {absence.reason || absence.text || 'Abwesenheit'}
                      {subjects.length > 0 ? ` · ${subjects.join(', ')}` : ''}
                    </span>
                    <span className="shrink-0 font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatHours(countedHours)} Std.
                    </span>
                  </div>

                  {cancelledOverlapHours > 0 && (
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                      +{formatHours(cancelledOverlapHours)} Std. waren entfallen (nicht als
                      Fehlzeit gezählt)
                    </p>
                  )}
                </div>
              )
            )}
          </div>
        )}
      </section>
    </div>
  );
}
