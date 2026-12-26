import { cx } from './cx';

interface SegmentsProps<T extends string> {
  label: string;
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  /** Smaller, so that four fit side by side on a phone. */
  dense?: boolean;
}

/**
 * The same page for another period or another kind. The chosen one stands in black on a thick bar,
 * so that it cannot be taken for a text button. For a form choice use Button pressed.
 */
export function Segments<T extends string>({
  label,
  options,
  value,
  onChange,
  dense = false,
}: SegmentsProps<T>) {
  return (
    <div role="group" aria-label={label} className={cx('flex flex-wrap', dense ? 'justify-between gap-x-2 text-[14px]' : 'gap-x-4')}>
      {options.map((option) => {
        const selected = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.id)}
            className={cx(
              'min-h-11 min-w-11 whitespace-nowrap border-b-4 pt-1',
              selected
                ? 'border-tinte font-bold'
                : 'border-kaestchen font-medium pointer-fine:hover:border-bleistift'
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
