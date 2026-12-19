import { getMyCampaignsFromServer } from '@/network/campaign-storage'
import { clearFirestoreCache } from '@/network/firebase'
import { deleteSignedInAccount, reauthenticateWithPassword } from '@/network/firebase-auth'
import { deleteAllCharactersFromFirebase, deleteUserDocumentsFromFirebase } from '@/network/firebase-storage'

import { deleteOwnCampaign, leaveCampaign } from './campaign-membership'
import type { Campaign } from './campaign-types'
import { clearLocalUserData } from './local-user-data'

/**
 * 'reauth-failed': the password couldn't be checked, for a reason other than being wrong, such as a lost
 * connection. Nothing has been deleted then. 'failed': deleting failed part way.
 */
export type DeleteAccountResult = 'deleted' | 'wrong-password' | 'too-many-attempts' | 'reauth-failed' | 'failed'

// Newer projects answer a wrong password with auth/invalid-credential, so that it can't reveal which emails have accounts
const WRONG_PASSWORD_CODES = new Set(['auth/wrong-password', 'auth/invalid-credential', 'auth/invalid-login-credentials'])

/** The campaigns deleted for every member along with the account: those it owns. It leaves the others. */
export function campaignsDeletedWithAccount(campaigns: Campaign[], userId: string): Campaign[] {
  return campaigns.filter((campaign) => campaign.ownerId === userId)
}

// unknown: a rejected promise can carry any value
function reauthenticationFailure(error: unknown): DeleteAccountResult {
  const code = typeof error === 'object' && error != null && 'code' in error && typeof error.code === 'string' ? error.code : ''
  if (WRONG_PASSWORD_CODES.has(code)) return 'wrong-password'
  if (code === 'auth/too-many-requests') return 'too-many-attempts'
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
 * Deletes the account with everything it stores, which signs it out and reloads the page (see AuthProvider). The
 * password is confirmed first, so that a wrong one deletes nothing, and because Firebase deletes only an account
 * signed in moments before. A failure part way leaves the rest, which deleting again removes. Once this device's
 * cache has been cleared, the page must be reloaded before trying again.
 */
export async function deleteAccount(userId: string, password: string): Promise<DeleteAccountResult> {
  try {
    await reauthenticateWithPassword(password)
  } catch (error) {
    console.error('Failed to confirm the password before deleting the account:', error)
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
