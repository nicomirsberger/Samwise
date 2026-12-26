export type HourKind = 'missed' | 'registered' | 'planned' | 'buffer' | 'free';
export type HourSegment = { kind: HourKind; hours: number };
export type HourCell = { kind: HourKind; over: boolean };

/**
 * One cell per hour. Parts of an hour are rounded along the running total, so the number of
 * cells always matches the rounded sum. Cells from `limit` on are over it.
 */
export function hourCells(segments: HourSegment[], limit: number): HourCell[] {
  const cells: HourCell[] = [];
  let sum = 0;
  for (const { kind, hours } of segments) {
    sum += Math.max(0, hours);
    while (cells.length < Math.round(sum)) cells.push({ kind, over: cells.length >= limit });
  }
  return cells;
}
