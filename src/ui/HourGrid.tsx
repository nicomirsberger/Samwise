import { useLayoutEffect, useRef, useState } from 'react';
import { hourCells, type HourKind, type HourSegment } from './hourCells';

const SIZE = 18;

function Cell({ kind, over, x, y }: { kind: HourKind; over: boolean; x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        x=".5"
        y=".5"
        width={SIZE}
        height={SIZE}
        className={over ? 'fill-blatt stroke-rotstift' : kind === 'free' ? 'fill-blatt stroke-bleistift' : 'fill-blatt stroke-kaestchen'}
      />
      {kind === 'missed' && (
        <path
          d="M4 4l11 11m0-11l-11 11"
          strokeWidth="2.4"
          strokeLinecap="round"
          className="stroke-rotstift"
        />
      )}
      {kind === 'registered' && (
        <path
          d="M4 15l11-11"
          strokeWidth="2.4"
          strokeLinecap="round"
          className="stroke-rotstift"
        />
      )}
      {kind === 'planned' && (
        <rect
          x={over ? 6.5 : 2.5}
          y={over ? 6.5 : 2.5}
          width={over ? 6 : 14}
          height={over ? 6 : 14}
          className="fill-tinte"
        />
      )}
      {kind === 'buffer' && (
        <path d="M3 9l6-6M3 16l13-13M10 16l6-6" strokeWidth="1.3" className="stroke-bleistift" />
      )}
    </g>
  );
}

/** The sign of one kind of hour, for the legend. */
export function HourSign({ kind }: { kind: HourKind }) {
  return (
    <svg width={SIZE + 1} height={SIZE + 1} aria-hidden="true" className="shrink-0">
      <Cell kind={kind} over={false} x={0} y={0} />
    </svg>
  );
}

interface HourGridProps {
  /** In the order they are drawn. */
  segments: HourSegment[];
  /** Allowed hours. What lies beyond is framed in red. */
  limit: number;
  /** Says the same in words, with all numbers. */
  label: string;
}

/** One square per hour, on squared paper. */
export function HourGrid({ segments, limit, label }: HourGridProps) {
  const box = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(18);

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => {
      if (element.clientWidth > 0) {
        setColumns(Math.max(1, Math.floor((element.clientWidth - 1) / SIZE)));
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const cells = hourCells(segments, limit);
  // Pale lines first, so that they never cover the edge of a free hour.
  const order = cells
    .map((cell, index) => ({ ...cell, index }))
    .sort((a, b) => Number(a.kind === 'free' || a.over) - Number(b.kind === 'free' || b.over));

  return (
    <div ref={box}>
      <svg
        role="img"
        aria-label={label}
        width={columns * SIZE + 1}
        height={Math.ceil(cells.length / columns) * SIZE + 1}
        className="-mb-px block"
      >
        {order.map(({ kind, over, index }) => (
          <Cell
            key={index}
            kind={kind}
            over={over}
            x={(index % columns) * SIZE}
            y={Math.floor(index / columns) * SIZE}
          />
        ))}
      </svg>
    </div>
  );
}
