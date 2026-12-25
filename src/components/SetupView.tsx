import type { User } from 'firebase/auth';
import {
  Archive,
  Award,
  BookOpen,
  Check,
  HardDrive,
  Link2,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sun,
  Trash2,
  Unlink,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { DEFAULT_GRADING_KEY } from '../domain/curriculum';
import type {
  ExamComplianceStatus,
  GradingKeyThresholds,
  SchoolYear,
  Subject,
  SubjectCategory,
} from '../domain/types';
import type { WebUntisSnapshot } from '../domain/webuntisTypes';
import type { ThemeMode } from '../hooks/useTheme';
import type { CustomSubjectInput } from '../services/gradeRepository';

interface SetupViewProps {
  user: User | null;
  isLocalMode: boolean;
  themeMode: ThemeMode;
  onChangeThemeMode: (mode: ThemeMode) => void;
  subjects: Subject[];
  examCompliance: ExamComplianceStatus;
  gradingKey: GradingKeyThresholds;
  saving: boolean;
  webuntisSnapshot: WebUntisSnapshot | null;
  webuntisHasCreds: boolean;
  webuntisSyncing: boolean;
  webuntisSummary: string | null;
  onOpenWebUntisConnect: () => void;
  onWebUntisSyncNow: () => Promise<boolean>;
  onWebUntisDisconnect: (clearCloudCache: boolean) => Promise<boolean>;
  onSignIn: () => void;
  onSignOut: () => void;
  onToggleExam: (subjectId: string, isExam: boolean) => Promise<boolean>;
  onToggleArchive: (subjectId: string, archived: boolean) => Promise<boolean>;
  onDeleteSubject: (subjectId: string) => Promise<boolean>;
  onAddCustomSubject: (input: CustomSubjectInput) => Promise<boolean>;
  onUpdateGradingKey: (key: GradingKeyThresholds) => Promise<boolean>;
}

export function SetupView({
  user,
  isLocalMode,
  themeMode,
  onChangeThemeMode,
  subjects,
  examCompliance,
  gradingKey,
  saving,
  webuntisSnapshot,
  webuntisHasCreds,
  webuntisSyncing,
  webuntisSummary,
  onOpenWebUntisConnect,
  onWebUntisSyncNow,
  onWebUntisDisconnect,
  onSignIn,
  onSignOut,
  onToggleExam,
  onToggleArchive,
  onDeleteSubject,
  onAddCustomSubject,
  onUpdateGradingKey,
}: SetupViewProps) {
  const [keyDraft, setKeyDraft] = useState<GradingKeyThresholds>(gradingKey);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [keySaved, setKeySaved] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setKeyDraft(gradingKey);
  }, [gradingKey]);

  // Custom subject form state
  const [customYear, setCustomYear] = useState<SchoolYear>(1);
  const [customName, setCustomName] = useState('');
  const [customShortName, setCustomShortName] = useState('');
  const [customHours, setCustomHours] = useState(2);
  const [customCategory, setCustomCategory] = useState<SubjectCategory>('pflicht');
  const [customWeightSA, setCustomWeightSA] = useState(2);
  const [customWeightEx, setCustomWeightEx] = useState(1);
  const [customExamEligible, setCustomExamEligible] = useState(true);
  const [subjectCreatedMsg, setSubjectCreatedMsg] = useState<string | null>(null);

  const activeSubjects = [...subjects]
    .filter((s) => !s.archived)
    .sort((a, b) => a.schoolYear - b.schoolYear || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'de'));

  const y2ActiveSubjects = activeSubjects.filter((s) => s.schoolYear === 2);

  const examCandidates = y2ActiveSubjects.filter(
    (s) => s.isExamEligible || s.isExamSubject
  );

  const archivedSubjects = [...subjects]
    .filter((s) => s.archived)
    .sort((a, b) => a.schoolYear - b.schoolYear || a.name.localeCompare(b.name, 'de'));

  const handleSaveKey = async (e: FormEvent) => {
    e.preventDefault();
    setKeySaved(false);
    const { grade1, grade2, grade3, grade4, grade5 } = keyDraft;
    if (
      !(
        Number.isFinite(grade1) &&
        Number.isFinite(grade2) &&
        Number.isFinite(grade3) &&
        Number.isFinite(grade4) &&
        Number.isFinite(grade5) &&
        grade1 <= 100 &&
        grade1 > grade2 &&
        grade2 > grade3 &&
        grade3 > grade4 &&
        grade4 >= 1 &&
        grade4 > grade5 &&
        grade5 >= 0
      )
    ) {
      setKeyError(
        'Prozentgrenzen müssen streng absteigend sein (Note 1 ≤ 100 %, Note 4 ≥ 1 %, Note 5 ≥ 0 %).'
      );
      return;
    }
    setKeyError(null);
    const ok = await onUpdateGradingKey(keyDraft);
    if (ok) setKeySaved(true);
  };

  const handleCreateCustom = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = customName.trim();
    if (!cleanName) return;
    setSubjectCreatedMsg(null);
    const cleanShort = (customShortName.trim() || cleanName.slice(0, 4)).toUpperCase().slice(0, 12);
    const ok = await onAddCustomSubject({
      schoolYear: customYear,
      name: cleanName,
      shortName: cleanShort,
      category: customCategory,
      weeklyHours: customHours,
      closesInYear1: customYear === 1,
      isPromotionSubject: customCategory !== 'zusatz',
      isExamEligible: customExamEligible,
      isExamSubject: false,
      weightSA: customWeightSA,
      weightEx: customWeightEx,
    });
    if (ok) {
      setCustomName('');
      setCustomShortName('');
      setSubjectCreatedMsg(`„${cleanName}“ (${customYear}. SJ) angelegt.`);
    }
  };

  const themeOptions: Array<{ mode: ThemeMode; label: string; icon: typeof Sun }> = [
    { mode: 'system', label: 'System', icon: Monitor },
    { mode: 'light', label: 'Hell', icon: Sun },
    { mode: 'dark', label: 'Dunkel', icon: Moon },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Einstellungen &amp; Fächer
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Design, eigene Fächer, Abschlussfächer, WebUntis, Notenschlüssel &amp; Speicher.
        </p>
      </div>

      {/* 0. Darstellung (Light / Dark / System) */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 space-y-3 shadow-xs">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Moon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Darstellung
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Wähle Hell, Dunkel oder automatisch passend zu deinem Gerät.
          </p>
        </div>

        <div
          className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/90 p-1 border border-slate-200/80 dark:border-slate-700/80"
          role="radiogroup"
          aria-label="Design wählen"
        >
          {themeOptions.map((opt) => {
            const Icon = opt.icon;
            const active = themeMode === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChangeThemeMode(opt.mode)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {opt.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 1. Eigene Fächer */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 space-y-4 shadow-xs">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Eigene Fächer
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Lege deine Fächer für das 1. oder 2. Schuljahr an — passend für jede Fachrichtung.
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2.5 py-1 text-[11px] font-semibold tabular-nums">
            {activeSubjects.length} aktiv
          </span>
        </div>

        {/* Neues Fach anlegen */}
        <form
          onSubmit={(e) => void handleCreateCustom(e)}
          className="rounded-2xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Neues Fach anlegen
            </span>
            <div className="inline-flex rounded-lg bg-slate-200/75 dark:bg-slate-800 p-0.5 text-[11px] font-semibold">
              {([1, 2] as const).map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setCustomYear(yr)}
                  className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
                    customYear === yr
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {yr}. SJ
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="sm:col-span-2 block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Fachname
              </span>
              <input
                type="text"
                required
                maxLength={100}
                placeholder="z. B. Softwareentwicklung, Elektrotechnik, BWL"
                value={customName}
                onChange={(e) => {
                  setSubjectCreatedMsg(null);
                  setCustomName(e.target.value);
                }}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Kürzel
              </span>
              <input
                type="text"
                maxLength={12}
                placeholder="z. B. SWE"
                value={customShortName}
                onChange={(e) => setCustomShortName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs uppercase text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Wochenstd.
              </span>
              <input
                type="number"
                min={0.5}
                max={20}
                step={0.5}
                value={customHours}
                onChange={(e) => setCustomHours(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs text-center tabular-nums text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Kategorie
              </span>
              <select
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value as SubjectCategory)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                <option value="pflicht">Pflichtfach</option>
                <option value="wahlpflicht">Wahlpflicht</option>
                <option value="zusatz">Zusatzfach</option>
              </select>
            </label>
            <div className="col-span-2 block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block">
                Gewichtung (SA : Ex)
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={customWeightSA}
                  onChange={(e) => setCustomWeightSA(Number(e.target.value))}
                  aria-label="Gewicht Schulaufgaben"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs text-center tabular-nums text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
                <span className="text-xs font-bold text-slate-400">:</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={customWeightEx}
                  onChange={(e) => setCustomWeightEx(Number(e.target.value))}
                  aria-label="Gewicht Exen"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs text-center tabular-nums text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={customExamEligible}
                onChange={(e) => setCustomExamEligible(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700 text-indigo-600 focus:ring-indigo-500"
              />
              Kann Abschlussprüfungsfach sein
            </label>
            <button
              type="submit"
              disabled={saving || !customName.trim()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Fach anlegen
            </button>
          </div>

          {subjectCreatedMsg && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              {subjectCreatedMsg}
            </p>
          )}
        </form>

        {/* Active subjects list */}
        {activeSubjects.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-2">
            Noch keine Fächer vorhanden. Lege oben dein erstes Fach an oder importiere Fächer im
            Plan-Tab aus WebUntis.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto pr-1">
            {activeSubjects.map((sub) => {
              const isConfirmingDelete = confirmDeleteId === sub.id;
              return (
                <div
                  key={sub.id}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 px-1.5 py-0.5 text-[10px] font-bold shrink-0">
                        {sub.schoolYear}. SJ
                      </span>
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {sub.name}
                      </span>
                      <span className="rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-1.5 py-0.5 text-[10px] font-semibold">
                        {sub.shortName}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      {sub.weeklyHours} WStd. · SA:Ex {sub.weightSA}:{sub.weightEx}
                      {sub.gradeCount > 0 ? ` · ${sub.gradeCount} Noten` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isConfirmingDelete ? (
                      <>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Abbrechen
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={async () => {
                            const ok = await onDeleteSubject(sub.id);
                            if (ok) setConfirmDeleteId(null);
                          }}
                          className="rounded-lg bg-rose-600 text-white px-2.5 py-1 text-[11px] font-semibold hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                        >
                          Löschen
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={saving}
                          title="Fach archivieren"
                          aria-label={`${sub.name} archivieren`}
                          onClick={() => void onToggleArchive(sub.id, true)}
                          className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          title="Fach löschen"
                          aria-label={`${sub.name} löschen`}
                          onClick={() => setConfirmDeleteId(sub.id)}
                          className="p-1.5 rounded-lg text-rose-500 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {archivedSubjects.length > 0 && (
          <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Archivierte Fächer ({archivedSubjects.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {archivedSubjects.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  disabled={saving}
                  onClick={() => void onToggleArchive(sub.id, false)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  {sub.name} ({sub.schoolYear}. SJ)
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 2. Abschlussprüfungsfächer */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 space-y-3 shadow-xs">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Award className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Abschlussprüfungsfächer
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Wähle deine 4 schriftlichen Prüfungsfächer im 2. Schuljahr (zusammen mind. 10
              Wochenstunden).
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums ${
              examCompliance.isCompliant
                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 ring-1 ring-emerald-200 dark:ring-emerald-500/30'
                : 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 ring-1 ring-amber-200 dark:ring-amber-500/30'
            }`}
          >
            {examCompliance.selectedCount}/4 · {examCompliance.totalWeeklyHours}/10h
          </span>
        </div>

        {examCandidates.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 px-3.5 py-3">
            Lege oben Fächer für das 2. Schuljahr an (mit aktivierter Option „Kann
            Abschlussprüfungsfach sein“), um sie hier als Prüfungsfächer zu markieren.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {examCandidates.map((sub) => (
              <button
                key={sub.id}
                type="button"
                disabled={saving}
                onClick={() => void onToggleExam(sub.id, !sub.isExamSubject)}
                className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left border transition cursor-pointer ${
                  sub.isExamSubject
                    ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 text-indigo-950 dark:text-indigo-100'
                    : 'bg-slate-50/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{sub.name}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {sub.weeklyHours} Std. im 2. SJ
                  </p>
                </div>
                <span
                  className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                    sub.isExamSubject
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 3. WebUntis-Verbindung */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 space-y-3 shadow-xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Link2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              WebUntis-Verbindung
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {webuntisSnapshot
                ? `${webuntisSnapshot.serverHost} · ${webuntisSnapshot.schoolYearName}${
                    webuntisHasCreds
                      ? ' · Auto-Sync aktiv'
                      : isLocalMode
                        ? ' · Lokal gespeichert'
                        : ' · Nur Cloud-Stand (auf diesem Gerät nicht verbunden)'
                  }`
                : 'Nicht verbunden — einmalig per Untis-Mobile-Schlüssel verbinden.'}
            </p>
          </div>
          {webuntisHasCreds && (
            <span className="shrink-0 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              Verbunden
            </span>
          )}
        </div>

        {webuntisSummary && (
          <p className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/30 rounded-xl px-3 py-2">
            {webuntisSummary}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenWebUntisConnect}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-3.5 py-2 text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            {webuntisHasCreds ? 'Zugang bearbeiten' : 'WebUntis verbinden'}
          </button>

          {webuntisHasCreds && (
            <button
              type="button"
              disabled={webuntisSyncing}
              onClick={() => void onWebUntisSyncNow()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${webuntisSyncing ? 'animate-spin' : ''}`} />
              {webuntisSyncing ? 'Synct…' : 'Jetzt syncen'}
            </button>
          )}

          {(webuntisHasCreds || webuntisSnapshot) && (
            <button
              type="button"
              onClick={() => void onWebUntisDisconnect(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/25 cursor-pointer"
            >
              <Unlink className="w-3.5 h-3.5" />
              Trennen
            </button>
          )}
        </div>
      </section>

      {/* 4. Notenschlüssel */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Sliders className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Notenschlüssel
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Mindest-Prozentgrenzen für die Punkte-Umrechnung beim Noteneintrag.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setKeyDraft({ ...DEFAULT_GRADING_KEY });
              setKeyError(null);
              setKeySaved(false);
            }}
            className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            Standard
          </button>
        </div>

        <form onSubmit={(e) => void handleSaveKey(e)} className="space-y-3">
          <div className="grid grid-cols-5 gap-2">
            {(
              [
                ['grade1', 'Note 1'],
                ['grade2', 'Note 2'],
                ['grade3', 'Note 3'],
                ['grade4', 'Note 4'],
                ['grade5', 'Note 5'],
              ] as const
            ).map(([field, label]) => (
              <label key={field} className="text-center space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">
                  {label}
                </span>
                <div className="relative">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={keyDraft[field]}
                    onChange={(e) => {
                      setKeySaved(false);
                      setKeyDraft((prev) => ({ ...prev, [field]: Number(e.target.value) }));
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-2 text-xs text-center font-semibold tabular-nums text-slate-900 dark:text-slate-100"
                  />
                  <span className="block text-[10px] text-slate-400 mt-0.5">ab %</span>
                </div>
              </label>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Unter {keyDraft.grade5} % ergibt Note 6.
          </p>
          {keyError && (
            <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{keyError}</p>
          )}
          <div className="flex items-center justify-between">
            {keySaved ? (
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Gespeichert
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-slate-900 dark:bg-indigo-600 text-white px-4 py-2 text-xs font-semibold hover:bg-slate-800 dark:hover:bg-indigo-500 cursor-pointer"
            >
              Notenschlüssel speichern
            </button>
          </div>
        </form>
      </section>

      {/* 5. Konto / Speicher-Modus */}
      {isLocalMode ? (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 flex items-start gap-3 shadow-xs">
          <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
            <HardDrive className="w-4 h-4" />
          </div>
          <div className="min-w-0 space-y-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Speicher-Modus: Lokal im Browser
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Alle Fächer, Noten, Termine und dein WebUntis-Stand werden automatisch lokal in
              diesem Browser gespeichert — ganz ohne Account oder Cloud. Optionaler Firebase
              Cloud-Sync lässt sich über <code className="font-mono text-[11px]">README.md</code>{' '}
              aktivieren.
            </p>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 flex items-center justify-between gap-3 shadow-xs">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Konto</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {user
                ? `Angemeldet als ${user.displayName ?? user.email}`
                : 'Nicht angemeldet (Vorschau-Modus)'}
            </p>
          </div>

          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Abmelden
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-3.5 py-2 text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              Mit Google anmelden
            </button>
          )}
        </section>
      )}
    </div>
  );
}
