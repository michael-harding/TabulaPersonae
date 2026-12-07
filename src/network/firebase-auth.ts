import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth'

import { getFirebaseAuth } from './firebase'

export type { User }

/** Throws if Firebase failed to initialize. Returns the unsubscribe function. */
export function subscribeToAuthState(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(getFirebaseAuth(), callback)
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(getFirebaseAuth(), email, password)
}

/** Resolves the new account's uid. */
export async function createAccount(email: string, password: string): Promise<string> {
  return (await createUserWithEmailAndPassword(getFirebaseAuth(), email, password)).user.uid
}

export async function signOutOfAccount(): Promise<void> {
  await signOut(getFirebaseAuth())
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(getFirebaseAuth(), email)
}
