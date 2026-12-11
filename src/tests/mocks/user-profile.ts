import { vi } from "vitest"

import type { UserProfileContextType } from "@/lib/user-profile-context"

/** A complete `useUserProfile()` return value for tests; defaults to an account with no display name. */
export function createMockUserProfile(overrides: Partial<UserProfileContextType> = {}): UserProfileContextType {
  return {
    displayName: () => null, // not set
    profileLoaded: () => true,
    saveDisplayName: vi.fn().mockResolvedValue(true),
    ...overrides,
  }
}
