import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  signInWithPopup,
  type Auth,
} from 'firebase/auth';
import { auth as sharedFirebaseAuth } from '../firebase';

const GOOGLE_LOGIN_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAYY7iTLwCM0PWF19G_0lC2H_w0jhy3RXc',
  authDomain: 'open-exam-ai.firebaseapp.com',
  databaseURL:
    'https://open-exam-ai-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'open-exam-ai',
  storageBucket: 'open-exam-ai.firebasestorage.app',
  messagingSenderId: '540802887310',
  appId: '1:540802887310:web:958922706860521adde3df',
  measurementId: 'G-NFJNT5T78H',
};

const GOOGLE_LOGIN_APP_NAME = 'open-exam-ai-google-login';

const googleLoginApp: FirebaseApp =
  getApps().find((a) => a.name === GOOGLE_LOGIN_APP_NAME) ??
  initializeApp(GOOGLE_LOGIN_FIREBASE_CONFIG, GOOGLE_LOGIN_APP_NAME);

export const googleLoginAuth: Auth = getAuth(googleLoginApp);
void setPersistence(googleLoginAuth, browserLocalPersistence).catch(() => {});

function getAccountFirebaseAuth(): Auth {
  return googleLoginAuth;
}

export interface GoogleAccountAuthResult {
  idToken: string;
  uid: string;
  email: string;
  name: string;
  photoUrl?: string;
}

export async function signInWithGoogleAccount(
  loginHintEmail?: string
): Promise<GoogleAccountAuthResult> {
  const auth = getAccountFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.addScope('email');
  provider.addScope('profile');

  const customParams: Record<string, string> = {
    prompt: 'select_account',
  };
  if (loginHintEmail && loginHintEmail.trim()) {
    customParams.login_hint = loginHintEmail.trim();
  }
  provider.setCustomParameters(customParams);

  try {
    const result = await signInWithPopup(auth, provider);
    const idToken = await result.user.getIdToken(true);
    const email = (result.user.email || '').trim().toLowerCase();
    if (!idToken || !email) {
      throw new Error('Google account did not provide a verified email address.');
    }
    return {
      idToken,
      uid: result.user.uid,
      email,
      name: (result.user.displayName || email.split('@')[0] || 'OpenExam User').trim(),
      photoUrl: result.user.photoURL || undefined,
    };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Google sign-in popup was closed before finishing.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Popup was blocked by your browser. Please allow popups and try again.');
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        `This domain (${window.location.hostname}) is not authorized in Firebase Auth (open-exam-ai) settings yet.`
      );
    }
    throw err instanceof Error ? err : new Error('Google authentication failed.');
  }
}

export async function signOutGoogleAccount(): Promise<void> {
  await Promise.allSettled([
    googleLoginAuth.signOut(),
    sharedFirebaseAuth.signOut(),
  ]);
}
