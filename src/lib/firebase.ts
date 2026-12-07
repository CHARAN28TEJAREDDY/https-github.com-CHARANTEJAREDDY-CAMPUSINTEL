import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(
  app,
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId || '(default)',
);
export const auth = getAuth(app);

export const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.readonly',
] as const;

// Ordinary Google Sign-In provider (basic profile & email ONLY — never triggers restricted scope errors)
const basicGoogleProvider = new GoogleAuthProvider();
basicGoogleProvider.setCustomParameters({ prompt: 'select_account' });

// Optional Gmail Workspace provider (only invoked when user explicitly connects Gmail in Outreach Studio)
const gmailGoogleProvider = new GoogleAuthProvider();
for (const scope of GMAIL_SCOPES) {
  gmailGoogleProvider.addScope(scope);
}
gmailGoogleProvider.setCustomParameters({ prompt: 'consent select_account' });

// Strictly in-memory OAuth access token cache (never localStorage or sessionStorage)
let cachedGmailAccessToken: string | null = null;
let isSigningIn = false;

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
    providerInfo?: Array<{ providerId?: string | null; email?: string | null }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<{
  connected: boolean;
  reason?: string;
}> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { connected: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('client is offline') || msg.includes('Failed to get document')) {
      return { connected: false, reason: 'Firestore unreachable or offline' };
    }
    // Permission denied on /test/connection still proves live network connectivity to Firestore!
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      return { connected: true };
    }
    return { connected: false, reason: msg };
  }
}

export interface OAuthConnectError {
  code: string;
  message: string;
  is403TestingMode: boolean;
  isPopupBlocked: boolean;
}

export function parseGoogleOAuthError(err: unknown): OAuthConnectError {
  const code = String((err as { code?: string })?.code || '');
  const message = err instanceof Error ? err.message : String(err);
  const lower = `${code} ${message}`.toLowerCase();

  const is403TestingMode =
    lower.includes('403') ||
    lower.includes('access_denied') ||
    lower.includes('access blocked') ||
    lower.includes('unverified') ||
    lower.includes('insufficientpermissions') ||
    lower.includes('org_internal') ||
    lower.includes('unauthorized-domain');

  const isPopupBlocked =
    lower.includes('popup-blocked') ||
    lower.includes('popup-closed-by-user') ||
    lower.includes('cancelled-popup-request');

  return {
    code: code || (is403TestingMode ? '403_ACCESS_BLOCKED' : 'OAUTH_ERROR'),
    message,
    is403TestingMode,
    isPopupBlocked,
  };
}

export function subscribeFirebaseAuth(
  callback: (state: { ready: boolean; user: User | null; accessToken: string | null }) => void,
) {
  // Handle redirect completion if signInWithRedirect was triggered as a popup fallback
  getRedirectResult(auth).catch(() => undefined);

  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedGmailAccessToken = null;
      callback({ ready: true, user: null, accessToken: null });
      return;
    }
    callback({
      ready: true,
      user,
      accessToken: isSigningIn ? cachedGmailAccessToken : cachedGmailAccessToken,
    });
  });
}

export async function signInWithOrdinaryGoogle(): Promise<{
  user: User;
}> {
  try {
    const result = await signInWithPopup(auth, basicGoogleProvider);
    return { user: result.user };
  } catch (err) {
    const code = String((err as { code?: string })?.code || '');
    if (code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, basicGoogleProvider);
    }
    throw err;
  }
}

export async function signInWithGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, gmailGoogleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedGmailAccessToken = credential?.accessToken ?? null;
    return { user: result.user, accessToken: cachedGmailAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getCachedGmailToken(): string | null {
  return cachedGmailAccessToken;
}

export function clearCachedGmailToken(): void {
  cachedGmailAccessToken = null;
}

export async function signOutFirebase(): Promise<void> {
  cachedGmailAccessToken = null;
  await signOut(auth);
}

export const firebaseProjectMeta = {
  projectId: firebaseConfig.projectId,
  firestoreDatabaseId: (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId || '(default)',
  oAuthClientId: (firebaseConfig as { oAuthClientId?: string }).oAuthClientId || '',
};
