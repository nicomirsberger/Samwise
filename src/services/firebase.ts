import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut as firebaseSignOut,
  type Auth,
  type User,
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

interface FirebaseAppletConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
}

const configModules = import.meta.glob<
  { default?: FirebaseAppletConfig } & FirebaseAppletConfig
>('../../firebase-applet-config.json', { eager: true });

function isPlaceholderValue(value: string): boolean {
  return value.startsWith('YOUR_') || value.startsWith('your-');
}

function loadOptionalFirebaseConfig(): FirebaseAppletConfig | null {
  const mod = Object.values(configModules)[0];
  if (!mod || typeof mod !== 'object') return null;

  const candidate =
    mod.default && typeof mod.default === 'object' ? mod.default : mod;
  const apiKey = typeof candidate.apiKey === 'string' ? candidate.apiKey.trim() : '';
  const projectId =
    typeof candidate.projectId === 'string' ? candidate.projectId.trim() : '';

  if (
    !apiKey ||
    !projectId ||
    isPlaceholderValue(apiKey) ||
    isPlaceholderValue(projectId)
  ) {
    return null;
  }

  return candidate;
}

const firebaseConfig = loadOptionalFirebaseConfig();

export const isFirebaseConfigured: boolean = firebaseConfig !== null;
export const app: FirebaseApp | null = firebaseConfig
  ? initializeApp(firebaseConfig)
  : null;
export const db: Firestore | null =
  app && firebaseConfig
    ? firebaseConfig.firestoreDatabaseId
      ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
      : getFirestore(app)
    : null;
export const auth: Auth | null = app ? getAuth(app) : null;
export const googleProvider: GoogleAuthProvider | null = app
  ? new GoogleAuthProvider()
  : null;

/**
 * Firebase Auth authorizes `localhost`, not `127.0.0.1`.
 * Normalize loopback IPv4 before triggering Google Sign-In.
 */
export function normalizeLocalhostOrigin(): boolean {
  if (!isFirebaseConfigured) return false;
  if (typeof window === 'undefined') return false;
  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost';
    window.location.replace(standaloneUrl.toString());
    return true;
  }
  return false;
}

export function getStandaloneUrl(): string {
  if (typeof window === 'undefined') return '/';
  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost';
  }
  return standaloneUrl.toString();
}

export async function signInWithGoogle(): Promise<User> {
  if (!auth || !googleProvider) {
    throw new Error(
      'Firebase ist nicht konfiguriert. Samwise läuft im lokalen Browser-Modus.'
    );
  }
  if (normalizeLocalhostOrigin()) {
    throw new Error('redirecting-to-localhost');
  }
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  if (!auth) return;
  await firebaseSignOut(auth);
}
