import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AbsencePlannerCard } from '../components/AbsencePlannerCard';
import { AttendanceView } from '../components/AttendanceView';
import { computeAttendanceReport } from '../domain/attendance';
import type {
  AttendanceTimeframe,
  WebUntisLesson,
  WebUntisSnapshot,
} from '../domain/webuntisTypes';

const NOW = new Date('2027-01-15T18:00:00Z');

/** Ten days of one hour, 04.01. to 13.01.2027. */
const lessons: WebUntisLesson[] = Array.from({ length: 10 }, (_, i) => ({
  id: i + 1,
  date: 20270104 + i,
  startTime: 800,
  endTime: 845,
  units: 1,
  status: 'regular',
  subjectShort: 'MAT',
  subjectLong: 'Mathematik',
  room: 'B1',
  teacher: 'Mus',
  info: '',
}));

function snapshotWith(missedDays: number, target: number): WebUntisSnapshot {
  return {
    ownerId: 'local',
    serverHost: 'schule.webuntis.com',
    schoolName: 'schule',
    schoolYearName: '2026/2027',
    schoolYearStart: '2027-01-04',
    schoolYearEnd: '2027-07-30',
    attendanceTargetPercent: target,
    timegrid: [],
    lessons,
    absences: lessons.slice(0, missedDays).map((l) => ({
      id: l.id,
      startDate: l.date,
      endDate: l.date,
      startTime: 800,
      endTime: 1700,
      isExcused: true,
      excuseStatus: 'entschuldigt',
      reason: '',
      text: '',
    })),
    holidays: [],
    discoveredSubjects: [],
    absencesStatus: 'ok',
    absencesNote: null,
    syncedAt: '2027-01-15T10:00:00Z',
    updatedAt: '2027-01-15T10:00:00Z',
  };
}

function render(
  missedDays: number,
  {
    timeframe = 'schoolyear' as AttendanceTimeframe,
    target = 70,
    planner = true,
    syncError = null as string | null,
    syncWarning = null as string | null,
    absencesMissing = false,
    excused = true,
  } = {}
): string {
  const base = snapshotWith(missedDays, target);
  const snapshot: WebUntisSnapshot = {
    ...base,
    ...(!excused && {
      absences: base.absences.map((a) => ({ ...a, isExcused: false, excuseStatus: '' })),
    }),
    ...(absencesMissing && {
      absences: [],
      absencesStatus: 'unavailable' as const,
      absencesNote: 'Fehlzeiten sind gesperrt.',
    }),
  };
  const html = renderToStaticMarkup(
    createElement(AttendanceView, {
      snapshot,
      report: computeAttendanceReport(snapshot.lessons, snapshot.absences, {
        timeframe,
        targetPercent: target,
        now: NOW,
      }),
      snapshotLoading: false,
      hasDeviceCredentials: true,
      syncing: false,
      syncError,
      syncWarning,
      timeframe,
      onChangeTimeframe: () => {},
      onChangeTargetPercent: async () => true,
      onOpenConnect: () => {},
      onSyncNow: async () => true,
      plannerSlot: planner
        ? createElement(AbsencePlannerCard, {
            snapshot,
            plan: {
              ownerId: 'local',
              planned: [],
              sickBufferHours: 0,
              lastSchoolDay: '2027-01-15',
              updatedAt: '',
            },
            ready: true,
            error: null,
            events: [],
            eventsFailed: false,
            incomplete: false,
            onUpdate: async () => true,
          })
        : null,
    })
  );
  return html.replaceAll('\u00a0', ' ').replaceAll('<!-- -->', '');
}

describe('AttendanceView', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is headed by its name and says where the year stands against the limit', () => {
    expect(render(2)).toMatch(/<h1[^>]*>Anwesenheit<\/h1>/);
    expect(render(2)).toContain('>80 %</p>');
    expect(render(2)).toContain('Stand heute liegst du über der Grenze von 70 %.');
    expect(render(3)).toContain('genau auf der Grenze von 70 %.');
    expect(render(4)).toContain('Stand heute liegst du unter der Grenze von 70 %.');
  });

  it('keeps the field at the top on the school year, whatever period the table shows', () => {
    const month = render(4, { timeframe: 'month' });
    expect(month).toContain('Stand heute liegst du unter der Grenze');
    expect(month).not.toContain('In diesem Monat liegst');
  });

  it('lists the hours as a table; open ones count as unexcused', () => {
    const excused = render(2);
    expect(excused).toContain('8 von 10 Std.');
    expect(excused).toMatch(/Entschuldigt<\/dt><dd[^>]*>2 Std\./);
    const open = render(2, { excused: false });
    expect(open).toMatch(/Entschuldigt<\/dt><dd[^>]*>0 Std\./);
    expect(open).toMatch(/Unentschuldigt<button.*?<dd[^>]*>2 Std\./);
    expect(open).toMatch(/<td[^>]*>offen<\/td>/);
    expect(open).toContain('Mo, 4.1.');
  });

  it('keeps the planner behind a button', () => {
    expect(render(2)).toContain('Fehlzeiten planen');
    expect(render(2)).not.toContain('frei planen');
    expect(render(2, { planner: false })).not.toContain('Fehlzeiten planen');
  });

  it('shows what went wrong with the last sync and how old the data is', () => {
    expect(render(2, { syncError: 'WebUntis antwortet nicht.' })).toContain(
      'WebUntis antwortet nicht.'
    );
    const html = render(2, { syncWarning: 'Ein Zeitraum fehlt.' });
    expect(html).toContain('Ein Zeitraum fehlt.');
    expect(html).toContain('Stand 15.');
    expect(render(2)).not.toContain('Stand 15.');
  });

  it('claims no full attendance when the absences are missing', () => {
    const html = render(0, { absencesMissing: true });
    expect(html).toContain('Fehlzeiten sind gesperrt.');
    expect(html).toContain('unbekannt von 10 Std.');
    expect(html).not.toMatch(/100 %|über der Grenze|Keine in diesem Zeitraum/);
  });
});
