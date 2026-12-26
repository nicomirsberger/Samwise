import { useEffect, useRef } from 'react';

type Handler = { current: () => void };

/** Open sheets in the order they appeared; the last one is on top. */
const stack: Handler[] = [];

function handleKeyDown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  stack[stack.length - 1]?.current();
}

/** Calls `onEscape` when Escape is pressed, but only for the topmost open sheet. */
export function useEscapeKey(open: boolean, onEscape: () => void) {
  const handler = useRef(onEscape);
  handler.current = onEscape;

  useEffect(() => {
    if (!open) return;
    if (stack.length === 0) document.addEventListener('keydown', handleKeyDown);
    stack.push(handler);
    return () => {
      stack.splice(stack.indexOf(handler), 1);
      if (stack.length === 0) document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);
}
