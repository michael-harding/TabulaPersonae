import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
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

/**
 * Signs the account in again with its password, as Firebase requires shortly before it deletes an account. Rejects
 * with Firebase's error, such as auth/invalid-credential for a wrong password, or if no account is signed in.
 */
export async function reauthenticateWithPassword(password: string): Promise<void> {
  const user = getFirebaseAuth().currentUser
  if (user?.email == null) throw new Error('No account with an email address is signed in')
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password))
}

/** Deletes the signed-in account, which signs it out. Rejects with Firebase's error, or if no account is signed in. */
export async function deleteSignedInAccount(): Promise<void> {
  const user = getFirebaseAuth().currentUser
  if (user == null) throw new Error('No account is signed in')
  await deleteUser(user)
}
