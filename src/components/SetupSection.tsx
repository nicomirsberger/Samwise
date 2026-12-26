import type { ReactNode } from 'react';

interface SetupSectionProps {
  title: string;
  intro?: ReactNode;
  /** An `Info` next to the title. */
  info?: ReactNode;
  /** Target of the shortcuts at the top of the page. */
  id?: string;
  children?: ReactNode;
}

export function SetupSection({ title, intro, info, id, children }: SetupSectionProps) {
  return (
    <section
      id={id}
      tabIndex={id ? -1 : undefined}
      className="scroll-mt-2 px-seite py-[18px] focus:outline-none"
    >
      <div className="flex flex-wrap items-center">
        <h2 className="text-titel">{title}</h2>
        {info}
      </div>
      {intro && <div className="mt-1 max-w-[62ch] text-pretty">{intro}</div>}
      {children && <div className="mt-3 space-y-3">{children}</div>}
    </section>
  );
}
