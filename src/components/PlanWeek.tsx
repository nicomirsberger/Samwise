import { schoolShort } from '../domain/subjectShort';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { hhmmToMinutes, untisDateToIso } from '../domain/attendance';
import {
  buildCalendarEventItems,
  buildHolidayItems,
  formatCalendarEventTime,
  getHolidaysForDate,
} from '../domain/calendarSeed';
import type { CalendarDisplayItem, CalendarEvent } from '../domain/calendarTypes';
import {
  clock,
  marginDate,
  marginDateRange,
  schoolYearOf,
  shortWeekday,
  timeRangeText,
  weekdayText,
} from '../domain/dateText';
import {
  examMark,
  layoutDayEntries,
  lessonChange,
  type PositionedGridEntry,
  type UsualPlan,
} from '../domain/planGrid';
import type { WebUntisHoliday, WebUntisLesson, WebUntisTimeUnit } from '../domain/webuntisTypes';
import { cx, softHyphens } from '../ui';

/** Longer days make the grid longer; it is never shorter than a morning. */
const MIN_START = 8 * 60;
const MIN_END = 13 * 60;
/** Pixels a minute takes on a phone: single lessons need room for a name and a note. */
const SCALE_SINGLE = 1.15;
/** Double lessons get 72 px, so that today's lessons stay near the week. */
const SCALE_DOUBLE = 0.8;
/** Below this width a column has no room for "fällt aus" or for five large letters. */
const NARROW_PX = 62;
/** From this width on "10:15–11:45" fits, below it only the end. */
const RANGE_PX = 84;
/** Height of a time label, of a name with its end below, and with a note as well. */
const LABEL_PX = 16;
const TIME_PX = 40;
const NOTE_PX = 56;
const TARGET_PX = 44;

export interface DayEvents {
  allDay: CalendarEvent[];
  timed: CalendarEvent[];
}

export interface PlanWeekProps {
  dates: number[];
  todayDate: number;
  /** The day whose lessons are listed beside or below the week. */
  shownDate: number | null;
  lessonsByDate: Map<number, WebUntisLesson[]>;
  eventsByDate: Map<number, DayEvents>;
  holidays: WebUntisHoliday[];
  timegrid: WebUntisTimeUnit[];
  usual: UsualPlan;
  /** false: there is no timetable at all, so an empty week needs no explanation. */
  hasTimetable: boolean;
  onSelectDay: (date: number) => void;
  onSelectItem: (item: CalendarDisplayItem) => void;
}

/** The week as the printed form of the school, with its corrections in red. */
export function PlanWeek({
  dates,
  todayDate,
  shownDate,
  lessonsByDate,
  eventsByDate,
  holidays,
  timegrid,
  usual,
  hasTimetable,
  onSelectDay,
  onSelectItem,
}: PlanWeekProps) {
  const grid = useRef<HTMLDivElement>(null);
  const [columnWidth, setColumnWidth] = useState<number | null>(null);
  const labelWidth = dates.length > 5 ? 38 : 42;
  useLayoutEffect(() => {
    const element = grid.current;
    if (!element) return;
    const measure = () => {
      // 0: the week is hidden behind the day view.
      if (element.clientWidth > 0) {
        setColumnWidth(Math.floor((element.clientWidth - labelWidth) / dates.length));
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [dates.length, labelWidth]);

  const days = dates.map((date) => ({
    date,
    lessons: lessonsByDate.get(date) ?? [],
    entries: layoutDayEntries(lessonsByDate.get(date) ?? [], eventsByDate.get(date)?.timed ?? []),
    allDay: eventsByDate.get(date)?.allDay ?? [],
    holidays: getHolidaysForDate(date, holidays),
  }));
  const entries = days.flatMap((day) => day.entries.map(({ entry }) => entry));
  const start = Math.min(MIN_START, ...entries.map((entry) => entry.startMin));
  const end = Math.max(MIN_END, ...entries.map((entry) => entry.endMin));

  const starts = new Set(
    [
      ...timegrid.map((unit) => hhmmToMinutes(unit.startTime)),
      ...days.flatMap((day) => day.lessons.map((lesson) => hhmmToMinutes(lesson.startTime))),
    ].filter((min) => min >= start && min < end)
  );
  if (starts.size === 0) for (let min = start; min < end; min += 60) starts.add(min);
  const shortest = Math.min(...entries.map((entry) => entry.endMin - entry.startMin));
  // Lessons and exams at the same time share a field; each half should still be easy to hit.
  const shared = Math.max(
    0,
    ...days
      .flatMap((day) => day.entries)
      .filter((p) => p.sameTimes && p.colCount > 1)
      .map((p) => (TARGET_PX * p.colCount) / (p.entry.endMin - p.entry.startMin))
  );
  const scale =
    shortest < 75 ? SCALE_SINGLE : Math.min(SCALE_SINGLE, Math.max(SCALE_DOUBLE, shared));
  let lastLabel = -Infinity;
  const ticks = [...starts]
    .sort((a, b) => a - b)
    .map((min) => {
      const labelled = (min - lastLabel) * scale >= LABEL_PX;
      if (labelled) lastLabel = min;
      return { min, labelled };
    });

  // Neighbouring days of the same holiday share one field, as long as nothing else is on them.
  const holidayFields: { column: number; span: number; holiday: WebUntisHoliday }[] = [];
  days.forEach((day, column) => {
    const holiday = day.holidays[0];
    if (!holiday || day.entries.length > 0) return;
    const last = holidayFields[holidayFields.length - 1];
    if (last && last.holiday === holiday && last.column + last.span === column) last.span += 1;
    else holidayFields.push({ column, span: 1, holiday });
  });

  /** Holidays without a field of their own: there are lessons, or a second holiday. */
  const holidaysAbove = (day: (typeof days)[number]) =>
    day.entries.length > 0 ? day.holidays : day.holidays.slice(1);
  const hasAllDayRow = days.some(
    (day) => day.allDay.length > 0 || holidaysAbove(day).length > 0
  );
  const rows = { allDay: 2, body: hasAllDayRow ? 3 : 2 };
  const top = (min: number) => `calc(var(--minute) * ${min - start})`;
  const narrow = columnWidth !== null ? columnWidth < NARROW_PX : dates.length > 5;

  return (
    <div className="px-seite">
      <div
        ref={grid}
        className="grid border-b-[1.5px] border-druck"
        style={{
          '--minute': `${scale}px`,
          gridTemplateColumns: `${labelWidth}px repeat(${dates.length}, minmax(0, 1fr))`,
          gridTemplateRows: hasAllDayRow ? '54px auto auto' : '54px auto',
        } as CSSProperties}
      >
        {days.map(({ date }, i) => {
          const iso = untisDateToIso(date);
          const isToday = date === todayDate;
          const shown = date === shownDate;
          return (
            <button
              key={date}
              type="button"
              onClick={() => onSelectDay(date)}
              title="Tag zeigen"
              aria-label={`${weekdayText(iso, schoolYearOf(iso))}${isToday ? ', heute' : ''}`}
              aria-pressed={shown}
              style={{ gridColumn: i + 2, gridRow: 1 }}
              className={cx(
                'border-b-[1.5px] border-druck text-center transition-colors duration-[120ms] active:bg-taste pointer-fine:hover:bg-taste',
                shown && 'text-tinte shadow-[inset_0_-4px_0_var(--color-tinte)]'
              )}
            >
              <span
                className={cx(
                  'block font-bold leading-[20px]',
                  isToday && 'underline decoration-[3px] underline-offset-[3px]'
                )}
              >
                {shortWeekday(iso)}
              </span>
              <span className="block text-klein leading-[18px]">{marginDate(iso)}</span>
            </button>
          );
        })}

        {hasAllDayRow &&
          days.map((day, i) => (
            <div
              key={day.date}
              style={{ gridColumn: i + 2, gridRow: rows.allDay }}
              className="min-w-0 border-l border-linie"
            >
              {buildHolidayItems(holidaysAbove(day)).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectItem(item)}
                  aria-label={item.title}
                  title={item.title}
                  className={ALL_DAY}
                >
                  Ferien
                </button>
              ))}
              {buildCalendarEventItems(day.allDay).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectItem(item)}
                  aria-label={`${item.title}${item.timeLabel ? ` (${item.timeLabel})` : ''}`}
                  title={`${item.title}${item.timeLabel ? ` (${item.timeLabel})` : ''}`}
                  className={cx(
                    ALL_DAY,
                    'text-tinte',
                    item.category === 'exam' && 'whitespace-nowrap'
                  )}
                >
                  {item.category === 'exam' ? (
                    <span className="text-klein font-bold">{examMark(item.title)}</span>
                  ) : (
                    <span lang="de" className="line-clamp-2 hyphens-auto wrap-anywhere">
                      {softHyphens(item.title)}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ))}

        <div
          aria-hidden="true"
          className="pointer-events-none relative col-span-full col-start-1"
          style={{ gridRow: rows.body, height: top(end) }}
        >
          {ticks.map(({ min, labelled }) => (
            <span
              key={min}
              style={{ top: top(min) }}
              className="absolute inset-x-0 border-t border-linie pt-[5px] text-mini"
            >
              {labelled && clock(Math.floor(min / 60) * 100 + (min % 60))}
            </span>
          ))}
        </div>

        {days.map((day, i) => (
          <div
            key={day.date}
            style={{ gridColumn: i + 2, gridRow: rows.body }}
            className="relative min-w-0 border-l border-linie"
          >
            {day.entries.map((positioned) => (
              <WeekEntry
                key={positioned.entry.key}
                positioned={positioned}
                top={top(positioned.entry.startMin)}
                usual={usual}
                narrow={narrow}
                rangeFits={columnWidth !== null && columnWidth >= RANGE_PX}
                scale={scale}
                onSelectDay={() => onSelectDay(day.date)}
                onSelectItem={onSelectItem}
              />
            ))}
          </div>
        ))}

        {holidayFields.map(({ column, span, holiday }) => {
          const [item] = buildHolidayItems([holiday]);
          return (
            <button
              key={column}
              type="button"
              onClick={() => onSelectItem(item)}
              style={{ gridColumn: `${column + 2} / span ${span}`, gridRow: rows.body }}
              className="relative grid min-w-0 grid-cols-1 place-items-center overflow-hidden border-l border-linie bg-blatt p-1 font-semibold transition-colors duration-[120ms] active:bg-taste pointer-fine:hover:bg-taste"
            >
              <span
                lang="de"
                className={cx(
                  'max-w-full hyphens-auto wrap-break-word',
                  span === 1 && 'rotate-180 [writing-mode:vertical-rl]',
                  span === 2 && 'text-klein'
                )}
              >
                {softHyphens(holiday.longName || holiday.name || 'Ferien')}
                {span > 1 && (
                  <span className="block text-klein font-normal">{marginDateRange(item.date, item.endDate)}</span>
                )}
              </span>
            </button>
          );
        })}

        {hasTimetable && entries.length === 0 && holidayFields.length === 0 && (
          <p
            style={{ gridColumn: '2 / -1', gridRow: rows.body }}
            className="relative m-auto max-w-[30ch] bg-blatt px-3 py-2 text-center"
          >
            In dieser Woche ist kein Unterricht eingetragen.
          </p>
        )}

      </div>
    </div>
  );
}

const ALL_DAY =
  'block min-h-11 w-full overflow-hidden border-b border-linie px-0.5 py-1 text-center text-mini font-semibold transition-colors duration-[120ms] last:border-b-0 active:bg-taste pointer-fine:hover:bg-taste focus-visible:-outline-offset-3';

function WeekEntry({
  positioned: { entry, col, colCount, sameTimes },
  top,
  usual,
  narrow,
  rangeFits,
  scale,
  onSelectDay,
  onSelectItem,
}: {
  positioned: PositionedGridEntry;
  top: string;
  usual: UsualPlan;
  narrow: boolean;
  rangeFits: boolean;
  scale: number;
  onSelectDay: () => void;
  onSelectItem: (item: CalendarDisplayItem) => void;
}) {
  const minutes = entry.endMin - entry.startMin;
  // Below each other the names stay readable; side by side they only fit upright.
  const stacked = colCount > 1 && sameTimes && (minutes * scale) / colCount >= 24;
  const upright = colCount > 1 && !stacked;
  const ownMinutes = stacked ? minutes / colCount : minutes;
  const height = ownMinutes * scale;
  const tight = height < NOTE_PX;
  const showsTime = !upright && height >= TIME_PX;

  const style: CSSProperties = stacked
    ? {
        top: `calc(${top} + var(--minute) * ${ownMinutes * col})`,
        height: `calc(var(--minute) * ${ownMinutes})`,
        left: 0,
        width: '100%',
      }
    : {
        top,
        height: `calc(var(--minute) * ${minutes})`,
        left: `${(col * 100) / colCount}%`,
        width: `${100 / colCount}%`,
      };
  // Filled and framed, so that the hour lines end at the block: what belongs together is one
  // field from its start to its end, and what is empty is free.
  const base = cx(
    'absolute flex flex-col items-center justify-center overflow-hidden rounded-[3px] border border-bleistift bg-taste text-center transition-colors duration-[120ms] active:bg-kaestchen pointer-fine:hover:bg-kaestchen focus-visible:z-10 focus-visible:-outline-offset-3',
    tight ? 'py-px' : 'py-1'
  );
  const upText = 'mx-auto max-h-full rotate-180 [writing-mode:vertical-rl]';

  if (entry.kind === 'event') {
    const { event } = entry;
    const [item] = buildCalendarEventItems([event]);
    const label = `${schoolShort(event.title)} (${formatCalendarEventTime(event)})`;
    return (
      <button
        type="button"
        onClick={() => onSelectItem(item)}
        title={label}
        aria-label={label}
        style={style}
        className={cx(
          base,
          event.category === 'exam' && 'overflow-visible whitespace-nowrap'
        )}
      >
        {event.category === 'exam' ? (
          <span className="text-klein font-bold text-tinte">{examMark(event.title)}</span>
        ) : (
          <span
            lang="de"
            className={cx(
              'overflow-hidden text-mini font-semibold text-tinte',
              upright
                ? cx(upText, 'whitespace-nowrap')
                : cx('w-full px-0.5 hyphens-auto wrap-anywhere', tight ? 'line-clamp-1' : 'line-clamp-3')
            )}
          >
            {softHyphens(schoolShort(event.title))}
          </span>
        )}
      </button>
    );
  }

  const { lesson } = entry;
  const change = lessonChange(lesson, usual);
  const cancelled = change?.kind === 'cancelled';
  const short = schoolShort(lesson.subjectShort) || lesson.subjectLong.slice(0, 8) || '—';
  const label = [
    short,
    timeRangeText(lesson.startTime, lesson.endTime),
    change && change.note.replace('\u00ad', ''),
    !change && lesson.info && 'mit Hinweis',
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <button
      type="button"
      onClick={onSelectDay}
      title={label}
      aria-label={label}
      style={style}
      className={cx(base, cancelled && 'border-dashed bg-blatt')}
    >
      <span
        className={cx(
          'block max-w-full shrink-0 overflow-hidden',
          upright
            ? cx(upText, 'text-mini whitespace-nowrap')
            : short.length > 5 || (narrow && short.length > 4)
              ? 'px-0.5 text-mini wrap-anywhere line-clamp-2'
              : 'text-[16px]/[22px] whitespace-nowrap',
          cancelled
            ? 'text-rotstift line-through decoration-2'
            : 'font-semibold',
          // No room for the note: the red pen only marks the name.
          change && !cancelled && (tight || upright) && 'underline decoration-rotstift decoration-2 underline-offset-2'
        )}
      >
        {upright ? short.slice(0, 4) : short}
      </span>
      {showsTime && (
        <span className={cx('block text-mini whitespace-nowrap', cancelled && 'text-rotstift line-through')}>
          {rangeFits
            ? timeRangeText(lesson.startTime, lesson.endTime)
            : `bis ${clock(lesson.endTime)}`}
        </span>
      )}
      {change && !tight && !upright && (
        <span className="block text-mini font-semibold whitespace-nowrap text-rotstift">
          {cancelled && narrow ? 'aus' : change.short}
        </span>
      )}
      {!change && lesson.info && height >= NOTE_PX && !upright && (
        <span className="block text-mini">Info</span>
      )}
    </button>
  );
}
