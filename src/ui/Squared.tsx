import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { cx } from './cx';

const SQUARE = 18;

/** Covers the squares behind text up to the full width; the lines above and below stay. */
const OPAQUE = 'border-y border-transparent bg-blatt bg-clip-padding';

/** Rounds the height of a block up to whole squares; the closing line overlaps the next block. */
function Snap({ children, className }: { children: ReactNode; className?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const box = outer.current;
    const content = inner.current;
    if (!box || !content) return;
    const snap = () => {
      const squares = Math.max(1, Math.ceil((content.offsetHeight - 2) / SQUARE));
      box.style.height = `${squares * SQUARE + 1}px`;
    };
    snap();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(snap);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={outer} className={cx('kaestchen-breit -mb-px', className)}>
      <div ref={inner} className="flow-root">
        {children}
      </div>
    </div>
  );
}

interface SquaredProps {
  title?: ReactNode;
  titleId?: string;
  className?: string;
  children: ReactNode;
}

/** Squared paper. Only what is calculated or planned stands here, never what the school decided. */
export function Squared({ title, titleId, className, children }: SquaredProps) {
  return (
    <section
      className={cx('kariert relative border-y border-bleistift px-seite pt-[17px] pb-9', className)}
    >
      {title && (
        <Snap className={cx(OPAQUE, 'mb-[17px]')}>
          <h2 id={titleId} className="text-titel/[18px] font-bold wrap-break-word">
            {title}
          </h2>
        </Snap>
      )}
      {children}
    </section>
  );
}

/** One empty square between two blocks. */
export function SquaredGap() {
  return <div aria-hidden="true" className="h-[18px]" />;
}

/** The words above keys or an input, one square high per line. */
export function SquaredLabel({
  as: Tag = 'p',
  children,
}: {
  /** span: inside a label. */
  as?: 'p' | 'span';
  children: ReactNode;
}) {
  return (
    <Tag className="kaestchen-breit -mb-px block border-t border-transparent bg-blatt bg-clip-padding text-text/[18px] font-medium">
      <span className="relative -top-[3px]">{children}</span>
    </Tag>
  );
}

/** Text on squared paper: an opaque block as high as whole squares. */
export function SquaredText({ children, pencil }: { children: ReactNode; pencil?: boolean }) {
  return (
    <Snap className={cx(OPAQUE, pencil && 'text-bleistift')}>
      <div className="py-1.5">{children}</div>
    </Snap>
  );
}

interface SquaredRowProps {
  /** Right side: a Mark by="calc" or a short word. */
  result?: ReactNode;
  children: ReactNode;
}

/** A line of a calculation, dashed above and below. Rows may follow each other directly. */
export function SquaredRow({ result, children }: SquaredRowProps) {
  return (
    <Snap className="border-y border-dashed border-bleistift bg-blatt text-bleistift">
      <div className="flex min-h-[52px] items-center justify-between gap-3 py-[3px] pl-[9px]">
        <div className="min-w-0 wrap-break-word">{children}</div>
        {result !== undefined && (
          <div className="shrink-0 pr-[9px] text-right font-bold">{result}</div>
        )}
      </div>
    </Snap>
  );
}
