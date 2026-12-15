/**
 * The `userProfiles/{uid}` document: what other players may be shown about an account. Its email must never
 * be stored here; email is the sign-in id and stays private to its owner.
 */
export interface UserProfile {
  // null: the user has not set one, which is allowed: it is only needed to be told apart in a campaign
  displayName: string | null
  // null: the user has not given any. Copied into each campaign they are a member of.
  pronouns: string | null
  // null: the user has not given one. Kept in the profile alone for now.
  discordName: string | null
}

export type UserProfileField = keyof UserProfile

export const USER_PROFILE_FIELDS: readonly UserProfileField[] = ['displayName', 'pronouns', 'discordName']

// These must match the limits in firestore.rules
export const DISPLAY_NAME_MAX_LENGTH = 40
export const PRONOUNS_MAX_LENGTH = 40
export const DISCORD_NAME_MAX_LENGTH = 40

export const PROFILE_FIELD_MAX_LENGTH: Record<UserProfileField, number> = {
  displayName: DISPLAY_NAME_MAX_LENGTH,
  pronouns: PRONOUNS_MAX_LENGTH,
  discordName: DISCORD_NAME_MAX_LENGTH,
}

/** Null for blank text, which means having none. */
export function normalizeProfileText(value: string): string | null {
  return value.trim() || null
}

// unknown: a stored document can hold anything, including data written by an older or newer app version
export function parseUserProfile(raw: unknown): UserProfile {
  const record = raw != null && typeof raw === 'object' ? (raw as Record<string, unknown>) : {} // unknown: see above
  const field = (key: UserProfileField) => {
    const value = record[key]
    return typeof value === 'string' ? normalizeProfileText(value) : null
  }
  return { displayName: field('displayName'), pronouns: field('pronouns'), discordName: field('discordName') }
}
