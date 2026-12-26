import type { ReactNode } from 'react';

interface EmptyStateProps {
  title: string;
  /** What to do next. */
  children: ReactNode;
  /** Buttons. */
  actions?: ReactNode;
}

export function EmptyState({ title, children, actions }: EmptyStateProps) {
  return (
    <section className="max-w-xl px-seite py-[18px]">
      <h2 className="text-titel">{title}</h2>
      <p className="mt-1 text-pretty">{children}</p>
      {actions && <div className="mt-[18px] flex flex-wrap gap-2.5">{actions}</div>}
    </section>
  );
}
