import { useMemo, useState, type ReactNode } from 'react';
import { computeAttendanceReport, describeLimitStatus } from '../domain/attendance';
import { timestampText } from '../domain/dateText';
import type {
  AttendanceReport,
  AttendanceTimeframe,
  WebUntisSnapshot,
} from '../domain/webuntisTypes';
import { Button, PageHead, Sheet } from '../ui';
import { countText } from './attendanceParts';
import { AttendanceRecords } from './AttendanceRecords';

interface AttendanceViewProps {
  snapshot: WebUntisSnapshot | null;
  report: AttendanceReport | null;
  snapshotLoading: boolean;
  hasDeviceCredentials: boolean;
  syncing: boolean;
  syncError: string | null;
  syncWarning: string | null;
  timeframe: AttendanceTimeframe;
  onChangeTimeframe: (tf: AttendanceTimeframe) => void;
  onChangeTargetPercent: (pct: number) => Promise<boolean>;
  onOpenConnect: () => void;
  onSyncNow: () => Promise<boolean>;
  /** The planner, shown in a window of its own. */
  plannerSlot: ReactNode;
}

const TARGET_PRESETS = [70, 75, 80, 85, 90] as const;

export function AttendanceView({
  snapshot,
  report,
  snapshotLoading,
  hasDeviceCredentials,
  syncing,
  syncError,
  syncWarning,
  timeframe,
  onChangeTimeframe,
  onChangeTargetPercent,
  onOpenConnect,
  onSyncNow,
  plannerSlot,
}: AttendanceViewProps) {
  const [sheet, setSheet] = useState<'planner' | 'subjects' | null>(null);
  // The top of the page is about the school year, whatever period the records below show.
  const yearReport = useMemo(() => {
    if (!snapshot || !report || report.timeframe === 'schoolyear') return report;
    return computeAttendanceReport(snapshot.lessons, snapshot.absences, {
      timeframe: 'schoolyear',
      targetPercent: report.targetPercent,
      timegrid: snapshot.timegrid,
      schoolYearStart: snapshot.schoolYearStart,
    });
  }, [snapshot, report]);

  if (snapshotLoading) return <Loading />;

  if (!snapshot || !report || !yearReport) {
    return (
      <div className="max-w-2xl pb-9">
        <PageHead title="Verbinde WebUntis, dann rechnet Samwise deine Fehlzeiten aus.">
          <p>
            Du verbindest dein WebUntis-Konto einmalig, per App-Schlüssel und ohne Passwort. Danach
            wertet Samwise es bei jedem Start der App aus.
          </p>
        </PageHead>
        <ul className="border-t border-kaestchen px-seite [&>li+li]:border-t [&>li+li]:border-kaestchen [&>li]:py-3.5">
          <li>
            <strong>Entfallene Stunden fallen weg.</strong> Sie zählen weder als anwesend noch als
            abwesend.
          </li>
          <li>
            <strong>Quote in Prozent und Stunden:</strong> stattgefunden, anwesend, entschuldigt,
            offen und unentschuldigt, dazu die Stunden pro Fach.
          </li>
          <li>
            <strong>Anpassbare Grenze</strong> (70 % wie beim Aufstiegs-BAföG) und ein Planer für
            Fehlzeiten bis zum Schuljahresende.
          </li>
        </ul>
        <div className="px-seite pt-2">
          <Button variant="primary" onClick={onOpenConnect}>
            WebUntis verbinden
          </Button>
        </div>
      </div>
    );
  }

  const absencesMissing = snapshot.absencesStatus === 'unavailable';
  const syncedLabel = timestampText(snapshot.syncedAt);

  return (
    <div className="pb-9">
      <div className="flex flex-wrap items-center justify-between gap-x-4 px-seite pt-2">
        <h1 className="text-satz">Anwesenheit</h1>
        {hasDeviceCredentials ? (
          <Button variant="text" disabled={syncing} onClick={() => void onSyncNow()}>
            {syncing ? 'Wird aktualisiert …' : 'Aktualisieren'}
          </Button>
        ) : (
          <Button variant="text" onClick={onOpenConnect}>
            WebUntis verbinden
          </Button>
        )}
      </div>

      {(syncError || syncWarning || absencesMissing) && (
        <div className="space-y-1.5 px-seite pb-2">
          {syncError && <p role="alert">{syncError}</p>}
          {syncWarning && <p role="status">{syncWarning}</p>}
          {absencesMissing && (
            <p>{snapshot.absencesNote ?? 'WebUntis hat keine Fehlzeiten geliefert.'}</p>
          )}
          {syncedLabel && <p className="text-klein">Stand {syncedLabel}</p>}
        </div>
      )}

      <YearField
        report={yearReport}
        absencesMissing={absencesMissing}
        onChangeTarget={onChangeTargetPercent}
      />

      <AttendanceRecords
        snapshot={snapshot}
        report={report}
        timeframe={timeframe}
        onChangeTimeframe={onChangeTimeframe}
      />

      <div className="flex flex-wrap justify-end gap-x-6 px-seite pt-3">
        <Button variant="text" onClick={() => setSheet('subjects')}>
          Stunden pro Fach
        </Button>
        {plannerSlot && (
          <Button variant="text" onClick={() => setSheet('planner')}>
            Fehlzeiten planen
          </Button>
        )}
      </div>

      <Sheet wide open={sheet === 'planner'} title="Fehlzeiten planen" onClose={() => setSheet(null)}>
        <div className="-mx-seite">{plannerSlot}</div>
      </Sheet>
      <Sheet
        open={sheet === 'subjects'}
        title="Stunden pro Fach"
        intro="Im ganzen Schuljahr"
        onClose={() => setSheet(null)}
      >
        <SubjectTable report={yearReport} absencesMissing={absencesMissing} />
      </Sheet>
    </div>
  );
}

/** The school year in one look: the quota, what is needed, and a bar with the limit on it. */
function YearField({
  report,
  absencesMissing,
  onChangeTarget,
}: {
  report: AttendanceReport;
  absencesMissing: boolean;
  onChangeTarget: (pct: number) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const { targetPercent } = report;
  // Without the absences it would always be 100 %.
  const percent = absencesMissing || report.heldHours <= 0 ? null : report.attendancePercent;
  return (
    <section
      aria-label="Ganzes Schuljahr"
      className="mx-seite mt-1 rounded-[4px] border border-bleistift px-4 pt-2 pb-5"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-[40px]/[52px] font-bold">
          {percent === null ? '–' : `${countText(percent)}\u00a0%`}
        </p>
        <Button
          variant="text"
          aria-expanded={open}
          aria-label={`Nötig ${targetPercent} %, ändern`}
          onClick={() => setOpen((v) => !v)}
        >
          nötig {targetPercent}&nbsp;%
        </Button>
      </div>
      <div
        role="img"
        aria-label={
          percent === null ? 'Noch keine Anwesenheit bekannt.' : describeLimitStatus(report).text
        }
        className="relative mt-1.5 h-4 rounded-[2px] bg-kaestchen"
      >
        {percent !== null && (
          <span
            className="absolute inset-y-0 left-0 rounded-[2px] bg-tinte"
            style={{ width: `${percent}%` }}
          />
        )}
        <span
          className="absolute -inset-y-1.5 w-[3px] -translate-x-1/2 bg-druck outline-2 outline-blatt"
          style={{ left: `${targetPercent}%` }}
        />
      </div>
      {open && (
        <div role="group" aria-label="Nötige Anwesenheit" className="mt-5 grid grid-cols-5 gap-1.5">
          {TARGET_PRESETS.map((preset) => (
            <Button
              key={preset}
              className="px-1! whitespace-nowrap"
              pressed={targetPercent === preset}
              onClick={async () => {
                await onChangeTarget(preset);
                setOpen(false);
              }}
            >
              {preset}&nbsp;%
            </Button>
          ))}
        </div>
      )}
    </section>
  );
}

function SubjectTable({
  report,
  absencesMissing,
}: {
  report: AttendanceReport;
  absencesMissing: boolean;
}) {
  if (report.bySubject.length === 0) return <p>Noch keine Stunden.</p>;
  return (
    <table className="w-full border-collapse text-left">
      <thead>
        <tr className="border-b border-bleistift text-klein">
          <th scope="col" className="py-1.5 font-medium">
            Fach
          </th>
          <th scope="col" className="py-1.5 pl-3 text-right font-medium">
            gefehlt
          </th>
          <th scope="col" className="py-1.5 pl-3 text-right font-medium">
            gehalten
          </th>
        </tr>
      </thead>
      <tbody>
        {report.bySubject.map((row) => (
          <tr key={row.subjectKey} className="border-b border-kaestchen">
            <th scope="row" lang="de" className="py-2 font-normal hyphens-auto wrap-break-word">
              {row.longName || row.shortName}
            </th>
            <td className="py-2 pl-3 text-right font-semibold">
              {absencesMissing ? '–' : countText(row.absentHours)}
            </td>
            <td className="py-2 pl-3 text-right">{countText(row.heldHours)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Loading() {
  return (
    <>
      <PageHead title={<span role="status">Anwesenheit wird geladen …</span>} />
      <div aria-hidden="true" className="kariert min-h-[360px] flex-1 border-y border-bleistift" />
    </>
  );
}
