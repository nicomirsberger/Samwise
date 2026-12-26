import { useId, useState, type KeyboardEvent } from 'react';
import type { AbsencePlan } from '../domain/absencePlanner';
import { dayText } from '../domain/dateText';
import { Button, Field } from '../ui';
import { isRealDate, type OnUpdatePlan } from './absencePlanInput';

/** The same limit the plan is stored with: what exceeds it would be dropped silently. */
const MAX_SICK_BUFFER_HOURS = 400;

interface AbsencePlanSettingsProps {
  plan: AbsencePlan;
  yearStart: string;
  yearEnd: string;
  storedOutside: boolean;
  suggestion: string | null;
  eventsFailed: boolean;
  /** Kept by the parent, because this block moves when the window gets wider or narrower. */
  draft: ReturnType<typeof useSettingsDraft>;
  onUpdate: OnUpdatePlan;
}

/** What is typed but not saved yet. null: the field shows what is stored. */
export function useSettingsDraft() {
  const [bufferDraft, setBufferDraft] = useState<string | null>(null);
  const [dayDraft, setDayDraft] = useState<string | null>(null);
  const [bufferError, setBufferError] = useState<string | null>(null);
  const [dayError, setDayError] = useState<string | null>(null);
  return {
    bufferDraft,
    setBufferDraft,
    dayDraft,
    setDayDraft,
    bufferError,
    setBufferError,
    dayError,
    setDayError,
  };
}

/** What the forecast is based on. */
export function AbsencePlanSettings({
  plan,
  yearStart,
  yearEnd,
  storedOutside,
  suggestion,
  eventsFailed,
  draft,
  onUpdate,
}: AbsencePlanSettingsProps) {
  const errorId = useId();
  const {
    bufferDraft,
    setBufferDraft,
    dayDraft,
    setDayDraft,
    bufferError,
    setBufferError,
    dayError,
    setDayError,
  } = draft;

  const commitBuffer = () => {
    if (bufferDraft === null) return;
    const text = bufferDraft.trim();
    const value = Number(text);
    if (!/^\d+$/.test(text) || value > MAX_SICK_BUFFER_HOURS) {
      setBufferError(`Bitte eine ganze Zahl von 0 bis ${MAX_SICK_BUFFER_HOURS}.`);
      return;
    }
    setBufferError(null);
    setBufferDraft(null);
    if (value !== plan.sickBufferHours) void onUpdate({ sickBufferHours: value });
  };

  const saveDay = (value: string | null) => {
    setDayError(null);
    setDayDraft(null);
    if (value !== plan.lastSchoolDay) void onUpdate({ lastSchoolDay: value });
  };

  const commitDay = (input: HTMLInputElement) => {
    if (input.validity.badInput) {
      setDayError('Das ist kein vollständiges Datum.');
      return;
    }
    if (dayDraft === null) return;
    if (dayDraft === '') {
      saveDay(null);
    } else if (!isRealDate(dayDraft) || dayDraft < yearStart || dayDraft > yearEnd) {
      setDayError(
        `Der Tag muss zwischen ${dayText(yearStart)} und ${dayText(yearEnd)} liegen.`
      );
    } else {
      saveDay(dayDraft);
    }
  };

  const onEnter = (commit: (input: HTMLInputElement) => void) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commit(e.currentTarget);
  };

  const noDay = plan.lastSchoolDay === null || storedOutside;

  return (
    <section className="px-seite pt-[18px] pb-6">
      <h2 className="mb-1.5 text-titel">Womit Samwise rechnet</h2>
      <div className="mt-2 grid grid-cols-2 items-start gap-x-[18px] gap-y-3">
        <Field label="Krankheitspuffer" hint="in Stunden">
          <input
            type="text"
            inputMode="numeric"
            value={bufferDraft ?? String(plan.sickBufferHours)}
            onChange={(e) => setBufferDraft(e.target.value)}
            onBlur={commitBuffer}
            onKeyDown={onEnter(commitBuffer)}
            aria-invalid={bufferError ? true : undefined}
            aria-describedby={bufferError ? `${errorId}-buffer` : undefined}
          />
        </Field>
        <Field label="Letzter Schultag">
          <input
            type="date"
            min={yearStart}
            max={yearEnd}
            value={dayDraft ?? plan.lastSchoolDay ?? ''}
            onChange={(e) => {
              setDayDraft(e.target.value);
              setDayError(null);
            }}
            onBlur={(e) => commitDay(e.currentTarget)}
            onKeyDown={onEnter(commitDay)}
            aria-invalid={dayError ? true : undefined}
            aria-describedby={dayError ? `${errorId}-day` : undefined}
          />
        </Field>
      </div>
      <div className="mt-2 space-y-1.5">
        {bufferError && (
          <p id={`${errorId}-buffer`} role="alert">
            <strong className="font-semibold">{bufferError}</strong>
          </p>
        )}
        {dayError && (
          <p id={`${errorId}-day`} role="alert">
            <strong className="font-semibold">{dayError}</strong>
          </p>
        )}
        {storedOutside && (
          <p>
            <strong className="font-semibold">
              Der gespeicherte letzte Schultag liegt nicht in diesem Schuljahr.
            </strong>
          </p>
        )}
        {suggestion && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
            <p>Aus deinem Plan: {dayText(suggestion)}</p>
            <Button onClick={() => saveDay(suggestion)}>Übernehmen</Button>
          </div>
        )}
        {eventsFailed && !suggestion && noDay && (
          <p>Auch ein Vorschlag aus deinen Terminen fehlt deshalb.</p>
        )}
        {noDay && (
          <p>
            Ohne Datum rechnet Samwise bis {dayText(yearEnd)}. Das kann zu viel Spielraum zeigen.
          </p>
        )}
      </div>
    </section>
  );
}
