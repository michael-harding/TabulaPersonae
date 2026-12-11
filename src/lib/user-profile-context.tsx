import { createContext, createEffect, createMemo, createSignal, onCleanup, useContext, type ParentComponent } from 'solid-js'

import { useAuth } from '@/lib/auth-context'
import { saveUserProfileToFirebase, subscribeToUserProfile } from '@/network/firebase-storage'
import { normalizeDisplayName, type UserProfile } from '@/lib/user-profile-types'

export interface UserProfileContextType {
  /** Null when signed out, before the profile has loaded, and for an account that has not set one. */
  displayName: () => string | null
  /**
   * Whether displayName can be trusted to be the account's own, rather than not loaded yet. Also true when the
   * profile couldn't be read, so that nothing waits on it forever.
   */
  profileLoaded: () => boolean
  /**
   * A blank name removes the display name. Resolves whether it was saved. Saving needs a connection: offline,
   * the write waits for one.
   */
  saveDisplayName: (displayName: string) => Promise<boolean>
}

const UserProfileContext = createContext<UserProfileContextType>()

export function useUserProfile() {
  const ctx = useContext(UserProfileContext)
  if (!ctx) throw new Error('useUserProfile must be used within a UserProfileProvider')
  return ctx
}

export const UserProfileProvider: ParentComponent = (props) => {
  const { user } = useAuth()
  // null: signed out
  const userId = createMemo(() => user()?.uid ?? null)
  // null: signed out, or not loaded yet
  const [profile, setProfile] = createSignal<UserProfile | null>(null)
  const [profileLoaded, setProfileLoaded] = createSignal(false)

  // A listener rather than a read: signing up writes the profile only after the sign-in has been reported
  createEffect(() => {
    const uid = userId()
    setProfile(null)
    setProfileLoaded(false)
    if (uid == null) return
    onCleanup(subscribeToUserProfile(
      uid,
      (next, settled) => {
        setProfile(next)
        if (settled) setProfileLoaded(true)
      },
      () => setProfileLoaded(true),
    ))
  })

  const saveDisplayName = async (displayName: string) => {
    const uid = userId()
    if (uid == null) return false
    return saveUserProfileToFirebase({ displayName: normalizeDisplayName(displayName) }, uid)
  }

  return (
    <UserProfileContext.Provider value={{ displayName: () => profile()?.displayName ?? null, profileLoaded, saveDisplayName }}>
      {props.children}
    </UserProfileContext.Provider>
  )
}
