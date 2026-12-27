/**
 * Lightweight Firebase Auth + Google Drive OAuth helper.
 * Intentionally excludes `firebase/firestore` so Google Drive media sync never
 * downloads the full Firestore SDK bundle.
 */
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

export const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);

export const SCOPES = [
  'https://www.googleapis.com/auth/drive.appdata',
] as const;

export const googleProvider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  googleProvider.addScope(scope);
}
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Cache Google Drive OAuth access token strictly in memory (never in localStorage/sessionStorage)
let cachedDriveAccessToken: string | null = null;
const driveTokenListeners = new Set<(token: string | null) => void>();

function setCachedDriveAccessToken(token: string | null): void {
  cachedDriveAccessToken = token;
  for (const listener of driveTokenListeners) {
    listener(token);
  }
}

onAuthStateChanged(auth, (user) => {
  if (!user && cachedDriveAccessToken !== null) {
    setCachedDriveAccessToken(null);
  }
});

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function clearDriveAccessToken(): void {
  if (cachedDriveAccessToken !== null) {
    setCachedDriveAccessToken(null);
  }
}

export function subscribeDriveAccessToken(
  listener: (token: string | null) => void,
): () => void {
  driveTokenListeners.add(listener);
  return () => {
    driveTokenListeners.delete(listener);
  };
}

export async function signInWithGoogle(): Promise<{ user: User; accessToken: string | null }> {
  const result = await signInWithPopup(auth, googleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken ?? null;
  if (accessToken) {
    setCachedDriveAccessToken(accessToken);
  }
  return { user: result.user, accessToken };
}

export async function connectGoogleDrive(): Promise<{ user: User; accessToken: string }> {
  const result = await signInWithPopup(auth, googleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken ?? null;
  if (!accessToken) {
    throw new Error('Could not obtain Google Drive access token. Please try again.');
  }
  setCachedDriveAccessToken(accessToken);
  return { user: result.user, accessToken };
}

export async function signOutFromCloud(): Promise<void> {
  setCachedDriveAccessToken(null);
  await signOut(auth);
}
