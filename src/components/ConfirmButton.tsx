import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, rememberFocus } from '../ui';

interface ConfirmButtonProps {
  label: string;
  confirmLabel: string;
  question: string;
  disabled?: boolean;
  icon?: ReactNode;
  /** Tells the parent whether the question is open. */
  onAsk?: (asking: boolean) => void;
  /** false: it failed, so the question stays. */
  onConfirm: () => Promise<boolean | void> | boolean | void;
}

/** Destructive button that asks inline before acting. Unmounting it discards the question. */
export function ConfirmButton({
  label,
  confirmLabel,
  question,
  disabled = false,
  icon,
  onAsk,
  onConfirm,
}: ConfirmButtonProps) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const asked = useRef(false);
  const restoreFocus = useRef<(() => void) | null>(null);

  const ask = (next: boolean) => {
    setConfirming(next);
    onAsk?.(next);
  };

  // The pressed button disappears, so the focus moves to "Abbrechen" and back again.
  useEffect(() => {
    // The buttons are disabled while busy and cannot take the focus.
    if (busy) return;
    if (confirming || asked.current) root.current?.querySelector('button')?.focus();
    asked.current = confirming;
  }, [confirming, busy]);

  // What was deleted often takes this button with it.
  useEffect(
    () => () => {
      if (document.activeElement === document.body) restoreFocus.current?.();
    },
    []
  );

  if (!confirming) {
    return (
      <div ref={root} className="inline-flex">
        <Button disabled={disabled} onClick={() => ask(true)}>
          {icon}
          {label}
        </Button>
      </div>
    );
  }

  const handleConfirm = async () => {
    restoreFocus.current = rememberFocus(root.current);
    setBusy(true);
    let done: boolean | void = false;
    try {
      done = await onConfirm();
    } finally {
      setBusy(false);
      if (done !== false) ask(false);
    }
  };

  return (
    <div ref={root} role="group" aria-label={question} className="w-full space-y-2.5">
      <p className="font-semibold text-pretty wrap-break-word">{question}</p>
      <div className="flex flex-wrap gap-2.5">
        <Button disabled={disabled || busy} onClick={() => ask(false)}>
          Abbrechen
        </Button>
        <Button
          variant="primary"
          disabled={disabled || busy}
          onClick={() => void handleConfirm()}
        >
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}
