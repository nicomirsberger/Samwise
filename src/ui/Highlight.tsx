import type { ReactNode } from 'react';

/** Marked in yellow: a real warning, always a sentence that says what is wrong. */
export function Highlight({ children }: { children: ReactNode }) {
  return (
    <mark className="-ml-[5px] bg-marker box-decoration-clone px-[5px] py-px font-semibold wrap-break-word text-auf-marker">
      {children}
    </mark>
  );
}
