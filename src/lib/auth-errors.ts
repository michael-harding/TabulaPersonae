/** Firebase Auth's error code, such as auth/wrong-password, or '' for a failure that carries none. */
// unknown: a rejected promise can carry any value
export function authErrorCode(error: unknown): string {
  return typeof error === 'object' && error != null && 'code' in error && typeof error.code === 'string' ? error.code : ''
}

const GOOGLE_HINT = "If you've used Continue with Google with this email, use it again."

// Closing the popup, or opening a second one, is the user changing their mind rather than a failure
const QUIET_CODES = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'])

/** True for a failure that should show nothing, such as closing the Google popup. */
export function isQuietAuthFailure(code: string): boolean {
  return QUIET_CODES.has(code)
}

/**
 * The message for a failure to sign in, sign up or reset a password. A password that is refused may be one
 * Firebase removed when the same email signed in with Google, so its message says so.
 */
export function signInErrorMessage(code: string): string {
  switch (code) {
    case 'auth/user-not-found': return 'No user found with this email address.'
    case 'auth/wrong-password': return `Incorrect password. ${GOOGLE_HINT}`
    // Newer projects answer a wrong password with this, so that it can't reveal which emails have accounts
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials': return `Incorrect email or password. ${GOOGLE_HINT}`
    case 'auth/email-already-in-use': return 'An account with this email already exists.'
    case 'auth/weak-password': return 'Password should be at least 6 characters.'
    case 'auth/invalid-email': return 'Invalid email address.'
    case 'auth/too-many-requests': return 'Too many failed attempts. Please try again later.'
    case 'auth/popup-blocked': return 'Your browser blocked the Google sign-in window. Allow pop-ups for this site, then try again.'
    case 'auth/account-exists-with-different-credential':
      return 'An account already uses this email with a password. Sign in with your email and password.'
    case 'auth/network-request-failed': return "Couldn't reach the sign-in service. Check your connection and try again."
    default: return 'An error occurred. Please try again.'
  }
}

/** The message for a failure to send the email that verifies an address. */
export function verificationEmailErrorMessage(code: string): string {
  switch (code) {
    case 'auth/too-many-requests': return "We've sent several emails recently. Try again in a few minutes."
    case 'auth/network-request-failed': return "Couldn't send the email. Check your connection and try again."
    default: return "Couldn't send the email. Please try again."
  }
}
