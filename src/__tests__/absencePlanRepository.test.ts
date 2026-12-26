import { afterEach, describe, expect, it, vi } from 'vitest';
import { sanitizeAbsencePlan, saveAbsencePlan } from '../services/absencePlanRepository';
import { loadLocalAbsencePlan, saveLocalAbsencePlan } from '../services/localStore';

vi.mock('../services/firebase', () => ({ db: null, auth: null, isFirebaseConfigured: false }));

const entry = (id: string, startDate: string, endDate = startDate) => ({ id, startDate, endDate });

function stubStorage(setItem?: () => void) {
  const store = new Map<string, string>();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: setItem ?? ((key: string, value: string) => void store.set(key, value)),
    },
  });
  return store;
}

afterEach(() => vi.unstubAllGlobals());

describe('sanitizeAbsencePlan', () => {
  it('fills an empty input with the default plan', () => {
    for (const raw of [undefined, null, {}, 'x']) {
      expect(sanitizeAbsencePlan('u1', raw)).toEqual({
        ownerId: 'u1',
        planned: [],
        sickBufferHours: 30,
        lastSchoolDay: null,
        updatedAt: '',
      });
    }
  });

  it('takes the owner from the argument and drops unknown fields', () => {
    const plan = sanitizeAbsencePlan('u1', {
      ownerId: 'u2',
      extra: true,
      planned: [{ ...entry('a', '2027-03-01'), note: 'x' }],
      updatedAt: '2027-01-02T10:00:00.000Z',
    });
    expect(plan).toEqual({
      ownerId: 'u1',
      planned: [entry('a', '2027-03-01')],
      sickBufferHours: 30,
      lastSchoolDay: null,
      updatedAt: '2027-01-02T10:00:00.000Z',
    });
  });

  it('keeps at most 60 entries', () => {
    const planned = Array.from({ length: 61 }, (_, i) => entry(`p${i}`, '2027-03-01'));
    const result = sanitizeAbsencePlan('u1', { planned }).planned;
    expect(result).toHaveLength(60);
    expect(result[59].id).toBe('p59');
  });

  it('drops reversed, impossible and malformed entries', () => {
    const planned = [
      entry('ok', '2027-03-01', '2027-03-02'),
      entry('reversed', '2027-03-02', '2027-03-01'),
      entry('no-such-day', '2027-02-30'),
      entry('german', '01.03.2027'),
      entry('bad-end', '2027-03-01', '2027-13-01'),
      entry('', '2027-03-01'),
      entry('x'.repeat(65), '2027-03-01'),
      { id: 7, startDate: '2027-03-01', endDate: '2027-03-01' },
      { id: 'no-end', startDate: '2027-03-01' },
      null,
    ];
    expect(sanitizeAbsencePlan('u1', { planned }).planned).toEqual([
      entry('ok', '2027-03-01', '2027-03-02'),
    ]);
  });

  it('rounds and clamps the sick buffer', () => {
    const buffer = (sickBufferHours: unknown) =>
      sanitizeAbsencePlan('u1', { sickBufferHours }).sickBufferHours;
    expect(buffer(-5)).toBe(0);
    expect(buffer(999)).toBe(400);
    expect(buffer(12.6)).toBe(13);
    expect(buffer(0)).toBe(0);
    expect(buffer('12')).toBe(30);
    expect(buffer(NaN)).toBe(30);
  });

  it('accepts only a real ISO date as last school day', () => {
    const day = (lastSchoolDay: unknown) =>
      sanitizeAbsencePlan('u1', { lastSchoolDay }).lastSchoolDay;
    expect(day('2027-05-14')).toBe('2027-05-14');
    expect(day('14.05.2027')).toBeNull();
    expect(day('2027-04-31')).toBeNull();
  });
});

describe('local absence plan', () => {
  const plan = sanitizeAbsencePlan('local', {
    planned: [entry('a', '2027-03-01')],
    updatedAt: '2027-01-02T10:00:00.000Z',
  });

  it('is saved under its own key and read back', async () => {
    const store = stubStorage();
    expect(loadLocalAbsencePlan()).toBeNull();
    await saveAbsencePlan(plan);
    expect([...store.keys()]).toEqual(['samwise_local_absence_plan']);
    expect(loadLocalAbsencePlan()).toEqual(plan);
  });

  it('reports a failed write', async () => {
    stubStorage(() => {
      throw new Error('quota');
    });
    expect(saveLocalAbsencePlan(plan)).toBe(false);
    await expect(saveAbsencePlan(plan)).rejects.toThrow();
  });
});
