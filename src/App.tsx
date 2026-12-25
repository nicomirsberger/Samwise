import { AlertCircle, BookOpen, CalendarClock, Plus, Settings2, X } from 'lucide-react';
import { Component, useMemo, useState, type ReactNode } from 'react';
import type { GradeEntry } from './domain/types';
import { AppShell, type NavTab } from './components/AppShell';
import { AttendanceView } from './components/AttendanceView';
import { AuthBanner } from './components/AuthBanner';
import { GradeFormSheet } from './components/GradeFormSheet';
import { KpiHeader } from './components/KpiHeader';
import { SetupView } from './components/SetupView';
import { SubjectCard } from './components/SubjectCard';
import { SubjectDetailView } from './components/SubjectDetailView';
import { TimetableView } from './components/TimetableView';
import { WebUntisConnectSheet } from './components/WebUntisConnectSheet';
import { useCalendarEvents } from './hooks/useCalendarEvents';
import { useSchoolData } from './hooks/useSchoolData';
import { useTheme } from './hooks/useTheme';
import { useWebUntis } from './hooks/useWebUntis';

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
          <div className="max-w-sm w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center space-y-3 shadow-sm">
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Etwas ist schiefgelaufen
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Bitte lade die Seite kurz neu. Deine gespeicherten Noten bleiben erhalten.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-slate-900 dark:bg-indigo-600 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              Neu laden
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function SchoolCompanionApp() {
  const theme = useTheme();
  const data = useSchoolData();
  const webuntis = useWebUntis(data.user, data.subjects);
  const calendar = useCalendarEvents(data.user, !data.dataLoading);
  const [activeTab, setActiveTab] = useState<NavTab>('grades');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetSubjectId, setSheetSubjectId] = useState('');
  const [editingGrade, setEditingGrade] = useState<GradeEntry | null>(null);
  const [webuntisSheetOpen, setWebuntisSheetOpen] = useState(false);

  const selectedSubject = useMemo(() => {
    if (!selectedSubjectId) return null;
    const direct = data.subjects.find((s) => s.id === selectedSubjectId);
    if (direct) return direct;
    if (selectedSubjectId.startsWith('preview_')) {
      const suffix = selectedSubjectId.slice('preview'.length);
      return data.subjects.find((s) => s.id.endsWith(suffix)) ?? null;
    }
    return null;
  }, [data.subjects, selectedSubjectId]);

  const hasAnyActiveSubject = useMemo(
    () => data.subjects.some((s) => !s.archived),
    [data.subjects]
  );

  const openAddGrade = (subjectId?: string) => {
    setEditingGrade(null);
    setSheetSubjectId(
      subjectId ?? data.scopeRows[0]?.subject.id ?? data.subjects[0]?.id ?? ''
    );
    setSheetOpen(true);
  };

  const openEditGrade = (grade: GradeEntry) => {
    setEditingGrade(grade);
    setSheetSubjectId(grade.subjectId);
    setSheetOpen(true);
  };

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setActiveTab(tab);
        setSelectedSubjectId(null);
      }}
      activeScope={data.activeScope}
      onSelectScope={(scope) => {
        data.setActiveScope(scope);
        setSelectedSubjectId(null);
      }}
      showScopeSwitcher={activeTab === 'grades' && !selectedSubject}
      isDark={theme.isDark}
      onToggleTheme={theme.toggleDark}
      user={data.user}
      isLocalMode={data.isLocalMode}
      onSignIn={() => void data.actions.signIn()}
    >
      <AuthBanner
        isSignedIn={Boolean(data.user)}
        isLocalMode={data.isLocalMode}
        authError={data.authError}
        needsBrowserLink={data.needsBrowserLink}
        isEmbeddedFrame={data.isEmbeddedFrame}
        onSignIn={() => void data.actions.signIn()}
      />

      {data.actionError && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-2 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-4 py-3 text-xs text-rose-900 dark:text-rose-200"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            {data.actionError}
          </span>
          <button
            type="button"
            onClick={data.clearActionError}
            aria-label="Hinweis schließen"
            className="p-1 text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeTab === 'grades' && selectedSubject && (
        <SubjectDetailView
          subject={selectedSubject}
          computation={data.computationsBySubjectId[selectedSubject.id]}
          grades={data.gradesBySubject[selectedSubject.id] ?? []}
          saving={data.saving}
          onBack={() => setSelectedSubjectId(null)}
          onAddGrade={() => openAddGrade(selectedSubject.id)}
          onEditGrade={openEditGrade}
          onToggleExam={(isExam) => data.actions.setExamSubject(selectedSubject.id, isExam)}
          onSaveExamGrades={(written, oral) =>
            data.actions.updateExamGrades(selectedSubject.id, written, oral)
          }
          onUpdateSubject={(input) => data.actions.addOrUpdateSubject(input)}
          onToggleArchive={async (archived) => {
            const ok = await data.actions.setSubjectArchived(selectedSubject.id, archived);
            if (ok && archived) setSelectedSubjectId(null);
            return ok;
          }}
        />
      )}

      {activeTab === 'grades' && !selectedSubject && (
        <div>
          <KpiHeader
            scope={data.activeScope}
            summary={data.summary}
            examCompliance={data.examCompliance}
            promotionStatus={data.promotionStatus}
            onOpenSetup={() => setActiveTab('setup')}
          />

          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Fächer ({data.scopeRows.length})
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('setup')}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 cursor-pointer"
            >
              Fächer anpassen
            </button>
          </div>

          {data.dataLoading ? (
            <div className="space-y-2.5">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-[74px] rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse"
                />
              ))}
            </div>
          ) : data.scopeRows.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-6 text-center shadow-xs space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                <BookOpen className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-sm mx-auto">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Noch keine Fächer eingetragen
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Lege deine Fächer direkt im Setup an oder verbinde WebUntis, um Fächer aus
                  deinem Stundenplan mit einem Klick zu übernehmen.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('setup')}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 text-white px-4 py-2.5 text-xs font-semibold hover:bg-indigo-700 active:scale-[0.99] transition cursor-pointer shadow-xs"
                >
                  <Settings2 className="w-4 h-4" />
                  Fach im Setup anlegen
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('timetable')}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700/80 px-4 py-2.5 text-xs font-semibold hover:bg-slate-200/80 dark:hover:bg-slate-700 active:scale-[0.99] transition cursor-pointer"
                >
                  <CalendarClock className="w-4 h-4" />
                  Aus WebUntis importieren
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {data.scopeRows.map((row) => (
                <SubjectCard
                  key={row.subject.id}
                  row={row}
                  showYearTag={data.activeScope === 'all'}
                  onSelect={() => setSelectedSubjectId(row.subject.id)}
                  onQuickAddGrade={() => openAddGrade(row.subject.id)}
                />
              ))}
            </div>
          )}

          {/* Floating quick-add button */}
          {hasAnyActiveSubject && (
            <button
              type="button"
              onClick={() => openAddGrade()}
              className="fixed right-4 sm:right-6 bottom-20 z-20 inline-flex items-center gap-2 rounded-full bg-indigo-600 text-white pl-4 pr-5 py-3.5 text-sm font-semibold shadow-lg shadow-indigo-600/25 hover:bg-indigo-700 active:scale-95 transition cursor-pointer"
            >
              <Plus className="w-5 h-5" />
              Note
            </button>
          )}
        </div>
      )}

      {activeTab === 'attendance' && (
        <AttendanceView
          snapshot={webuntis.snapshot}
          report={webuntis.report}
          snapshotLoading={webuntis.snapshotLoading}
          hasDeviceCredentials={webuntis.hasDeviceCredentials}
          syncing={webuntis.syncing}
          syncError={webuntis.syncError}
          timeframe={webuntis.timeframe}
          onChangeTimeframe={webuntis.setTimeframe}
          onChangeTargetPercent={webuntis.actions.setTargetPercent}
          onOpenConnect={() => setWebuntisSheetOpen(true)}
          onSyncNow={webuntis.actions.syncNow}
        />
      )}

      {activeTab === 'timetable' && (
        <TimetableView
          activeScope={data.activeScope}
          snapshot={webuntis.snapshot}
          snapshotLoading={webuntis.snapshotLoading}
          hasDeviceCredentials={webuntis.hasDeviceCredentials}
          syncing={webuntis.syncing}
          savingSubject={data.saving}
          syncError={webuntis.syncError}
          unmatchedSubjects={webuntis.unmatchedSubjects}
          calendarEvents={calendar.events}
          savingCalendarEvent={calendar.saving}
          calendarError={calendar.error}
          onClearCalendarError={calendar.clearError}
          onSaveCalendarEvent={calendar.actions.saveEvent}
          onDeleteCalendarEvent={calendar.actions.removeEvent}
          onOpenConnect={() => setWebuntisSheetOpen(true)}
          onSyncNow={webuntis.actions.syncNow}
          onAdoptCustomSubject={(input) => data.actions.addOrUpdateSubject(input)}
          onDismissSubject={webuntis.actions.dismissSubjectSuggestion}
        />
      )}

      {activeTab === 'setup' && (
        <SetupView
          user={data.user}
          isLocalMode={data.isLocalMode}
          themeMode={theme.mode}
          onChangeThemeMode={theme.setMode}
          subjects={data.subjects}
          examCompliance={data.examCompliance}
          gradingKey={data.gradingKey}
          saving={data.saving}
          webuntisSnapshot={webuntis.snapshot}
          webuntisHasCreds={webuntis.hasDeviceCredentials}
          webuntisSyncing={webuntis.syncing}
          webuntisSummary={webuntis.lastSyncSummary}
          onOpenWebUntisConnect={() => setWebuntisSheetOpen(true)}
          onWebUntisSyncNow={webuntis.actions.syncNow}
          onWebUntisDisconnect={webuntis.actions.disconnect}
          onSignIn={() => void data.actions.signIn()}
          onSignOut={() => void data.actions.signOut()}
          onToggleExam={(id, isExam) => data.actions.setExamSubject(id, isExam)}
          onToggleArchive={(id, archived) => data.actions.setSubjectArchived(id, archived)}
          onDeleteSubject={(id) => data.actions.deleteSubject(id)}
          onAddCustomSubject={(input) => data.actions.addOrUpdateSubject(input)}
          onUpdateGradingKey={(key) => data.actions.updateGradingKey(key)}
        />
      )}

      <GradeFormSheet
        open={sheetOpen}
        subjects={data.subjects}
        defaultSubjectId={sheetSubjectId}
        editingGrade={editingGrade}
        gradingKey={data.gradingKey}
        isSignedIn={data.isLocalMode || Boolean(data.user)}
        saving={data.saving}
        authError={data.authError}
        needsBrowserLink={data.needsBrowserLink}
        isEmbeddedFrame={data.isEmbeddedFrame}
        actionError={data.actionError}
        onClose={() => setSheetOpen(false)}
        onSave={(input) => data.actions.addOrUpdateGrade(input)}
        onDelete={(gradeId) => data.actions.removeGrade(gradeId)}
      />

      <WebUntisConnectSheet
        open={webuntisSheetOpen}
        isSignedIn={Boolean(data.user)}
        isLocalMode={data.isLocalMode}
        initialCredentials={webuntis.credentials}
        syncing={webuntis.syncing}
        onClose={() => setWebuntisSheetOpen(false)}
        onSignIn={() => void data.actions.signIn()}
        onConnect={webuntis.actions.connectAndSync}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <SchoolCompanionApp />
    </AppErrorBoundary>
  );
}
