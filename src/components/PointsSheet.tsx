import { useEffect, useState } from 'react';
import { GRADE_WORDS, formatShortNumber } from '../domain/gradeTexts';
import { formatGermanDecimal, pointsToGrade } from '../domain/grading';
import {
  buildPointsTable,
  MAX_MAX_POINTS,
  MIN_MAX_POINTS,
  parseGermanNumber,
  type PointsRow,
} from '../domain/pointsTable';
import type { GradingKeyThresholds } from '../domain/types';
import {
  Button,
  Hand,
  Highlight,
  Mark,
  Sheet,
  Squared,
  SquaredGap,
  SquaredLabel,
  SquaredRow,
  SquaredText,
  cx,
} from '../ui';
import type { GradePrefill } from './GradeFormSheet';

interface PointsSheetProps {
  open: boolean;
  gradingKey: GradingKeyThresholds;
  onClose: () => void;
  onUseAsGrade: (prefill: GradePrefill) => void;
}

const STEPS = [
  { step: 0.5, label: 'Halbe Punkte' },
  { step: 1, label: 'Ganze Punkte' },
] as const;

const KEY =
  '-mr-px h-[55px] flex-1 border-[1.5px] border-tinte font-semibold transition-transform duration-[120ms] ease-out not-disabled:active:scale-[.96] focus-visible:z-10 disabled:cursor-default';

function formatRange({ minPoints, maxPoints }: PointsRow): string {
  if (minPoints === null || maxPoints === null) return 'nicht möglich';
  if (minPoints === maxPoints) return formatShortNumber(minPoints);
  return `${formatShortNumber(minPoints)} bis ${formatShortNumber(maxPoints)}`;
}

function capitalize(text: string): string {
  return text[0].toUpperCase() + text.slice(1);
}

export function PointsSheet({ open, gradingKey, onClose, onUseAsGrade }: PointsSheetProps) {
  const [maxStr, setMaxStr] = useState('');
  const [achievedStr, setAchievedStr] = useState('');
  const [step, setStep] = useState<0.5 | 1>(0.5);

  useEffect(() => {
    if (!open) return;
    setMaxStr('');
    setAchievedStr('');
    setStep(0.5);
  }, [open]);

  const max = parseGermanNumber(maxStr);
  const achieved = parseGermanNumber(achievedStr);
  const rows = max === null ? [] : buildPointsTable(max, gradingKey, step);
  const validMax = rows.length > 0 ? max : null;
  const tooMany = validMax !== null && achieved !== null && achieved > validMax;
  const result =
    validMax !== null && achieved !== null && !tooMany
      ? pointsToGrade(achieved, validMax, gradingKey)
      : null;

  const change = (by: number) => {
    if (achieved === null) return;
    const next = Math.max(0, achieved + by);
    setAchievedStr(formatShortNumber(validMax === null ? next : Math.min(validMax, next)));
  };

  // How much is missing for the next better grade that can be reached at all.
  const better = result
    ? rows.filter((row) => row.grade < result.grade && row.minPoints !== null).at(-1)
    : undefined;
  const missing =
    better && better.minPoints !== null && achieved !== null ? better.minPoints - achieved : null;

  return (
    <Sheet open={open} title="Punkterechner" onClose={onClose}>
      <Squared className="-mx-seite">
        <div className="kaestchen-breit">
          <div className="grid grid-cols-2 gap-x-[18px]">
            <label>
              <SquaredLabel as="span">Maximalpunkte</SquaredLabel>
              <input
                type="text"
                inputMode="decimal"
                placeholder="z. B. 50"
                value={maxStr}
                onChange={(e) => setMaxStr(e.target.value)}
                className={NUMBER_INPUT}
              />
            </label>
            <label>
              <SquaredLabel as="span">Erreichte Punkte</SquaredLabel>
              <input
                type="text"
                inputMode="decimal"
                placeholder="optional"
                value={achievedStr}
                onChange={(e) => setAchievedStr(e.target.value)}
                className={NUMBER_INPUT}
              />
            </label>
          </div>
          <SquaredGap />
          <div className="-mb-px grid grid-cols-2 gap-x-[18px]">
            <div role="group" aria-label="Schritte der Tabelle" className="flex pr-px">
              {STEPS.map((option) => (
                <button
                  key={option.step}
                  type="button"
                  aria-pressed={step === option.step}
                  onClick={() => setStep(option.step)}
                  className={cx(
                    KEY,
                    'text-klein/[18px]',
                    step === option.step ? 'bg-tinte text-auf-tinte' : 'bg-blatt text-tinte'
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <div role="group" aria-label="Erreichte Punkte ändern" className="flex pr-px">
              {[-step, step].map((by) => (
                <button
                  key={by}
                  type="button"
                  disabled={achieved === null}
                  aria-label={`${formatShortNumber(step)} ${step === 1 ? 'Punkt' : 'Punkte'} ${by < 0 ? 'weniger' : 'mehr'}`}
                  onClick={() => change(by)}
                  className={cx(
                    KEY,
                    'bg-blatt text-tinte disabled:border-dashed disabled:border-bleistift disabled:text-bleistift'
                  )}
                >
                  {by < 0 ? '−' : '+'}
                  {formatShortNumber(step)}
                </button>
              ))}
            </div>
          </div>
        </div>
        <SquaredGap />

        {tooMany && (
          <SquaredText>
            <p role="alert">
              <Highlight>Das sind mehr Punkte als möglich.</Highlight>
            </p>
          </SquaredText>
        )}

        <div role="status">
          {result && (
            <SquaredRow
              result={<Mark value={result.grade} by="calc" label={`Note ${result.grade}`} />}
            >
              <strong>{capitalize(GRADE_WORDS[result.grade])}</strong> mit{' '}
              {formatGermanDecimal(result.percent, 1)} %.
              {better && missing !== null && (
                <span className="block">
                  Für die {better.grade} {missing === 1 ? 'fehlt' : 'fehlen'}{' '}
                  {formatShortNumber(missing)} {missing === 1 ? 'Punkt' : 'Punkte'}.
                </span>
              )}
            </SquaredRow>
          )}
        </div>
        {(result || tooMany) && <SquaredGap />}

        {rows.length === 0 ? (
          <SquaredText>
            Gib Maximalpunkte von {formatShortNumber(MIN_MAX_POINTS)} bis {MAX_MAX_POINTS} ein. Dann
            steht hier, welche Punkte welche Note geben.
          </SquaredText>
        ) : (
          <PointsTable rows={rows} currentGrade={result?.grade ?? null} />
        )}
      </Squared>

      <div className="space-y-2">
        <Button
          variant="primary"
          className="w-full"
          disabled={!result}
          onClick={() => {
            if (!result || achieved === null || validMax === null) return;
            onUseAsGrade({ achievedPoints: achieved, maxPoints: validMax, grade: result.grade });
          }}
        >
          Als Note eintragen
        </Button>
        {!result && (
          <p className="text-center text-klein">
            {validMax === null
              ? 'Dafür fehlen noch die Punkte.'
              : tooMany
                ? 'Prüfe zuerst die erreichten Punkte.'
                : 'Dafür fehlen noch die erreichten Punkte.'}
          </p>
        )}
      </div>
    </Sheet>
  );
}

const NUMBER_INPUT = 'block h-[54px] text-[26px]! placeholder:text-text';

function PointsTable({ rows, currentGrade }: { rows: PointsRow[]; currentGrade: number | null }) {
  return (
    <table className="kaestchen-breit border-collapse bg-blatt text-bleistift">
      <thead>
        <tr className="h-9 text-klein">
          <th scope="col" className="w-[20%] px-[9px] text-left font-medium">
            Note
          </th>
          <th scope="col" className="px-[9px] text-right font-medium">
            Punkte
          </th>
          <th scope="col" className="w-[30%] px-[9px] text-right font-medium">
            ab Prozent
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const current = row.grade === currentGrade;
          return (
            <tr
              key={row.grade}
              aria-current={current ? 'true' : undefined}
              className={cx(
                'h-9 border-t border-dashed border-bleistift',
                current && 'outline-[2.5px] -outline-offset-1 outline-bleistift'
              )}
            >
              <th scope="row" className="px-[9px] py-0 text-left">
                <Hand className="inline-block translate-y-[3px] text-[30px]/[34px]">{row.grade}</Hand>
              </th>
              <td
                className={cx(
                  'px-[9px] py-0 text-right text-druck',
                  row.minPoints === null ? 'text-klein' : 'text-zeile',
                  current && 'font-bold'
                )}
              >
                {formatRange(row)}
              </td>
              <td className={cx('px-[9px] py-0 text-right', current && 'font-bold')}>
                {row.fromPercent === null ? 'darunter' : `${formatShortNumber(row.fromPercent)} %`}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
