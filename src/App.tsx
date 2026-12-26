import {
  Component,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { loadedBackupInput } from './domain/backup';
import { findContinuation } from './domain/continuity';
import { certificateRows, computeCertificateSummary, evaluatePromotionStatus } from './domain/grading';
import {
  groupCertificateRows,
  groupSubjectRows,
  hasYear2Grades,
  type GradesTab,
} from './domain/subjectGroups';
import type { GradeEntry, ViewScope } from './domain/types';
import { AbsencePlannerCard } from './components/AbsencePlannerCard';
import { AppShell, type NavTab } from './components/AppShell';
import { AttendanceView } from './components/AttendanceView';
import { AuthBanner } from './components/AuthBanner';
import { GradeFormSheet, type GradePrefill } from './components/GradeFormSheet';
import { GradesView } from './components/GradesView';
import { PointsSheet } from './components/PointsSheet';
import { ScenarioSheet } from './components/ScenarioSheet';
import { SetupView } from './components/SetupView';
import { SubjectDetailView } from './components/SubjectDetailView';
import { TimetableView } from './components/TimetableView';
import { WebUntisConnectSheet } from './components/WebUntisConnectSheet';
import { useAbsencePlan } from './hooks/useAbsencePlan';
import { useBerlinToday } from './hooks/useBerlinToday';
import { useCalendarEvents } from './hooks/useCalendarEvents';
import { useSchoolData } from './hooks/useSchoolData';
import { useTheme } from './hooks/useTheme';
import { useWebUntis } from './hooks/useWebUntis';
import { Button, Highlight } from './ui';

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
        <div className="flex min-h-dvh items-center justify-center px-seite py-6">
          <div className="w-full max-w-sm">
            <h1 className="text-fach">Etwas ist schiefgelaufen</h1>
            <p className="mt-2 mb-5">
              Bitte lade die Seite kurz neu. Deine gespeicherten Noten bleiben erhalten.
            </p>
            <Button variant="primary" onClick={() => window.location.reload()}>
              Neu laden
            </Button>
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
  const webuntis = useWebUntis(data.user, data.subjects, data.school);
  const calendar = useCalendarEvents(data.user, !data.dataLoading);
  const absence = useAbsencePlan(data.user);
  const [activeTab, setActiveTab] = useState<NavTab>('grades');
  const [certificateOpen, setCertificateOpen] = useState(false);
  const [setupFromGrades, setSetupFromGrades] = useState(false);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetSubjectId, setSheetSubjectId] = useState('');
  const [editingGrade, setEditingGrade] = useState<GradeEntry | null>(null);
  const [gradePrefill, setGradePrefill] = useState<GradePrefill | null>(null);
  const [pointsSheetOpen, setPointsSheetOpen] = useState(false);
  const [webuntisSheetOpen, setWebuntisSheetOpen] = useState(false);
  const [scenario, setScenario] = useState<{ scope: ViewScope; subjectId: string } | null>(null);
  const [freshSubjectId, setFreshSubjectId] = useState<string | null>(null);
  const now = useBerlinToday();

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

  const certificate = useMemo(
    () => certificateRows(data.subjects, data.computationsBySubjectId),
    [data.subjects, data.computationsBySubjectId]
  );
  const showCertificate = certificateOpen && data.school.finals;
  const gradesTab: GradesTab = showCertificate ? 'certificate' : data.activeScope;
  const groups = useMemo(
    () =>
      showCertificate
        ? groupCertificateRows(certificate)
        : groupSubjectRows(data.activeScope, data.scopeRows, certificate),
    [showCertificate, certificate, data.activeScope, data.scopeRows, data.school]
  );
  const certificateSummary = useMemo(() => computeCertificateSummary(certificate), [certificate]);
  const certificateStatus = useMemo(
    () => evaluatePromotionStatus('all', data.subjects, data.computationsBySubjectId),
    [data.subjects, data.computationsBySubjectId, data.school]
  );
  const year2HasGrades = useMemo(
    () => hasYear2Grades(data.subjects, data.gradesBySubject),
    [data.subjects, data.gradesBySubject]
  );
  // The subject replaces the list, which should be found again where it was left.
  const listScroll = useRef(0);
  useLayoutEffect(() => {
    window.scrollTo(0, selectedSubjectId ? 0 : listScroll.current);
  }, [selectedSubjectId, activeTab]);

  useEffect(() => {
    if (!freshSubjectId) return;
    const timer = window.setTimeout(() => setFreshSubjectId(null), 1000);
    return () => window.clearTimeout(timer);
  }, [freshSubjectId]);

  const openTab = (tab: NavTab) => {
    listScroll.current = 0;
    setActiveTab(tab);
    setSelectedSubjectId(null);
    setSetupFromGrades(false);
    // Tapping the open tab again also leads back to its top.
    window.scrollTo(0, 0);
  };

  const hasAnyActiveSubject = useMemo(
    () => data.subjects.some((s) => !s.archived),
    [data.subjects]
  );

  const openAddGrade = (subjectId?: string, prefill: GradePrefill | null = null) => {
    setEditingGrade(null);
    setGradePrefill(prefill);
    setSheetSubjectId(
      subjectId ?? data.scopeRows[0]?.subject.id ?? data.subjects[0]?.id ?? ''
    );
    setSheetOpen(true);
  };

  const openEditGrade = (grade: GradeEntry) => {
    setEditingGrade(grade);
    setGradePrefill(null);
    setSheetSubjectId(grade.subjectId);
    setSheetOpen(true);
  };

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={openTab}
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
          className="flex shrink-0 items-center justify-between gap-4 border-b border-druck px-seite py-1.5"
        >
          <p className="min-w-0">
            <Highlight>{data.actionError}</Highlight>
          </p>
          <Button
            variant="text"
            onClick={data.clearActionError}
            aria-label="Hinweis schließen"
            className="shrink-0"
          >
            Schließen
          </Button>
        </div>
      )}

      {activeTab === 'grades' &&
        (selectedSubject ? (
                <SubjectDetailView
                  key={selectedSubject.id}
                  subject={selectedSubject}
                  fixed={selectedSubject.schoolYear === 1 && year2HasGrades}
                  hasContinuation={findContinuation(selectedSubject, data.subjects) !== null}
                  computation={data.computationsBySubjectId[selectedSubject.id]}
                  grades={data.gradesBySubject[selectedSubject.id] ?? []}
                  saving={data.saving}
                  onBack={() => setSelectedSubjectId(null)}
                  onAddGrade={() => openAddGrade(selectedSubject.id)}
                  onOpenScenario={() => {
                    setScenario({
                      scope: selectedSubject.schoolYear === 1 ? '1' : '2',
                      subjectId: selectedSubject.id,
                    });
                  }}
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
        ) : (
              <GradesView
                scope={gradesTab}
                onSelectScope={(tab) => {
                  setCertificateOpen(tab === 'certificate');
                  if (tab !== 'certificate') data.setActiveScope(tab);
                  setSelectedSubjectId(null);
                }}
                loading={data.dataLoading}
                groups={groups}
                gradesBySubject={data.gradesBySubject}
                year2HasGrades={year2HasGrades}
                summary={showCertificate ? certificateSummary : data.summary}
                examCompliance={data.examCompliance}
                promotionStatus={showCertificate ? certificateStatus : data.promotionStatus}
                hasAnyActiveSubject={hasAnyActiveSubject}
                freshSubjectId={freshSubjectId}
                onSelectSubject={(id) => {
                  listScroll.current = window.scrollY;
                  setSelectedSubjectId(id);
                }}
                onAddGrade={(id) => openAddGrade(id)}
                onOpenPoints={() => setPointsSheetOpen(true)}
                onOpenScenario={() =>
                  // The certificate has all subjects, and only those of year 2 still get grades.
                  setScenario({ scope: showCertificate ? '2' : data.activeScope, subjectId: '' })
                }
                onOpenSetup={() => {
                  openTab('setup');
                  setSetupFromGrades(true);
                }}
                onOpenTimetable={() => openTab('timetable')}
              />
        ))}

      {activeTab === 'attendance' && (
        <AttendanceView
          snapshot={webuntis.snapshot}
          report={webuntis.report}
          snapshotLoading={webuntis.snapshotLoading}
          hasDeviceCredentials={webuntis.hasDeviceCredentials}
          syncing={webuntis.syncing}
          syncError={webuntis.syncError}
          syncWarning={webuntis.syncWarning}
          timeframe={webuntis.timeframe}
          onChangeTimeframe={webuntis.setTimeframe}
          onChangeTargetPercent={webuntis.actions.setTargetPercent}
          onOpenConnect={() => setWebuntisSheetOpen(true)}
          onSyncNow={webuntis.actions.syncNow}
          plannerSlot={
            <AbsencePlannerCard
              // Half typed input must not move to another account.
              key={absence.plan.ownerId}
              snapshot={webuntis.snapshot}
              plan={absence.plan}
              ready={absence.ready}
              error={absence.error}
              events={calendar.events}
              eventsFailed={calendar.loadFailed}
              incomplete={webuntis.syncError !== null || webuntis.syncWarning !== null}
              onUpdate={absence.update}
            />
          }
        />
      )}

      {activeTab === 'timetable' && (
        <TimetableView
          now={now}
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
          onBack={setupFromGrades ? () => openTab('grades') : undefined}
          user={data.user}
          isLocalMode={data.isLocalMode}
          themeMode={theme.mode}
          onChangeThemeMode={theme.setMode}
          subjects={data.subjects}
          examCompliance={data.examCompliance}
          gradingKey={data.gradingKey}
          backup={loadedBackupInput(
            {
              dataReady: data.dataReady,
              eventsReady: calendar.ready,
              subjects: data.subjects,
              grades: data.grades,
              gradingKey: data.gradingKey,
              events: calendar.events,
            },
            absence
          )}
          saving={data.saving}
          webuntisSnapshot={webuntis.snapshot}
          webuntisHasCreds={webuntis.hasDeviceCredentials}
          webuntisSyncing={webuntis.syncing}
          webuntisSummary={webuntis.lastSyncSummary}
          webuntisError={webuntis.syncError}
          onOpenWebUntisConnect={() => setWebuntisSheetOpen(true)}
          onWebUntisSyncNow={webuntis.actions.syncNow}
          onWebUntisDisconnect={webuntis.actions.disconnect}
          onSignIn={() => void data.actions.signIn()}
          onSignOut={() => void data.actions.signOut()}
          onToggleExam={(id, isExam) => data.actions.setExamSubject(id, isExam)}
          onToggleArchive={(id, archived) => data.actions.setSubjectArchived(id, archived)}
          onDeleteSubject={(id) => data.actions.deleteSubject(id)}
          onSaveSubject={(input) => data.actions.addOrUpdateSubject(input)}
          onUpdateGradingKey={(key) => data.actions.updateGradingKey(key)}
          onUpdateSchool={(school) => data.actions.updateSchool(school)}
        />
      )}

      <GradeFormSheet
        open={sheetOpen}
        subjects={data.subjects}
        defaultSubjectId={sheetSubjectId}
        editingGrade={editingGrade}
        prefill={gradePrefill}
        gradingKey={data.gradingKey}
        isSignedIn={data.isLocalMode || Boolean(data.user)}
        saving={data.saving}
        authError={data.authError}
        needsBrowserLink={data.needsBrowserLink}
        isEmbeddedFrame={data.isEmbeddedFrame}
        actionError={data.actionError}
        onClose={() => setSheetOpen(false)}
        onSave={async (input) => {
          const ok = await data.actions.addOrUpdateGrade(input);
          if (ok && !input.id) setFreshSubjectId(input.subjectId);
          return ok;
        }}
        onDelete={(gradeId) => data.actions.removeGrade(gradeId)}
      />

      <PointsSheet
        open={pointsSheetOpen}
        gradingKey={data.gradingKey}
        onClose={() => setPointsSheetOpen(false)}
        onUseAsGrade={(prefill) => {
          setPointsSheetOpen(false);
          openAddGrade(undefined, prefill);
        }}
      />

      <ScenarioSheet
        open={scenario !== null}
        scope={scenario?.scope ?? data.activeScope}
        subjects={data.subjects}
        grades={data.grades}
        initialSubjectId={scenario?.subjectId ?? ''}
        onClose={() => setScenario(null)}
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
