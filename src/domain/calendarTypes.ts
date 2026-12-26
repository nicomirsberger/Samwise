import type { WebUntisHoliday } from './webuntisTypes';

export type CalendarEventCategory = 'exam' | 'event' | 'class' | 'deadline';

export interface CalendarEvent {
  id: string;
  ownerId: string;
  seedKey: string | null;
  title: string;
  description: string;
  /** YYYY-MM-DD */
  date: string;
  allDay: boolean;
  /** HHMM integer (e.g. 945, 1300) or null when allDay */
  startTime: number | null;
  /** HHMM integer (e.g. 1045, 1300) or null when allDay */
  endTime: number | null;
  /** Optional display label like "bis 12:00 Uhr", "ab 09:45 Uhr", "10:00 Uhr" */
  timeLabel: string | null;
  category: CalendarEventCategory;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarEventInput {
  id?: string;
  title: string;
  description: string;
  date: string;
  allDay: boolean;
  startTime: number | null;
  endTime: number | null;
  timeLabel: string | null;
  category: CalendarEventCategory;
}

export type CalendarDisplayItem =
  | {
      kind: 'event';
      id: string;
      date: string;
      endDate: string;
      title: string;
      description: string;
      allDay: boolean;
      startTime: number | null;
      endTime: number | null;
      timeLabel: string | null;
      category: CalendarEventCategory;
      event: CalendarEvent;
    }
  | {
      kind: 'holiday';
      id: string;
      date: string;
      endDate: string;
      title: string;
      description: string;
      allDay: true;
      startTime: null;
      endTime: null;
      timeLabel: null;
      category: 'holiday';
      holiday: WebUntisHoliday;
    };
