import { describe, expect, it } from 'vitest';
import { isListLoaded } from '../domain/listLoaded';

/** One entry per document: true while the server has not confirmed it. */
const snap = (fromCache: boolean, ...pending: boolean[]) => ({
  metadata: { fromCache },
  docs: pending.map((hasPendingWrites) => ({ metadata: { hasPendingWrites } })),
});

describe('isListLoaded', () => {
  it('does not trust an empty answer from the cache', () => {
    expect(isListLoaded(snap(true), 'a', 'a')).toBe(false);
  });

  it('trusts an empty answer from the server', () => {
    expect(isListLoaded(snap(false), 'a', 'a')).toBe(true);
  });

  it('trusts a server answer that already shows a local write', () => {
    expect(isListLoaded(snap(false, true), 'a', 'a')).toBe(true);
  });

  it('does not count a cache answer made only of unconfirmed local writes', () => {
    expect(isListLoaded(snap(true, true, true), 'a', 'a')).toBe(false);
  });

  it('counts a cache answer that holds documents the server has confirmed', () => {
    expect(isListLoaded(snap(true, false, true), 'a', 'a')).toBe(true);
  });

  it('never counts for another account', () => {
    expect(isListLoaded(snap(false, false), 'a', 'b')).toBe(false);
    expect(isListLoaded(snap(false, false), 'a', undefined)).toBe(false);
  });
});
