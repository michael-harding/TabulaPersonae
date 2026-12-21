import { createContext, createEffect, createMemo, createSignal, onCleanup, useContext, type ParentComponent } from 'solid-js'

import { useOnline } from '@/hooks/use-online'
import { useAuth } from '@/lib/auth-context'
import { saveUserProfileToFirebase, subscribeToUserProfile } from '@/network/firebase-storage'
import { normalizeProfileText, type UserProfile, type UserProfileField } from '@/lib/user-profile-types'

export interface UserProfileContextType {
  /**
   * The whole profile. Null when signed out, before the profile has loaded, and when it couldn't be read, so
   * that a profile not known yet is never mistaken for one with every field cleared.
   */
  profile: () => UserProfile | null
  /**
   * The profile once the server has sent it since sign-in, and null before, for copying it elsewhere: a cached
   * copy can be out of date, and would overwrite the newer one.
   */
  confirmedProfile: () => UserProfile | null
  /** Null when signed out, before the profile has loaded, and for an account that has not set one. */
  displayName: () => string | null
  /**
   * Whether displayName can be trusted to be the account's own, rather than not loaded yet. Also true when the
   * profile couldn't be read, and offline once this device's copy has been read, so that nothing waits on it
   * forever.
   */
  profileLoaded: () => boolean
  /**
   * Saves only the fields given, as typed: each is trimmed, and blank text removes it. Resolves whether it was
   * saved. Saving needs a connection: offline, the write waits for one.
   */
  saveProfile: (changes: Partial<Record<UserProfileField, string>>) => Promise<boolean>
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
  const [settled, setSettled] = createSignal(false)
  // Whether this device's copy has been read: offline, it is all there is
  const [cacheRead, setCacheRead] = createSignal(false)
  const [fromServer, setFromServer] = createSignal(false)
  const online = useOnline()
  const profileLoaded = () => settled() || (cacheRead() && !online())

  // A listener rather than a read: signing up writes the profile only after the sign-in has been reported
  createEffect(() => {
    const uid = userId()
    setProfile(null)
    setSettled(false)
    setCacheRead(false)
    setFromServer(false)
    if (uid == null) return
    onCleanup(subscribeToUserProfile(
      uid,
      (next, isSettled, sentByServer) => {
        setProfile(next)
        setCacheRead(true)
        if (isSettled) setSettled(true)
        if (sentByServer) setFromServer(true)
      },
      () => setSettled(true),
    ))
  })

  const saveProfile = async (changes: Partial<Record<UserProfileField, string>>) => {
    const uid = userId()
    if (uid == null) return false
    const normalized = Object.fromEntries(
      Object.entries(changes).map(([field, value]) => [field, normalizeProfileText(value)]),
    ) as Partial<UserProfile>
    return saveUserProfileToFirebase(normalized, uid)
  }

  const settledProfile = () => (profileLoaded() ? profile() : null)
  const confirmedProfile = () => (fromServer() ? profile() : null)

  return (
    <UserProfileContext.Provider
      value={{ profile: settledProfile, confirmedProfile, displayName: () => profile()?.displayName ?? null, profileLoaded, saveProfile }}
    >
      {props.children}
    </UserProfileContext.Provider>
  )
}
