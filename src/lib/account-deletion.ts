import { getMyCampaignsFromServer } from '@/network/campaign-storage'
import { clearFirestoreCache } from '@/network/firebase'
import {
  deleteSignedInAccount,
  GOOGLE_PROVIDER,
  PASSWORD_PROVIDER,
  reauthenticateWithGoogle,
  reauthenticateWithPassword,
} from '@/network/firebase-auth'
import { deleteAllCharactersFromFirebase, deleteUserDocumentsFromFirebase } from '@/network/firebase-storage'

import { authErrorCode, isQuietAuthFailure } from './auth-errors'
import { deleteOwnCampaign, leaveCampaign } from './campaign-membership'
import type { Campaign } from './campaign-types'
import { clearLocalUserData } from './local-user-data'

/**
 * 'reauth-failed': who it is couldn't be checked, for a reason other than a wrong password or Google account, such as
 * a lost connection. 'cancelled': the Google popup was closed. 'wrong-account': another Google account was chosen.
 * Nothing has been deleted after any of these. 'failed': deleting failed part way.
 */
export type DeleteAccountResult =
  | 'deleted'
  | 'wrong-password'
  | 'too-many-attempts'
  | 'reauth-failed'
  | 'cancelled'
  | 'wrong-account'
  | 'popup-blocked'
  | 'failed'

/** How the account confirms who it is before it is deleted. */
export type Reauthentication = { method: 'password'; password: string } | { method: 'google' }

/**
 * The way an account with these sign-in methods confirms who it is: its password if it has one, as before Google
 * sign-in existed, otherwise Google.
 */
export function reauthenticationMethod(providers: string[]): Reauthentication['method'] {
  return !providers.includes(PASSWORD_PROVIDER) && providers.includes(GOOGLE_PROVIDER) ? 'google' : 'password'
}

// Newer projects answer a wrong password with auth/invalid-credential, so that it can't reveal which emails have accounts
const WRONG_PASSWORD_CODES = new Set(['auth/wrong-password', 'auth/invalid-credential', 'auth/invalid-login-credentials'])

/** The campaigns deleted for every member along with the account: those it owns. It leaves the others. */
export function campaignsDeletedWithAccount(campaigns: Campaign[], userId: string): Campaign[] {
  return campaigns.filter((campaign) => campaign.ownerId === userId)
}

// unknown: a rejected promise can carry any value
function reauthenticationFailure(error: unknown): DeleteAccountResult {
  const code = authErrorCode(error)
  if (WRONG_PASSWORD_CODES.has(code)) return 'wrong-password'
  if (code === 'auth/too-many-requests') return 'too-many-attempts'
  if (isQuietAuthFailure(code)) return 'cancelled'
  if (code === 'auth/user-mismatch') return 'wrong-account'
  if (code === 'auth/popup-blocked') return 'popup-blocked'
  return 'reauth-failed'
}

/**
 * The profile and settings go last: leaving or deleting a campaign queues a write to the settings, which Firestore
 * sends before any write made after it.
 */
async function deleteAccountData(userId: string): Promise<boolean> {
  const campaigns = await getMyCampaignsFromServer(userId)
  if (campaigns == null) return false
  const removed = await Promise.all(campaigns.map((campaign) =>
    campaign.ownerId === userId ? deleteOwnCampaign(campaign.id, userId) : leaveCampaign(campaign, userId)))
  if (!removed.every(Boolean)) return false
  if (!(await deleteAllCharactersFromFirebase(userId))) return false
  return deleteUserDocumentsFromFirebase(userId)
}

/**
 * Deletes the account with everything it stores, which signs it out and reloads the page (see AuthProvider). Who it
 * is is confirmed first, with its password or Google, so that a wrong one deletes nothing, and because Firebase
 * deletes only an account signed in moments before. For Google this opens a popup, so it must be called straight from
 * a click. A failure part way leaves the rest, which deleting again removes. Once this device's cache has been
 * cleared, the page must be reloaded before trying again.
 */
export async function deleteAccount(userId: string, reauthentication: Reauthentication): Promise<DeleteAccountResult> {
  try {
    if (reauthentication.method === 'google') await reauthenticateWithGoogle()
    else await reauthenticateWithPassword(reauthentication.password)
  } catch (error) {
    console.error(`Failed to confirm the account with ${reauthentication.method === 'google' ? 'Google' : 'its password'} before deleting it:`, error)
    return reauthenticationFailure(error)
  }
  if (!(await deleteAccountData(userId))) return 'failed'
  try {
    // Before the account: deleting it signs out, which reloads the page before anything after it could run
    await clearFirestoreCache()
    clearLocalUserData()
    await deleteSignedInAccount()
    return 'deleted'
  } catch (error) {
    console.error('Failed to delete the account:', error)
    return 'failed'
  }
}
