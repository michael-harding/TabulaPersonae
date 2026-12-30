import { createContext, useContext, createSignal, onCleanup, ParentComponent } from 'solid-js'

import { toast } from '@/hooks/use-toast'
import { clearFirestoreCache } from '@/network/firebase'
import {
  createAccount,
  refreshSignedInUser,
  sendPasswordReset,
  sendVerificationEmail,
  signInWithGoogle as signInWithGooglePopup,
  signInWithPassword,
  signOutOfAccount,
  subscribeToAuthState,
  type User,
} from '@/network/firebase-auth'
import { saveCharacterToFirebase, saveTabConfigToFirebase, saveUserProfileToFirebase } from '@/network/firebase-storage'

import { clearLocalUserData, readLocalCharacters, readLocalTabConfig, removeLocalCharacters } from './local-user-data'
import { DEFAULT_TAB_CONFIG } from './tab-config-types'
import { normalizeProfileText } from './user-profile-types'

export interface AuthContextType {
  user: () => User | null
  loading: () => boolean
  skipAuth: () => boolean
  /** Whether the signed-in account's email address is verified; false when signed out. */
  emailVerified: () => boolean
  /** The signed-in account's sign-in methods, such as PASSWORD_PROVIDER and GOOGLE_PROVIDER; none when signed out. */
  signInProviders: () => string[]
  signIn: (email: string, password: string) => Promise<void>
  /**
   * A blank display name leaves the account without one. Rejects only if the account could not be created.
   * Once it exists the user is signed in, so a display name that could not be saved is reported in a toast
   * instead.
   */
  signUp: (email: string, password: string, displayName: string) => Promise<void>
  /**
   * Signs in with Google in a popup, so it must be called straight from the click that asked for it. A new account
   * is set up as signUp sets one up, without a display name. Rejects with Firebase's error, such as
   * auth/popup-closed-by-user.
   */
  signInWithGoogle: () => Promise<void>
  /** Rejects with Firebase's error, such as auth/too-many-requests. */
  resendVerificationEmail: () => Promise<void>
  /**
   * Firebase reports no change when an address is verified, so this reads the account afresh, with its sign-in
   * methods, and gets the rules a new ID token. Resolves whether the address is verified; rejects if that could not be
   * checked.
   */
  refreshEmailVerified: () => Promise<boolean>
  /**
   * The page must be reloaded afterwards, whether this resolves or rejects: Firestore is shut down to clear
   * its cache. It rejects if that cache could not be removed, leaving the user signed in and the rest of
   * their data in place.
   */
  logout: () => Promise<void>
  resetPassword: (email: string) => Promise<void>
  /** Leaves guest mode for the sign-in page, which then returns to `redirect`. Loads the page afresh. */
  leaveGuestMode: (redirect: string) => void
}

const AuthContext = createContext<AuthContextType>()

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}

export { AuthContext }

// A character leaves this device's storage only once its upload has succeeded. Every write is handed to
// Firestore before this first waits for anything, so they are queued ahead of the reads the sign-in sets
// off.
async function uploadLocalCharacters(userId: string) {
  // Offline, no write could be confirmed, so no character could be removed from this device. The next load
  // with a connection uploads them.
  if (!navigator.onLine) return

  // The most recently saved is uploaded last, so that it stays the most recent
  const localChars = readLocalCharacters().reverse()
  if (localChars.length === 0) return

  const results = await Promise.all(localChars.map(async (char) => {
    // Taken first: saving can give a character without an id a new one.
    const { id } = char
    // Never shared from this device, which has no account to share it from. One imported before imports stopped
    // keeping their sharing may still say it is, which the rules would refuse to an unverified account.
    return { id, uploaded: await saveCharacterToFirebase({ ...char, isPublic: false }, userId) }
  }))
  removeLocalCharacters(results.filter((result) => result.uploaded).map((result) => result.id))

  const notUploaded = results.filter((result) => !result.uploaded)
  if (notUploaded.length > 0) {
    const count = notUploaded.length === 1 ? '1 character' : `${notUploaded.length} characters`
    toast({
      title: 'Characters not uploaded',
      description: `${count} created on this device could not be added to your account. They are kept on this device and retried the next time the app loads; signing out removes them.`,
      variant: 'destructive',
    })
  }
}

const RECHECK_INTERVAL_MS = 60_000

const providerIds = (user: User | null) => user?.providerData.map((provider) => provider.providerId) ?? []

// The link in the verification email offers to come back to the app
const verificationContinueUrl = () => `${window.location.origin}/`

/** Writes what every account starts with, whichever way it was created. */
async function setUpNewAccount(userId: string, displayName: string) {
  const name = normalizeProfileText(displayName)
  // A layout made on this device before signing up becomes the account's
  const [profileSaved] = await Promise.all([
    saveUserProfileToFirebase(name == null ? {} : { displayName: name }, userId),
    saveTabConfigToFirebase(readLocalTabConfig() ?? DEFAULT_TAB_CONFIG, userId),
  ])
  if (name != null && !profileSaved) {
    toast({
      title: 'Display name not saved',
      description: 'Your account was created, but your display name could not be saved. You can set it in User Settings.',
      variant: 'destructive',
    })
  }
}

async function sendFirstVerificationEmail() {
  try {
    await sendVerificationEmail(verificationContinueUrl())
  } catch (error) {
    console.error('Failed to send the verification email for a new account:', error)
    toast({
      title: 'Verification email not sent',
      description: 'Your account was created, but the email to verify your address could not be sent. Use Resend email to try again.',
      variant: 'destructive',
    })
  }
}

export const AuthProvider: ParentComponent = (props) => {
  const [user, setUser] = createSignal<User | null>(null)
  const [emailVerified, setEmailVerified] = createSignal(false)
  const [signInProviders, setSignInProviders] = createSignal<string[]>([])
  const isSkipAuth = localStorage.getItem('dnd-skip-auth') === 'true'
  const [loading, setLoading] = createSignal(!isSkipAuth)
  // Fixed for the life of the page: the flag is only ever changed together with a reload (see
  // Auth.tsx, sidebar-menu.tsx and leaveGuestMode).
  const skipAuth = () => isSkipAuth

  if (!isSkipAuth) {
    try {
      let wasSignedIn = false
      // Nothing here may wait, or a sign-in still waiting would overwrite the sign-out that followed it
      const unsubscribe = subscribeToAuthState((firebaseUser) => {
        if (firebaseUser) {
          // Not awaited: signing in must complete even if the upload never does (Firestore can
          // be unreachable while the browser reports a connection).
          // unknown: a rejected promise can carry any value
          uploadLocalCharacters(firebaseUser.uid).catch((error: unknown) => {
            console.error('Failed to upload characters stored on this device:', error)
          })
        }
        setUser(firebaseUser)
        setEmailVerified(firebaseUser?.emailVerified ?? false)
        setSignInProviders(providerIds(firebaseUser))
        setLoading(false)
        // Signed out here or in another tab. Either way Firestore is now shut down in every tab (see
        // clearFirestoreCache), so this page can read and save nothing until it is reloaded.
        if (wasSignedIn && firebaseUser == null) window.location.reload()
        wasSignedIn = firebaseUser != null
      })
      onCleanup(unsubscribe)

      // The address is most often verified from the email, in another tab, so it is checked again on coming back. At
      // most once a minute, as each check forces a new ID token, which counts against Firebase's limits.
      let lastRecheck = -Infinity
      const recheckVerification = () => {
        if (document.visibilityState !== 'visible' || user() == null || emailVerified() || !navigator.onLine) return
        if (Date.now() - lastRecheck < RECHECK_INTERVAL_MS) return
        lastRecheck = Date.now()
        // unknown: a rejected promise can carry any value
        refreshEmailVerified().catch((error: unknown) => {
          console.error('Failed to check whether the email address has been verified:', error)
        })
      }
      document.addEventListener('visibilitychange', recheckVerification)
      onCleanup(() => document.removeEventListener('visibilitychange', recheckVerification))
    } catch (error) {
      // Firebase failed to initialize (see firebase.ts), so no sign-in state will ever arrive. Finish
      // loading signed out, so that the app runs on local storage instead of waiting forever.
      console.error('Auth is unavailable; continuing signed out:', error)
      setLoading(false)
    }
  }

  const signIn = async (email: string, password: string) => {
    try {
      await signInWithPassword(email, password)
    } catch (error) {
      console.error('Sign in error:', error)
      throw error
    }
  }

  const signUp = async (email: string, password: string, displayName: string) => {
    let userId: string
    try {
      userId = await createAccount(email, password)
    } catch (error) {
      console.error('Sign up error:', error)
      throw error
    }
    await Promise.all([setUpNewAccount(userId, displayName), sendFirstVerificationEmail()])
  }

  const signInWithGoogle = async () => {
    let account: { uid: string; isNewUser: boolean }
    try {
      account = await signInWithGooglePopup()
    } catch (error) {
      console.error('Google sign in error:', error)
      throw error
    }
    if (account.isNewUser) await setUpNewAccount(account.uid, '')
  }

  const resendVerificationEmail = async () => {
    try {
      await sendVerificationEmail(verificationContinueUrl())
    } catch (error) {
      console.error('Failed to resend the verification email:', error)
      throw error
    }
  }

  const refreshEmailVerified = async () => {
    const verified = await refreshSignedInUser()
    setEmailVerified(verified)
    // The same object, which reading it again updates in place. A sign-in method can be removed on another device,
    // as Continue with Google removes the password of an unverified account with the same address.
    setSignInProviders(providerIds(user()))
    return verified
  }

  const logout = async () => {
    try {
      // Without an account (skip-auth) the characters exist only on this device and stay there.
      if (user()) {
        // The cache goes first because it is the step that can fail: the user then stays signed in, rather
        // than being signed out with their data left behind
        await clearFirestoreCache()
        clearLocalUserData()
      }
      await signOutOfAccount()
    } catch (error) {
      console.error('Sign out error:', error)
      throw error
    }
  }

  const resetPassword = async (email: string) => {
    try {
      await sendPasswordReset(email)
    } catch (error) {
      console.error('Password reset error:', error)
      throw error
    }
  }

  // A reload, as guest mode is fixed for the life of the page (see skipAuth)
  const leaveGuestMode = (redirect: string) => {
    localStorage.removeItem('dnd-skip-auth')
    window.location.assign(`/auth?redirect=${encodeURIComponent(redirect)}`)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        skipAuth,
        emailVerified,
        signInProviders,
        signIn,
        signUp,
        signInWithGoogle,
        resendVerificationEmail,
        refreshEmailVerified,
        logout,
        resetPassword,
        leaveGuestMode,
      }}
    >
      {props.children}
    </AuthContext.Provider>
  )
}
