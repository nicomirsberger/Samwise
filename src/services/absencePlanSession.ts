import type { AbsencePlan } from '../domain/absencePlanner';
import { sanitizeAbsencePlan } from './absencePlanRepository';

const LOAD_ERROR = 'Planung konnte nicht geladen werden.';
const SAVE_ERROR = 'Planung konnte nicht gespeichert werden.';

export type AbsencePlanPatch = Partial<
  Pick<AbsencePlan, 'planned' | 'sickBufferHours' | 'lastSchoolDay'>
>;

export type AbsencePlanView = {
  plan: AbsencePlan;
  /** Whether the stored plan is known. Nothing may be saved before. */
  ready: boolean;
  error: string | null;
};

/** One answer of the store; `data` is null if there is no document. */
export type AbsencePlanAnswer = {
  data: unknown;
  fromCache: boolean;
  hasPendingWrites: boolean;
};

interface AbsencePlanSessionOptions {
  ownerId: string;
  /** Starts listening and returns the function that stops it. */
  subscribe: (
    onAnswer: (answer: AbsencePlanAnswer) => void,
    onError: () => void
  ) => () => void;
  save: (plan: AbsencePlan) => Promise<void>;
  onChange: (view: AbsencePlanView) => void;
}

export interface AbsencePlanSession {
  ownerId: string;
  /** Resolves to false if the change was not saved. */
  update: (patch: AbsencePlanPatch) => Promise<boolean>;
  /** Stops listening; late answers and saves change nothing on screen any more. */
  close: () => void;
}

export function emptyAbsencePlanView(ownerId: string): AbsencePlanView {
  return { plan: sanitizeAbsencePlan(ownerId, null), ready: false, error: null };
}

/** Loading and saving the plan of one owner, without React. */
export function openAbsencePlanSession({
  ownerId,
  subscribe,
  save,
  onChange,
}: AbsencePlanSessionOptions): AbsencePlanSession {
  let view = emptyAbsencePlanView(ownerId);
  /** Last plan known to be stored: what a failed save falls back to. */
  let stored = view.plan;
  /** Includes changes still being saved: what the next change builds on. */
  let shown = view.plan;
  let pending = 0;
  let closed = false;

  const show = (patch: Partial<AbsencePlanView>) => {
    if (closed) return;
    view = { ...view, ...patch };
    onChange(view);
  };

  const unsubscribe = subscribe(
    ({ data, fromCache, hasPendingWrites }) => {
      // Offline, "no document" only means "not in the cache": wait for the server.
      if (data === null && fromCache && !hasPendingWrites) return;
      const plan = sanitizeAbsencePlan(ownerId, data);
      // While a save is running, only confirmed data may replace the fallback.
      if (pending === 0 || !hasPendingWrites) stored = plan;
      if (pending === 0) shown = plan;
      show({ plan: shown, ready: true });
    },
    () => show({ ready: false, error: LOAD_ERROR })
  );

  return {
    ownerId,
    update: async (patch) => {
      if (closed || !view.ready) return false;

      const next = sanitizeAbsencePlan(ownerId, {
        ...shown,
        ...patch,
        updatedAt: new Date().toISOString(),
      });
      shown = next;
      pending += 1;
      show({ plan: next, error: null });

      let saved = true;
      try {
        await save(next);
        stored = next;
      } catch {
        saved = false;
      }
      pending -= 1;
      if (pending === 0) shown = stored;
      // A later save that succeeds contains this change too, so it clears the error.
      show({ plan: shown, error: saved ? null : SAVE_ERROR });
      return saved;
    },
    close: () => {
      closed = true;
      unsubscribe();
    },
  };
}
