import type { Character, Equipment } from '@/lib/character-types'
import { parseSchemaVersion } from '@/lib/schema-version'
import { parseTabConfig, type UserTabConfig } from '@/lib/tab-config-types'

/**
 * The version of the campaign data model this app writes. Every change to what a campaign document holds bumps it:
 * the major version when an older app could no longer read the document correctly, as when a field is removed or
 * changes meaning. A step in `campaign-migrations.ts` brings an older document up to date.
 */
export const CAMPAIGN_SCHEMA_VERSION = '1.0.0'

// These limits must match firestore.rules
/** Accounts that can open the campaign, the owner included. */
export const CAMPAIGN_MAX_MEMBERS = 20
/**
 * Character cards. Higher than the member limit because a member may add several, such as one for a player who
 * doesn't use the app. Bounds the document's size as much as anything.
 */
export const CAMPAIGN_MAX_CHARACTERS = 40
/** Players without an account, typed in by members. */
export const CAMPAIGN_MAX_PLAYERS = 20
/** Per member or player. The rules can check only a member's own, as they can't look inside each player. */
export const PLAYER_MAX_CONTACTS = 10
export const CAMPAIGN_NAME_MAX_LENGTH = 100
export const CAMPAIGN_INVITE_DAYS = 14
export const SESSION_TITLE_MAX_LENGTH = 200
/** On a link, NPC, location, group or session. The rules check a session's, and the form an entry's. */
export const TAG_MAX_COUNT = 20
const DAY_MS = 24 * 60 * 60 * 1000
// Checked by the form alone: the rules can't look inside a list
export const PLAYER_NAME_MAX_LENGTH = 40
export const CONTACT_LABEL_MAX_LENGTH = 40
export const CONTACT_VALUE_MAX_LENGTH = 200
export const TAG_MAX_LENGTH = 40

export type CampaignModuleId =
  | 'search'
  | 'campaign-setting'
  | 'links'
  | 'locations'
  | 'npcs'
  | 'groups'
  | 'players'
  | 'characters'
  | 'initiative'
  | 'session-notes'
  | 'party-inventory'

export const CAMPAIGN_MODULE_IDS: ReadonlySet<string> = new Set<string>([
  'search', 'campaign-setting', 'links', 'locations', 'npcs', 'groups', 'players', 'characters', 'initiative', 'session-notes',
  'party-inventory',
] satisfies CampaignModuleId[])

export type CampaignTabConfig = UserTabConfig<CampaignModuleId>

export const DEFAULT_CAMPAIGN_TAB_CONFIG: CampaignTabConfig = {
  tabs: [
    { id: 'campaign', label: 'Campaign', modules: ['search', 'campaign-setting', 'links'] },
    { id: 'npcs-locations', label: 'NPCs/Locations', modules: ['search', 'locations', 'groups', 'npcs'] },
    { id: 'players', label: 'Players', modules: ['players', 'characters', 'initiative'] },
    { id: 'session-notes', label: 'Session Notes', modules: ['search', 'session-notes'] },
    { id: 'inventory', label: 'Inventory', modules: ['party-inventory'] },
  ],
}

/**
 * Whether a shared campaign's public page shows each module. The Players module shows who is in the campaign, their
 * contacts and its invite link, none of which the public copy holds.
 */
export const CAMPAIGN_MODULE_PUBLIC_SAFE: Record<CampaignModuleId, boolean> = {
  search: true,
  'campaign-setting': true,
  links: true,
  locations: true,
  npcs: true,
  groups: true,
  players: false,
  characters: true,
  initiative: true,
  'session-notes': true,
  'party-inventory': true,
}

/** The tabs of a shared campaign's public page: the campaign's own, with only the modules safe to show anyone. */
export function publicCampaignTabs(config: CampaignTabConfig): CampaignTabConfig['tabs'] {
  return config.tabs
    .map((tab) => ({ ...tab, modules: tab.modules.filter((id) => CAMPAIGN_MODULE_PUBLIC_SAFE[id]) }))
    .filter((tab) => tab.modules.length > 0)
}

/** The address of a shared campaign's public page, open at a tab when one is given. */
export function publicCampaignPath(campaignId: string, tabId?: string): string {
  const path = `/share/campaign/${campaignId}`
  return tabId == null ? path : `${path}?tab=${encodeURIComponent(tabId)}`
}

/** One way to reach a player, such as Discord or Email, as they or another member typed it in. */
export interface PlayerContact {
  label: string
  value: string
}

export interface CampaignMember {
  displayName: string
  /** Copied from the member's profile, as their name is; empty when they have given none. */
  pronouns: string
  // null: the join has not reached the server yet, so it has no server time
  joinedAt: number | null
  /** Only the member can change their own. */
  contacts: PlayerContact[]
}

/** Anyone signed in with the token can join until it expires, after which any member's visit replaces it. */
export interface CampaignInvite {
  token: string
  // null: not yet on the server, so it has no server time
  createdAt: number | null
}

/** Something that keeps its place in a list stored as a map keyed by id. */
export interface Ordered {
  id: string
  order: number
}

/** A link, NPC, location or group card. */
export interface CampaignEntry extends Ordered {
  title: string
  /** Markdown. */
  description: string
  url: string
  /** Only the NPC form exposes these two; an NPC can be both. */
  ally: boolean
  antagonist: boolean
  /** Labels typed in by players, such as "Merchant", shared with other entries and sessions to find them together. */
  tags: string[]
}

export type CampaignEntryKind = 'links' | 'npcs' | 'locations' | 'groups'

/**
 * A character card, belonging to the member who added it. One linked to a character shows that member's name in the
 * campaign as the player's, and a copy of the character's details, refreshed by the character's owner: other members
 * can't read a private character. One typed in by hand shows its own player name, since its player may have no
 * account.
 */
export interface CampaignCharacter extends Ordered {
  userId: string
  // null: the card isn't linked to a character
  characterId: string | null
  /** Only for a card typed in by hand. Never in the public copy, which names no players. */
  playerName: string
  characterName: string
  pronouns: string
  species: string
  className: string
  subclass: string
  // null: no level given
  level: number | null
  background: string
  backstoryUrl: string
  characterSheetUrl: string
  portraitUrl: string
  /** Only for a linked character: links to its sheet and backstory are shown only when it is shared. */
  characterIsPublic: boolean
}

/** A player without an account, typed in by any member so that the others have their details. */
export interface CampaignPlayer extends Ordered {
  name: string
  pronouns: string
  contacts: PlayerContact[]
}

export type PartyItem = Equipment & { order: number }

export type Coins = NonNullable<Character['coins']>

export interface InitiativeEntry extends Ordered {
  name: string
  // null: not rolled yet
  initiative: number | null
  // null: an enemy or NPC rather than a player's character
  campaignCharacterId: string | null
}

export interface Campaign {
  id: string
  /** The data model version the document was last brought up to, as `CAMPAIGN_SCHEMA_VERSION`. */
  schemaVersion: string
  ownerId: string
  memberIds: string[]
  members: Record<string, CampaignMember>
  invite: CampaignInvite
  /** Only the owner can change it. While on, a copy without the membership is kept for anyone to read. */
  isPublic: boolean
  name: string
  highlightImageUrl: string
  /** Hex, as a character's sheetColor. Empty: the theme's own. */
  sheetColor: string
  /** Hex, as a character's sheetBackground. Empty: the theme's own. */
  sheetBackground: string
  /** Markdown. */
  setting: string
  tabConfig: CampaignTabConfig
  characters: Record<string, CampaignCharacter>
  /** Never in the public copy: their contacts are for the members alone. */
  players: Record<string, CampaignPlayer>
  links: Record<string, CampaignEntry>
  npcs: Record<string, CampaignEntry>
  locations: Record<string, CampaignEntry>
  groups: Record<string, CampaignEntry>
  inventory: { equipment: Record<string, PartyItem>; coins: Coins }
  initiative: { entries: Record<string, InitiativeEntry>; savedNames: string[] }
}

/** A session's notes. Kept in their own document, so the campaign document doesn't grow with every session. */
export interface CampaignSession {
  id: string
  title: string
  /** yyyy-mm-dd. */
  date: string
  /** Markdown. */
  body: string
  npcIds: string[]
  locationIds: string[]
  groupIds: string[]
  /** As an entry's. */
  tags: string[]
}

export function createDefaultCampaign(ownerId: string, displayName: string): Campaign {
  return {
    id: crypto.randomUUID(),
    schemaVersion: CAMPAIGN_SCHEMA_VERSION,
    ownerId,
    memberIds: [ownerId],
    members: { [ownerId]: { displayName, pronouns: '', joinedAt: null, contacts: [] } },
    invite: createInvite(),
    isPublic: false,
    name: 'New Campaign',
    highlightImageUrl: '',
    sheetColor: '',
    sheetBackground: '',
    setting: '',
    tabConfig: DEFAULT_CAMPAIGN_TAB_CONFIG,
    characters: {},
    players: {},
    links: {},
    npcs: {},
    locations: {},
    groups: {},
    inventory: { equipment: {}, coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 } },
    initiative: { entries: {}, savedNames: [] },
  }
}

/** A blank card of the member's, with the fields given. */
export function createCampaignCharacter(
  order: number,
  userId: string,
  fields: Partial<Omit<CampaignCharacter, 'id' | 'order' | 'userId'>> = {},
): CampaignCharacter {
  return {
    id: crypto.randomUUID(),
    order,
    userId,
    characterId: null,
    playerName: '',
    characterName: '',
    pronouns: '',
    species: '',
    className: '',
    subclass: '',
    level: null,
    background: '',
    backstoryUrl: '',
    characterSheetUrl: '',
    portraitUrl: '',
    characterIsPublic: false,
    ...fields,
  }
}

export function createCampaignPlayer(order: number, fields: Partial<Omit<CampaignPlayer, 'id' | 'order'>> = {}): CampaignPlayer {
  return { id: crypto.randomUUID(), order, name: '', pronouns: '', contacts: [], ...fields }
}

/** A new token, its time set by the server when saved. */
export function createInvite(): CampaignInvite {
  return { token: crypto.randomUUID(), createdAt: null }
}

/** Null while the invite has no server time yet. Must match the expiry in firestore.rules. */
export function inviteExpiresAt(invite: CampaignInvite): number | null {
  return invite.createdAt == null ? null : invite.createdAt + CAMPAIGN_INVITE_DAYS * DAY_MS
}

/** A campaign without a token, as parsed from a document that has none, has nothing to join with. */
export function inviteExpired(invite: CampaignInvite, now: number): boolean {
  const expiresAt = inviteExpiresAt(invite)
  return invite.token === '' || (expiresAt != null && now >= expiresAt)
}

/** The search parameter carrying an invite's token. */
export const INVITE_PARAM = 'invite'

export function invitePath(campaignId: string, token: string): string {
  return `/campaign/${campaignId}?${INVITE_PARAM}=${encodeURIComponent(token)}`
}

const CAMPAIGN_PATH_PATTERN = /^\/campaign\/([\w-]{1,128})(?:\/|$)/

/** The campaign and token in an invite link a player was given. Null for anything else. */
export function parseInviteLink(raw: string): { campaignId: string; token: string } | null {
  try {
    const url = new URL(raw.trim())
    const campaignId = CAMPAIGN_PATH_PATTERN.exec(url.pathname)?.[1]
    const token = url.searchParams.get(INVITE_PARAM)
    return campaignId != null && token ? { campaignId, token } : null
  } catch {
    return null
  }
}

/** What a card linked to a character shows of it. */
export type CharacterSnapshot = Pick<
  CampaignCharacter,
  'characterName' | 'pronouns' | 'species' | 'className' | 'subclass' | 'level' | 'background' | 'portraitUrl' | 'characterIsPublic'
>

export const CHARACTER_SNAPSHOT_FIELDS = [
  'characterName', 'pronouns', 'species', 'className', 'subclass', 'level', 'background', 'portraitUrl', 'characterIsPublic',
] as const satisfies readonly (keyof CharacterSnapshot)[]

export function characterSnapshot(character: Character): CharacterSnapshot {
  return {
    characterName: character.name,
    pronouns: character.pronouns ?? '',
    species: character.race,
    className: character.class,
    subclass: character.subclass ?? '',
    level: character.level,
    background: character.background,
    portraitUrl: character.portraitUrl ?? '',
    characterIsPublic: character.isPublic ?? false,
  }
}

/** The fields of the card's copy that no longer match the character. */
export function staleSnapshotFields(card: CampaignCharacter, character: Character): Partial<CharacterSnapshot> {
  const snapshot = characterSnapshot(character)
  return Object.fromEntries(CHARACTER_SNAPSHOT_FIELDS
    .filter((field) => card[field] !== snapshot[field])
    .map((field) => [field, snapshot[field]]))
}

/** By `order`, then by id so that two items given the same order by different players stay put. */
export function sortedEntries<T extends Ordered>(map: Record<string, T>): T[] {
  return Object.values(map).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
}

/** An order that puts a new item after every existing one. */
export function nextOrder(map: Record<string, Ordered>): number {
  return Object.values(map).reduce((max, item) => Math.max(max, item.order + 1), 0)
}

// unknown: stored documents can hold anything, including data written by an older or newer app version.
// Every parser below takes `unknown` for that reason.
type Raw = Record<string, unknown> // unknown: see above

function asRecord(value: unknown): Raw | null {
  return value != null && typeof value === 'object' && !Array.isArray(value) ? value as Raw : null
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

/**
 * The `hiddenCampaignIds` field of the user's own `userSettings/{uid}` document: campaigns they have hidden from
 * their list. Hiding is the user's choice alone, so it is kept with their settings rather than in the campaign.
 */
export function parseHiddenCampaignIds(value: unknown): string[] {
  return stringList(value)
}

/** A Firestore Timestamp, without importing the SDK here. */
export function millis(value: unknown): number | null {
  const toMillis = asRecord(value)?.toMillis
  return typeof toMillis === 'function' ? (toMillis as () => number).call(value) : null
}

/**
 * The `campaignOpenedAt` field of the user's own `userSettings/{uid}` document: when they last opened each campaign,
 * in milliseconds, by campaign id. Like hiding, it is the user's alone, so it is kept with their settings.
 */
export function parseCampaignOpenedTimes(value: unknown): Record<string, number> {
  const opened: Record<string, number> = {}
  for (const [id, time] of Object.entries(asRecord(value) ?? {})) {
    const openedAt = millis(time)
    if (openedAt != null) opened[id] = openedAt
  }
  return opened
}

/** Parses each value of a map keyed by id, taking the id from the key and dropping values that aren't objects. */
function parseMap<T>(value: unknown, parse: (id: string, raw: Raw) => T): Record<string, T> {
  const result: Record<string, T> = {}
  for (const [id, item] of Object.entries(asRecord(value) ?? {})) {
    const raw = asRecord(item)
    if (raw != null) result[id] = parse(id, raw)
  }
  return result
}

function parseEntry(id: string, raw: Raw): CampaignEntry {
  return {
    id,
    order: numberOrNull(raw.order) ?? 0,
    title: text(raw.title),
    description: text(raw.description),
    url: text(raw.url),
    ally: raw.ally === true,
    antagonist: raw.antagonist === true,
    tags: stringList(raw.tags),
  }
}

function parseCampaignCharacter(id: string, raw: Raw): CampaignCharacter {
  return {
    id,
    order: numberOrNull(raw.order) ?? 0,
    userId: text(raw.userId),
    characterId: typeof raw.characterId === 'string' ? raw.characterId : null,
    playerName: text(raw.playerName),
    characterName: text(raw.characterName),
    pronouns: text(raw.pronouns),
    species: text(raw.species),
    className: text(raw.className),
    subclass: text(raw.subclass),
    level: numberOrNull(raw.level),
    background: text(raw.background),
    backstoryUrl: text(raw.backstoryUrl),
    characterSheetUrl: text(raw.characterSheetUrl),
    portraitUrl: text(raw.portraitUrl),
    characterIsPublic: raw.characterIsPublic === true,
  }
}

function parseContacts(value: unknown): PlayerContact[] {
  if (!Array.isArray(value)) return []
  return value
    .map(asRecord)
    .filter((raw): raw is Raw => raw != null)
    .map((raw) => ({ label: text(raw.label), value: text(raw.value) }))
}

function parseCampaignPlayer(id: string, raw: Raw): CampaignPlayer {
  return { id, order: numberOrNull(raw.order) ?? 0, name: text(raw.name), pronouns: text(raw.pronouns), contacts: parseContacts(raw.contacts) }
}

function parseInitiativeEntry(id: string, raw: Raw): InitiativeEntry {
  return {
    id,
    order: numberOrNull(raw.order) ?? 0,
    name: text(raw.name),
    initiative: numberOrNull(raw.initiative),
    campaignCharacterId: typeof raw.campaignCharacterId === 'string' ? raw.campaignCharacterId : null,
  }
}

function parsePartyItem(id: string, raw: Raw): PartyItem {
  // The item modal and inventory list validate an item's own fields, as they do for a character's equipment
  return {
    ...(raw as unknown as Equipment), // unknown: see above
    id,
    order: numberOrNull(raw.order) ?? 0,
    name: text(raw.name),
    description: text(raw.description),
    quantity: numberOrNull(raw.quantity) ?? 1,
    weight: numberOrNull(raw.weight) ?? 0,
    equipped: false,
  }
}

function parseCoins(value: unknown): Coins {
  const raw = asRecord(value) ?? {}
  const coin = (denomination: keyof Coins) => numberOrNull(raw[denomination]) ?? 0
  return { cp: coin('cp'), sp: coin('sp'), ep: coin('ep'), gp: coin('gp'), pp: coin('pp') }
}

/** The fields a public copy holds too. */
function parseContent(raw: Raw): Omit<Campaign, 'id' | 'ownerId' | 'memberIds' | 'members' | 'invite' | 'isPublic' | 'players'> {
  const inventory = asRecord(raw.inventory) ?? {}
  const initiative = asRecord(raw.initiative) ?? {}
  return {
    schemaVersion: parseSchemaVersion(raw.schemaVersion),
    name: text(raw.name),
    highlightImageUrl: text(raw.highlightImageUrl),
    sheetColor: text(raw.sheetColor),
    sheetBackground: text(raw.sheetBackground),
    setting: text(raw.setting),
    tabConfig: parseTabConfig<CampaignModuleId>(raw.tabConfig, CAMPAIGN_MODULE_IDS) ?? DEFAULT_CAMPAIGN_TAB_CONFIG,
    characters: parseMap(raw.characters, parseCampaignCharacter),
    links: parseMap(raw.links, parseEntry),
    npcs: parseMap(raw.npcs, parseEntry),
    locations: parseMap(raw.locations, parseEntry),
    groups: parseMap(raw.groups, parseEntry),
    inventory: { equipment: parseMap(inventory.equipment, parsePartyItem), coins: parseCoins(inventory.coins) },
    initiative: { entries: parseMap(initiative.entries, parseInitiativeEntry), savedNames: stringList(initiative.savedNames) },
  }
}

/** Null if the data is not a campaign. Missing collections are filled in empty. */
export function parseCampaign(id: string, data: unknown): Campaign | null {
  const raw = asRecord(data)
  if (raw == null || typeof raw.ownerId !== 'string' || !Array.isArray(raw.memberIds)) return null
  const invite = asRecord(raw.invite) ?? {}
  return {
    id,
    ownerId: raw.ownerId,
    memberIds: stringList(raw.memberIds),
    members: parseMap(raw.members, (_id, member) => ({
      displayName: text(member.displayName),
      pronouns: text(member.pronouns),
      joinedAt: millis(member.joinedAt),
      contacts: parseContacts(member.contacts),
    })),
    invite: { token: text(invite.token), createdAt: millis(invite.createdAt) },
    isPublic: raw.isPublic === true,
    players: parseMap(raw.players, parseCampaignPlayer),
    ...parseContent(raw),
  }
}

// These must match the fields firestore.rules allow in publicCampaigns/{id}
/** What a public copy holds of the campaign: everything but who is in it, how to reach them, and how to join it. */
export const PUBLIC_CAMPAIGN_FIELDS = [
  'schemaVersion', 'name', 'highlightImageUrl', 'sheetColor', 'sheetBackground', 'setting', 'tabConfig',
  'characters', 'links', 'npcs', 'locations', 'groups', 'inventory', 'initiative',
] as const satisfies readonly (keyof Campaign)[]

/** The fields of a card left out of the public copy: whose it is, and who plays it. */
export const PRIVATE_CARD_FIELDS = ['userId', 'playerName'] as const satisfies readonly (keyof CampaignCharacter)[]

const PRIVATE_CARD_FIELD_SET: ReadonlySet<string> = new Set(PRIVATE_CARD_FIELDS)

export function isPrivateCardField(field: string): boolean {
  return PRIVATE_CARD_FIELD_SET.has(field)
}

/** A card in a public copy. */
export type PublicCampaignCharacter = Omit<CampaignCharacter, (typeof PRIVATE_CARD_FIELDS)[number]>

export type PublicCampaignData = Omit<Pick<Campaign, (typeof PUBLIC_CAMPAIGN_FIELDS)[number]>, 'characters'> & {
  characters: Record<string, PublicCampaignCharacter>
}

export function publicCampaignCharacter(card: CampaignCharacter): PublicCampaignCharacter {
  return Object.fromEntries(Object.entries(card).filter(([field]) => !isPrivateCardField(field))) as PublicCampaignCharacter
}

export function publicCampaignData(campaign: Campaign): PublicCampaignData {
  const characters = Object.fromEntries(Object.entries(campaign.characters).map(([id, card]) => [id, publicCampaignCharacter(card)]))
  return { ...Object.fromEntries(PUBLIC_CAMPAIGN_FIELDS.map((field) => [field, campaign[field]])) as Omit<PublicCampaignData, 'characters'>, characters }
}

/**
 * A public copy, as a campaign with nobody in it, so that the campaign modules can show it. Null if the data is not
 * an object.
 */
export function parsePublicCampaign(id: string, data: unknown): Campaign | null {
  const raw = asRecord(data)
  if (raw == null) return null
  return {
    id,
    ownerId: '',
    memberIds: [],
    members: {},
    invite: { token: '', createdAt: null },
    isPublic: true,
    players: {},
    ...parseContent(raw),
  }
}

export function parseCampaignSession(id: string, data: unknown): CampaignSession {
  const raw = asRecord(data) ?? {}
  return {
    id,
    title: text(raw.title),
    date: text(raw.date),
    body: text(raw.body),
    npcIds: stringList(raw.npcIds),
    locationIds: stringList(raw.locationIds),
    groupIds: stringList(raw.groupIds),
    tags: stringList(raw.tags),
  }
}
