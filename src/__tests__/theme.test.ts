import { describe, expect, it } from 'vitest';
import { resolveIsDark } from '../hooks/useTheme';

describe('theme mode resolution', () => {
  it('resolves explicit dark and light modes regardless of system preference', () => {
    expect(resolveIsDark('dark', false)).toBe(true);
    expect(resolveIsDark('dark', true)).toBe(true);
    expect(resolveIsDark('light', false)).toBe(false);
    expect(resolveIsDark('light', true)).toBe(false);
  });

  it('follows system preference when mode is system', () => {
    expect(resolveIsDark('system', true)).toBe(true);
    expect(resolveIsDark('system', false)).toBe(false);
  });
});
