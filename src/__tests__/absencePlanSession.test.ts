import { describe, expect, it } from 'vitest';
import type { AbsencePlan } from '../domain/absencePlanner';
import {
  openAbsencePlanSession,
  type AbsencePlanAnswer,
  type AbsencePlanView,
} from '../services/absencePlanSession';

const storedPlan = {
  ownerId: 'u1',
  planned: [{ id: 'a', startDate: '2027-01-18', endDate: '2027-01-18' }],
  sickBufferHours: 20,
  lastSchoolDay: '2027-07-23',
  updatedAt: '2027-01-10T10:00:00Z',
};

const server = (data: unknown): AbsencePlanAnswer => ({
  data,
  fromCache: false,
  hasPendingWrites: false,
});

/** A session whose store answers, fails and saves only when the test says so. */
function open() {
  const views: AbsencePlanView[] = [];
  const saves: { plan: AbsencePlan; succeed: () => void; fail: () => void }[] = [];
  let answer!: (a: AbsencePlanAnswer) => void;
  let loadError!: () => void;
  let listening = true;
  const session = openAbsencePlanSession({
    ownerId: 'u1',
    subscribe: (onAnswer, onError) => {
      answer = onAnswer;
      loadError = onError;
      return () => {
        listening = false;
      };
    },
    save: (plan) =>
      new Promise((resolve, reject) => {
        saves.push({ plan, succeed: resolve, fail: () => reject(new Error('denied')) });
      }),
    onChange: (view) => views.push(view),
  });
  return {
    session,
    saves,
    views,
    answer,
    loadError,
    view: () => views.at(-1),
    isListening: () => listening,
  };
}

describe('openAbsencePlanSession', () => {
  it('saves nothing before the stored plan is known', async () => {
    const { session, saves, views } = open();
    expect(await session.update({ sickBufferHours: 5 })).toBe(false);
    expect(saves).toEqual([]);
    expect(views).toEqual([]);
  });

  it('is not made ready by an empty answer from the cache', async () => {
    const { session, saves, views, answer, view } = open();
    answer({ data: null, fromCache: true, hasPendingWrites: false });
    expect(views).toEqual([]);
    expect(await session.update({ sickBufferHours: 5 })).toBe(false);
    expect(saves).toEqual([]);

    answer(server(null));
    expect(view()).toMatchObject({ ready: true, error: null, plan: { planned: [] } });
  });

  it('is made ready by a plan from the cache', () => {
    const { answer, view } = open();
    answer({ data: storedPlan, fromCache: true, hasPendingWrites: false });
    expect(view()).toEqual({ plan: storedPlan, ready: true, error: null });
  });

  it('blocks saving after a permission error, even if the plan was known', async () => {
    const early = open();
    early.loadError();
    expect(early.view()).toMatchObject({
      ready: false,
      error: 'Planung konnte nicht geladen werden.',
    });
    expect(await early.session.update({ sickBufferHours: 5 })).toBe(false);

    const late = open();
    late.answer(server(storedPlan));
    late.loadError();
    expect(late.view()?.ready).toBe(false);
    expect(await late.session.update({ sickBufferHours: 5 })).toBe(false);
    expect([...early.saves, ...late.saves]).toEqual([]);
  });

  it('shows a change at once and falls back to the stored plan if saving fails', async () => {
    const { session, saves, answer, view } = open();
    answer(server(storedPlan));
    const result = session.update({ planned: [], sickBufferHours: 5 });
    expect(view()?.plan).toMatchObject({ planned: [], sickBufferHours: 5 });
    // The listener reports the change before the server has decided on it.
    answer({ data: saves[0].plan, fromCache: false, hasPendingWrites: true });

    saves[0].fail();
    expect(await result).toBe(false);
    expect(view()).toEqual({
      plan: storedPlan,
      ready: true,
      error: 'Planung konnte nicht gespeichert werden.',
    });
  });

  it('falls back to the last change that was saved', async () => {
    const { session, saves, answer, view } = open();
    answer(server(storedPlan));
    const first = session.update({ sickBufferHours: 5 });
    saves[0].succeed();
    expect(await first).toBe(true);

    const second = session.update({ sickBufferHours: 9 });
    expect(view()?.error).toBeNull();
    saves[1].fail();
    expect(await second).toBe(false);
    expect(view()?.plan.sickBufferHours).toBe(5);
  });

  it('builds a change on one that is still being saved', async () => {
    const { session, saves, answer, view } = open();
    answer(server(storedPlan));
    const first = session.update({ sickBufferHours: 5 });
    const second = session.update({ lastSchoolDay: null });
    expect(saves[1].plan).toMatchObject({ sickBufferHours: 5, lastSchoolDay: null });

    saves[0].fail();
    expect(await first).toBe(false);
    saves[1].succeed();
    expect(await second).toBe(true);
    expect(view()).toMatchObject({
      plan: { sickBufferHours: 5, lastSchoolDay: null },
      error: null,
    });
  });

  it('shows nothing more once closed', async () => {
    const { session, saves, views, answer, isListening } = open();
    answer(server(storedPlan));
    const running = session.update({ sickBufferHours: 5 });
    const shown = views.length;
    session.close();
    expect(isListening()).toBe(false);

    answer(server(null));
    saves[0].succeed();
    expect(await running).toBe(true);
    expect(views).toHaveLength(shown);
    expect(await session.update({ sickBufferHours: 7 })).toBe(false);
    expect(saves).toHaveLength(1);
  });
});
