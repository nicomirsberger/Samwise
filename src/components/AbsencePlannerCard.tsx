import { useMemo, useRef } from 'react';
import {
  computeAbsenceForecast,
  suggestLastSchoolDay,
  type AbsenceForecast,
  type AbsencePlan,
  type PlannedCost,
} from '../domain/absencePlanner';
import type { CalendarEvent } from '../domain/calendarTypes';
import {
  dayRangeText,
  dayText,
  listDateRange,
  marginDate,
  weekdayText,
  type KnownYear,
} from '../domain/dateText';
import type { WebUntisSnapshot } from '../domain/webuntisTypes';
import { useBerlinToday } from '../hooks/useBerlinToday';
import {
  Button,
  MarginList,
  MarginRow,
  MarginSection,
  MarginText,
  RowTitle,
} from '../ui';
import { AbsenceBudget } from './AbsenceBudget';
import { AbsencePlanForm } from './AbsencePlanForm';
import { examText, REASON_TEXT, type OnUpdatePlan } from './absencePlanInput';
import { AbsencePlanSettings, useSettingsDraft } from './AbsencePlanSettings';
import { countText, hoursText } from './attendanceParts';

interface AbsencePlannerCardProps {
  snapshot: WebUntisSnapshot | null;
  plan: AbsencePlan;
  ready: boolean;
  error: string | null;
  events: CalendarEvent[];
  /** The events could not be loaded: a missing exam then means nothing. */
  eventsFailed: boolean;
  /** The last sync failed or did not deliver everything. */
  incomplete: boolean;
  onUpdate: OnUpdatePlan;
}

/** Never more certain than the data: with a gap in it, every version says "vorläufig". */
function mainSentence(
  forecast: AbsenceForecast,
  buffer: number,
  target: number,
  provisional: boolean,
  known: KnownYear
): string {
  // Without a plan, what has been missed and registered is the cause.
  const nothingPlanned = forecast.plannedHours === 0;
  if (forecast.level === 'over') {
    const cause = nothingPlanned ? 'mit deinen Fehlzeiten' : 'mit dieser Planung';
    const rest = `${hoursText(-forecast.remainingHours)} unter der Grenze von ${target}\u00a0%.`;
    return provisional
      ? `Vorläufig landest du ${cause} ${rest}`
      : `M${cause.slice(1)} landest du ${rest}`;
  }
  if (forecast.level === 'buffer') {
    const rest = `den Krankheitspuffer an: ${countText(-forecast.freeHours)} von ${hoursText(buffer)}.`;
    if (provisional) {
      return `Vorläufig ${nothingPlanned ? 'greifen deine Fehlzeiten' : 'greift deine Planung'} ${rest}`;
    }
    return `${nothingPlanned ? 'Deine Fehlzeiten greifen' : 'Deine Planung greift'} ${rest}`;
  }
  const day = dayText(forecast.rangeEnd, known);
  const rest = `noch ${hoursText(forecast.freeHours)} frei planen.`;
  return provisional ? `Vorläufig kannst du bis ${day} ${rest}` : `Bis ${day} kannst du ${rest}`;
}

export function AbsencePlannerCard({
  snapshot,
  plan,
  ready,
  error,
  events,
  eventsFailed,
  incomplete,
  onUpdate,
}: AbsencePlannerCardProps) {
  const today = useBerlinToday();
  const settingsDraft = useSettingsDraft();
  // Without the stored plan the hours can still be calculated, only nothing can be saved.
  const planMissing = !ready && error !== null;

  const yearStart = snapshot?.schoolYearStart ?? '';
  const yearEnd = snapshot?.schoolYearEnd ?? '';
  const inSchoolYear = (iso: string) => iso >= yearStart && iso <= yearEnd;
  const storedOutside = plan.lastSchoolDay !== null && !inSchoolYear(plan.lastSchoolDay);
  const lastSchoolDay = storedOutside ? null : plan.lastSchoolDay;
  const hasLessons = Boolean(snapshot && snapshot.lessons.length > 0);
  const countedPlan = useMemo(() => ({ ...plan, lastSchoolDay }), [plan, lastSchoolDay]);

  const forecast = useMemo(() => {
    if (!snapshot || !hasLessons || (!ready && !planMissing)) return null;
    return computeAbsenceForecast(snapshot, countedPlan, events);
    // The day and time are not arguments, but a new one makes past lessons of the same data.
  }, [snapshot, hasLessons, ready, planMissing, countedPlan, events, today.date, today.time]);

  const errorText = error && (
    <p role="alert">
      {error}
      {planMissing && ' Rechnen geht trotzdem, freie Tage lassen sich gerade nicht speichern.'}
    </p>
  );

  if (!snapshot || !forecast) {
    return (
      <div className="space-y-1.5 px-seite pb-[18px]">
        {!snapshot || !hasLessons ? (
          <p>Samwise kann rechnen, sobald WebUntis Stunden liefert.</p>
        ) : (
          <p role="status">Planung wird geladen …</p>
        )}
        {errorText}
      </div>
    );
  }

  const ended = forecast.rangeEnd < today.isoDate;
  const absencesMissing = snapshot.absencesStatus === 'unavailable';
  const provisional =
    incomplete ||
    planMissing ||
    absencesMissing ||
    lastSchoolDay === null ||
    forecast.gaps.length > 0 ||
    forecast.unconfirmedHours > 0;
  // Same limits for the target as in the forecast.
  const target = Math.min(100, Math.max(50, snapshot.attendanceTargetPercent));
  const known: KnownYear = { start: yearStart, end: yearEnd };
  const sentence = ended
    ? `Der Zeitraum bis ${dayText(forecast.rangeEnd)} ist vorbei.`
    : mainSentence(forecast, plan.sickBufferHours, target, provisional, known);

  const settings = (
    <AbsencePlanSettings
      plan={plan}
      yearStart={yearStart}
      yearEnd={yearEnd}
      storedOutside={storedOutside}
      suggestion={
        lastSchoolDay === null
          ? suggestLastSchoolDay(events.filter((e) => inSchoolYear(e.date)))
          : null
      }
      eventsFailed={eventsFailed}
      draft={settingsDraft}
      onUpdate={onUpdate}
    />
  );

  return (
    <>
        <div className="flex min-h-full flex-col">
          <div className="space-y-1.5 px-seite pb-[18px] text-pretty">
            <h3 className="text-titel">{sentence}</h3>
            {errorText}
            {lastSchoolDay === null && !ended && (
              <p>
                <strong className="font-semibold">
                  Ohne letzten Schultag gerechnet: Der Spielraum kann zu groß sein.
                </strong>
              </p>
            )}
            {absencesMissing && (
              <p>
                <strong className="font-semibold">Fehlzeiten aus WebUntis fehlen, das Ergebnis ist zu günstig.</strong>
              </p>
            )}
            {forecast.unconfirmedHours > 0 && (
              <p>
                {forecast.unconfirmedHours === 1
                  ? '1 geplante Stunde ist vorbei, steht'
                  : `${countText(forecast.unconfirmedHours)} geplante Stunden sind vorbei, stehen`}{' '}
                aber noch nicht in WebUntis. Hast du gefehlt, bleiben dir entsprechend weniger.
              </p>
            )}
            {forecast.gaps.map((gap) => (
              <p key={gap.startDate}>
                <strong className="font-semibold">
                  Vorläufig: {gap.startDate === gap.endDate ? 'Am' : 'Vom'}{' '}
                  {dayRangeText(gap.startDate, gap.endDate, known)} fehlen Stunden aus WebUntis.
                </strong>
              </p>
            ))}
          </div>
          <AbsenceBudget
            forecast={forecast}
            buffer={plan.sickBufferHours}
            target={target}
            ended={ended}
            absencesMissing={absencesMissing}
            known={known}
          />
        </div>
        <div className="flex min-h-full flex-col">
          <PlanList
            plan={plan}
            costs={forecast.costs}
            ended={ended}
            eventsFailed={eventsFailed}
            known={known}
            onUpdate={onUpdate}
          />
          {!ended && (
            <AbsencePlanForm
              snapshot={snapshot}
              plan={countedPlan}
              events={events}
              target={target}
              provisional={provisional}
              known={known}
              onUpdate={onUpdate}
            />
          )}
          <div className={ended ? 'border-t border-druck' : undefined}>{settings}</div>
        </div>
    </>
  );
}

function PlanList({
  plan,
  costs,
  ended,
  eventsFailed,
  known,
  onUpdate,
}: {
  plan: AbsencePlan;
  costs: PlannedCost[];
  ended: boolean;
  eventsFailed: boolean;
  known: KnownYear;
  onUpdate: OnUpdatePlan;
}) {
  const costById = new Map(costs.map((c) => [c.id, c]));
  const heading = useRef<HTMLSpanElement>(null);
  const sorted = [...plan.planned].sort((a, b) => a.startDate.localeCompare(b.startDate));

  return (
    <MarginSection
      title={
        <span ref={heading} tabIndex={-1}>
          Deine freien Tage
        </span>
      }
      intro={sorted.length > 0 && 'Schulaufgaben erscheinen nur, wenn du sie im Plan einträgst.'}
    >
      {eventsFailed && (
        <p role="status" className="pt-1 pr-[calc(var(--rand)+12px)] pb-2 pl-seite">
          <strong className="font-semibold">
            Deine Termine konnten nicht geladen werden. Prüfungen an geplanten Tagen fehlen hier.
          </strong>
        </p>
      )}
      {sorted.length === 0 ? (
        <MarginText>
          {ended ? 'Es war nichts geplant.' : 'Noch nichts geplant. Such dir unten einen Tag aus.'}
        </MarginText>
      ) : (
        <MarginList label="Deine freien Tage">
          {sorted.map((planned) => {
            const cost = costById.get(planned.id);
            if (!cost) return null;
            const date = dayRangeText(planned.startDate, planned.endDate, known);
            const single = planned.startDate === planned.endDate;
            const subjects = cost.subjects.map((s) => `${s.shortName}\u00a0${countText(s.hours)}`);
            const exams = cost.conflicts.filter((event) => event.category === 'exam');
            const others = cost.conflicts.filter((event) => event.category !== 'exam');
            return (
              <MarginRow
                key={planned.id}
                note={
                  exams.length > 0 && (
                    <span className="grid gap-2">
                      {[...new Set(exams.map((event) => event.date))].map((iso) => (
                        <span key={iso} className="text-zeile font-bold text-tinte">
                          {marginDate(iso)}
                        </span>
                      ))}
                    </span>
                  )
                }
              >
                <RowTitle tappable>{listDateRange(planned.startDate, planned.endDate, known)}</RowTitle>
                {exams.map((event) => (
                  <span key={event.id} className="mt-1 block text-balance">
                    <strong className="font-semibold">{examText(event, single, known)}</strong>
                  </span>
                ))}
                {others.map((event) => (
                  <span key={event.id} className="mt-1 block font-semibold">
                    {single ? 'An dem Tag' : `Am ${weekdayText(event.date, known)}`}: {event.title}
                  </span>
                ))}
                <span className="flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    {hoursText(cost.hours)}
                    {subjects.length > 0 && `: ${subjects.join(', ')}`}
                  </span>
                  <Button
                    variant="text"
                    aria-label={`Planung ${date} streichen`}
                    className="shrink-0"
                    onClick={() => {
                      // This button goes with its row.
                      heading.current?.focus({ preventScroll: true });
                      void onUpdate({ planned: plan.planned.filter((p) => p.id !== planned.id) });
                    }}
                  >
                    Streichen
                  </Button>
                </span>
                {cost.zeroReason && (
                  <span className="block text-klein">{REASON_TEXT[cost.zeroReason]}</span>
                )}
                {cost.unconfirmedHours > 0 && (
                  <span className="block text-klein">
                    {hoursText(cost.unconfirmedHours)} noch nicht in WebUntis
                  </span>
                )}
              </MarginRow>
            );
          })}
        </MarginList>
      )}
    </MarginSection>
  );
}
