import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TimetableView } from '../components/TimetableView';
import type { WebUntisLesson, WebUntisSnapshot } from '../domain/webuntisTypes';

const lesson = (more: Partial<WebUntisLesson>): WebUntisLesson => ({
  id: 1,
  date: 20270113,
  startTime: 800,
  endTime: 930,
  units: 2,
  status: 'regular',
  subjectShort: 'EN',
  subjectLong: 'Englisch',
  room: 'B1',
  teacher: 'Win',
  info: '',
  ...more,
});

const snapshot = {
  lessons: [
    lesson({}),
    lesson({ startTime: 945, endTime: 1115, subjectShort: 'PH', subjectLong: 'Physik', status: 'cancelled' }),
  ],
  holidays: [],
  timegrid: [],
} as unknown as WebUntisSnapshot;

function html(more: Partial<ComponentProps<typeof TimetableView>> = {}): string {
  return renderToStaticMarkup(
    createElement(TimetableView, {
      now: { date: 20270113, time: 810, isoDate: '2027-01-13' },
      activeScope: '2',
      snapshot,
      snapshotLoading: false,
      hasDeviceCredentials: true,
      syncing: false,
      savingSubject: false,
      syncError: null,
      unmatchedSubjects: [],
      calendarEvents: [],
      savingCalendarEvent: false,
      calendarError: null,
      onClearCalendarError: () => {},
      onSaveCalendarEvent: async () => true,
      onDeleteCalendarEvent: async () => true,
      onOpenConnect: () => {},
      onSyncNow: async () => true,
      onAdoptCustomSubject: async () => true,
      onDismissSubject: () => {},
      ...more,
    })
  );
}

describe('TimetableView', () => {
  it('names a cancelled lesson in the week', () => {
    expect(html()).toContain('aria-label="PH, 9:45 bis\u00a011:15, fällt aus"');
  });

  it('offers to connect without a timetable and still shows the week', () => {
    const page = html({ snapshot: null });
    expect(page).toContain('WebUntis verbinden');
    expect(page).toContain('Mittwoch, 13.\u00a0Januar, heute');
    expect(page).not.toContain('Aktualisieren');
  });

  it('offers to connect instead of to sync without access on this device', () => {
    const page = html({ hasDeviceCredentials: false });
    expect(page).toContain('WebUntis verbinden');
    expect(page).not.toContain('Aktualisieren');
    expect(html()).toContain('Aktualisieren');
    expect(html()).not.toContain('WebUntis verbinden');
  });

  it('shows a running sync, a failed one and calendar errors', () => {
    expect(html({ syncing: true })).toMatch(/<button[^>]*disabled=""[^>]*>Wird aktualisiert …/);
    const page = html({ syncError: 'Sync fehlgeschlagen', calendarError: 'Nicht gespeichert' });
    expect(page.match(/role="alert"/g)).toHaveLength(2);
    expect(page).toContain('Sync fehlgeschlagen');
    expect(page).toContain('Nicht gespeichert');
  });

  it('calls no lesson running in the break and no unknown day free', () => {
    const lessons = [lesson({ endTime: 845 }), lesson({ startTime: 900, endTime: 945 })];
    const at = (time: number, more: Partial<WebUntisLesson>[] = []) =>
      html({
        now: { date: 20270113, time, isoDate: '2027-01-13' },
        snapshot: { ...snapshot, lessons: more.length ? more.map(lesson) : lessons },
      });
    expect(at(850)).not.toContain('läuft');
    expect(at(905)).toContain('läuft bis 9:45');
    expect(at(850, [{ date: 20270201 }])).toContain('ist nicht bekannt');
    expect(at(850, [{ date: 20270112 }])).toContain('Kein Unterricht oder zeitgebundener Termin');
    expect(html({ snapshot: null })).not.toContain('Kein Unterricht');
  });

  it('keeps every holiday and the time of an all-day event in the week', () => {
    const holiday = (id: number, name: string, endDate = 20270113) => ({
      id, name, shortName: name, longName: name, startDate: 20270113, endDate,
    });
    const page = html({
      snapshot: {
        ...snapshot,
        lessons: [lesson({ date: 20270112 })],
        holidays: [holiday(1, 'Winterferien', 20270115), holiday(2, 'Brückentag')],
      },
      calendarEvents: [
        {
          id: 'e', ownerId: 'local', seedKey: null, title: 'Wandertag', description: '',
          date: '2027-01-14', allDay: true, startTime: null, endTime: null,
          timeLabel: 'bis 12:00 Uhr', category: 'event', createdAt: '', updatedAt: '',
        },
      ],
    });
    expect(page).toContain('aria-label="Ferien: Brückentag"');
    expect(page).toContain('aria-label="Wandertag (bis 12:00 Uhr)"');
  });

  it('shows until when a block lasts without pointing at it', () => {
    expect(html()).toContain('>bis 9:30</span>');
  });

  it('shows a placeholder while loading', () => {
    expect(html({ snapshotLoading: true })).toContain('Stundenplan lädt');
  });
});
