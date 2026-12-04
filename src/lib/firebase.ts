/// <reference types="vite/client" />
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import {
  clearIndexedDbPersistence,
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  terminate,
  type Firestore,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// The ports must match the "emulators" section of firebase.json
const EMULATOR_HOST = '127.0.0.1';
const AUTH_EMULATOR_PORT = 9099;
const FIRESTORE_EMULATOR_PORT = 8080;

// Only on the dev server, and only when asked: a production build can never talk to an emulator.
const useEmulators = import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATORS === 'true';

interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

// The failure is kept rather than thrown while this module loads, so that the app can still run on local
// storage
function initFirebase(): FirebaseServices | Error {
  try {
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    // Shared by every open tab. Signing out deletes the cache, so the check for unsynced changes before it
    // has to see what the other tabs have written.
    const db = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
    if (useEmulators) {
      // Firebase never connects a `demo-` project to a real one. Any other id means real configuration
      // reached a test run.
      if (!firebaseConfig.projectId?.startsWith('demo-')) {
        throw new Error(`The Firebase emulators need a demo- project id (got "${firebaseConfig.projectId}")`);
      }
      connectAuthEmulator(auth, `http://${EMULATOR_HOST}:${AUTH_EMULATOR_PORT}`, { disableWarnings: true });
      connectFirestoreEmulator(db, EMULATOR_HOST, FIRESTORE_EMULATOR_PORT);
    }
    return { app, auth, db };
  } catch (error) {
    console.error('Firebase initialization error:', error);
    return new Error('Firebase is unavailable because it failed to initialize', { cause: error });
  }
}

const services = initFirebase();

function requireServices(): FirebaseServices {
  if (services instanceof Error) throw services;
  return services;
}

/** Throws if Firebase failed to initialize. */
export function getFirebaseAuth(): Auth {
  return requireServices().auth;
}

/** Throws if Firebase failed to initialize. */
export function getDb(): Firestore {
  return requireServices().db;
}

/**
 * Also deletes writes that have not reached the server. Firestore has to be shut down first, and shuts
 * itself down in every other open tab too, so each tab must be reloaded before using it again (see
 * AuthProvider).
 */
export async function clearFirestoreCache(): Promise<void> {
  const { db } = requireServices();
  await terminate(db);
  await clearIndexedDbPersistence(db);
}
