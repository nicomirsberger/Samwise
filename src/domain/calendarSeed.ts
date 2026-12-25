import { formatUntisTime, isoDateToUntis, untisDateToIso } from './attendance';
import type {
  CalendarDisplayItem,
  CalendarEvent,
  CalendarEventCategory,
} from './calendarTypes';
import type { WebUntisHoliday, WebUntisLesson } from './webuntisTypes';

export const DEFAULT_CALENDAR_PACK_ID = 'default-v1';

export interface SeedCalendarEventSpec {
  seedKey: string;
  title: string;
  description: string;
  date: string;
  allDay: boolean;
  startTime: number | null;
  endTime: number | null;
  timeLabel: string | null;
  category: CalendarEventCategory;
}

/**
 * Public edition ships with no hardcoded personal or school-specific seed events.
 * Students create their own calendar entries and sync school holidays from WebUntis.
 */
export const DEFAULT_CALENDAR_SEED_EVENTS: SeedCalendarEventSpec[] = [];

export function formatCalendarEventTime(item: {
  allDay: boolean;
  startTime: number | null;
  endTime: number | null;
  timeLabel: string | null;
}): string {
  if (item.timeLabel && item.timeLabel.trim()) {
    return item.timeLabel.trim();
  }
  if (item.allDay) return 'Ganztägig';
  if (item.startTime !== null && item.endTime !== null) {
    return `${formatUntisTime(item.startTime)} – ${formatUntisTime(item.endTime)} Uhr`;
  }
  return 'Ganztägig';
}

export function formatIsoDateGerman(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}.${m}.${y}`;
}

export function formatIsoDateWeekdayGerman(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  const names = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  return names[dt.getUTCDay()] ?? '';
}

export function getHolidaysForDate(
  dateNum: number,
  holidays: WebUntisHoliday[]
): WebUntisHoliday[] {
  return holidays.filter((h) => h.startDate <= dateNum && dateNum <= h.endDate);
}

/**
 * Returns [Mon..Fri] as YYYYMMDD numbers, plus Saturday if any lesson or calendar event
 * falls on that week's Saturday.
 */
export function getVisibleWeekDates(
  mondayToFriday: number[],
  lessons: WebUntisLesson[],
  events: CalendarEvent[]
): number[] {
  if (mondayToFriday.length < 5) return mondayToFriday;
  const friIso = untisDateToIso(mondayToFriday[4]);
  const [y, m, d] = friIso.split('-').map(Number);
  const satDt = new Date(Date.UTC(y, m - 1, d + 1));
  const satIso = `${satDt.getUTCFullYear()}-${String(satDt.getUTCMonth() + 1).padStart(2, '0')}-${String(satDt.getUTCDate()).padStart(2, '0')}`;
  const satNum = isoDateToUntis(satIso);

  const hasSatLesson = lessons.some((l) => l.date === satNum);
  const hasSatEvent = events.some((ev) => ev.date === satIso);

  if (hasSatLesson || hasSatEvent) {
    return [...mondayToFriday.slice(0, 5), satNum];
  }
  return mondayToFriday.slice(0, 5);
}

/**
 * Builds a chronologically sorted list of ONLY real calendar events (no WebUntis holidays).
 */
export function buildCalendarEventItems(
  events: CalendarEvent[]
): CalendarDisplayItem[] {
  return events
    .map(
      (ev): CalendarDisplayItem => ({
        kind: 'event',
        id: ev.id,
        date: ev.date,
        endDate: ev.date,
        title: ev.title,
        description: ev.description,
        allDay: ev.allDay,
        startTime: ev.startTime,
        endTime: ev.endTime,
        timeLabel: ev.timeLabel,
        category: ev.category,
        event: ev,
      })
    )
    .sort((a, b) => {
      const cmpDate = a.date.localeCompare(b.date);
      if (cmpDate !== 0) return cmpDate;
      const aTime = a.startTime ?? -1;
      const bTime = b.startTime ?? -1;
      if (aTime !== bTime) return aTime - bTime;
      return a.title.localeCompare(b.title, 'de');
    });
}

/**
 * Builds a chronologically sorted list of ONLY WebUntis holidays ("Ferien").
 */
export function buildHolidayItems(
  holidays: WebUntisHoliday[]
): CalendarDisplayItem[] {
  return holidays
    .map((h): CalendarDisplayItem => {
      const startIso = untisDateToIso(h.startDate);
      const endIso = untisDateToIso(h.endDate);
      const rangeDesc =
        startIso === endIso
          ? `${h.longName || h.name} (${formatIsoDateGerman(startIso)}) – Ferien laut WebUntis`
          : `${h.longName || h.name} (${formatIsoDateGerman(startIso)} – ${formatIsoDateGerman(endIso)}) – Ferien laut WebUntis`;
      return {
        kind: 'holiday',
        id: `holiday_${h.id}_${h.startDate}`,
        date: startIso,
        endDate: endIso,
        title: h.name.toLowerCase().includes('ferien') ? h.name : `Ferien: ${h.name}`,
        description: rangeDesc,
        allDay: true,
        startTime: null,
        endTime: null,
        timeLabel: null,
        category: 'holiday',
        holiday: h,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.endDate.localeCompare(b.endDate));
}

/**
 * Builds a unified, chronologically sorted list of calendar events and WebUntis holidays.
 */
export function buildUnifiedCalendarItems(
  events: CalendarEvent[],
  holidays: WebUntisHoliday[]
): CalendarDisplayItem[] {
  const items = [
    ...buildCalendarEventItems(events),
    ...buildHolidayItems(holidays),
  ];

  items.sort((a, b) => {
    const cmpDate = a.date.localeCompare(b.date);
    if (cmpDate !== 0) return cmpDate;
    const aTime = a.startTime ?? -1;
    const bTime = b.startTime ?? -1;
    if (aTime !== bTime) return aTime - bTime;
    return a.title.localeCompare(b.title, 'de');
  });

  return items;
}

/**
 * Counts how many entries from the default seed pack are currently missing
 * from the user's calendarEvents list.
 */
export function countMissingSeedEvents(events: CalendarEvent[]): number {
  const presentKeys = new Set(
    events.map((e) => e.seedKey).filter((k): k is string => Boolean(k))
  );
  let missing = 0;
  for (const spec of DEFAULT_CALENDAR_SEED_EVENTS) {
    if (!presentKeys.has(spec.seedKey)) missing += 1;
  }
  return missing;
}

/**
 * Returns upcoming items whose endDate >= todayIso, preserving chronological order.
 */
export function getUpcomingCalendarItems(
  items: CalendarDisplayItem[],
  todayIso: string,
  limit?: number
): CalendarDisplayItem[] {
  const upcoming = items.filter((item) => item.endDate >= todayIso);
  return typeof limit === 'number' ? upcoming.slice(0, limit) : upcoming;
}
