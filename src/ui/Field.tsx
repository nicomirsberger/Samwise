import type { ReactNode } from 'react';
import { cx } from './cx';
import { Highlight } from './Highlight';

interface FieldProps {
  label: ReactNode;
  /** Shown under the control. */
  hint?: ReactNode;
  /** What is wrong and how to fix it. */
  error?: string | null;
  className?: string;
  /** One input, select or textarea. Its look comes from index.css, so it needs no classes. */
  children: ReactNode;
}

export function Field({ label, hint, error, className, children }: FieldProps) {
  return (
    <div className={cx('min-w-0', className)}>
      <label className="block">
        <span className="block bg-blatt pb-1 text-klein font-semibold">{label}</span>
        {children}
      </label>
      {hint && <p className="bg-blatt pt-1 text-klein">{hint}</p>}
      {error && (
        <p role="alert" className="mt-1.5">
          <Highlight>{error}</Highlight>
        </p>
      )}
    </div>
  );
}
