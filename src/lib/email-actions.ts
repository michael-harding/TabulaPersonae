import {
  applyEmailActionCode,
  checkEmailActionCode,
  checkPasswordResetCode,
  setPasswordWithResetCode,
} from '@/network/firebase-auth'

import { authErrorCode } from './auth-errors'
import { redirectAfterSignIn } from './url-utils'

/**
 * Firebase's emails link to the page at /auth/confirm, the project's action URL, which then does what each link is
 * for. The action URL is the same for every kind of email, so the page handles them all.
 */
export const EMAIL_ACTION_PATH = '/auth/confirm'

export type EmailActionMode = 'verifyEmail' | 'resetPassword' | 'recoverEmail' | 'verifyAndChangeEmail'

const MODES: readonly EmailActionMode[] = ['verifyEmail', 'resetPassword', 'recoverEmail', 'verifyAndChangeEmail']

// unknown: see readEmailActionLink
const isMode = (value: unknown): value is EmailActionMode => (MODES as readonly unknown[]).includes(value)

export interface EmailActionLink {
  mode: EmailActionMode
  code: string
  /** The page of this app to offer once it is done: the link's continue URL when that is one of this app's. */
  continuePath: string
}

// unknown: a query parameter can be missing, repeated or anything at all
const single = (raw: unknown): unknown => (Array.isArray(raw) ? raw[0] : raw)

/**
 * The continue URL in the link, as a path of this app. Anyone can write a link, so another site is never offered,
 * nor any address that isn't a URL.
 */
// unknown: see above
function continuePath(raw: unknown): string {
  if (typeof raw !== 'string') return '/'
  try {
    const url = new URL(raw)
    if (url.origin !== window.location.origin) return '/'
    return redirectAfterSignIn(`${url.pathname}${url.search}${url.hash}`)
  } catch {
    return '/'
  }
}

/**
 * The link's query parameters (Firebase also adds apiKey and lang, which the app's own configuration makes
 * unnecessary), or null for a link with no code or one this app doesn't handle.
 */
// unknown: see above
export function readEmailActionLink(params: Record<string, unknown>): EmailActionLink | null {
  const mode = single(params.mode)
  const code = single(params.oobCode)
  if (typeof code !== 'string' || code === '' || !isMode(mode)) return null
  return { mode, code, continuePath: continuePath(single(params.continueUrl)) }
}

/**
 * 'expired': the link is too old, and a new one can be sent. 'invalid': it was used already, mangled, or its
 * account is gone or disabled. 'failed': it couldn't be checked, such as without a connection, and trying again
 * may work.
 */
export type EmailActionFailure = 'expired' | 'invalid' | 'failed'

const INVALID_CODES = new Set(['auth/invalid-action-code', 'auth/user-disabled', 'auth/user-not-found', 'auth/argument-error'])

// unknown: a rejected promise can carry any value
export function emailActionFailure(error: unknown): EmailActionFailure {
  const code = authErrorCode(error)
  if (code === 'auth/expired-action-code') return 'expired'
  if (INVALID_CODES.has(code)) return 'invalid'
  return 'failed'
}

/**
 * The addresses a link names, read without using it up. `email` is the address being verified, the one a password
 * is reset for, the one an undone change restores, or the one a change moves to. `previousEmail` is the account's
 * address before the change, for the last two; null otherwise.
 */
export interface CheckedEmailAction {
  // null: Firebase named no address
  email: string | null
  previousEmail: string | null
}

/** Rejects with Firebase's error, which emailActionFailure explains. */
export async function checkEmailAction(link: EmailActionLink): Promise<CheckedEmailAction> {
  if (link.mode === 'resetPassword') return { email: await checkPasswordResetCode(link.code), previousEmail: null }
  const { email, previousEmail } = await checkEmailActionCode(link.code)
  return { email, previousEmail }
}

/**
 * Does what the link is for, using it up: verifying the address, undoing the change or making it. A password reset
 * takes a new password instead (resetPasswordWithLink). Rejects with Firebase's error.
 */
export async function applyEmailAction(link: EmailActionLink): Promise<void> {
  await applyEmailActionCode(link.code)
}

/** Rejects with Firebase's error, such as auth/weak-password. */
export async function resetPasswordWithLink(link: EmailActionLink, newPassword: string): Promise<void> {
  await setPasswordWithResetCode(link.code, newPassword)
}
