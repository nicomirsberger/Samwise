import type { AbsenceForecast } from '../domain/absencePlanner';
import { dayText, type KnownYear } from '../domain/dateText';
import { cx, HourGrid, HourSign, Squared, type HourKind } from '../ui';
import { countText, hoursText } from './attendanceParts';

const ROWS: { kind: HourKind; label: string; className?: string }[] = [
  { kind: 'missed', label: 'Gefehlt' },
  { kind: 'registered', label: 'Schon eingetragen, kommt noch' },
  { kind: 'planned', label: 'Von dir geplant', className: 'text-tinte' },
  { kind: 'buffer', label: 'Für Krankheit zurückgelegt', className: 'text-bleistift' },
  { kind: 'free', label: 'Frei planbar' },
];

/** All hours that may be missed, one square each, with the sum beside them. */
export function AbsenceBudget({
  forecast,
  buffer,
  target,
  ended,
  absencesMissing,
  known,
}: {
  forecast: AbsenceForecast;
  buffer: number;
  target: number;
  ended: boolean;
  /** WebUntis did not deliver them: a 0 would then be wrong. */
  absencesMissing: boolean;
  known: KnownYear;
}) {
  // What is left of the buffer, so that the figures add up to the allowed hours.
  const setAside = Math.max(0, Math.min(buffer, forecast.remainingHours));
  const hours: Record<HourKind, number> = {
    missed: forecast.missedHours,
    registered: forecast.registeredHours,
    planned: forecast.plannedHours,
    buffer: setAside,
    free: Math.max(0, forecast.freeHours),
  };
  // Both describe hours still to be used, so they are left out once the range is over.
  const rows = ended ? ROWS.filter(({ kind }) => kind !== 'buffer' && kind !== 'free') : ROWS;
  const over = Math.max(0, -forecast.remainingHours);
  const isUnknown = (kind: HourKind) =>
    absencesMissing && hours[kind] === 0 && (kind === 'missed' || kind === 'registered');
  const spoken = rows
    .map(({ kind, label }) => `${label}: ${isUnknown(kind) ? 'unbekannt' : countText(hours[kind])}`)
    .join(', ');
  const hasCells = rows.some(({ kind }) => hours[kind] >= 0.5);
  const range = `zwischen ${dayText(forecast.rangeStart, known)} und ${dayText(forecast.rangeEnd, known)}`;
  const share = `${100 - target}\u00a0% von ${hoursText(forecast.totalHours)} ${range}`;

  return (
    <Squared title="Ein Kästchen ist eine Stunde" className="@container">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-[18px] @min-[468px]:grid-cols-[235px_minmax(0,1fr)]">
        {hasCells && (
          <HourGrid
            limit={forecast.allowedHours}
            segments={rows.map(({ kind }) => ({ kind, hours: hours[kind] }))}
            label={`Jedes Kästchen steht für eine Stunde. ${spoken}. ${
              over > 0 ? `${hoursText(over)} liegen über der Grenze und sind rot umrandet.` : ''
            }`}
          />
        )}
        <div className={cx('kaestchen-breit self-start bg-blatt', !hasCells && '@min-[468px]:col-span-2')}>
          <dl>
            {rows.map(({ kind, label, className }) => (
              <div key={kind} className="flex min-h-9 items-center gap-3">
                <HourSign kind={kind} />
                <dt className="min-w-0 flex-1 leading-[18px]">{label}</dt>
                <dd className={cx('shrink-0 pr-1.5 text-zeile font-bold', className)}>
                  {isUnknown(kind) ? (
                    'unbekannt'
                  ) : (
                    <>
                      {kind === 'buffer' && setAside < buffer
                        ? `${countText(setAside)} von ${countText(buffer)}`
                        : countText(hours[kind])}
                      <span className="sr-only"> Stunden</span>
                    </>
                  )}
                </dd>
              </div>
            ))}
            {over > 0 && (
              <div className="flex min-h-9 items-center gap-3">
                <dt className="min-w-0 flex-1 pl-[31px]">
                  <strong className="font-semibold">Über der Grenze</strong>
                </dt>
                <dd className="shrink-0 pr-1.5 text-zeile font-bold">
                  −{countText(over)}
                  <span className="sr-only"> Stunden</span>
                </dd>
              </div>
            )}
            {!ended && (
              <div className="mt-px flex min-h-[52px] items-center gap-3 border-t-[1.5px] border-b-4 border-double border-druck [border-top-style:solid]">
                <dt className="min-w-0 flex-1 pl-[31px] leading-[18px]">Darfst du insgesamt fehlen</dt>
                <dd className="shrink-0 pr-1.5 text-zeile font-bold">
                  {countText(forecast.allowedHours)}
                  <span className="sr-only"> Stunden</span>
                </dd>
              </div>
            )}
          </dl>
          <p className="pt-2 text-klein text-pretty">
            {ended
              ? `Erlaubt waren ${hoursText(forecast.allowedHours)}, das sind ${share}.`
              : `Das sind ${share}. Gerechnet wird immer mit dem ganzen Schuljahr.`}
          </p>
        </div>
      </div>
    </Squared>
  );
}
