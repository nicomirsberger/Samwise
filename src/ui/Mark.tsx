import { cx } from './cx';

/** Who writes: the school in red, the user in blue, a calculation in pencil. */
export type Voice = 'school' | 'me' | 'calc';

export const VOICE_TEXT: Record<Voice, string> = {
  school: 'text-rotstift',
  me: 'text-tinte',
  calc: 'text-bleistift',
};

/**
 * Handwritten text. The zero of the font is slashed and reads like a correction, so an O is
 * drawn instead; screen readers and the clipboard get the real text.
 */
export function Hand({ children, className }: { children: string | number; className?: string }) {
  const text = String(children);
  return (
    <span className={cx('font-hand font-normal tracking-normal', className)}>
      {text.includes('0') ? (
        <>
          <span aria-hidden="true" className="select-none">
            {text.replaceAll('0', 'O')}
          </span>
          <span className="sr-only">{text}</span>
        </>
      ) : (
        text
      )}
    </span>
  );
}

const STROKE = 'pointer-events-none absolute overflow-visible fill-none stroke-current';

function Circle({ className, width }: { className: string; width: number }) {
  return (
    <svg
      className={cx(STROKE, className)}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      strokeWidth={width}
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path
        vectorEffect="non-scaling-stroke"
        d="M63 7C30 0 5 20 4 50c-1 29 24 45 51 44 29-1 43-26 41-51C94 18 66 1 36 11"
      />
    </svg>
  );
}

function Swash({ className, width }: { className: string; width: number }) {
  return (
    <svg
      className={cx(STROKE, className)}
      viewBox="0 0 100 20"
      preserveAspectRatio="none"
      strokeWidth={width}
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path vectorEffect="non-scaling-stroke" d="M2 9C32 3 68 1 98 3 68 6 42 10 20 17" />
    </svg>
  );
}

const BOX = { sm: 'size-[50px]', md: 'size-[60px]', xl: 'h-[118px] w-[104px]' };
const FONT = { sm: 'text-[42px]/[44px]', md: 'text-[52px]/[54px]', xl: 'text-[120px]/[110px]' };
const FIXED_FONT = {
  sm: 'text-[32px]/[36px]',
  md: 'text-[42px]/[46px]',
  xl: 'text-[92px]/[96px]',
};
/** No two marks sit exactly alike. */
const TILTS = [
  '-rotate-[5deg] -translate-x-[3px]',
  'rotate-[3deg] translate-x-[3px]',
  '-rotate-[2deg] translate-y-[2px]',
  'rotate-[6deg] -translate-x-px',
];

interface MarkProps {
  /** null shows "noch keine". */
  value: number | null;
  by?: Voice;
  /** The grade can no longer change: circled. */
  fixed?: boolean;
  size?: 'sm' | 'md' | 'xl';
  /** Index in a list; varies the angle. */
  tilt?: number;
  /** Just entered: writes itself once. */
  fresh?: boolean;
  /** What a screen reader says, for example "Notenschluss 2". Defaults to the number. */
  label?: string;
}

export function Mark({
  value,
  by = 'school',
  fixed = false,
  size = 'md',
  tilt,
  fresh = false,
  label,
}: MarkProps) {
  if (value === null) {
    return (
      <span className="inline-block text-klein font-medium">
        {label ? (
          <>
            <span aria-hidden="true">
              noch
              <br />
              keine
            </span>
            <span className="sr-only">{label}</span>
          </>
        ) : (
          <>
            noch
            <br />
            keine
          </>
        )}
      </span>
    );
  }
  const strokeWidth = size === 'xl' ? 4 : 2.6;
  return (
    <span
      className={cx(
        'relative inline-grid place-items-center font-hand font-normal',
        VOICE_TEXT[by],
        BOX[size],
        tilt !== undefined && TILTS[tilt % TILTS.length]
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          'pr-[.06em]',
          fixed ? cx(FIXED_FONT[size], 'translate-y-[3px]') : FONT[size],
          fresh && 'animate-write'
        )}
      >
        {value}
      </span>
      <span className="sr-only">{label ?? value}</span>
      {fixed ? (
        <Circle
          width={strokeWidth}
          className={cx('-inset-x-[3px] -inset-y-px h-[calc(100%+2px)] w-[calc(100%+6px)]', fresh && 'animate-write-after')}
        />
      ) : (
        value === 1 && (
          <Swash
            width={strokeWidth}
            className={cx(
              'left-1 w-[calc(100%-4px)]',
              size === 'xl' ? 'bottom-0 h-[18px]' : '-bottom-[3px] h-3',
              fresh && 'animate-write-after'
            )}
          />
        )
      )}
    </span>
  );
}
