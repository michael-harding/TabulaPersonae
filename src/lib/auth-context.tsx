import { createContext, useContext, createSignal, onCleanup, ParentComponent } from 'solid-js'

import { toast } from '@/hooks/use-toast'
import { clearFirestoreCache } from '@/network/firebase'
import {
  createAccount,
  sendPasswordReset,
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
  signIn: (email: string, password: string) => Promise<void>
  /**
   * A blank display name leaves the account without one. Rejects only if the account could not be created.
   * Once it exists the user is signed in, so a display name that could not be saved is reported in a toast
   * instead.
   */
  signUp: (email: string, password: string, displayName: string) => Promise<void>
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
    return { id, uploaded: await saveCharacterToFirebase(char, userId) }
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

export const AuthProvider: ParentComponent = (props) => {
  const [user, setUser] = createSignal<User | null>(null)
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
        setLoading(false)
        // Signed out here or in another tab. Either way Firestore is now shut down in every tab (see
        // clearFirestoreCache), so this page can read and save nothing until it is reloaded.
        if (wasSignedIn && firebaseUser == null) window.location.reload()
        wasSignedIn = firebaseUser != null
      })
      onCleanup(unsubscribe)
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
    <AuthContext.Provider value={{ user, loading, skipAuth, signIn, signUp, logout, resetPassword, leaveGuestMode }}>
      {props.children}
    </AuthContext.Provider>
  )
}
