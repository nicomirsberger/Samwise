import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CALENDAR_SEED_EVENTS,
  buildCalendarEventItems,
  buildHolidayItems,
  buildUnifiedCalendarItems,
  formatCalendarEventTime,
  getHolidaysForDate,
  getUpcomingCalendarItems,
  getVisibleWeekDates,
} from '../domain/calendarSeed';
import type { CalendarEvent } from '../domain/calendarTypes';
import type { WebUntisHoliday, WebUntisLesson } from '../domain/webuntisTypes';

function makeEvent(overrides: Partial<CalendarEvent> & { id: string; title: string; date: string }): CalendarEvent {
  return {
    ownerId: 'u1',
    seedKey: null,
    description: '',
    allDay: true,
    startTime: null,
    endTime: null,
    timeLabel: null,
    category: 'event',
    createdAt: '2026-12-23T00:00:00Z',
    updatedAt: '2026-12-23T00:00:00Z',
    ...overrides,
  };
}

describe('Calendar defaults & event time formatting', () => {
  it('ships with an empty default calendar seed pack in the public edition', () => {
    expect(DEFAULT_CALENDAR_SEED_EVENTS).toEqual([]);
  });

  it('formats all-day, timed, and custom timeLabel events cleanly', () => {
    expect(
      formatCalendarEventTime({
        allDay: true,
        startTime: null,
        endTime: null,
        timeLabel: null,
      })
    ).toBe('Ganztägig');

    expect(
      formatCalendarEventTime({
        allDay: true,
        startTime: null,
        endTime: null,
        timeLabel: 'bis 12:00 Uhr',
      })
    ).toBe('bis 12:00 Uhr');

    expect(
      formatCalendarEventTime({
        allDay: false,
        startTime: 945,
        endTime: 1045,
        timeLabel: 'ab 09:45 Uhr',
      })
    ).toBe('ab 09:45 Uhr');

    expect(
      formatCalendarEventTime({
        allDay: false,
        startTime: 800,
        endTime: 1300,
        timeLabel: null,
      })
    ).toBe('8:00 bis\u00a013:00');
  });
});

describe('dynamic Saturday column and separated Termine vs Ferien lists', () => {
  const monToFriRegular = [20270111, 20270112, 20270113, 20270114, 20270115]; // Sat is 2027-01-16
  const monToFriWithSat = [20270118, 20270119, 20270120, 20270121, 20270122]; // Sat is 2027-01-23

  const sampleEvents: CalendarEvent[] = [
    makeEvent({
      id: 'ev-1',
      title: 'Blockseminar',
      date: '2027-01-23',
      allDay: false,
      startTime: 800,
      endTime: 1300,
      category: 'class',
    }),
    makeEvent({
      id: 'ev-2',
      title: 'Projektpräsentation',
      date: '2027-02-02',
      allDay: false,
      startTime: 1000,
      endTime: 1200,
      category: 'exam',
    }),
    makeEvent({
      id: 'ev-3',
      title: 'Zwischenzeugnis',
      date: '2027-02-12',
      allDay: true,
      category: 'event',
    }),
    makeEvent({
      id: 'ev-4',
      title: 'Abgabe Dokumentation',
      date: '2027-03-01',
      allDay: true,
      timeLabel: 'bis 12:00 Uhr',
      category: 'deadline',
    }),
  ];

  it('keeps Mo-Fr when Saturday has neither lessons nor events, and appends Sa when active', () => {
    expect(getVisibleWeekDates(monToFriRegular, [], sampleEvents)).toEqual(monToFriRegular);
    expect(getVisibleWeekDates(monToFriWithSat, [], sampleEvents)).toEqual([
      ...monToFriWithSat,
      20270123,
    ]);

    const satLesson: WebUntisLesson = {
      id: 99,
      date: 20270116,
      startTime: 800,
      endTime: 930,
      units: 2,
      status: 'regular',
      subjectShort: 'SEM',
      subjectLong: 'Seminar',
      room: 'R101',
      teacher: 'MUE',
      info: '',
    };
    expect(getVisibleWeekDates(monToFriRegular, [satLesson], [])).toEqual([
      ...monToFriRegular,
      20270116,
    ]);
  });

  it('strictly separates Termine from WebUntis Ferien and preserves chronological ordering', () => {
    const holidays: WebUntisHoliday[] = [
      {
        id: 1,
        name: 'Weihnachtsferien',
        longName: 'Weihnachtsferien 2026/27',
        startDate: 20261224,
        endDate: 20270106,
      },
      {
        id: 2,
        name: 'Faschingsferien',
        longName: 'Frühjahrsferien',
        startDate: 20270208,
        endDate: 20270212,
      },
    ];

    expect(getHolidaysForDate(20261228, holidays)).toHaveLength(1);
    expect(getHolidaysForDate(20270110, holidays)).toHaveLength(0);

    const eventItems = buildCalendarEventItems(sampleEvents);
    const holidayItems = buildHolidayItems(holidays);

    expect(eventItems.every((i) => i.kind === 'event')).toBe(true);
    expect(holidayItems.every((i) => i.kind === 'holiday')).toBe(true);
    expect(eventItems).toHaveLength(4);
    expect(holidayItems).toHaveLength(2);

    const next3Events = getUpcomingCalendarItems(eventItems, '2026-12-25', 3);
    expect(next3Events.map((i) => i.title)).toEqual([
      'Blockseminar',
      'Projektpräsentation',
      'Zwischenzeugnis',
    ]);

    const next3Holidays = getUpcomingCalendarItems(holidayItems, '2026-12-25', 3);
    expect(next3Holidays.map((i) => i.title)).toEqual([
      'Weihnachtsferien',
      'Faschingsferien',
    ]);

    expect(buildUnifiedCalendarItems(sampleEvents, holidays)).toHaveLength(6);
  });
});
