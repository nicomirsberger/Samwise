import { doc, setDoc } from 'firebase/firestore';
import type { AbsencePlan, PlannedAbsence } from '../domain/absencePlanner';
import { db } from './firebase';
import { OperationType, handleFirestoreError } from './firestoreErrors';
import { clampFinite } from './gradeRepository';
import { saveLocalAbsencePlan } from './localStore';

const MAX_PLANNED = 60;
const MAX_ID_LENGTH = 64;
const DEFAULT_SICK_BUFFER_HOURS = 30;
const MAX_SICK_BUFFER_HOURS = 400;

/** A date that exists, written `YYYY-MM-DD`: `2027-02-30` is not one. */
function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(value);
}

function sanitizePlanned(raw: unknown): PlannedAbsence | null {
  const { id, startDate, endDate } = (raw ?? {}) as Record<string, unknown>;
  if (typeof id !== 'string' || id.length === 0 || id.length > MAX_ID_LENGTH) return null;
  if (!isIsoDate(startDate) || !isIsoDate(endDate) || endDate < startDate) return null;
  return { id, startDate, endDate };
}

export function sanitizeAbsencePlan(ownerId: string, raw: unknown): AbsencePlan {
  const data = (raw ?? {}) as Record<string, unknown>;
  const planned = Array.isArray(data.planned) ? data.planned : [];
  return {
    ownerId,
    planned: planned
      .map(sanitizePlanned)
      .filter((item): item is PlannedAbsence => item !== null)
      .slice(0, MAX_PLANNED),
    sickBufferHours: Math.round(
      clampFinite(
        typeof data.sickBufferHours === 'number' ? data.sickBufferHours : NaN,
        0,
        MAX_SICK_BUFFER_HOURS,
        DEFAULT_SICK_BUFFER_HOURS
      )
    ),
    lastSchoolDay: isIsoDate(data.lastSchoolDay) ? data.lastSchoolDay : null,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt.slice(0, 40) : '',
  };
}

export async function saveAbsencePlan(plan: AbsencePlan): Promise<void> {
  if (!db) {
    if (!saveLocalAbsencePlan(plan)) {
      throw new Error('Local storage rejected the absence plan.');
    }
    return;
  }

  try {
    await setDoc(doc(db, 'absencePlans', plan.ownerId), plan);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `absencePlans/${plan.ownerId}`);
  }
}
