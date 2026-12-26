import { describe, expect, it } from 'vitest';
import { hourCells } from '../ui/hourCells';

describe('hourCells', () => {
  it('draws one cell per hour in the given order', () => {
    const cells = hourCells([{ kind: 'missed', hours: 2 }, { kind: 'free', hours: 1 }], 3);
    expect(cells.map((c) => c.kind)).toEqual(['missed', 'missed', 'free']);
  });

  it('matches the rounded sum when hours are split', () => {
    const cells = hourCells(
      [{ kind: 'missed', hours: 1.4 }, { kind: 'planned', hours: 1.4 }, { kind: 'free', hours: 1.2 }],
      4
    );
    expect(cells).toHaveLength(4);
  });

  it('marks what lies beyond the limit and ignores negative hours', () => {
    const cells = hourCells([{ kind: 'planned', hours: 3 }, { kind: 'free', hours: -2 }], 2);
    expect(cells.map((c) => c.over)).toEqual([false, false, true]);
  });
});
