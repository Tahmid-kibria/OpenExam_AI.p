import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const app: FirebaseApp =
  getApps().some((a) => a.name === '[DEFAULT]')
    ? getApp()
    : initializeApp(firebaseConfig);

export const auth: Auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence).catch(() => {});
export const db: Firestore = getFirestore(
  app,
  firebaseConfig.firestoreDatabaseId
);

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
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testFirestoreConnection();

const ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export async function syncFirebaseUserProfile(input: {
  displayName: string;
  role: 'student' | 'teacher';
  language: string;
  classLevel: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !ID_PATTERN.test(user.uid)) return;

  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);

  const displayName = (input.displayName || user.displayName || 'OpenExam User')
    .trim()
    .slice(0, 80);
  const role: 'student' | 'teacher' =
    input.role === 'teacher' ? 'teacher' : 'student';
  const language = (input.language || 'en').trim().slice(0, 16) || 'en';
  const classLevel = (input.classLevel || 'Class 10').trim().slice(0, 80);

  const updateFields: Record<string, unknown> = {
    displayName: displayName || 'OpenExam User',
    role,
    language,
    classLevel,
    updatedAt: serverTimestamp(),
  };
  if (user.email && user.email.length >= 3 && user.email.length <= 160) {
    updateFields.email = user.email;
  }

  try {
    const existingSnap = await getDoc(ref).catch(() => null);
    if (!existingSnap || !existingSnap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        ...updateFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, updateFields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncFirebaseWorkspaceSummary(input: {
  language: string;
  classLevel: string;
  taskCount: number;
  examCount: number;
  noteCount: number;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !ID_PATTERN.test(user.uid)) return;

  const path = `users/${user.uid}/workspace/state`;
  const ref = doc(db, 'users', user.uid, 'workspace', 'state');

  const updateFields = {
    language: (input.language || 'en').trim().slice(0, 16) || 'en',
    classLevel: (input.classLevel || 'Class 10').trim().slice(0, 80),
    taskCount: Math.max(0, Math.min(10000, Math.floor(input.taskCount))),
    examCount: Math.max(0, Math.min(10000, Math.floor(input.examCount))),
    noteCount: Math.max(0, Math.min(10000, Math.floor(input.noteCount))),
    updatedAt: serverTimestamp(),
  };

  try {
    const userRef = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef).catch(() => null);
    if (!userSnap || !userSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: (user.displayName || 'OpenExam User').trim().slice(0, 80) || 'OpenExam User',
        role: 'student',
        language: updateFields.language,
        classLevel: updateFields.classLevel,
        ...(user.email && user.email.length >= 3 && user.email.length <= 160
          ? { email: user.email }
          : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const existingSnap = await getDoc(ref).catch(() => null);
    if (!existingSnap || !existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: user.uid,
        ...updateFields,
      });
    } else {
      await updateDoc(ref, updateFields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
