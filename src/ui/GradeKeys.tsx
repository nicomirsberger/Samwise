import { useId } from 'react';
import { cx } from './cx';
import type { Voice } from './Mark';

const GRADES = [1, 2, 3, 4, 5, 6];

const KEY =
  'relative -mr-px -mb-px grid size-[55px] shrink-0 place-items-center border-[1.5px] bg-blatt transition-transform duration-[120ms] ease-out active:scale-[.96]';

const DIGIT = 'font-hand text-[34px]/[52px]';

const VOICE_KEY: Record<Voice, string> = {
  school: 'border-rotstift text-rotstift',
  me: 'border-tinte text-tinte',
  calc: 'border-dashed border-bleistift text-bleistift',
};

const VOICE_CHECKED: Record<Voice, string> = {
  school: 'has-checked:bg-rotstift has-checked:text-blatt',
  me: 'has-checked:bg-tinte has-checked:text-auf-tinte',
  calc: 'has-checked:bg-bleistift has-checked:text-blatt',
};

const VOICE_PRESSED: Record<Voice, string> = {
  school: 'aria-pressed:bg-rotstift aria-pressed:text-blatt',
  me: 'aria-pressed:bg-tinte aria-pressed:text-auf-tinte',
  calc: 'aria-pressed:bg-bleistift aria-pressed:text-blatt',
};

interface GradeKeysProps {
  /** Names the group, for example "Zielnote". Show the same words above the keys. */
  label: string;
  value: number | null;
  onChange: (value: number) => void;
  /** school: a real grade. me: a wish. calc: an imagined grade. */
  by?: Voice;
  grades?: readonly number[];
  /** Adds a first key for "no grade", for example "keine". */
  none?: { label: string; onSelect: () => void };
  disabled?: boolean;
}

/** Grades as keys of 3 x 3 squares. Real radio buttons, so arrow keys and screen readers work. */
export function GradeKeys({
  label,
  value,
  onChange,
  by = 'me',
  grades = GRADES,
  none,
  disabled = false,
}: GradeKeysProps) {
  const name = useId();
  const keyClass = cx(
    KEY,
    VOICE_KEY[by],
    VOICE_CHECKED[by],
    'has-focus-visible:z-10 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-tinte',
    disabled ? 'opacity-50' : 'cursor-pointer'
  );
  const inputClass = 'absolute inset-0 m-0 size-full cursor-[inherit] opacity-0';
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap pr-px pb-px">
      {none && (
        <label className={cx(keyClass, 'text-klein font-semibold')}>
          <input
            type="radio"
            name={name}
            checked={value === null}
            disabled={disabled}
            onChange={none.onSelect}
            className={inputClass}
          />
          {none.label}
        </label>
      )}
      {grades.map((grade) => (
        <label key={grade} className={cx(keyClass, DIGIT)}>
          <input
            type="radio"
            name={name}
            checked={value === grade}
            disabled={disabled}
            onChange={() => onChange(grade)}
            className={inputClass}
          />
          {grade}
        </label>
      ))}
    </div>
  );
}

/**
 * The same keys as plain buttons. Every tap adds a grade; with `value` it saves one at once, which
 * the arrow keys of GradeKeys would do as well on the way to another grade.
 */
export function GradeAddKeys({
  label,
  onAdd,
  by = 'calc',
  grades = GRADES,
  value,
  busy = false,
}: {
  label: string;
  onAdd: (value: number) => void;
  by?: Voice;
  grades?: readonly number[];
  /** The saved grade, null for none. Marks its key as pressed. */
  value?: number | null;
  /** Ignores taps while saving. The keys stay enabled, so that the focus is not lost. */
  busy?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap pr-px pb-px">
      {grades.map((grade) => (
        <button
          key={grade}
          type="button"
          aria-label={`${label}: ${grade}`}
          aria-pressed={value === undefined ? undefined : value === grade}
          aria-disabled={busy || undefined}
          onClick={() => {
            if (!busy) onAdd(grade);
          }}
          className={cx(
            KEY,
            DIGIT,
            VOICE_KEY[by],
            VOICE_PRESSED[by],
            'focus-visible:z-10 aria-disabled:opacity-50'
          )}
        >
          {grade}
        </button>
      ))}
    </div>
  );
}
