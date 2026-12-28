import {
  applyActionCode,
  checkActionCode,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getAdditionalUserInfo,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  verifyPasswordResetCode,
  type ActionCodeInfo,
  type User,
} from 'firebase/auth'

import { getFirebaseAuth } from './firebase'

export type { User }

/** The provider ids Firebase gives the sign-in methods this app offers, as found in `User.providerData`. */
export const PASSWORD_PROVIDER = 'password'
export const GOOGLE_PROVIDER = 'google.com'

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

/**
 * Signs in with Google in a popup, creating the account the first time. Must be called straight from the click
 * that asked for it, or the browser blocks the popup. Rejects with Firebase's error, such as
 * auth/popup-closed-by-user.
 */
export async function signInWithGoogle(): Promise<{ uid: string; isNewUser: boolean }> {
  const credential = await signInWithPopup(getFirebaseAuth(), new GoogleAuthProvider())
  return { uid: credential.user.uid, isNewUser: getAdditionalUserInfo(credential)?.isNewUser ?? false }
}

export async function signOutOfAccount(): Promise<void> {
  await signOut(getFirebaseAuth())
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(getFirebaseAuth(), email)
}

function requireSignedInUser(): User {
  const user = getFirebaseAuth().currentUser
  if (user == null) throw new Error('No account is signed in')
  return user
}

/** `continueUrl` is where the link in the email offers to take the user once their address is verified. */
export async function sendVerificationEmail(continueUrl: string): Promise<void> {
  await sendEmailVerification(requireSignedInUser(), { url: continueUrl })
}

/**
 * Reads the signed-in account afresh, and gets a new ID token, so that the app and firestore.rules see a change
 * such as a verified email address. Firebase reports no such change by itself. Resolves whether the account's
 * email address is verified.
 */
export async function refreshSignedInUser(): Promise<boolean> {
  const user = requireSignedInUser()
  await user.reload()
  await user.getIdToken(true)
  return user.emailVerified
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

/**
 * As reauthenticateWithPassword, for an account that signs in with Google, in a popup. Must be called straight from
 * a click, as signInWithGoogle must. Rejects with Firebase's error, such as auth/user-mismatch when another Google
 * account is chosen.
 */
export async function reauthenticateWithGoogle(): Promise<void> {
  await reauthenticateWithPopup(requireSignedInUser(), new GoogleAuthProvider())
}

/** Deletes the signed-in account, which signs it out. Rejects with Firebase's error, or if no account is signed in. */
export async function deleteSignedInAccount(): Promise<void> {
  await deleteUser(requireSignedInUser())
}

// ── Links in Firebase's emails (verify, reset password, undo an email change) ──────────────────────────────────

/** What a link's code is for, and the addresses it names. */
export interface EmailActionInfo {
  operation: ActionCodeInfo['operation']
  // null: the operation names no such address (Firebase's own representation)
  email: string | null
  previousEmail: string | null
}

/** Reads a link's code without using it up. Rejects with Firebase's error, such as auth/expired-action-code. */
export async function checkEmailActionCode(code: string): Promise<EmailActionInfo> {
  const info = await checkActionCode(getFirebaseAuth(), code)
  return { operation: info.operation, email: info.data.email ?? null, previousEmail: info.data.previousEmail ?? null }
}

/** Carries out what a link's code is for, using it up. Rejects with Firebase's error. */
export async function applyEmailActionCode(code: string): Promise<void> {
  await applyActionCode(getFirebaseAuth(), code)
}

/** Checks a password reset link's code, resolving the account's email address. Rejects with Firebase's error. */
export async function checkPasswordResetCode(code: string): Promise<string> {
  return verifyPasswordResetCode(getFirebaseAuth(), code)
}

/** Sets the account's new password with a password reset link's code. Rejects with Firebase's error. */
export async function setPasswordWithResetCode(code: string, newPassword: string): Promise<void> {
  await confirmPasswordReset(getFirebaseAuth(), code, newPassword)
}
