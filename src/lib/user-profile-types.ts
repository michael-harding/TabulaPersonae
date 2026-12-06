/**
 * The `userProfiles/{uid}` document: what other players may be shown about an account. Its email must never
 * be stored here; email is the sign-in id and stays private to its owner.
 */
export interface UserProfile {
  displayName: string
}

// Must match the limit in firestore.rules
export const DISPLAY_NAME_MAX_LENGTH = 40

export function normalizeDisplayName(displayName: string): string {
  return displayName.trim()
}

/** Null when there is no usable display name. */
// unknown: a stored document can hold anything, including data written by an older or newer app version
export function parseUserProfile(raw: unknown): UserProfile | null {
  if (raw == null || typeof raw !== 'object') return null
  const displayName: unknown = (raw as Record<string, unknown>).displayName // unknown: see above
  if (typeof displayName !== 'string') return null
  const normalized = normalizeDisplayName(displayName)
  return normalized ? { displayName: normalized } : null
}
