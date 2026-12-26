export const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]';

/**
 * Remembers a focused element and returns a function that brings the focus back to it. If the
 * element was removed meanwhile, for example with its row, the next control on the page gets it.
 */
export function rememberFocus(element: Element | null): () => void {
  if (!(element instanceof HTMLElement) || element === document.body) return () => {};
  const isAfter = (other: Element) =>
    Boolean(element.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING);
  const others = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (other) => other !== element && !element.contains(other)
  );
  const next = others.filter(isAfter);
  const previous = others.filter((other) => !isAfter(other)).reverse();
  return () => {
    const target = element.isConnected
      ? element
      : [...next, ...previous].find((other) => other.isConnected && other.offsetParent !== null);
    target?.focus({ preventScroll: true });
  };
}
