import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Info,
  Link2,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  formatUntisTime,
  getBerlinNowParts,
  getSchoolWeekDates,
  hhmmToMinutes,
  isoDateToUntis,
  mergeConsecutiveLessons,
  resolveWebUntisSubjectInfo,
  shiftIsoDate,
  untisDateToIso,
  type UnmatchedWebUntisSubject,
} from '../domain/attendance';
import {
  buildCalendarEventItems,
  buildHolidayItems,
  formatCalendarEventTime,
  formatIsoDateGerman,
  formatIsoDateWeekdayGerman,
  getHolidaysForDate,
  getUpcomingCalendarItems,
  getVisibleWeekDates,
} from '../domain/calendarSeed';
import type {
  CalendarDisplayItem,
  CalendarEvent,
  CalendarEventInput,
} from '../domain/calendarTypes';
import type { SchoolYear, ViewScope } from '../domain/types';
import type {
  WebUntisHoliday,
  WebUntisLesson,
  WebUntisSnapshot,
} from '../domain/webuntisTypes';
import type { CustomSubjectInput } from '../services/gradeRepository';
import {
  CATEGORY_META,
  CalendarEventDetailSheet,
  CalendarEventFormSheet,
  CalendarEventsListSheet,
  type CalendarListTab,
} from './CalendarEventSheets';

interface TimetableViewProps {
  activeScope: ViewScope;
  snapshot: WebUntisSnapshot | null;
  snapshotLoading: boolean;
  hasDeviceCredentials: boolean;
  syncing: boolean;
  savingSubject: boolean;
  syncError: string | null;
  unmatchedSubjects: UnmatchedWebUntisSubject[];
  calendarEvents: CalendarEvent[];
  savingCalendarEvent: boolean;
  calendarError: string | null;
  onClearCalendarError: () => void;
  onSaveCalendarEvent: (
    input: CalendarEventInput,
    existing?: CalendarEvent | null
  ) => Promise<boolean>;
  onDeleteCalendarEvent: (eventId: string) => Promise<boolean>;
  onOpenConnect: () => void;
  onSyncNow: () => Promise<boolean>;
  onAdoptCustomSubject: (input: CustomSubjectInput) => Promise<boolean>;
  onDismissSubject: (shortName: string) => void;
}

const WEEKDAY_SHORT_BY_UTC_DAY = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'] as const;
const WEEKDAY_LONG_BY_UTC_DAY = [
  'Sonntag',
  'Montag',
  'Dienstag',
  'Mittwoch',
  'Donnerstag',
  'Freitag',
  'Samstag',
] as const;

const DEFAULT_MIN_MIN = 8 * 60; // 08:00
const DEFAULT_MAX_MIN = 17 * 60 + 30; // 17:30 (evening 17:30-20:30 trimmed)
const PX_PER_MINUTE_WEEK = 1.02;
const PX_PER_MINUTE_DAY = 1.15;

function getUtcDayOfWeek(dateNum: number): number {
  const s = String(dateNum).padStart(8, '0');
  const dt = new Date(
    Date.UTC(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8)))
  );
  return dt.getUTCDay();
}

function formatDayMonth(dateNum: number): string {
  const s = String(dateNum).padStart(8, '0');
  return `${s.slice(6, 8)}.${s.slice(4, 6)}.`;
}

function formatWeekRangeLabel(weekDates: number[]): string {
  const first = String(weekDates[0]).padStart(8, '0');
  const last = String(weekDates[weekDates.length - 1]).padStart(8, '0');
  return `${first.slice(6, 8)}.${first.slice(4, 6)}. – ${last.slice(6, 8)}.${last.slice(4, 6)}.${last.slice(0, 4)}`;
}

type TimedGridEntry =
  | {
      kind: 'lesson';
      key: string;
      startMin: number;
      endMin: number;
      lesson: WebUntisLesson;
    }
  | {
      kind: 'event';
      key: string;
      startMin: number;
      endMin: number;
      event: CalendarEvent;
    };

interface PositionedGridEntry {
  entry: TimedGridEntry;
  col: number;
  colCount: number;
}

/**
 * Lays out timed lessons and timed calendar events into equal-width side-by-side columns
 * whenever they overlap (e.g. a 50/50 split between a school lesson and a timed event).
 */
function layoutDayEntries(
  lessons: WebUntisLesson[],
  timedEvents: CalendarEvent[]
): PositionedGridEntry[] {
  const entries: TimedGridEntry[] = [];

  lessons.forEach((lesson, idx) => {
    const startMin = hhmmToMinutes(lesson.startTime);
    const endMin = Math.max(hhmmToMinutes(lesson.endTime), startMin + 30);
    entries.push({
      kind: 'lesson',
      key: `l_${idx}_${lesson.id}_${lesson.startTime}_${lesson.endTime}_${lesson.status}_${lesson.subjectShort}`,
      startMin,
      endMin,
      lesson,
    });
  });

  for (const ev of timedEvents) {
    if (ev.allDay || ev.startTime === null || ev.endTime === null) continue;
    const startMin = hhmmToMinutes(ev.startTime);
    const endMin = Math.max(hhmmToMinutes(ev.endTime), startMin + 30);
    entries.push({
      kind: 'event',
      key: `e_${ev.id}`,
      startMin,
      endMin,
      event: ev,
    });
  }

  entries.sort(
    (a, b) =>
      a.startMin - b.startMin ||
      (a.kind === b.kind ? 0 : a.kind === 'lesson' ? -1 : 1) ||
      b.endMin - a.endMin
  );

  const result: PositionedGridEntry[] = [];
  let cluster: TimedGridEntry[] = [];
  let clusterEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const colEnds: number[] = [];
    const assigned: Array<{ entry: TimedGridEntry; col: number }> = [];

    for (const entry of cluster) {
      let col = colEnds.findIndex((end) => end <= entry.startMin);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(entry.endMin);
      } else {
        colEnds[col] = entry.endMin;
      }
      assigned.push({ entry, col });
    }

    const totalCols = Math.max(1, colEnds.length);
    for (const { entry, col } of assigned) {
      result.push({ entry, col, colCount: totalCols });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const entry of entries) {
    if (cluster.length > 0 && entry.startMin >= clusterEnd) {
      flushCluster();
    }
    cluster.push(entry);
    clusterEnd = Math.max(clusterEnd, entry.endMin);
  }
  flushCluster();
  return result;
}

function eventToDisplayItem(ev: CalendarEvent): CalendarDisplayItem {
  return {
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
  };
}

function holidayToDisplayItem(h: WebUntisHoliday): CalendarDisplayItem {
  const startIso = untisDateToIso(h.startDate);
  const endIso = untisDateToIso(h.endDate);
  return {
    kind: 'holiday',
    id: `holiday_${h.id}_${h.startDate}`,
    date: startIso,
    endDate: endIso,
    title: h.name.toLowerCase().includes('ferien') ? h.name : `Ferien: ${h.name}`,
    description:
      startIso === endIso
        ? `${h.longName || h.name} (${formatIsoDateGerman(startIso)}) – Ferien laut WebUntis`
        : `${h.longName || h.name} (${formatIsoDateGerman(startIso)} – ${formatIsoDateGerman(endIso)}) – Ferien laut WebUntis`,
    allDay: true,
    startTime: null,
    endTime: null,
    timeLabel: null,
    category: 'holiday',
    holiday: h,
  };
}

export function TimetableView({
  activeScope,
  snapshot,
  snapshotLoading,
  hasDeviceCredentials,
  syncing,
  savingSubject,
  syncError,
  unmatchedSubjects,
  calendarEvents,
  savingCalendarEvent,
  calendarError,
  onClearCalendarError,
  onSaveCalendarEvent,
  onDeleteCalendarEvent,
  onOpenConnect,
  onSyncNow,
  onAdoptCustomSubject,
  onDismissSubject,
}: TimetableViewProps) {
  const todayBerlin = useMemo(() => getBerlinNowParts(), []);
  const [anchorIsoDate, setAnchorIsoDate] = useState<string>(todayBerlin.isoDate);
  const [selectedDayNum, setSelectedDayNum] = useState<number | null>(null);
  const [adoptYear, setAdoptYear] = useState<SchoolYear>(activeScope === '1' ? 1 : 2);

  useEffect(() => {
    setAdoptYear(activeScope === '1' ? 1 : 2);
  }, [activeScope]);

  // Calendar tabs & sheets state
  const [bottomCardTab, setBottomCardTab] = useState<CalendarListTab>('events');
  const [detailItem, setDetailItem] = useState<CalendarDisplayItem | null>(null);
  const [listSheetOpen, setListSheetOpen] = useState(false);
  const [formSheetOpen, setFormSheetOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);

  const lessons = useMemo(() => snapshot?.lessons ?? [], [snapshot]);
  const holidays = useMemo(() => snapshot?.holidays ?? [], [snapshot]);

  const baseMonToFri = useMemo(() => getSchoolWeekDates(anchorIsoDate), [anchorIsoDate]);
  const visibleWeekDates = useMemo(
    () => getVisibleWeekDates(baseMonToFri, lessons, calendarEvents),
    [baseMonToFri, lessons, calendarEvents]
  );

  const lessonsByDate = useMemo(() => {
    const map = new Map<number, WebUntisLesson[]>();
    const seen = new Set<string>();
    for (const l of lessons) {
      const dedupKey = `${l.date}|${l.startTime}|${l.endTime}|${l.subjectShort}|${l.status}`;
      if (seen.has(dedupKey)) continue;
      seen.add(dedupKey);
      const list = map.get(l.date) ?? [];
      list.push(l);
      map.set(l.date, list);
    }
    for (const [k, list] of map.entries()) {
      map.set(k, mergeConsecutiveLessons(list));
    }
    return map;
  }, [lessons]);

  const eventsByDateNum = useMemo(() => {
    const map = new Map<number, { allDay: CalendarEvent[]; timed: CalendarEvent[] }>();
    for (const ev of calendarEvents) {
      const dNum = isoDateToUntis(ev.date);
      const bucket = map.get(dNum) ?? { allDay: [], timed: [] };
      if (ev.allDay || ev.startTime === null || ev.endTime === null) {
        bucket.allDay.push(ev);
      } else {
        bucket.timed.push(ev);
      }
      map.set(dNum, bucket);
    }
    return map;
  }, [calendarEvents]);

  const eventItems = useMemo(
    () => buildCalendarEventItems(calendarEvents),
    [calendarEvents]
  );

  const holidayItems = useMemo(
    () => buildHolidayItems(holidays),
    [holidays]
  );

  const nextThreeEvents = useMemo(
    () => getUpcomingCalendarItems(eventItems, todayBerlin.isoDate, 3),
    [eventItems, todayBerlin.isoDate]
  );

  const nextThreeHolidays = useMemo(
    () => getUpcomingCalendarItems(holidayItems, todayBerlin.isoDate, 3),
    [holidayItems, todayBerlin.isoDate]
  );

  const activeViewDates = useMemo(
    () => (selectedDayNum !== null ? [selectedDayNum] : visibleWeekDates),
    [selectedDayNum, visibleWeekDates]
  );

  const pxPerMinute = selectedDayNum !== null ? PX_PER_MINUTE_DAY : PX_PER_MINUTE_WEEK;

  // Time-axis bounds: 08:00..17:30 by default; evening 17:30-20:30 trimmed unless an actual item exists
  const gridMeta = useMemo(() => {
    let minMin = DEFAULT_MIN_MIN;
    let maxMin = DEFAULT_MAX_MIN;

    for (const d of activeViewDates) {
      for (const l of lessonsByDate.get(d) ?? []) {
        const s = hhmmToMinutes(l.startTime);
        const e = hhmmToMinutes(l.endTime);
        if (s > 0) minMin = Math.min(minMin, s);
        if (e > 0) maxMin = Math.max(maxMin, e);
      }
      for (const ev of eventsByDateNum.get(d)?.timed ?? []) {
        if (ev.startTime !== null && ev.endTime !== null) {
          minMin = Math.min(minMin, hhmmToMinutes(ev.startTime));
          maxMin = Math.max(maxMin, hhmmToMinutes(ev.endTime));
        }
      }
    }

    const rawTicks = new Set<number>();
    if (snapshot?.timegrid && snapshot.timegrid.length > 0) {
      for (const u of snapshot.timegrid) {
        const s = hhmmToMinutes(u.startTime);
        const e = hhmmToMinutes(u.endTime);
        if (s >= minMin && s <= maxMin) rawTicks.add(s);
        if (e >= minMin && e <= maxMin) rawTicks.add(e);
      }
    }
    if (rawTicks.size < 4) {
      for (let m = minMin; m <= maxMin; m += 45) {
        rawTicks.add(m);
      }
    }
    rawTicks.add(minMin);
    rawTicks.add(maxMin);

    const sortedTicks = Array.from(rawTicks)
      .filter((m) => m >= minMin && m <= maxMin)
      .sort((a, b) => a - b);

    const labels: Array<{ min: number; label: string; showLabel: boolean }> = [];
    let lastLabeledPx = -100;
    for (const min of sortedTicks) {
      const topPx = (min - minMin) * pxPerMinute;
      const showLabel = topPx - lastLabeledPx >= 16;
      if (showLabel) lastLabeledPx = topPx;
      const hh = Math.floor(min / 60);
      const mm = min % 60;
      labels.push({
        min,
        label: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
        showLabel,
      });
    }

    const totalHeightPx = Math.max(360, (maxMin - minMin) * pxPerMinute + 14);
    return { minMin, maxMin, ticks: labels, totalHeightPx };
  }, [snapshot, activeViewDates, lessonsByDate, eventsByDateNum, pxPerMinute]);

  const isDayMode = selectedDayNum !== null;

  const toggleViewMode = () => {
    if (isDayMode) {
      setSelectedDayNum(null);
    } else {
      const preferred = visibleWeekDates.includes(todayBerlin.date)
        ? todayBerlin.date
        : visibleWeekDates[0];
      setSelectedDayNum(preferred);
    }
  };

  const handleNavigate = (delta: -1 | 1) => {
    if (isDayMode && selectedDayNum !== null) {
      const nextIso = shiftIsoDate(untisDateToIso(selectedDayNum), delta);
      setAnchorIsoDate(nextIso);
      setSelectedDayNum(isoDateToUntis(nextIso));
    } else {
      setAnchorIsoDate((prev) => shiftIsoDate(prev, delta * 7));
    }
  };

  const handleJumpToday = () => {
    setAnchorIsoDate(todayBerlin.isoDate);
    if (isDayMode) {
      setSelectedDayNum(todayBerlin.date);
    }
  };

  const handleJumpToDate = (isoDate: string) => {
    setAnchorIsoDate(isoDate);
    setSelectedDayNum(isoDateToUntis(isoDate));
  };

  const openAddForm = () => {
    onClearCalendarError();
    setEditingEvent(null);
    setFormSheetOpen(true);
  };

  const openEditForm = (ev: CalendarEvent) => {
    onClearCalendarError();
    setDetailItem(null);
    setEditingEvent(ev);
    setFormSheetOpen(true);
  };

  const defaultFormDate =
    selectedDayNum !== null ? untisDateToIso(selectedDayNum) : todayBerlin.isoDate;

  if (snapshotLoading) {
    return (
      <div className="space-y-3">
        <div className="h-12 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        <div className="h-96 rounded-3xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
      </div>
    );
  }

  const hasAnyAllDayRowInWeek = visibleWeekDates.some((d) => {
    const evs = eventsByDateNum.get(d)?.allDay ?? [];
    const hols = getHolidaysForDate(d, holidays);
    return evs.length > 0 || hols.length > 0;
  });

  const activeDayIso = selectedDayNum !== null ? untisDateToIso(selectedDayNum) : null;
  const activeDayUtcDow = selectedDayNum !== null ? getUtcDayOfWeek(selectedDayNum) : 1;
  const activeDayAllDay =
    selectedDayNum !== null ? (eventsByDateNum.get(selectedDayNum)?.allDay ?? []) : [];
  const activeDayHolidays =
    selectedDayNum !== null ? getHolidaysForDate(selectedDayNum, holidays) : [];
  const activeDayPositioned =
    selectedDayNum !== null
      ? layoutDayEntries(
          lessonsByDate.get(selectedDayNum) ?? [],
          eventsByDateNum.get(selectedDayNum)?.timed ?? []
        )
      : [];

  return (
    <div className="space-y-3.5">
      {/* Compact WebUntis connect banner if not yet connected */}
      {!snapshot && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">WebUntis verbinden</h2>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Für Live-Stundenplan, Ferien &amp; Fächer-Abgleich. Deine Termine siehst du schon jetzt.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenConnect}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-3.5 py-2 text-xs font-semibold hover:bg-indigo-700 cursor-pointer shrink-0"
          >
            <Link2 className="w-3.5 h-3.5" />
            Verbinden
          </button>
        </div>
      )}

      {/* Unmatched WebUntis subjects banner (1-click adopt into your subjects list) */}
      {unmatchedSubjects.length > 0 && (
        <section className="rounded-3xl bg-indigo-50/90 dark:bg-indigo-500/15 border border-indigo-200 dark:border-indigo-500/30 p-4 space-y-3">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <div>
                <h3 className="text-xs font-bold text-indigo-950 dark:text-indigo-100">
                  Neue Fächer aus deinem WebUntis-Stundenplan ({unmatchedSubjects.length})
                </h3>
                <p className="text-[11px] text-indigo-800/90 dark:text-indigo-200/80">
                  Übernimm erkannte Fächer mit einem Klick in dein gewähltes Schuljahr.
                </p>
              </div>
            </div>

            <div
              className="inline-flex rounded-xl bg-white/80 dark:bg-slate-900/80 border border-indigo-200/80 dark:border-indigo-500/30 p-0.5 text-[11px] font-semibold shrink-0"
              role="radiogroup"
              aria-label="Ziel-Schuljahr für übernommene Fächer"
            >
              {([1, 2] as const).map((yr) => (
                <button
                  key={yr}
                  type="button"
                  role="radio"
                  aria-checked={adoptYear === yr}
                  onClick={() => setAdoptYear(yr)}
                  className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                    adoptYear === yr
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-indigo-900 dark:text-indigo-200 hover:bg-indigo-100/70 dark:hover:bg-indigo-500/20'
                  }`}
                >
                  {yr}. SJ
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {unmatchedSubjects.map((item) => {
              const estimatedHours = item.discovered.estimatedWeeklyHours;
              return (
                <div
                  key={item.discovered.shortName}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-indigo-500/30 px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {item.discovered.longName}
                      </span>
                      <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-400">
                        {item.discovered.shortName}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {adoptYear}. Schuljahr · ca. {estimatedHours} WStd.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={savingSubject}
                      onClick={() => {
                        void onAdoptCustomSubject({
                          schoolYear: adoptYear,
                          name: item.discovered.longName,
                          shortName: item.discovered.shortName.slice(0, 12),
                          category: 'pflicht',
                          weeklyHours: estimatedHours,
                          closesInYear1: adoptYear === 1,
                          isPromotionSubject: true,
                          isExamEligible: true,
                          isExamSubject: false,
                          weightSA: 2,
                          weightEx: 1,
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 text-white px-2.5 py-1.5 text-[11px] font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Übernehmen
                    </button>
                    <button
                      type="button"
                      onClick={() => onDismissSubject(item.discovered.shortName)}
                      aria-label="Vorschlag ausblenden"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {syncError && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-300 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          <span>{syncError}</span>
        </div>
      )}

      {/* Navigation header */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 px-3 py-2.5 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleNavigate(-1)}
              aria-label={isDayMode ? 'Vorheriger Tag' : 'Vorherige Woche'}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleJumpToday}
              className="rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Heute
            </button>
            <button
              type="button"
              onClick={() => handleNavigate(1)}
              aria-label={isDayMode ? 'Nächster Tag' : 'Nächste Woche'}
              className="p-2 rounded-xl text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="text-xs font-bold text-slate-800 dark:text-slate-200 tabular-nums text-center truncate">
            {isDayMode && activeDayIso
              ? `${WEEKDAY_SHORT_BY_UTC_DAY[activeDayUtcDow]}, ${formatIsoDateGerman(activeDayIso)}`
              : formatWeekRangeLabel(visibleWeekDates)}
          </div>

          {snapshot ? (
            <button
              type="button"
              disabled={syncing}
              onClick={() => {
                if (hasDeviceCredentials) {
                  void onSyncNow();
                } else {
                  onOpenConnect();
                }
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 disabled:opacity-50 cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{syncing ? 'Lädt…' : 'Sync'}</span>
            </button>
          ) : (
            <div className="w-8" />
          )}
        </div>

        {/* Centered Toggle Switch right above the days: Ansicht: [Woche / Tag] */}
        <div className="flex items-center justify-center gap-2.5 pt-0.5">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Ansicht:</span>
          <button
            type="button"
            role="switch"
            aria-checked={isDayMode}
            aria-label="Ansicht zwischen Woche und Tag umschalten"
            onClick={toggleViewMode}
            className="relative inline-flex items-center w-[112px] h-7 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/90 dark:border-slate-800 p-0.5 cursor-pointer select-none transition"
          >
            <span
              className={`inline-flex items-center justify-center w-[54px] h-6 rounded-full text-[11px] font-bold shadow-xs transition-transform duration-200 ${
                isDayMode
                  ? 'translate-x-[52px] bg-indigo-600 text-white'
                  : 'translate-x-0 bg-indigo-600 text-white'
              }`}
            >
              {isDayMode ? 'Tag' : 'Woche'}
            </span>
          </button>
        </div>
      </div>

      {/* Main Timetable Grid (Week OR Single-Day, both with left time axis!) */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
        {isDayMode && selectedDayNum !== null ? (
          <>
            {/* Single-Day Header (tapping active day returns to Week View!) */}
            <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/80">
              <div className="w-12 sm:w-14 shrink-0 border-r border-slate-200/80 dark:border-slate-800 flex items-center justify-center text-[10px] font-semibold text-slate-400">
                Zeit
              </div>
              <button
                type="button"
                onClick={() => setSelectedDayNum(null)}
                title="Tippen für Wochenübersicht"
                className="flex-1 py-2.5 px-3 text-left transition hover:bg-indigo-50/60 dark:hover:bg-indigo-500/20 cursor-pointer flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-extrabold text-indigo-700 dark:text-indigo-300">
                    {WEEKDAY_LONG_BY_UTC_DAY[activeDayUtcDow]}
                  </span>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatDayMonth(selectedDayNum)}
                  </span>
                  {selectedDayNum === todayBerlin.date && (
                    <span className="rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 text-[10px] font-bold">
                      Heute
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                  ← Woche
                </span>
              </button>
            </div>

            {/* Single-Day All-Day Banner Row (Ferien & All-Day Termine) */}
            {(activeDayHolidays.length > 0 || activeDayAllDay.length > 0) && (
              <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/60">
                <div className="w-12 sm:w-14 shrink-0 border-r border-slate-200/80 dark:border-slate-800 flex items-center justify-center text-[9px] font-semibold text-slate-400 py-2">
                  Tag
                </div>
                <div className="flex-1 p-2 flex flex-wrap gap-1.5">
                  {activeDayHolidays.map((h) => {
                    const item = holidayToDisplayItem(h);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setDetailItem(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/40 px-2.5 py-1 text-xs font-bold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 cursor-pointer"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        {item.title}
                      </button>
                    );
                  })}
                  {activeDayAllDay.map((ev) => {
                    const meta = CATEGORY_META[ev.category];
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setDetailItem(eventToDisplayItem(ev))}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold transition hover:brightness-95 cursor-pointer ${meta.chipBg} ${meta.chipBorder} ${meta.chipText}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                        <span>{ev.title}</span>
                        {ev.timeLabel && (
                          <span className="text-[10px] font-semibold opacity-80">
                            · {ev.timeLabel}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Single-Day Time Grid (Left time axis + wide cards with full subject descriptions!) */}
            <div className="flex relative" style={{ height: `${gridMeta.totalHeightPx}px` }}>
              {/* Left time axis */}
              <div className="w-12 sm:w-14 shrink-0 border-r border-slate-200/80 dark:border-slate-800 relative bg-slate-50/40 dark:bg-slate-900/60 select-none">
                {gridMeta.ticks.map((t) =>
                  t.showLabel ? (
                    <span
                      key={t.min}
                      style={{ top: `${(t.min - gridMeta.minMin) * pxPerMinute}px` }}
                      className="absolute right-1.5 -translate-y-1/2 text-[10px] font-medium text-slate-400 tabular-nums"
                    >
                      {t.label}
                    </span>
                  ) : null
                )}
              </div>

              {/* Single day column */}
              <div
                className={`flex-1 relative ${
                  activeDayHolidays.length > 0
                    ? 'bg-emerald-50/25 dark:bg-emerald-500/10'
                    : selectedDayNum === todayBerlin.date
                    ? 'bg-indigo-50/15 dark:bg-indigo-500/10'
                    : ''
                }`}
              >
                {/* Horizontal grid lines */}
                {gridMeta.ticks.map((t) => (
                  <div
                    key={t.min}
                    style={{ top: `${(t.min - gridMeta.minMin) * pxPerMinute}px` }}
                    className="absolute inset-x-0 border-t border-slate-100 dark:border-slate-800 pointer-events-none"
                  />
                ))}

                {/* Empty / Holiday center message when no timed entries */}
                {activeDayPositioned.length === 0 && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center pointer-events-none">
                    {activeDayHolidays.length > 0 ? (
                      <div className="rounded-2xl bg-emerald-50/90 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-4 py-3">
                        <div className="text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
                          {activeDayHolidays[0].longName || activeDayHolidays[0].name}
                        </div>
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                          Ferien laut WebUntis · Kein Unterricht
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 font-medium">
                        Kein Unterricht oder zeitgebundener Termin an diesem Tag.
                      </p>
                    )}
                  </div>
                )}

                {/* Positioned Lessons & Timed Events (50/50 split when overlapping!) */}
                {activeDayPositioned.map(({ entry, col, colCount }) => {
                  const topPx = (entry.startMin - gridMeta.minMin) * pxPerMinute + 1;
                  const heightPx = Math.max(
                    38,
                    (entry.endMin - entry.startMin) * pxPerMinute - 2
                  );
                  const widthPct = 100 / colCount;
                  const leftPct = col * widthPct;

                  if (entry.kind === 'event') {
                    const ev = entry.event;
                    const meta = CATEGORY_META[ev.category];
                    return (
                      <button
                        key={entry.key}
                        type="button"
                        onClick={() => setDetailItem(eventToDisplayItem(ev))}
                        style={{
                          top: `${topPx}px`,
                          height: `${heightPx}px`,
                          left: `calc(${leftPct}% + 3px)`,
                          width: `calc(${widthPct}% - 6px)`,
                        }}
                        className={`absolute rounded-xl border-2 px-3 py-1.5 text-left overflow-hidden shadow-xs transition hover:brightness-95 cursor-pointer flex flex-col justify-start ${meta.chipBg} ${meta.chipBorder} ${meta.chipText}`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-extrabold truncate">{ev.title}</span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold shrink-0 ${meta.badgeBg} ${meta.badgeText}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <div className="text-[11px] font-semibold opacity-80 tabular-nums mt-0.5 flex items-center gap-1">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {formatCalendarEventTime(ev)}
                          </span>
                        </div>
                        {heightPx >= 72 && ev.description && (
                          <p className="text-[11px] opacity-85 mt-1 line-clamp-2 leading-snug">
                            {ev.description}
                          </p>
                        )}
                      </button>
                    );
                  }

                  const lesson = entry.lesson;
                  const info = resolveWebUntisSubjectInfo(
                    lesson.subjectShort,
                    lesson.subjectLong
                  );
                  const isCancelled = lesson.status === 'cancelled';
                  const isIrregular = lesson.status === 'irregular';
                  const hasInfo = Boolean(lesson.info);

                  return (
                    <div
                      key={entry.key}
                      style={{
                        top: `${topPx}px`,
                        height: `${heightPx}px`,
                        left: `calc(${leftPct}% + 3px)`,
                        width: `calc(${widthPct}% - 6px)`,
                      }}
                      className={`absolute rounded-xl border px-3 py-1.5 overflow-hidden flex flex-col justify-start ${
                        isCancelled
                          ? 'bg-rose-50/45 dark:bg-rose-950/25 border-rose-300/90 dark:border-rose-500/45 text-slate-500 dark:text-slate-400'
                          : isIrregular || hasInfo
                          ? 'bg-[#FFF3CC] dark:bg-amber-500/20 border-[#E6C567] dark:border-amber-400/50 text-slate-900 dark:text-amber-100'
                          : 'bg-[#F8F9FB] dark:bg-slate-800/90 border-slate-200/95 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {isCancelled && (
                        <svg
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 w-full h-full text-rose-500/35 dark:text-rose-400/35"
                        >
                          <line
                            x1="0"
                            y1="0"
                            x2="100"
                            y2="100"
                            stroke="currentColor"
                            strokeWidth="2"
                            vectorEffect="non-scaling-stroke"
                          />
                        </svg>
                      )}
                      <div className="relative z-10 flex items-start justify-between gap-1.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-xs sm:text-sm font-bold leading-tight truncate ${
                                isCancelled ? 'line-through text-slate-500 dark:text-slate-400' : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {info.fullName}
                            </span>
                            {info.shortName && (
                              <span className="rounded bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 px-1.5 py-0.2 text-[10px] font-bold text-slate-600 dark:text-slate-400 shrink-0">
                                {info.shortName}
                              </span>
                            )}
                            {info.officialWeeklyHours !== null && colCount === 1 && (
                              <span className="rounded bg-indigo-50 dark:bg-indigo-500/15 px-1.5 py-0.2 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 shrink-0">
                                {info.officialWeeklyHours} WStd.
                              </span>
                            )}
                          </div>
                        </div>
                        {isCancelled && (
                          <span className="rounded-md bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400 px-1.5 py-0.5 text-[10px] font-bold shrink-0">
                            Entfällt
                          </span>
                        )}
                        {!isCancelled && isIrregular && (
                          <span className="rounded-md bg-amber-200/80 dark:bg-amber-500/30 text-amber-900 dark:text-amber-200 px-1.5 py-0.5 text-[10px] font-bold shrink-0">
                            Änderung
                          </span>
                        )}
                      </div>

                      {heightPx >= 48 && (
                        <div className="relative z-10 mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                          <span className="font-semibold tabular-nums">
                            {formatUntisTime(lesson.startTime)} – {formatUntisTime(lesson.endTime)}
                          </span>
                          {lesson.room && (
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin className="w-3 h-3 text-slate-400" />
                              {lesson.room}
                            </span>
                          )}
                          {lesson.teacher && (
                            <span className="inline-flex items-center gap-0.5">
                              <UserIcon className="w-3 h-3 text-slate-400" />
                              {lesson.teacher}
                            </span>
                          )}
                        </div>
                      )}

                      {heightPx >= 80 && lesson.info && (
                        <div className="relative z-10 mt-1 text-[10px] text-amber-900 dark:text-amber-200 flex items-start gap-1 line-clamp-2">
                          <Info className="w-3 h-3 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
                          <span>{lesson.info}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Week View: Clickable Day Column Headers (Mo-Fr, or Mo-Sa dynamically!) */}
            <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-800/80">
              <div className="w-11 sm:w-14 shrink-0 border-r border-slate-200/80 dark:border-slate-800 flex items-center justify-center text-[10px] font-semibold text-slate-400">
                Zeit
              </div>
              <div
                className={`flex-1 grid divide-x divide-slate-200/80 dark:divide-slate-800 ${
                  visibleWeekDates.length === 6 ? 'grid-cols-6' : 'grid-cols-5'
                }`}
              >
                {visibleWeekDates.map((dateNum) => {
                  const isToday = dateNum === todayBerlin.date;
                  const utcDow = getUtcDayOfWeek(dateNum);
                  const isSaturday = utcDow === 6;
                  return (
                    <button
                      key={dateNum}
                      type="button"
                      onClick={() => setSelectedDayNum(dateNum)}
                      title="Tippen für große Tagesansicht"
                      className={`py-2 px-0.5 text-center transition cursor-pointer hover:bg-indigo-50/70 dark:hover:bg-indigo-500/20 ${
                        isToday
                          ? 'bg-indigo-50/90 dark:bg-indigo-500/15'
                          : isSaturday
                          ? 'bg-amber-50/60 dark:bg-amber-500/15'
                          : ''
                      }`}
                    >
                      <div
                        className={`text-[11px] sm:text-xs font-bold leading-tight ${
                          isToday
                            ? 'text-indigo-700 dark:text-indigo-300'
                            : isSaturday
                            ? 'text-amber-800 dark:text-amber-300'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {WEEKDAY_SHORT_BY_UTC_DAY[utcDow]}
                      </div>
                      <div
                        className={`text-[10px] tabular-nums mt-0.5 ${
                          isToday ? 'font-bold text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {formatDayMonth(dateNum)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Week View: All-Day Strip (Ferien & All-Day Termine) */}
            {hasAnyAllDayRowInWeek && (
              <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/60">
                <div className="w-11 sm:w-14 shrink-0 border-r border-slate-200/80 dark:border-slate-800 flex items-center justify-center text-[9px] font-semibold text-slate-400 py-1.5">
                  Tag
                </div>
                <div
                  className={`flex-1 grid divide-x divide-slate-200/70 dark:divide-slate-800 ${
                    visibleWeekDates.length === 6 ? 'grid-cols-6' : 'grid-cols-5'
                  }`}
                >
                  {visibleWeekDates.map((dateNum) => {
                    const dayAllDay = eventsByDateNum.get(dateNum)?.allDay ?? [];
                    const dayHols = getHolidaysForDate(dateNum, holidays);
                    return (
                      <div key={dateNum} className="p-0.5 sm:p-1 space-y-1 min-w-0">
                        {dayHols.map((h) => {
                          const item = holidayToDisplayItem(h);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setDetailItem(item)}
                              title={item.title}
                              className="w-full rounded-md bg-emerald-100/90 dark:bg-emerald-500/25 border border-emerald-300 dark:border-emerald-500/40 px-1 py-0.5 text-[9px] sm:text-[10px] font-bold text-emerald-900 dark:text-emerald-200 truncate text-left hover:bg-emerald-200/80 dark:hover:bg-emerald-500/30 cursor-pointer block"
                            >
                              Ferien
                            </button>
                          );
                        })}
                        {dayAllDay.map((ev) => {
                          const meta = CATEGORY_META[ev.category];
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={() => setDetailItem(eventToDisplayItem(ev))}
                              title={`${ev.title}${ev.timeLabel ? ` (${ev.timeLabel})` : ''}`}
                              className={`w-full rounded-md border px-1 py-0.5 text-[9px] sm:text-[10px] font-bold truncate text-left hover:brightness-95 cursor-pointer block ${meta.chipBg} ${meta.chipBorder} ${meta.chipText}`}
                            >
                              {ev.title}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Week View: Time Grid (Clean subject codes ONLY — no room, no teacher! + 50/50 split with timed events!) */}
            <div className="flex relative" style={{ height: `${gridMeta.totalHeightPx}px` }}>
              {/* Left time axis */}
              <div className="w-11 sm:w-14 shrink-0 border-r border-slate-200/80 dark:border-slate-800 relative bg-slate-50/40 dark:bg-slate-900/60 select-none">
                {gridMeta.ticks.map((t) =>
                  t.showLabel ? (
                    <span
                      key={t.min}
                      style={{ top: `${(t.min - gridMeta.minMin) * pxPerMinute}px` }}
                      className="absolute right-1 sm:right-1.5 -translate-y-1/2 text-[9px] sm:text-[10px] font-medium text-slate-400 tabular-nums"
                    >
                      {t.label}
                    </span>
                  ) : null
                )}
              </div>

              {/* 5 or 6 Day columns */}
              <div
                className={`flex-1 grid divide-x divide-slate-200/70 dark:divide-slate-800 relative ${
                  visibleWeekDates.length === 6 ? 'grid-cols-6' : 'grid-cols-5'
                }`}
              >
                {/* Horizontal gridlines */}
                {gridMeta.ticks.map((t) => (
                  <div
                    key={t.min}
                    style={{ top: `${(t.min - gridMeta.minMin) * pxPerMinute}px` }}
                    className="absolute inset-x-0 border-t border-slate-100 dark:border-slate-800 pointer-events-none"
                  />
                ))}

                {visibleWeekDates.map((dateNum) => {
                  const isToday = dateNum === todayBerlin.date;
                  const dayLessons = lessonsByDate.get(dateNum) ?? [];
                  const dayTimedEvents = eventsByDateNum.get(dateNum)?.timed ?? [];
                  const dayHols = getHolidaysForDate(dateNum, holidays);
                  const positioned = layoutDayEntries(dayLessons, dayTimedEvents);

                  return (
                    <div
                      key={dateNum}
                      className={`relative h-full ${
                        dayHols.length > 0
                          ? 'bg-emerald-50/30 dark:bg-emerald-500/10'
                          : isToday
                          ? 'bg-indigo-50/20 dark:bg-indigo-500/10'
                          : ''
                      }`}
                    >
                      {/* Holiday watermark if column is a holiday without lessons */}
                      {dayHols.length > 0 && positioned.length === 0 && (
                        <button
                          type="button"
                          onClick={() => setDetailItem(holidayToDisplayItem(dayHols[0]))}
                          className="absolute inset-x-1 top-6 bottom-6 rounded-xl border border-dashed border-emerald-300/90 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-500/15 flex items-center justify-center p-1 cursor-pointer hover:bg-emerald-100/70 dark:hover:bg-emerald-500/25 transition"
                        >
                          <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 text-center leading-tight break-words">
                            {dayHols[0].name}
                          </span>
                        </button>
                      )}

                      {positioned.map(({ entry, col, colCount }) => {
                        const topPx = (entry.startMin - gridMeta.minMin) * pxPerMinute + 1;
                        const heightPx = Math.max(
                          24,
                          (entry.endMin - entry.startMin) * pxPerMinute - 2
                        );
                        const widthPct = 100 / colCount;
                        const leftPct = col * widthPct;

                        if (entry.kind === 'event') {
                          const ev = entry.event;
                          const meta = CATEGORY_META[ev.category];
                          return (
                            <button
                              key={entry.key}
                              type="button"
                              onClick={() => setDetailItem(eventToDisplayItem(ev))}
                              title={`${ev.title} (${formatCalendarEventTime(ev)})`}
                              style={{
                                top: `${topPx}px`,
                                height: `${heightPx}px`,
                                left: `calc(${leftPct}% + 1.5px)`,
                                width: `calc(${widthPct}% - 3px)`,
                              }}
                              className={`absolute rounded-lg border px-1 py-0.5 text-center overflow-hidden transition hover:brightness-95 cursor-pointer flex flex-col items-center justify-center ${meta.chipBg} ${meta.chipBorder} ${meta.chipText}`}
                            >
                              <span className="text-[10px] sm:text-[11px] font-extrabold leading-tight break-words line-clamp-2 w-full">
                                {ev.title}
                              </span>
                            </button>
                          );
                        }

                        const lesson = entry.lesson;
                        const isCancelled = lesson.status === 'cancelled';
                        const isIrregular = lesson.status === 'irregular';
                        const hasInfo = Boolean(lesson.info);
                        const shortLabel =
                          lesson.subjectShort || lesson.subjectLong.slice(0, 8) || '—';

                        return (
                          <button
                            key={entry.key}
                            type="button"
                            onClick={() => setSelectedDayNum(dateNum)}
                            title={`${shortLabel} (${formatUntisTime(lesson.startTime)}–${formatUntisTime(lesson.endTime)})${isCancelled ? ' · Entfällt' : ''}`}
                            aria-label={isCancelled ? `${shortLabel} entfällt` : undefined}
                            style={{
                              top: `${topPx}px`,
                              height: `${heightPx}px`,
                              left: `calc(${leftPct}% + 1.5px)`,
                              width: `calc(${widthPct}% - 3px)`,
                            }}
                            className={`absolute rounded-lg border px-1 py-0.5 text-center overflow-hidden transition cursor-pointer flex items-center justify-center ${
                              isCancelled
                                ? 'border-rose-300/90 dark:border-rose-500/45 bg-rose-50/45 dark:bg-rose-950/25 text-slate-500 dark:text-slate-400'
                                : isIrregular || hasInfo
                                ? 'bg-[#FFF3CC] dark:bg-amber-500/20 border-[#E6C567] dark:border-amber-400/50 text-slate-900 dark:text-amber-100 hover:bg-[#FFECAD] dark:hover:bg-amber-500/30'
                                : 'bg-[#F8F9FB] dark:bg-slate-800/90 border-slate-200/95 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:bg-indigo-50/70 dark:hover:bg-indigo-500/20 hover:border-indigo-200 dark:hover:border-indigo-400/50'
                            }`}
                          >
                            {isCancelled && (
                              <svg
                                viewBox="0 0 100 100"
                                preserveAspectRatio="none"
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 z-0 w-full h-full text-rose-500/85 dark:text-rose-400/85"
                              >
                                <line
                                  x1="0"
                                  y1="0"
                                  x2="100"
                                  y2="100"
                                  stroke="currentColor"
                                  strokeWidth="2.5"
                                  vectorEffect="non-scaling-stroke"
                                />
                              </svg>
                            )}
                            {!isCancelled && (isIrregular || hasInfo) && (
                              <span
                                aria-label="Hinweis oder Änderung"
                                className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-500"
                              />
                            )}
                            <span
                              className={`relative z-10 text-[11px] sm:text-xs font-extrabold leading-tight truncate max-w-full ${
                                isCancelled
                                  ? 'px-1 py-0.2 rounded bg-white/85 dark:bg-slate-900/85 text-slate-600 dark:text-slate-300 line-through'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {shortLabel}
                            </span>
                            {!isCancelled && hasInfo && heightPx >= 40 && (
                              <span className="absolute bottom-0.5 right-1 text-[9px] font-serif italic font-bold text-amber-700/80 dark:text-amber-300/90">
                                i
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </section>

      {calendarError && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-300 flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>{calendarError}</span>
          </span>
          <button
            type="button"
            onClick={onClearCalendarError}
            aria-label="Hinweis schließen"
            className="p-1 text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Termine / Ferien Card below Timetable — strictly separated tabs! */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="px-3.5 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5">
            <button
              type="button"
              onClick={() => setBottomCardTab('events')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                bottomCardTab === 'events'
                  ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <span>Termine</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                  bottomCardTab === 'events'
                    ? 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                    : 'bg-slate-200/80 dark:bg-slate-700/80 text-slate-600 dark:text-slate-400'
                }`}
              >
                {eventItems.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setBottomCardTab('holidays')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                bottomCardTab === 'holidays'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <span>Ferien</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                  bottomCardTab === 'holidays'
                    ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400'
                    : 'bg-slate-200/80 dark:bg-slate-700/80 text-slate-600 dark:text-slate-400'
                }`}
              >
                {holidayItems.length}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setListSheetOpen(true)}
              className="inline-flex items-center gap-0.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-indigo-700 dark:hover:text-indigo-300 transition cursor-pointer"
            >
              Alle
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={openAddForm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-3 py-1.5 text-xs font-semibold shadow-xs hover:bg-indigo-700 active:scale-95 transition cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Termin hinzufügen
            </button>
          </div>
        </div>

        {/* Clickable 3-item preview container (Termine OR Ferien depending on active tab) */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setListSheetOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setListSheetOpen(true);
            }
          }}
          className="divide-y divide-slate-100 dark:divide-slate-800 cursor-pointer hover:bg-slate-50/40 dark:hover:bg-slate-800/40 transition"
        >
          {(bottomCardTab === 'events' ? nextThreeEvents : nextThreeHolidays).length === 0 ? (
            <div className="px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
              {bottomCardTab === 'events'
                ? 'Keine anstehenden Termine eingetragen. Tippe hier für alle Termine oder füge einen neuen Termin hinzu.'
                : 'Keine anstehenden Ferien geladen. Tippe oben auf „Sync“, um Ferien aus WebUntis abzurufen.'}
            </div>
          ) : (
            (bottomCardTab === 'events' ? nextThreeEvents : nextThreeHolidays).map((item) => {
              const meta = CATEGORY_META[item.category];
              const weekday = formatIsoDateWeekdayGerman(item.date);
              const dateText =
                item.endDate !== item.date
                  ? `${formatIsoDateGerman(item.date)} – ${formatIsoDateGerman(item.endDate)}`
                  : `${weekday}, ${formatIsoDateGerman(item.date)}`;
              const timeText =
                item.kind === 'holiday'
                  ? 'Schulferien'
                  : formatCalendarEventTime({
                      allDay: item.allDay,
                      startTime: item.startTime,
                      endTime: item.endTime,
                      timeLabel: item.timeLabel,
                    });

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDetailItem(item);
                  }}
                  className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/15 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.dot}`} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {item.title}
                        </span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${meta.badgeBg} ${meta.badgeText}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">{dateText}</span>
                        <span>·</span>
                        <span>{timeText}</span>
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Modals / Sheets */}
      <CalendarEventsListSheet
        open={listSheetOpen}
        initialTab={bottomCardTab}
        eventItems={eventItems}
        holidayItems={holidayItems}
        todayIso={todayBerlin.isoDate}
        onClose={() => setListSheetOpen(false)}
        onSelectItem={(item) => setDetailItem(item)}
        onOpenAdd={() => {
          setListSheetOpen(false);
          openAddForm();
        }}
      />

      <CalendarEventDetailSheet
        item={detailItem}
        saving={savingCalendarEvent}
        onClose={() => setDetailItem(null)}
        onJumpToDate={(iso) => {
          setListSheetOpen(false);
          handleJumpToDate(iso);
        }}
        onEdit={openEditForm}
        onDelete={onDeleteCalendarEvent}
      />

      <CalendarEventFormSheet
        open={formSheetOpen}
        editingEvent={editingEvent}
        defaultDate={defaultFormDate}
        saving={savingCalendarEvent}
        error={calendarError}
        onClose={() => {
          setFormSheetOpen(false);
          setEditingEvent(null);
        }}
        onSave={onSaveCalendarEvent}
      />
    </div>
  );
}
