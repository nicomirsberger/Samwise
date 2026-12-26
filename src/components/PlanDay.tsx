import { schoolShort } from '../domain/subjectShort';
import { formatUntisTime, resolveWebUntisSubjectInfo, untisDateToIso } from '../domain/attendance';
import {
  buildCalendarEventItems,
  buildHolidayItems,
  formatCalendarEventTime,
} from '../domain/calendarSeed';
import type { CalendarDisplayItem, CalendarEvent } from '../domain/calendarTypes';
import { clock, marginDate, schoolYearOf, weekdayText } from '../domain/dateText';
import {
  examMark,
  isRunningAt,
  layoutDayEntries,
  lessonChange,
  type UsualPlan,
} from '../domain/planGrid';
import type { BerlinNow } from '../domain/planSentence';
import type { WebUntisHoliday, WebUntisLesson } from '../domain/webuntisTypes';
import { MarginList, MarginRow, MarginSection, MarginText, RowTitle, cx } from '../ui';
import { CATEGORY_LABEL } from './CalendarEventSheets';
import type { DayEvents } from './PlanWeek';

interface PlanDayProps {
  date: number;
  now: BerlinNow;
  /** Consecutive lessons of a subject are merged. */
  lessons: WebUntisLesson[];
  /** Before merging: only they know the breaks. */
  singleLessons: WebUntisLesson[];
  /** false: nothing was delivered for this week, so an empty day says nothing. */
  weekKnown: boolean;
  events: DayEvents | undefined;
  holidays: WebUntisHoliday[];
  usual: UsualPlan;
  onSelectItem: (item: CalendarDisplayItem) => void;
}

/** One day with everything WebUntis says about its lessons, and the events of the user. */
export function PlanDay({
  date,
  now,
  lessons,
  singleLessons,
  weekKnown,
  events,
  holidays,
  usual,
  onSelectItem,
}: PlanDayProps) {
  const iso = untisDateToIso(date);
  const entries = layoutDayEntries(lessons, events?.timed ?? []);
  const isToday = date === now.date;
  const hasRows = entries.length + holidays.length + (events?.allDay.length ?? 0) > 0;

  return (
    <MarginSection
      title={`${isToday ? 'Heute, ' : ''}${weekdayText(iso, schoolYearOf(now.isoDate))}`}
      className="pb-2"
    >
      {hasRows && (
        <MarginList>
          {buildHolidayItems(holidays).map((item) => (
            <MarginRow
              key={item.id}
              onSelect={() => onSelectItem(item)}
              note={
                <span className="font-bold text-tinte">
                  {item.endDate === iso ? 'frei' : `bis ${marginDate(item.endDate)}`}
                </span>
              }
            >
              <RowTitle tappable>{item.title}</RowTitle>
              <span className="block text-klein">
                {entries.length === 0
                  ? 'Ferien laut WebUntis, kein Unterricht'
                  : 'Ferien laut WebUntis'}
              </span>
            </MarginRow>
          ))}
          {(events?.allDay ?? []).map((event) => (
            <EventRow key={event.id} event={event} onSelectItem={onSelectItem} />
          ))}
          {entries.map(({ entry }) =>
            entry.kind === 'event' ? (
              <EventRow key={entry.key} event={entry.event} onSelectItem={onSelectItem} />
            ) : (
              <LessonRow
                key={entry.key}
                lesson={entry.lesson}
                usual={usual}
                running={isToday && isRunningAt(entry.lesson, singleLessons, now.time)}
              />
            )
          )}
        </MarginList>
      )}
      {entries.length === 0 && holidays.length === 0 && (
        <MarginText>
          {weekKnown
            ? 'Kein Unterricht oder zeitgebundener Termin an diesem Tag.'
            : 'Ob an diesem Tag Unterricht ist, ist nicht bekannt.'}
        </MarginText>
      )}
    </MarginSection>
  );
}

const CANCELLED = 'text-rotstift line-through decoration-2';
const TIMED = 'grid grid-cols-[58px_minmax(0,1fr)] items-center';

function LessonRow({
  lesson,
  usual,
  running,
}: {
  lesson: WebUntisLesson;
  usual: UsualPlan;
  running: boolean;
}) {
  const info = resolveWebUntisSubjectInfo(lesson.subjectShort, lesson.subjectLong);
  const change = lessonChange(lesson, usual);
  const cancelled = change?.kind === 'cancelled';
  const repeats = lesson.info.trim().toLowerCase() === change?.note.replace('\u00ad', '').toLowerCase();
  const until = `bis ${clock(lesson.endTime)}`;
  const place = `${lesson.room ? ` in ${lesson.room}` : ''}${lesson.teacher ? ` bei ${lesson.teacher}` : ''}`;
  return (
    <MarginRow
      note={
        change && (
          <span lang="de" className="text-klein font-semibold hyphens-auto text-rotstift">
            {change.note}
          </span>
        )
      }
    >
      <span className={TIMED}>
        <time
          dateTime={formatUntisTime(lesson.startTime)}
          className={cx('font-semibold', cancelled && CANCELLED)}
        >
          {clock(lesson.startTime)}
        </time>
        <span className="block min-w-0">
          <span className={cancelled ? CANCELLED : undefined}>
            <RowTitle>{info.fullName}</RowTitle>
          </span>
          <span className="block text-klein">
            {info.shortName !== info.fullName && `${info.shortName}, `}
            {running ? (
              <strong className="font-bold">läuft {until}</strong>
            ) : (
              <span className={cancelled ? CANCELLED : undefined}>{until}</span>
            )}
            {place}
          </span>
          {lesson.info && !repeats && <span className="block text-klein">{lesson.info}</span>}
        </span>
      </span>
    </MarginRow>
  );
}

function EventRow({
  event,
  onSelectItem,
}: {
  event: CalendarEvent;
  onSelectItem: (item: CalendarDisplayItem) => void;
}) {
  const [item] = buildCalendarEventItems([event]);
  const timed = !event.allDay && event.startTime !== null && event.endTime !== null;
  const text = (
    <span className="block min-w-0">
      <RowTitle tappable>{schoolShort(event.title)}</RowTitle>
      <span className="block text-klein">
        {CATEGORY_LABEL[event.category]}, {formatCalendarEventTime(event).replace(/^G/, 'g')}
      </span>
      {event.description && (
        <span className="line-clamp-2 text-klein">{event.description}</span>
      )}
    </span>
  );
  return (
    <MarginRow
      onSelect={() => onSelectItem(item)}
      note={
        event.category === 'exam' && (
          <span className="font-bold text-tinte">{examMark(event.title)}</span>
        )
      }
    >
      {timed && event.startTime !== null ? (
        <span className={TIMED}>
          <span className="font-semibold">{clock(event.startTime)}</span>
          {text}
        </span>
      ) : (
        text
      )}
    </MarginRow>
  );
}
