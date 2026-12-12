import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type Auth,
  type User,
} from 'firebase/auth';
import { auth as sharedFirebaseAuth } from '../firebase';

export const CLASSROOM_SCOPES = [
  'https://www.googleapis.com/auth/classroom.addons.student',
  'https://www.googleapis.com/auth/classroom.addons.teacher',
  'https://www.googleapis.com/auth/classroom.announcements',
  'https://www.googleapis.com/auth/classroom.announcements.readonly',
  'https://www.googleapis.com/auth/classroom.courses',
  'https://www.googleapis.com/auth/classroom.courses.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.me',
  'https://www.googleapis.com/auth/classroom.coursework.me.readonly',
  'https://www.googleapis.com/auth/classroom.coursework.students',
  'https://www.googleapis.com/auth/classroom.coursework.students.readonly',
  'https://www.googleapis.com/auth/classroom.courseworkmaterials',
  'https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly',
  'https://www.googleapis.com/auth/classroom.guardianlinks.me.readonly',
  'https://www.googleapis.com/auth/classroom.guardianlinks.students',
  'https://www.googleapis.com/auth/classroom.guardianlinks.students.readonly',
  'https://www.googleapis.com/auth/classroom.profile.emails',
  'https://www.googleapis.com/auth/classroom.profile.photos',
  'https://www.googleapis.com/auth/classroom.push-notifications',
  'https://www.googleapis.com/auth/classroom.rosters',
  'https://www.googleapis.com/auth/classroom.rosters.readonly',
  'https://www.googleapis.com/auth/classroom.student-submissions.me.readonly',
  'https://www.googleapis.com/auth/classroom.student-submissions.students.readonly',
  'https://www.googleapis.com/auth/classroom.topics',
  'https://www.googleapis.com/auth/classroom.topics.readonly',
] as const;

export const TASKS_SCOPES = [
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/tasks.readonly',
] as const;

export const CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/calendar.acls',
  'https://www.googleapis.com/auth/calendar.acls.readonly',
  'https://www.googleapis.com/auth/calendar.app.created',
  'https://www.googleapis.com/auth/calendar.calendarlist',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.calendars',
  'https://www.googleapis.com/auth/calendar.calendars.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.events.freebusy',
  'https://www.googleapis.com/auth/calendar.events.owned',
  'https://www.googleapis.com/auth/calendar.events.owned.readonly',
  'https://www.googleapis.com/auth/calendar.events.public.readonly',
  'https://www.googleapis.com/auth/calendar.events.readonly',
  'https://www.googleapis.com/auth/calendar.freebusy',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.settings.readonly',
] as const;

export const DOCS_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/documents.readonly',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
] as const;

export const WORKSPACE_SCOPES = [
  ...CLASSROOM_SCOPES,
  ...TASKS_SCOPES,
  ...CALENDAR_SCOPES,
  ...DOCS_DRIVE_SCOPES,
] as const;

let googleProviderInstance: GoogleAuthProvider | null = null;

// Access token is kept strictly in memory (never localStorage or sessionStorage).
let cachedAccessToken: string | null = null;
let isSigningIn = false;
const tokenListeners = new Set<(token: string | null, user: User | null) => void>();

function notifyTokenListeners(token: string | null, user: User | null) {
  for (const listener of tokenListeners) {
    try {
      listener(token, user);
    } catch {
      // Ignore listener errors
    }
  }
}

export function subscribeWorkspaceToken(
  listener: (token: string | null, user: User | null) => void
): () => void {
  tokenListeners.add(listener);
  return () => {
    tokenListeners.delete(listener);
  };
}

function getFirebaseAuth(): Auth {
  return sharedFirebaseAuth;
}

function getClassroomGoogleProvider(loginHintEmail?: string): GoogleAuthProvider {
  if (!googleProviderInstance) {
    const provider = new GoogleAuthProvider();
    for (const scope of WORKSPACE_SCOPES) {
      provider.addScope(scope);
    }
    googleProviderInstance = provider;
  }
  const params: Record<string, string> = {
    prompt: 'consent select_account',
  };
  if (loginHintEmail && loginHintEmail.trim()) {
    params.login_hint = loginHintEmail.trim();
  }
  googleProviderInstance.setCustomParameters(params);
  return googleProviderInstance;
}

export function initGoogleClassroomAuth(
  onAuthSuccess?: (user: User, accessToken: string) => void,
  onAuthMissing?: (user: User | null) => void
): () => void {
  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
      notifyTokenListeners(cachedAccessToken, user);
    } else if (!isSigningIn) {
      if (!user) {
        cachedAccessToken = null;
      }
      onAuthMissing?.(user);
      notifyTokenListeners(null, user);
    }
  });
}

export async function signInWithGoogleClassroom(
  loginHintEmail?: string
): Promise<{ user: User; accessToken: string }> {
  const auth = getFirebaseAuth();
  const provider = getClassroomGoogleProvider(loginHintEmail);
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Google sign-in succeeded, but no Workspace OAuth access token was returned. Please grant Google Workspace permissions and retry.'
      );
    }
    cachedAccessToken = credential.accessToken;
    notifyTokenListeners(cachedAccessToken, result.user);
    return { user: result.user, accessToken: cachedAccessToken };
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
        `This domain (${window.location.hostname}) is not authorized in Firebase Auth settings yet.`
      );
    }
    throw err instanceof Error ? err : new Error('Google Workspace sign-in failed.');
  } finally {
    isSigningIn = false;
  }
}

export function getCachedClassroomToken(): string | null {
  return cachedAccessToken;
}

export function getCurrentGoogleUser(): User | null {
  return getFirebaseAuth().currentUser;
}

export function clearCachedClassroomToken(): void {
  cachedAccessToken = null;
  notifyTokenListeners(null, getFirebaseAuth().currentUser);
}

export async function signOutGoogleClassroom(): Promise<void> {
  cachedAccessToken = null;
  const auth = getFirebaseAuth();
  await auth.signOut();
  notifyTokenListeners(null, null);
}
