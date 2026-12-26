import { useMemo, useState, type ReactNode } from 'react';
import { computeAttendanceReport, untisDateToIso } from '../domain/attendance';
import { marginDateRange, shortWeekday } from '../domain/dateText';
import type {
  AnnotatedAbsence,
  AttendanceReport,
  AttendanceTimeframe,
  WebUntisSnapshot,
} from '../domain/webuntisTypes';
import { useBerlinToday } from '../hooks/useBerlinToday';
import { Info, Segments } from '../ui';
import { countText, shortHours } from './attendanceParts';

type AbsenceFilter = 'all' | 'excused' | 'unexcused';

const TIMEFRAMES: { id: AttendanceTimeframe; label: string }[] = [
  { id: 'schoolyear', label: 'Schuljahr' },
  { id: 'month', label: 'Dieser Monat' },
  { id: 'last30days', label: 'Letzte 30 Tage' },
];

const FILTERS: { id: AbsenceFilter; label: string }[] = [
  { id: 'all', label: 'Alle' },
  { id: 'excused', label: 'Entschuldigt' },
  { id: 'unexcused', label: 'Unentschuldigt' },
];

function statusText({ statusCategory, absence }: AnnotatedAbsence): string {
  if (statusCategory === 'excused') return 'entschuldigt';
  const undecided = [absence.excuseStatus, absence.reason].every((text) =>
    ['', 'offen'].includes(text.trim().toLowerCase())
  );
  return statusCategory === 'open' || undecided ? 'offen' : 'unentschuldigt';
}

function dateText({ absence }: AnnotatedAbsence): string {
  const start = untisDateToIso(absence.startDate);
  const end = untisDateToIso(absence.endDate);
  const dates = marginDateRange(start, end);
  return start === end ? `${shortWeekday(start)}, ${dates}` : dates;
}

interface AttendanceRecordsProps {
  snapshot: WebUntisSnapshot;
  report: AttendanceReport;
  timeframe: AttendanceTimeframe;
  onChangeTimeframe: (tf: AttendanceTimeframe) => void;
}

/** What the school has recorded in the chosen period: the sums and every absence. */
export function AttendanceRecords({
  snapshot,
  report,
  timeframe,
  onChangeTimeframe,
}: AttendanceRecordsProps) {
  const [filter, setFilter] = useState<AbsenceFilter>('all');
  const absencesMissing = snapshot.absencesStatus === 'unavailable';
  // An open absence counts as unexcused until the school decides.
  const shown = report.annotatedAbsences.filter(
    (a) => filter === 'all' || (a.statusCategory === 'excused') === (filter === 'excused')
  );
  const today = useBerlinToday().date;
  // The report ends today. The hours registered in advance come from one at the end of the year.
  const upcoming = useMemo(
    () =>
      computeAttendanceReport(snapshot.lessons, snapshot.absences, {
        timeframe: 'schoolyear',
        targetPercent: snapshot.attendanceTargetPercent,
        timegrid: snapshot.timegrid,
        schoolYearStart: snapshot.schoolYearStart,
        now: new Date(`${snapshot.schoolYearEnd}T22:00:00Z`),
      })
        .annotatedAbsences.filter(({ absence }) => absence.startDate > today)
        .reverse(),
    [snapshot, today]
  );
  const hoursKnown = snapshot.lessons.length > 0;

  return (
    <>
      <section className="px-seite pt-3">
        <Segments
          label="Zeitraum"
          options={TIMEFRAMES}
          value={timeframe}
          onChange={onChangeTimeframe}
        />
        <Sums report={report} absencesMissing={absencesMissing} />
      </section>

      <section className="px-seite pt-6">
        <h2 className="text-titel">Fehlzeiten</h2>
        <Segments
          label="Fehlzeiten nach Status"
          options={FILTERS}
          value={filter}
          onChange={setFilter}
        />
        {shown.length > 0 ? (
          <AbsenceTable label="Fehlzeiten" items={shown} hoursKnown={hoursKnown} />
        ) : (
          <p className="py-3">
            {absencesMissing ? 'Nicht bekannt.' : 'Keine in diesem Zeitraum.'}
          </p>
        )}
      </section>

      {upcoming.length > 0 && (
        <section className="px-seite pt-6">
          <h2 className="pb-1.5 text-titel">Schon eingetragen, kommt noch</h2>
          <AbsenceTable label="Kommende Fehlzeiten" items={upcoming} hoursKnown={hoursKnown} />
        </section>
      )}
    </>
  );
}

function Sums({ report, absencesMissing }: { report: AttendanceReport; absencesMissing: boolean }) {
  const { heldHours, presentHours, excusedHours, openHours, unexcusedHours } = report;
  const known = (value: number) => (absencesMissing ? 'unbekannt' : shortHours(value));
  return (
    <dl className="mt-3 [&>div]:border-b [&>div]:border-kaestchen">
      <SumRow label="Anwesend">
        {absencesMissing || report.attendancePercent === null ? (
          `${absencesMissing ? 'unbekannt' : '0'} von ${shortHours(heldHours)}`
        ) : (
          <>
            {countText(presentHours)} von {shortHours(heldHours)}
            <strong className="ml-4 inline-block min-w-[62px] font-bold">
              {countText(report.attendancePercent)}&nbsp;%
            </strong>
          </>
        )}
      </SumRow>
      <SumRow label="Entschuldigt">{known(excusedHours)}</SumRow>
      <SumRow
        label="Unentschuldigt"
        info={
          <Info label="Was als unentschuldigt zählt">
            Offene Stunden zählen als unentschuldigt, bis die Schule sie entschuldigt.
          </Info>
        }
      >
        {known(openHours + unexcusedHours)}
      </SumRow>
      <SumRow label="Entfallen">{shortHours(report.cancelledHours)}</SumRow>
    </dl>
  );
}

function SumRow({ label, info, children }: { label: string; info?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 py-1.5">
      <dt className="flex min-w-0 flex-wrap items-center">
        {label}
        {info}
      </dt>
      <dd className="shrink-0 text-right whitespace-nowrap">{children}</dd>
    </div>
  );
}

function AbsenceTable({
  label,
  items,
  hoursKnown,
}: {
  label: string;
  items: AnnotatedAbsence[];
  /** Without a timetable every absence would count 0 hours. */
  hoursKnown: boolean;
}) {
  return (
    <table aria-label={label} className="mt-1.5 w-full border-collapse text-left">
      <thead className="sr-only">
        <tr>
          <th scope="col">Datum</th>
          <th scope="col">Fächer</th>
          <th scope="col">Status</th>
          <th scope="col">Stunden</th>
        </tr>
      </thead>
      <tbody className="[&_td]:py-2.5 [&_td]:pl-2.5 [&_tr]:border-b [&_tr]:border-kaestchen">
        {items.map((item) => (
          <tr key={item.absence.id}>
            <th
              scope="row"
              className={
                item.absence.startDate === item.absence.endDate
                  ? 'py-2.5 font-semibold whitespace-nowrap'
                  : 'w-[84px] py-2.5 font-semibold'
              }
            >
              {dateText(item)}
            </th>
            <td className="w-full text-klein wrap-anywhere">{item.subjects.join(', ')}</td>
            <td className="text-klein whitespace-nowrap">{statusText(item)}</td>
            <td className="text-right whitespace-nowrap">
              {hoursKnown && shortHours(item.countedHours)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
