import { entryAnchor, partyItemAnchor, sessionAnchor, SETTING_ANCHOR } from "@/lib/campaign-anchors"
import { sortedEntries, type Campaign, type CampaignEntryKind, type CampaignModuleId, type CampaignSession } from "@/lib/campaign-types"
import { SESSION_TAG_FIELD, SESSION_TAG_KINDS } from "@/lib/session-tags"

export type SearchResultKind = "setting" | CampaignEntryKind | "session" | "item"

/** The order results are listed in, a section for each kind. */
export const SEARCH_RESULT_KINDS: readonly SearchResultKind[] = ["setting", "npcs", "locations", "groups", "links", "session", "item"]

export interface CampaignSearchResult {
  kind: SearchResultKind
  /** Unique within its kind. */
  id: string
  title: string
  /** Around the first match in the text, as plain text. null: it matched only in the title or a tag */
  excerpt: string | null
  tags: string[]
  /** Where it is shown, and its element there. */
  module: CampaignModuleId
  anchor: string
}

interface Searchable extends Omit<CampaignSearchResult, "excerpt"> {
  /** Markdown or plain text, searched and quoted from. */
  texts: string[]
  /** Searched, but not quoted from: the names of a session's NPCs, locations and groups. */
  related: string[]
}

const EXCERPT_CONTEXT = 40

/** Markdown read as plain text: the words without the marks around them. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(?:#{1,6}|>|[-*+]|\d+[.)])\s+/gm, "")
    .replace(/[*_~`]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
}

function excerpt(text: string, query: string): string | null {
  const plain = plainText(text)
  const at = plain.toLowerCase().indexOf(query)
  if (at < 0) return null
  const start = Math.max(0, at - EXCERPT_CONTEXT)
  const end = Math.min(plain.length, at + query.length + EXCERPT_CONTEXT)
  return `${start > 0 ? "…" : ""}${plain.slice(start, end).trim()}${end < plain.length ? "…" : ""}`
}

const sameTag = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

function searchables(campaign: Campaign, sessions: readonly CampaignSession[]): Searchable[] {
  const setting: Searchable = {
    kind: "setting", id: "setting", title: "Campaign Setting", tags: [], module: "campaign-setting", anchor: SETTING_ANCHOR,
    texts: [campaign.name, campaign.setting], related: [],
  }
  const entries = (["npcs", "locations", "groups", "links"] as const).flatMap((kind) => sortedEntries(campaign[kind]).map((entry): Searchable => ({
    kind, id: entry.id, title: entry.title, tags: entry.tags, module: kind, anchor: entryAnchor(kind, entry.id),
    texts: [entry.description], related: [],
  })))
  const sessionNotes = sessions.map((session): Searchable => ({
    kind: "session", id: session.id, title: session.title || "Untitled session", tags: session.tags, module: "session-notes",
    anchor: sessionAnchor(session.id), texts: [session.body],
    related: SESSION_TAG_KINDS.flatMap((kind) => session[SESSION_TAG_FIELD[kind]].map((id) => campaign[kind][id]?.title ?? "")),
  }))
  const items = sortedEntries(campaign.inventory.equipment).map((item): Searchable => ({
    kind: "item", id: item.id, title: item.name, tags: [], module: "party-inventory", anchor: partyItemAnchor(item.id),
    texts: [item.description], related: [],
  }))
  return [setting, ...entries, ...sessionNotes, ...items]
}

const toResult = (item: Searchable, quote: string | null): CampaignSearchResult =>
  ({ kind: item.kind, id: item.id, title: item.title, excerpt: quote, tags: item.tags, module: item.module, anchor: item.anchor })

const byKind = (results: CampaignSearchResult[]) =>
  SEARCH_RESULT_KINDS.flatMap((kind) => results.filter((result) => result.kind === kind))

/**
 * Everything in the campaign whose title, text or tags hold the query, ignoring case: listed by kind, those whose
 * title holds it first. Empty for an empty query.
 */
export function searchCampaign(campaign: Campaign, sessions: readonly CampaignSession[], query: string): CampaignSearchResult[] {
  const needle = query.trim().toLowerCase()
  if (needle === "") return []
  const matches = searchables(campaign, sessions).flatMap((item) => {
    const inTitle = item.title.toLowerCase().includes(needle)
    const quote = item.texts.map((text) => excerpt(text, needle)).find((found) => found != null) ?? null
    const elsewhere = [...item.tags, ...item.related].some((text) => text.toLowerCase().includes(needle))
    return inTitle || quote != null || elsewhere ? [{ result: toResult(item, quote), inTitle }] : []
  })
  return byKind([...matches.filter((match) => match.inTitle), ...matches.filter((match) => !match.inTitle)].map((match) => match.result))
}

/** Everything tagged with the tag, ignoring case, listed by kind. */
export function taggedWith(campaign: Campaign, sessions: readonly CampaignSession[], tag: string): CampaignSearchResult[] {
  return byKind(searchables(campaign, sessions)
    .filter((item) => item.tags.some((existing) => sameTag(existing, tag)))
    .map((item) => toResult(item, null)))
}

/** Every tag used in the campaign once, as first written, in alphabetical order: what a new tag can reuse. */
export function campaignTags(campaign: Campaign, sessions: readonly CampaignSession[]): string[] {
  const tags: string[] = []
  for (const item of searchables(campaign, sessions)) {
    for (const tag of item.tags) {
      if (!tags.some((existing) => sameTag(existing, tag))) tags.push(tag)
    }
  }
  return tags.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
}
