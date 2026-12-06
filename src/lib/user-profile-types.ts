/**
 * The `userProfiles/{uid}` document: what other players may be shown about an account. Its email must never
 * be stored here; email is the sign-in id and stays private to its owner.
 */
export interface UserProfile {
  // null: the user has not set one, which is allowed: it is only needed to be told apart in a campaign
  displayName: string | null
}

// Must match the limit in firestore.rules
export const DISPLAY_NAME_MAX_LENGTH = 40

/** Null for a blank name, which means having none. */
export function normalizeDisplayName(displayName: string): string | null {
  return displayName.trim() || null
}

// unknown: a stored document can hold anything, including data written by an older or newer app version
export function parseUserProfile(raw: unknown): UserProfile {
  const displayName: unknown = raw != null && typeof raw === 'object' ? (raw as Record<string, unknown>).displayName : null // unknown: see above
  return { displayName: typeof displayName === 'string' ? normalizeDisplayName(displayName) : null }
}
