import { useEffect, useId, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { cx } from './cx';
import { IconButton } from './Button';
import { FOCUSABLE, rememberFocus } from './rememberFocus';

interface SheetProps {
  open: boolean;
  title: ReactNode;
  /** A sentence under the title. */
  intro?: ReactNode;
  /** Called by the close button, Escape (topmost sheet only) and a tap beside the sheet. */
  onClose: () => void;
  /** 576 px instead of 450 px on wide screens. */
  wide?: boolean;
  /** For a sheet that opens on top of another one. */
  onTop?: boolean;
  children: ReactNode;
}

/** The common dialog: from below on a phone, centred on wide screens. */
export function Sheet({ open, ...rest }: SheetProps) {
  return open ? <SheetFrame {...rest} /> : null;
}

function SheetFrame({
  title,
  intro,
  onClose,
  wide = false,
  onTop = false,
  children,
}: Omit<SheetProps, 'open'>) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);

  useEscapeKey(true, onClose);

  useEffect(() => {
    // Taken before the focus moves. What opened the sheet may be gone when it closes.
    const restore = rememberFocus(document.activeElement);
    const element = panel.current;
    if (element && !element.contains(document.activeElement)) element.focus({ preventScroll: true });
    return restore;
  }, []);

  const keepFocusInside = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab' || !panel.current?.contains(event.target as Node)) return;
    const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (item) => item.offsetParent !== null
    );
    const first = items[0];
    const last = items[items.length - 1];
    if (!first) return;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === panel.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className={cx(
        'fixed inset-0 flex items-end justify-center bg-black/60 desk:items-center desk:p-6',
        onTop ? 'z-60' : 'z-50'
      )}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={keepFocusInside}
        // Sheets keep the narrow page padding on wide screens too.
        style={{ '--seite': '16px' } as CSSProperties}
        className={cx(
          'animate-sheet-up max-h-[92dvh] w-full scroll-pt-[72px] overflow-y-auto overscroll-contain border-t-4 border-tinte bg-blatt text-druck focus:outline-none',
          wide ? 'max-w-xl' : 'max-w-[450px]'
        )}
      >
        <div className="sticky top-0 z-20 flex items-start justify-between gap-3 bg-blatt pt-2.5 pr-1.5 pb-1.5 pl-seite">
          <div className="min-w-0 pt-2">
            <h2 id={titleId} className="text-titel wrap-break-word">
              {title}
            </h2>
            {intro && <p className="text-klein">{intro}</p>}
          </div>
          <IconButton aria-label="Schließen" onClick={onClose}>
            <X className="size-6" aria-hidden="true" />
          </IconButton>
        </div>
        <div className="space-y-4 px-seite pt-1.5 pb-[calc(20px+env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </div>
  );
}
