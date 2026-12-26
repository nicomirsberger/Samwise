import type { SchoolSettings } from '../domain/schoolSettings';
import type { User } from 'firebase/auth';
import { useState } from 'react';
import { backupFileName, buildBackup, type BackupInput } from '../domain/backup';
import type { ExamComplianceStatus, GradingKeyThresholds, Subject } from '../domain/types';
import type { WebUntisSnapshot } from '../domain/webuntisTypes';
import type { ThemeMode } from '../hooks/useTheme';
import type { CustomSubjectInput } from '../services/gradeRepository';
import { Button, Hand, Highlight, PageHead, Sheet } from '../ui';
import { ConfirmButton } from './ConfirmButton';
import { SetupGradingKey } from './SetupGradingKey';
import { SetupSchool } from './SetupSchool';
import { SetupSection } from './SetupSection';
import { SetupSubjectForm } from './SetupSubjectForm';
import { SetupSubjects } from './SetupSubjects';

const THEME_OPTIONS: Array<{ mode: ThemeMode; label: string }> = [
  { mode: 'system', label: 'Wie das Gerät' },
  { mode: 'light', label: 'Hell' },
  { mode: 'dark', label: 'Dunkel' },
];

function jumpTo(id: string) {
  const target = document.getElementById(id);
  target?.scrollIntoView();
  target?.focus({ preventScroll: true });
}

interface SetupViewProps {
  /** Given when the grades page led here. */
  onBack?: () => void;
  user: User | null;
  isLocalMode: boolean;
  themeMode: ThemeMode;
  onChangeThemeMode: (mode: ThemeMode) => void;
  subjects: Subject[];
  examCompliance: ExamComplianceStatus;
  gradingKey: GradingKeyThresholds;
  /** null until the data is loaded, and for signed-out visitors in cloud mode. */
  backup: BackupInput | null;
  saving: boolean;
  webuntisSnapshot: WebUntisSnapshot | null;
  webuntisHasCreds: boolean;
  webuntisSyncing: boolean;
  webuntisSummary: string | null;
  webuntisError?: string | null;
  onOpenWebUntisConnect: () => void;
  onWebUntisSyncNow: () => Promise<boolean>;
  onWebUntisDisconnect: (clearCloudCache: boolean) => Promise<boolean>;
  onSignIn: () => void;
  onSignOut: () => void;
  onToggleExam: (subjectId: string, isExam: boolean) => Promise<boolean>;
  onToggleArchive: (subjectId: string, archived: boolean) => Promise<boolean>;
  onDeleteSubject: (subjectId: string) => Promise<boolean>;
  onSaveSubject: (input: CustomSubjectInput) => Promise<boolean>;
  onUpdateGradingKey: (key: GradingKeyThresholds) => Promise<boolean>;
  onUpdateSchool: (school: SchoolSettings) => Promise<boolean>;
}

export function SetupView({
  onBack,
  user,
  isLocalMode,
  themeMode,
  onChangeThemeMode,
  subjects,
  examCompliance,
  gradingKey,
  backup,
  saving,
  webuntisSnapshot,
  webuntisHasCreds,
  webuntisSyncing,
  webuntisSummary,
  webuntisError = null,
  onOpenWebUntisConnect,
  onWebUntisSyncNow,
  onWebUntisDisconnect,
  onSignIn,
  onSignOut,
  onToggleExam,
  onToggleArchive,
  onDeleteSubject,
  onSaveSubject,
  onUpdateGradingKey,
  onUpdateSchool,
}: SetupViewProps) {
  const [addingSubject, setAddingSubject] = useState(false);
  const [backupResult, setBackupResult] = useState<'created' | 'failed' | null>(null);

  const activeCount = subjects.filter((s) => !s.archived).length;
  const archivedSubjects = subjects
    .filter((s) => s.archived)
    .sort((a, b) => a.schoolYear - b.schoolYear || a.name.localeCompare(b.name, 'de'));

  const handleDownload = () => {
    if (!backup) return;
    try {
      const now = new Date();
      const json = JSON.stringify(buildBackup(backup, now.toISOString()), null, 2);
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = backupFileName(now);
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Released late: some mobile browsers read the file only after the click has returned.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setBackupResult('created');
    } catch {
      setBackupResult('failed');
    }
  };

  const examChoiceOpen =
    !examCompliance.isCompliant &&
    subjects.some(
      (s) => !s.archived && s.schoolYear === 2 && (s.isExamEligible || s.isExamSubject)
    );
  // What is still missing, the most basic thing first.
  const title =
    activeCount === 0
      ? 'Leg deine Fächer an.'
      : !webuntisHasCreds
        ? 'WebUntis ist auf diesem Gerät nicht verbunden.'
        : webuntisError
          ? 'WebUntis ließ sich nicht aktualisieren.'
          : examChoiceOpen
            ? 'Wähle noch deine Abschlussfächer.'
            : 'Alles eingerichtet.';

  return (
    <>
<div className="pb-[18px]">
          {onBack && (
            <div className="px-seite pt-1">
              <Button variant="text" onClick={onBack}>
                Zurück zu den Noten
              </Button>
            </div>
          )}
          <PageHead title={title}>
            {activeCount === 0 ? (
              <>
                <p>
                  Leg dein erstes Fach an oder übernimm Fächer im Plan aus WebUntis. Es geht mit
                  jeder Fachrichtung.
                </p>
                <Button variant="primary" className="mt-2" onClick={() => setAddingSubject(true)}>
                  Neues Fach
                </Button>
              </>
            ) : (
              <div className="flex flex-wrap gap-x-5">
                <Button variant="text" onClick={() => setAddingSubject(true)}>
                  Neues Fach
                </Button>
                <Button
                  variant="text"
                  onClick={() => jumpTo('setup-webuntis')}
                >
                  WebUntis
                </Button>
                <Button
                  variant="text"
                  onClick={() => jumpTo('setup-sicherung')}
                >
                  Sicherung
                </Button>
              </div>
            )}
          </PageHead>

          <SetupSubjects
            subjects={subjects}
            grades={backup?.grades ?? null}
            examCompliance={examCompliance}
            saving={saving}
            onToggleExam={onToggleExam}
            onToggleArchive={onToggleArchive}
            onDeleteSubject={onDeleteSubject}
          />

          {archivedSubjects.length > 0 && (
            <SetupSection title="Archivierte Fächer">
              <ul>
                {archivedSubjects.map((sub) => (
                  <li
                    key={sub.id}
                    className="flex min-h-[54px] items-center justify-between gap-3 border-t border-kaestchen py-1 last:border-b"
                  >
                    <span className="min-w-0 wrap-break-word">
                      {sub.name}
                      <span className="block text-klein">{sub.schoolYear}. Schuljahr</span>
                    </span>
                    <Button
                      variant="text"
                      className="shrink-0"
                      disabled={saving}
                      aria-label={`${sub.name} zurückholen`}
                      onClick={() => void onToggleArchive(sub.id, false)}
                    >
                      Zurückholen
                    </Button>
                  </li>
                ))}
              </ul>
            </SetupSection>
          )}

        </div>
<div className="border-t border-druck pt-1 pb-[18px]">
          <SetupSection
            title="WebUntis"
            id="setup-webuntis"
            intro={
              <WebUntisState
                snapshot={webuntisSnapshot}
                hasCreds={webuntisHasCreds}
                isLocalMode={isLocalMode}
              />
            }
          >
            {webuntisError && (
              <p role="alert">
                <Highlight>{webuntisError}</Highlight>
              </p>
            )}
            {webuntisSummary && <p role="status">{webuntisSummary}</p>}
            <div className="flex flex-wrap items-center gap-2.5">
              {webuntisHasCreds && (
                <Button disabled={webuntisSyncing} onClick={() => void onWebUntisSyncNow()}>
                  {webuntisSyncing ? 'Wird aktualisiert…' : 'Aktualisieren'}
                </Button>
              )}
              <Button onClick={onOpenWebUntisConnect}>
                {webuntisHasCreds ? 'Zugang bearbeiten' : 'WebUntis verbinden'}
              </Button>
              {(webuntisHasCreds || webuntisSnapshot) && (
                <ConfirmButton
                  label="Trennen"
                  confirmLabel="Trennen"
                  question="WebUntis trennen? Der gespeicherte Stundenplan wird auch gelöscht."
                  onConfirm={() => onWebUntisDisconnect(true)}
                />
              )}
            </div>
          </SetupSection>

          <SetupSection
            title="Sicherung"
            id="setup-sicherung"
            intro={
              <>
                <p>
                  Eine Datei mit deinen Fächern, Noten, Terminen und geplanten Fehlzeiten.
                  WebUntis-Schlüssel sind nicht dabei.
                </p>
                <p className="mt-1.5 font-semibold">
                  Die Datei ist nicht verschlüsselt. Wer sie hat, kann alles darin lesen.
                </p>
              </>
            }
          >
            {!backup && (
              <p>
                {!isLocalMode && !user
                  ? 'Melde dich an, um deine Noten zu sichern.'
                  : 'Geht erst, wenn deine Daten geladen sind.'}
              </p>
            )}
            {backup && !backup.plan && (
              <p>
                <Highlight>
                  Deine geplanten Fehlzeiten sind nicht geladen und fehlen in der Datei.
                </Highlight>
              </p>
            )}
            <Button disabled={!backup} onClick={handleDownload}>
              Sicherung herunterladen
            </Button>
            {backupResult === 'created' && (
              <p role="status">Datei erstellt. Prüfe in deinen Downloads, ob sie da ist.</p>
            )}
            {backupResult === 'failed' && (
              <p role="alert">
                <Highlight>
                  Die Datei konnte nicht erstellt werden. Versuch es noch einmal.
                </Highlight>
              </p>
            )}
          </SetupSection>

          <SetupSection
            title="Notenschlüssel"
            intro={<p>Ab wie viel Prozent der Punkte es welche Note gibt.</p>}
          >
            <SetupGradingKey
              gradingKey={gradingKey}
              saving={saving}
              onUpdateGradingKey={onUpdateGradingKey}
            />
          </SetupSection>

          <SetupSection
            title="Deine Schule"
            intro={<p>Damit Samwise zu deinen Fächern und Regeln passt.</p>}
          >
            <SetupSchool saving={saving} onUpdateSchool={onUpdateSchool} />
          </SetupSection>

          <SetupSection title="Darstellung">
            <div role="radiogroup" aria-label="Design wählen" className="flex flex-wrap gap-2.5">
              {THEME_OPTIONS.map(({ mode, label }) => (
                <Button
                  key={mode}
                  role="radio"
                  aria-checked={themeMode === mode}
                  variant={themeMode === mode ? 'primary' : 'secondary'}
                  className="px-3.5"
                  onClick={() => onChangeThemeMode(mode)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </SetupSection>

          <SetupSection title="Wer schreibt hier">
            <PenRule />
          </SetupSection>

          {isLocalMode ? (
            <SetupSection
              title="Gespeichert in diesem Browser"
              intro={
                <p>
                  Fächer, Noten, Termine und dein WebUntis-Stand bleiben auf diesem Gerät, ohne
                  Konto und ohne Cloud. Wie du den Abgleich über Firebase einschaltest, steht in der{' '}
                  README.md.
                </p>
              }
            />
          ) : (
            <SetupSection
              title="Konto"
              intro={
                <p className="wrap-break-word">
                  {user
                    ? `Angemeldet als ${user.displayName ?? user.email}`
                    : 'Nicht angemeldet (Vorschau-Modus)'}
                </p>
              }
            >
              {user ? (
                <Button onClick={onSignOut}>Abmelden</Button>
              ) : (
                <Button onClick={onSignIn}>Mit Google anmelden</Button>
              )}
            </SetupSection>
          )}
        </div>
<Sheet open={addingSubject} title="Neues Fach" onClose={() => setAddingSubject(false)}>
        <SetupSubjectForm
          saving={saving}
          onSaveSubject={onSaveSubject}
          onClose={() => setAddingSubject(false)}
        />
      </Sheet>
</>
  );
}

function WebUntisState({
  snapshot,
  hasCreds,
  isLocalMode,
}: {
  snapshot: WebUntisSnapshot | null;
  hasCreds: boolean;
  isLocalMode: boolean;
}) {
  if (!snapshot) {
    return (
      <p>
        {hasCreds
          ? 'Verbunden, aber noch nicht aktualisiert.'
          : 'Nicht verbunden. Du verbindest einmal mit dem Schlüssel für Untis Mobile, dann kommen Stundenplan und Fehlzeiten von dort.'}
      </p>
    );
  }
  const source = `${snapshot.serverHost}, Schuljahr ${snapshot.schoolYearName}`;
  return (
    <p className="wrap-break-word">
      {hasCreds
        ? `Verbunden mit ${source}. Samwise aktualisiert den Stand von selbst.`
        : isLocalMode
          ? `Auf diesem Gerät nicht verbunden. Gespeichert ist der letzte Stand von ${source}.`
          : `Auf diesem Gerät nicht verbunden. Du siehst den Stand aus der Cloud von ${source}.`}
    </p>
  );
}

/** What the pens mean. */
function PenRule() {
  const row = 'grid min-h-11 grid-cols-[27px_minmax(0,1fr)] items-center gap-3 py-1';
  return (
    <ul>
      <li className={row}>
        <span aria-hidden="true" className="text-center text-[34px]/9 text-rotstift">
          <Hand>2</Hand>
        </span>
        <span>Rot sind deine Noten und was im Plan ausfällt oder sich ändert.</span>
      </li>
      <li className={row}>
        <span aria-hidden="true" className="h-[18px] bg-tinte" />
        <span>Blau gehört dir: Termine, freie Tage, alles zum Antippen.</span>
      </li>
      <li className={row}>
        <svg aria-hidden="true" className="h-[18px] w-full text-bleistift" viewBox="0 0 27 18">
          <rect x=".75" y=".75" width="25.5" height="16.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 2.4" />
          <path d="M2 16 16 2M9 16 23 2M16 16 25 7M2 9 9 2" stroke="currentColor" strokeWidth="1.3" />
        </svg>
        <span className="text-bleistift">Bleistift ist nur gerechnet und gilt nicht.</span>
      </li>
      <li className={row}>
        <span aria-hidden="true" className="h-[18px] bg-marker" />
        <span>Gelb markiert ist eine Warnung.</span>
      </li>
    </ul>
  );
}
