import type { CSSProperties, ReactNode } from 'react';
import { cx } from './cx';
import { softHyphens } from './softHyphens';

interface MarginSectionProps {
  title?: ReactNode;
  /** A sentence under the title. */
  intro?: ReactNode;
  /** Wide margin (117 px) for the large grade of a subject. */
  wide?: boolean;
  /** `id` of the title, for aria-labelledby elsewhere. */
  titleId?: string;
  className?: string;
  children?: ReactNode;
}

/** A sheet with the red margin line. Right of the line only the school writes. */
export function MarginSection({
  title,
  intro,
  wide = false,
  titleId,
  className,
  children,
}: MarginSectionProps) {
  return (
    <section
      className={cx('relative overflow-x-clip', className)}
      style={wide ? ({ '--rand': '117px' } as CSSProperties) : undefined}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-rand w-px bg-rand"
      />
      {title && (
        <div className="pt-[18px] pr-[calc(var(--rand)+12px)] pb-1.5 pl-seite">
          <h2 id={titleId} className="text-titel wrap-break-word">
            {title}
          </h2>
          {intro && <div className="mt-px text-klein">{intro}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Text that keeps clear of the margin line. */
export function MarginText({ children }: { children: ReactNode }) {
  return <div className="py-3.5 pr-[calc(var(--rand)+12px)] pl-seite">{children}</div>;
}

export function MarginList({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul aria-label={label} className="[&>li+li]:before:absolute [&>li+li]:before:top-0 [&>li+li]:before:right-0 [&>li+li]:before:left-seite [&>li+li]:before:h-px [&>li+li]:before:bg-kaestchen">
      {children}
    </ul>
  );
}

interface MarginRowProps {
  /** Right of the line: a Mark or a Note. */
  note?: ReactNode;
  /** Makes the whole row a button. `children` may then hold no other control; use `action`. */
  onSelect?: () => void;
  /** The row whose details are shown beside the list. */
  current?: boolean;
  /** One control of its own, up to 44 px wide, left of the line. */
  action?: ReactNode;
  /** Lower rows (63 px instead of 72 px), for example single grades. */
  compact?: boolean;
  children: ReactNode;
}

/** A row of a MarginList. */
export function MarginRow({
  note,
  onSelect,
  current = false,
  action,
  compact = false,
  children,
}: MarginRowProps) {
  const row = cx(
    'grid w-full grid-cols-[minmax(0,1fr)_var(--rand)] items-center text-left',
    compact ? 'min-h-[63px]' : 'min-h-[72px]'
  );
  const content = (
    <>
      <span className={cx('block min-w-0 py-[9px] pl-seite hyphens-auto wrap-break-word', action ? 'pr-[54px]' : 'pr-3')}>
        {children}
      </span>
      <span className="grid min-w-0 grid-cols-[minmax(0,1fr)] justify-items-center px-1 py-1.5 text-center">{note}</span>
    </>
  );
  return (
    <li className="relative">
      {onSelect ? (
        <button
          type="button"
          onClick={onSelect}
          aria-current={current ? 'true' : undefined}
          className={cx(
            row,
            'transition-colors duration-[120ms] active:bg-taste pointer-fine:hover:bg-taste focus-visible:-outline-offset-3'
          )}
        >
          {content}
        </button>
      ) : (
        <div className={row}>{content}</div>
      )}
      {action && (
        <div className="absolute top-1/2 right-[calc(var(--rand)+4px)] -translate-y-1/2">
          {action}
        </div>
      )}
    </li>
  );
}

/** Title of a row; a plain text may break at the joints of long words. In a row that is a button it is blue, because blue is what you can tap. */
export function RowTitle({
  children,
  tappable = false,
  current = false,
}: {
  children: ReactNode;
  tappable?: boolean;
  current?: boolean;
}) {
  return (
    <span
      lang="de"
      className={cx(
        'block text-zeile hyphens-auto wrap-break-word',
        tappable && 'text-tinte',
        current && 'underline decoration-[2.5px] underline-offset-4'
      )}
    >
      {typeof children === 'string' ? softHyphens(children) : children}
    </span>
  );
}
