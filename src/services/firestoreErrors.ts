import { auth } from './firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

export function firestoreErrorCode(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : 'unknown';
}

/** Keeps the code of Firestore, so that the app can say why nothing was saved. */
export class FirestoreSaveError extends Error {
  constructor(
    message: string,
    readonly code: string
  ) {
    super(message);
  }
}

const REASONS: Record<string, string> = {
  'permission-denied': 'Die Datenbank hat die Änderung abgelehnt.',
  unauthenticated: 'Deine Anmeldung ist abgelaufen. Melde dich im Setup ab und wieder an.',
  unavailable: 'Die Datenbank ist gerade nicht erreichbar. Prüfe deine Internetverbindung.',
  'resource-exhausted': 'Das Tageslimit der Datenbank ist erreicht. Morgen geht es wieder.',
  'not-found': 'Dieser Eintrag ist in der Datenbank nicht mehr vorhanden. Lade die Seite neu.',
};

export function saveErrorText(error: unknown): string {
  const code = firestoreErrorCode(error);
  const reason = REASONS[code] ?? 'Bitte versuche es noch einmal.';
  return `Nicht gespeichert. ${reason} (Fehler: ${code})`;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const u = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid,
      email: u?.email,
      emailVerified: u?.emailVerified,
      isAnonymous: u?.isAnonymous,
      tenantId: u?.tenantId,
      providerInfo:
        u?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new FirestoreSaveError(JSON.stringify(errInfo), firestoreErrorCode(error));
}
