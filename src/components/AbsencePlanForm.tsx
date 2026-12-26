import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  computeAbsenceForecast,
  type AbsencePlan,
  type PlannedAbsence,
} from '../domain/absencePlanner';
import type { CalendarEvent } from '../domain/calendarTypes';
import { dayRangeText, type KnownYear } from '../domain/dateText';
import { eachIsoDate } from '../domain/dates';
import type { WebUntisSnapshot } from '../domain/webuntisTypes';
import { useBerlinToday } from '../hooks/useBerlinToday';
import { Button, Field, Squared, SquaredGap, SquaredRow, SquaredText } from '../ui';
import { examText, isRealDate, REASON_TEXT, type OnUpdatePlan } from './absencePlanInput';
import { countText, hoursText } from './attendanceParts';

/** The same limit the plan is stored with: what exceeds it would be dropped silently. */
const MAX_PLANNED = 60;
/** A mistyped year would otherwise make the forecast walk through thousands of days. */
const MAX_RANGE_DAYS = 366;

function problemOf(plan: AbsencePlan, from: string, to: string): string | null {
  if (!from) return 'Bitte gib bei „Von“ ein Datum an.';
  const end = to || from;
  if (!isRealDate(from) || !isRealDate(end)) return 'Dieses Datum gibt es nicht.';
  if (end < from) return '„Bis“ liegt vor „Von“.';
  if (eachIsoDate(from, end).length > MAX_RANGE_DAYS) {
    return 'Ein Zeitraum darf höchstens ein Jahr lang sein.';
  }
  if (plan.planned.some((p) => p.startDate === from && p.endDate === end)) {
    return 'Dieser Zeitraum ist schon eingeplant.';
  }
  if (plan.planned.length >= MAX_PLANNED) {
    return `Mehr als ${MAX_PLANNED} Planungen gehen nicht. Entferne zuerst eine.`;
  }
  return null;
}

interface AbsencePlanFormProps {
  snapshot: WebUntisSnapshot;
  /** With a last school day that lies in the school year, or none. */
  plan: AbsencePlan;
  events: CalendarEvent[];
  target: number;
  provisional: boolean;
  known: KnownYear;
  onUpdate: OnUpdatePlan;
}

export function AbsencePlanForm({
  snapshot,
  plan,
  events,
  target,
  provisional,
  known,
  onUpdate,
}: AbsencePlanFormProps) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  /** The last one that was planned here: its result stays until something else is chosen. */
  const [added, setAdded] = useState<PlannedAbsence | null>(null);
  const fromRef = useRef<HTMLInputElement>(null);
  const toRef = useRef<HTMLInputElement>(null);
  /** Submitted, but not yet seen in the list. */
  const submitted = useRef<PlannedAbsence | null>(null);
  /** The fields were just emptied by a successful add: a second tap is not a mistake. */
  const justAdded = useRef(false);

  useEffect(() => {
    const item = submitted.current;
    if (!item || !plan.planned.some((p) => p.id === item.id)) return;
    submitted.current = null;
    setAdded(item);
    justAdded.current = true;
    setFrom('');
    setTo('');
  }, [plan.planned]);

  const validate = (): string | null => {
    if (fromRef.current?.validity.badInput) return '„Von“ ist kein vollständiges Datum.';
    if (toRef.current?.validity.badInput) return '„Bis“ ist kein vollständiges Datum.';
    return problemOf(plan, from, to);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const badInput = fromRef.current?.validity.badInput || toRef.current?.validity.badInput;
    if (!from && !to && !badInput && justAdded.current) return;
    const end = to || from;
    const waiting = submitted.current;
    if (waiting && waiting.startDate === from && waiting.endDate === end) return;

    const problem = validate();
    setMessage(problem);
    if (problem) return;

    const item = {
      id: `plan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      startDate: from,
      endDate: end,
    };
    submitted.current = item;
    // Not awaited: offline it stays pending, and the hook already shows the change.
    void onUpdate({ planned: [...plan.planned, item] }).then((saved) => {
      // The hook shows why; the same dates can be sent again.
      if (!saved && submitted.current === item) submitted.current = null;
    });
  };

  const edit = (setValue: (value: string) => void) => (value: string) => {
    justAdded.current = false;
    setAdded(null);
    setMessage(null);
    setValue(value);
  };

  return (
    <Squared title="Tag oder Zeitraum einplanen">
      <form onSubmit={handleSubmit} noValidate>
        <SquaredText>
          <div className="grid grid-cols-2 gap-[18px]">
            <Field label="Von">
              <input
                ref={fromRef}
                type="date"
                value={from}
                onChange={(e) => edit(setFrom)(e.target.value)}
                aria-describedby={message ? 'absence-plan-error' : undefined}
              />
            </Field>
            <Field label="Bis (optional)">
              <input
                ref={toRef}
                type="date"
                value={to}
                onChange={(e) => edit(setTo)(e.target.value)}
                aria-describedby={message ? 'absence-plan-error' : undefined}
              />
            </Field>
          </div>
        </SquaredText>
        <SquaredGap />
        <SquaredRow>
          <div className="py-1.5">
            {message ? (
              <p id="absence-plan-error" role="alert">
                <strong className="font-semibold">{message}</strong>
              </p>
            ) : (
              <div aria-live="polite">
                <Preview
                  snapshot={snapshot}
                  plan={plan}
                  events={events}
                  from={from}
                  to={to}
                  added={plan.planned.find((p) => p.id === added?.id)}
                  target={target}
                  provisional={provisional}
                  known={known}
                />
              </div>
            )}
          </div>
        </SquaredRow>
        <SquaredGap />
        <Button variant="primary" type="submit" className="kaestchen-breit h-[55px]">
          Einplanen
        </Button>
      </form>
    </Squared>
  );
}

/** What the chosen days would cost, or what the days just planned have changed. */
function Preview({
  snapshot,
  plan,
  events,
  from,
  to,
  added,
  target,
  provisional,
  known,
}: Omit<AbsencePlanFormProps, 'onUpdate'> & {
  from: string;
  to: string;
  added: PlannedAbsence | undefined;
}) {
  const today = useBerlinToday();
  const problem = added ? null : problemOf(plan, from, to);
  const start = added?.startDate ?? from;
  const end = added?.endDate ?? (to || from);
  const result = useMemo(() => {
    if (problem) return null;
    const item = added ?? { id: 'draft', startDate: start, endDate: end };
    const forecast = computeAbsenceForecast(
      snapshot,
      added ? plan : { ...plan, planned: [...plan.planned, item] },
      events
    );
    const cost = forecast.costs.find((c) => c.id === item.id);
    return cost ? { forecast, cost } : null;
    // The day and time are not arguments, but lessons that are over cost nothing.
  }, [problem, snapshot, plan, events, added, start, end, today.date, today.time]);

  if (!start) return <p>Wähle einen Tag, dann siehst du, was er kostet.</p>;
  if (problem) return <p>{problem}</p>;
  if (!result) return null;

  const { forecast, cost } = result;
  const exams = cost.conflicts.filter((event) => event.category === 'exam');
  // Weeks without a timetable count as free, although they may not be.
  const inGap = forecast.gaps.some((gap) => gap.startDate <= end && gap.endDate >= start);
  const single = start === end;
  const range = dayRangeText(start, end, known);
  const left = `${provisional ? 'vorläufig ' : ''}${hoursText(forecast.freeHours)}`;

  return (
    <>
      {added && (
        <p className="text-druck">
          <strong>
            {range} {single ? 'ist' : 'sind'} eingeplant.
          </strong>{' '}
          {forecast.level === 'ok' && `Dir bleiben ${left}.`}
        </p>
      )}
      {cost.zeroReason ? (
        <p>
          {!added && `${range}: `}
          {REASON_TEXT[cost.zeroReason]}.
          {cost.zeroReason !== 'no-data' &&
            cost.unconfirmedHours === 0 &&
            ' Das kostet keine Stunden.'}
        </p>
      ) : (
        !added && (
          <p>
            {range} {single ? 'kostet' : 'kosten'} <strong>{hoursText(cost.hours)}</strong>.{' '}
            {forecast.level === 'ok' && `Danach bleiben dir ${left}.`}
          </p>
        )
      )}
      {!cost.zeroReason && forecast.level !== 'ok' && (
        <p className="mt-1">
          <strong className="font-semibold">
            {forecast.level === 'over'
              ? `Damit landest du ${provisional ? 'vorläufig ' : ''}${hoursText(-forecast.remainingHours)} unter der Grenze von ${target}\u00a0%.`
              : `Damit greifst du ${provisional ? 'vorläufig ' : ''}den Krankheitspuffer an: ${countText(-forecast.freeHours)} von ${hoursText(plan.sickBufferHours)}.`}
          </strong>
        </p>
      )}
      {cost.zeroReason !== 'no-data' && inGap && (
        <p className="mt-1">
          Für einen Teil davon fehlen Stunden aus WebUntis, es können mehr werden.
        </p>
      )}
      {cost.unconfirmedHours > 0 && (
        <p className="mt-1">
          {cost.unconfirmedHours === 1
            ? '1 Stunde ist schon vorbei, steht'
            : `${countText(cost.unconfirmedHours)} Stunden sind schon vorbei, stehen`}{' '}
          aber noch nicht in WebUntis. Hast du gefehlt, kommen sie dazu.
        </p>
      )}
      {exams.map((event) => (
        <p key={event.id} className="mt-1">
          <strong className="font-semibold">{examText(event, single, known)}</strong>
        </p>
      ))}
    </>
  );
}
