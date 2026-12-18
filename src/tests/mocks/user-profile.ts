import { vi } from "vitest"

import type { UserProfileContextType } from "@/lib/user-profile-context"
import type { UserProfile } from "@/lib/user-profile-types"

/** A loaded profile with every field unset, or as given. */
export function makeUserProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return { displayName: null, pronouns: null, discordName: null, ...overrides }
}

/** A complete `useUserProfile()` return value for tests; defaults to a loaded account with nothing set. */
export function createMockUserProfile(overrides: Partial<UserProfileContextType> = {}): UserProfileContextType {
  return {
    profile: () => makeUserProfile(),
    confirmedProfile: () => makeUserProfile(),
    displayName: () => null, // not set
    profileLoaded: () => true,
    saveProfile: vi.fn().mockResolvedValue(true),
    ...overrides,
  }
}
