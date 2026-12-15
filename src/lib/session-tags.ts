import type { CampaignEntryKind, CampaignSession } from "@/lib/campaign-types"

/** The kinds of entry a session can be tagged with. */
export type SessionTagKind = "npcs" | "locations" | "groups"

export const SESSION_TAG_KINDS: readonly SessionTagKind[] = ["npcs", "locations", "groups"]

export const SESSION_TAG_FIELD: Record<SessionTagKind, "npcIds" | "locationIds" | "groupIds"> = {
  npcs: "npcIds",
  locations: "locationIds",
  groups: "groupIds",
}

export const isSessionTagKind = (kind: CampaignEntryKind): kind is SessionTagKind => kind in SESSION_TAG_FIELD

/** The sessions tagged with the entry, in the order given. */
export const sessionsTagging = (sessions: readonly CampaignSession[], kind: SessionTagKind, id: string): CampaignSession[] =>
  sessions.filter((session) => session[SESSION_TAG_FIELD[kind]].includes(id))
