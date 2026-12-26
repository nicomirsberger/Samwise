import type { User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { useCallback, useEffect, useRef, useState } from 'react';
import { saveAbsencePlan } from '../services/absencePlanRepository';
import {
  emptyAbsencePlanView,
  openAbsencePlanSession,
  type AbsencePlanPatch,
  type AbsencePlanSession,
  type AbsencePlanView,
} from '../services/absencePlanSession';
import { db, isFirebaseConfigured } from '../services/firebase';
import { OperationType, handleFirestoreError } from '../services/firestoreErrors';
import { loadLocalAbsencePlan } from '../services/localStore';

const LOCAL_OWNER_ID = 'local';

export function useAbsencePlan(user: User | null) {
  const isLocalMode = !isFirebaseConfigured;
  const ownerId = isLocalMode ? LOCAL_OWNER_ID : (user?.uid ?? '');

  const [state, setState] = useState<AbsencePlanView>(() => emptyAbsencePlanView(ownerId));
  /** Replaced on user change, so late answers are ignored. */
  const sessionRef = useRef<AbsencePlanSession | null>(null);

  useEffect(() => {
    sessionRef.current = null;
    setState(emptyAbsencePlanView(ownerId));
    if (!ownerId) return;

    const session = openAbsencePlanSession({
      ownerId,
      subscribe: (onAnswer, onError) => {
        if (isLocalMode || !db) {
          onAnswer({ data: loadLocalAbsencePlan(), fromCache: false, hasPendingWrites: false });
          return () => {};
        }
        return onSnapshot(
          doc(db, 'absencePlans', ownerId),
          // Needed to hear the server confirm what the cache already said.
          { includeMetadataChanges: true },
          (snap) => onAnswer({ data: snap.exists() ? snap.data() : null, ...snap.metadata }),
          (err) => {
            onError();
            try {
              handleFirestoreError(err, OperationType.GET, `absencePlans/${ownerId}`);
            } catch {
              // Already logged; the error text is what the user sees.
            }
          }
        );
      },
      save: saveAbsencePlan,
      onChange: setState,
    });
    sessionRef.current = session;
    return session.close;
  }, [ownerId, isLocalMode]);

  const update = useCallback(
    async (patch: AbsencePlanPatch): Promise<boolean> => {
      const session = sessionRef.current;
      return session?.ownerId === ownerId ? session.update(patch) : false;
    },
    [ownerId]
  );

  // Until the effect has run for a new owner, the state still holds the previous one.
  const current = state.plan.ownerId === ownerId ? state : emptyAbsencePlanView(ownerId);

  return { plan: current.plan, ready: current.ready, error: current.error, update };
}
