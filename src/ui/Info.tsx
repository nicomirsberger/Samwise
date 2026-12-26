import { useId, useState, type ReactNode } from 'react';

/**
 * A small "i" that opens an explanation under its row. The parent has to be `flex flex-wrap`, the
 * text then takes a line of its own.
 */
export function Info({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
        // The touch area is larger than the row is high.
        className="-my-2.5 inline-grid size-11 shrink-0 place-items-center text-tinte"
      >
        <span
          aria-hidden="true"
          className="grid size-5 place-items-center rounded-full border-[1.5px] border-current text-[13px]/none font-bold"
        >
          i
        </span>
      </button>
      {open && (
        <span id={id} className="block basis-full pb-1 text-klein font-normal text-pretty">
          {children}
        </span>
      )}
    </>
  );
}
