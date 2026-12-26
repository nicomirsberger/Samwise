import type { ReactNode } from 'react';
import { cx } from './cx';

/** The top of a page: one sentence that answers its most important question. */
export function PageHead({
  title,
  children,
  className,
}: {
  title: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('px-seite pt-3.5 pb-[18px]', className)}>
      <h1 className="text-satz text-balance wrap-break-word">{title}</h1>
      {children && <div className="mt-[9px] space-y-1.5 text-pretty">{children}</div>}
    </div>
  );
}
