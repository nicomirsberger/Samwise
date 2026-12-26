import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getSchoolWeekDates,
  isoDateToUntis,
  mergeConsecutiveLessons,
  shiftIsoDate,
  untisDateToIso,
  type UnmatchedWebUntisSubject,
} from '../domain/attendance';
import {
  buildCalendarEventItems,
  buildHolidayItems,
  getHolidaysForDate,
  getUpcomingCalendarItems,
  getVisibleWeekDates,
} from '../domain/calendarSeed';
import type {
  CalendarDisplayItem,
  CalendarEvent,
  CalendarEventInput,
} from '../domain/calendarTypes';
import { followToday } from '../domain/dates';
import { dayRangeText, listDate, schoolYearOf } from '../domain/dateText';
import { buildUsualPlan } from '../domain/planGrid';
import { planSentence, type BerlinNow } from '../domain/planSentence';
import type { ViewScope } from '../domain/types';
import type { WebUntisLesson, WebUntisSnapshot } from '../domain/webuntisTypes';
import type { CustomSubjectInput } from '../services/gradeRepository';
import {
  Button,
  Highlight,
  MarginList,
  MarginSection,
  MarginText,
  PageHead,
  Segments,
  softHyphens,
} from '../ui';
import {
  CalendarEventDetailSheet,
  CalendarEventFormSheet,
  CalendarEventsListSheet,
  CalendarItemRow,
  CalendarTabs,
  type CalendarListTab,
} from './CalendarEventSheets';
import { NewSubjects } from './NewSubjects';
import { PlanDay } from './PlanDay';
import { PlanWeek, type DayEvents } from './PlanWeek';

interface TimetableViewProps {
  /** Shared with the navigation, so that both always speak about the same minute. */
  now: BerlinNow;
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

export function TimetableView({
  now: todayBerlin,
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
  const [anchorIsoDate, setAnchorIsoDate] = useState<string>(todayBerlin.isoDate);
  const [selectedDayNum, setSelectedDayNum] = useState<number | null>(null);
  const shownTodayRef = useRef(todayBerlin.isoDate);
  useEffect(() => {
    const previousIso = shownTodayRef.current;
    if (previousIso === todayBerlin.isoDate) return;
    shownTodayRef.current = todayBerlin.isoDate;
    const next = followToday(
      { anchorIsoDate, selectedDayNum },
      previousIso,
      todayBerlin.isoDate
    );
    setAnchorIsoDate(next.anchorIsoDate);
    setSelectedDayNum(next.selectedDayNum);
  }, [todayBerlin.isoDate, anchorIsoDate, selectedDayNum]);

  // Calendar tabs & sheets state
  const [bottomCardTab, setBottomCardTab] = useState<CalendarListTab>('events');
  const [detailItem, setDetailItem] = useState<CalendarDisplayItem | null>(null);
  const [listSheetOpen, setListSheetOpen] = useState(false);
  const [formSheetOpen, setFormSheetOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [formDate, setFormDate] = useState(todayBerlin.isoDate);

  const lessons = useMemo(() => snapshot?.lessons ?? [], [snapshot]);
  const holidays = useMemo(() => snapshot?.holidays ?? [], [snapshot]);

  const baseMonToFri = useMemo(() => getSchoolWeekDates(anchorIsoDate), [anchorIsoDate]);
  const visibleWeekDates = useMemo(
    () => getVisibleWeekDates(baseMonToFri, lessons, calendarEvents),
    [baseMonToFri, lessons, calendarEvents]
  );

  const usual = useMemo(() => buildUsualPlan(lessons), [lessons]);
  const sentence = useMemo(
    () => planSentence(snapshot, todayBerlin),
    [snapshot, todayBerlin.date, todayBerlin.time]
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
    const map = new Map<number, DayEvents>();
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
    // Fixed when the form opens: a day change must not reset what is being typed.
    setFormDate(selectedDayNum !== null ? untisDateToIso(selectedDayNum) : todayBerlin.isoDate);
    setEditingEvent(null);
    setFormSheetOpen(true);
  };

  const openEditForm = (ev: CalendarEvent) => {
    onClearCalendarError();
    setDetailItem(null);
    setEditingEvent(ev);
    setFormSheetOpen(true);
  };

  if (snapshotLoading) return <LoadingPlan />;

  // Without a chosen day the lessons of today stand below the week.
  const shownDate =
    selectedDayNum ?? (visibleWeekDates.includes(todayBerlin.date) ? todayBerlin.date : null);
  const isThisWeek = getSchoolWeekDates(todayBerlin.isoDate)[0] === baseMonToFri[0];
  const showsToday = isDayMode ? selectedDayNum === todayBerlin.date : isThisWeek;
  const activeDayIso = selectedDayNum !== null ? untisDateToIso(selectedDayNum) : null;
  const canSync = snapshot !== null && hasDeviceCredentials;
  const schoolYear = schoolYearOf(todayBerlin.isoDate);
  const periodLabel = activeDayIso
    ? listDate(activeDayIso, schoolYear)
    : isThisWeek
      ? 'Diese Woche'
      : dayRangeText(
          untisDateToIso(visibleWeekDates[0]),
          untisDateToIso(visibleWeekDates[visibleWeekDates.length - 1]),
          schoolYear
        );
  const upcoming = bottomCardTab === 'events' ? nextThreeEvents : nextThreeHolidays;

  const plan = (
    <div className="pb-4">
      <PageHead
        title={
          <span lang="de" className="hyphens-auto">
            {sentence.title.map((part, i) => (
              <span key={i}>
                {i > 0 && ' '}
                <span className="inline-block max-w-full">{softHyphens(part)}</span>
              </span>
            ))}
          </span>
        }
      >
        {sentence.details.length > 0 && <p>{sentence.details.join(' ')}</p>}
        {!snapshot && (
          <Button variant="primary" onClick={onOpenConnect} className="mt-2">
            WebUntis verbinden
          </Button>
        )}
      </PageHead>

      {syncError && (
        <p role="alert" className="px-seite pb-4">
          <Highlight>{syncError}</Highlight>
        </p>
      )}

      <NewSubjects
        subjects={unmatchedSubjects}
        activeScope={activeScope}
        saving={savingSubject}
        onAdopt={onAdoptCustomSubject}
        onDismiss={onDismissSubject}
      />

      <div className="flex flex-wrap items-center gap-x-4 px-seite">
        <Segments
          label="Ansicht"
          options={[
            { id: 'week', label: 'Woche' },
            { id: 'day', label: 'Tag' },
          ]}
          value={isDayMode ? 'day' : 'week'}
          onChange={(view) => {
            if ((view === 'day') !== isDayMode) toggleViewMode();
          }}
        />
        {snapshot && (
          <Button
            variant="text"
            className="ml-auto"
            disabled={syncing}
            onClick={hasDeviceCredentials ? () => void onSyncNow() : onOpenConnect}
          >
            {syncing
              ? 'Wird aktualisiert …'
              : hasDeviceCredentials
                ? 'Aktualisieren'
                : 'WebUntis verbinden'}
          </Button>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 px-seite pb-1">
        <Button
          variant="text"
          onClick={() => handleNavigate(-1)}
          aria-label={isDayMode ? 'Voriger Tag' : 'Vorige Woche'}
        >
          {isDayMode ? 'Voriger' : 'Vorige'}
        </Button>
        <p className="min-w-0 text-center font-semibold" aria-live="polite">
          {periodLabel}
        </p>
        <span className="flex shrink-0 gap-x-4">
          {!showsToday && (
            <Button variant="text" onClick={handleJumpToday}>
              Heute
            </Button>
          )}
          <Button
            variant="text"
            onClick={() => handleNavigate(1)}
            aria-label={isDayMode ? 'Nächster Tag' : 'Nächste Woche'}
          >
            {isDayMode ? 'Nächster' : 'Nächste'}
          </Button>
        </span>
      </div>

      <div hidden={isDayMode}>
        <PlanWeek
          dates={visibleWeekDates}
          todayDate={todayBerlin.date}
          shownDate={shownDate}
          lessonsByDate={lessonsByDate}
          eventsByDate={eventsByDateNum}
          holidays={holidays}
          timegrid={snapshot?.timegrid ?? []}
          usual={usual}
          hasTimetable={lessons.length > 0}
          onSelectDay={setSelectedDayNum}
          onSelectItem={setDetailItem}
        />
      </div>
    </div>
  );

  const below = (
    <div>
      {shownDate !== null && (
        <PlanDay
          date={shownDate}
          now={todayBerlin}
          lessons={lessonsByDate.get(shownDate) ?? []}
          singleLessons={lessons}
          weekKnown={getSchoolWeekDates(untisDateToIso(shownDate)).some((date) =>
            lessonsByDate.has(date)
          )}
          events={eventsByDateNum.get(shownDate)}
          holidays={getHolidaysForDate(shownDate, holidays)}
          usual={usual}
          onSelectItem={setDetailItem}
        />
      )}

      <MarginSection title="Was ansteht" className="pb-6">
        {calendarError && (
          <MarginText>
            <div role="alert">
              <Highlight>{calendarError}</Highlight>
            </div>
            <Button variant="text" onClick={onClearCalendarError} aria-label="Hinweis schließen">
              Schließen
            </Button>
          </MarginText>
        )}
        <div className="pr-[calc(var(--rand)+12px)] pl-seite">
          <CalendarTabs
            value={bottomCardTab}
            eventCount={eventItems.length}
            holidayCount={holidayItems.length}
            onChange={setBottomCardTab}
          />
        </div>
        {upcoming.length === 0 ? (
          <MarginText>
            {bottomCardTab === 'events'
              ? 'Keine anstehenden Termine eingetragen.'
              : `Keine anstehenden Ferien geladen. Sie kommen aus WebUntis, wenn du ${
                  canSync ? 'oben auf „Aktualisieren“ tippst' : 'es verbindest'
                }.`}
          </MarginText>
        ) : (
          <MarginList>
            {upcoming.map((item) => (
              <CalendarItemRow
                key={item.id}
                item={item}
                todayIso={todayBerlin.isoDate}
                onSelect={() => setDetailItem(item)}
              />
            ))}
          </MarginList>
        )}
        <div className="flex flex-wrap gap-2.5 pt-3 pr-[calc(var(--rand)+12px)] pl-seite">
          <Button variant={snapshot ? 'primary' : 'secondary'} onClick={openAddForm}>
            Termin hinzufügen
          </Button>
          <Button onClick={() => setListSheetOpen(true)}>
            {bottomCardTab === 'events' ? 'Alle Termine' : 'Alle Ferien'}
          </Button>
        </div>
      </MarginSection>
    </div>
  );

  return (
    <>
      {plan}
      {below}

      <CalendarEventsListSheet
        open={listSheetOpen}
        initialTab={bottomCardTab}
        eventItems={eventItems}
        holidayItems={holidayItems}
        todayIso={todayBerlin.isoDate}
        canSync={canSync}
        onClose={() => setListSheetOpen(false)}
        onSelectItem={(item) => setDetailItem(item)}
        onOpenAdd={() => {
          setListSheetOpen(false);
          openAddForm();
        }}
      />

      <CalendarEventDetailSheet
        item={detailItem}
        todayIso={todayBerlin.isoDate}
        saving={savingCalendarEvent}
        error={calendarError}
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
        defaultDate={formDate}
        saving={savingCalendarEvent}
        error={calendarError}
        onClose={() => {
          setFormSheetOpen(false);
          setEditingEvent(null);
        }}
        onSave={onSaveCalendarEvent}
      />
    </>
  );
}

/** Empty rows, so that the page keeps its shape while the timetable loads. */
function LoadingPlan() {
  return (
    <div role="status" className="space-y-4 px-seite pt-[22px]">
      <span className="sr-only">Stundenplan lädt</span>
      <div className="h-9 w-3/5 bg-kaestchen" />
      <div className="h-4 w-2/5 bg-kaestchen" />
      <div className="mt-8 grid h-[360px] grid-cols-5 border-y border-kaestchen">
        {[1, 2, 3, 4, 5].map((n) => (
          <div key={n} className="border-l border-kaestchen" />
        ))}
      </div>
    </div>
  );
}
