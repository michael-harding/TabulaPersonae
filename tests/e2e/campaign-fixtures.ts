import { randomUUID } from "node:crypto"

import { type Page, type TestInfo } from "@playwright/test"

import { testCharacter } from "../visual/fixtures"
import { HIGHLIGHT_URL, MAP_URL, PORTRAIT_URL, stubImages } from "../visual/images"
import { createUser, seedCharacter, seedDoc, signIn, Timestamp, withUniqueId, type TestUser } from "./emulator"
import { expect } from "./test"

// Campaigns as the app stores them, for the specs that run against the emulators. Literal documents rather than
// the app's own helpers, so that a change to those can't quietly change what the tests start from.

export const CAMPAIGN_TABS = ["campaign", "players", "session-notes", "inventory"]

const TABS = [
  { id: "campaign", label: "Campaign", modules: ["campaign-setting", "links", "locations", "npcs"] },
  { id: "players", label: "Players", modules: ["players", "characters", "initiative"] },
  { id: "session-notes", label: "Session Notes", modules: ["search", "session-notes"] },
  { id: "inventory", label: "Inventory", modules: ["party-inventory"] },
]

/** A card with nothing filled in. Every card also has the userId of the member who added it. */
export const blankCharacter = {
  characterId: null, playerName: "", characterName: "", pronouns: "", species: "", className: "", subclass: "", level: null,
  background: "", backstoryUrl: "", characterSheetUrl: "", portraitUrl: "", characterIsPublic: false,
}

/** The token of a campaign seedCampaign stored, made the moment it was stored. */
export const inviteToken = (campaignId: string) => `token-${campaignId}-00000000000000000000`

/**
 * Stores a campaign owned by the first member, as the app would have. Returns its id. Give `schemaVersion: undefined`
 * for one stored before versions existed.
 */
export async function seedCampaign(members: { user: TestUser; name: string }[], fields: Record<string, unknown> = {}): Promise<string> {
  const id = `campaign-${randomUUID().slice(0, 8)}`
  const now = new Timestamp(new Date())
  await seedDoc(`campaigns/${id}`, {
    ownerId: members[0].user.uid,
    memberIds: members.map((m) => m.user.uid),
    members: Object.fromEntries(members.map((m) => [m.user.uid, { displayName: m.name, joinedAt: now }])),
    invite: { token: inviteToken(id), createdAt: now },
    schemaVersion: "1.0.0",
    name: "Lost Mine",
    highlightImageUrl: "",
    setting: "",
    tabConfig: { tabs: TABS },
    characters: {},
    links: {},
    npcs: {},
    locations: {},
    groups: {},
    inventory: { equipment: {}, coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 } },
    initiative: { entries: {}, savedNames: [] },
    createdAt: now,
    updatedAt: now,
    ...fields,
  })
  return id
}

const entry = (id: string, order: number, title: string, url = "", tags: string[] = []) =>
  ({ id, order, title, description: `About **${title}**.`, url, tags })

/**
 * Signs in a member of a campaign with something in every module, and one of their characters linked to its
 * `linked` card, as the audits and visual baselines need. Images are off unless given: only the visual suite
 * answers their requests (tests/visual/images.ts). Returns the campaign's id.
 */
export async function seedFullCampaign(
  page: Page,
  testInfo: TestInfo,
  images: { highlightImageUrl: string; portraitUrl: string; mapUrl: string } = { highlightImageUrl: "", portraitUrl: "", mapUrl: "" },
): Promise<string> {
  const user = await createUser(testInfo)
  const character = withUniqueId({ ...testCharacter, isPublic: true, portraitUrl: images.portraitUrl })
  await seedCharacter(user.uid, character)
  const id = await seedCampaign([{ user, name: "Ann" }], {
    highlightImageUrl: images.highlightImageUrl,
    setting: "The Sword Coast, *near Neverwinter*.",
    links: { wiki: entry("wiki", 0, "Campaign Wiki", "https://example.com/wiki") },
    locations: { phandalin: entry("phandalin", 0, "Phandalin", images.mapUrl, ["Caravan Route"]) },
    npcs: { gundren: entry("gundren", 0, "Gundren", "", ["Merchant", "Caravan Route"]), sildar: entry("sildar", 1, "Sildar") },
    characters: {
      linked: {
        ...blankCharacter, id: "linked", order: 0, userId: user.uid, characterId: character.id,
        // The character's own values, so opening the campaign has nothing to bring up to date
        characterName: character.name, pronouns: character.pronouns ?? "", species: character.race, className: character.class, subclass: character.subclass ?? "", level: character.level,
        background: character.background, portraitUrl: images.portraitUrl, characterIsPublic: true,
      },
      manual: {
        ...blankCharacter, id: "manual", order: 1, userId: user.uid, characterName: "Tordek", className: "Fighter", level: 3,
        characterSheetUrl: "https://example.com/sheet",
      },
    },
    initiative: {
      entries: {
        tordek: { id: "tordek", order: 0, name: "Tordek", initiative: 15, campaignCharacterId: "manual" },
        goblin: { id: "goblin", order: 1, name: "Goblin", initiative: null, campaignCharacterId: null },
      },
      savedNames: ["Goblin", "Bugbear"],
    },
    inventory: {
      equipment: { tent: { id: "tent", order: 0, name: "Tent", quantity: 1, weight: 20, description: "", equipped: false, type: "other" } },
      coins: { cp: 0, sp: 12, ep: 0, gp: 50, pp: 0 },
    },
  })
  await seedDoc(`campaigns/${id}/sessions/s1`, {
    title: "Goblin Arrows", date: "2026-12-01", body: "Met **Sildar** on the road.", npcIds: ["sildar"], locationIds: ["phandalin"],
    tags: ["Caravan Route"],
    updatedAt: new Timestamp(new Date()),
  })
  // Open, so that its notes and tags are on the page
  await page.addInitScript((key) => localStorage.setItem(key, JSON.stringify(["s1"])), `dnd-collapsible-sessions-${id}`)
  await signIn(page, user)
  return id
}

/** seedFullCampaign with an image in each place a campaign shows one, answered by stubImages. */
export async function seedFullCampaignWithImages(page: Page, testInfo: TestInfo): Promise<string> {
  await stubImages(page)
  return seedFullCampaign(page, testInfo, { highlightImageUrl: HIGHLIGHT_URL, portraitUrl: PORTRAIT_URL, mapUrl: MAP_URL })
}

/** The campaign a campaign popup opens from (CampaignPopupCase in tests/popup-cases.ts). */
export function seedForPopup(page: Page, testInfo: TestInfo, popup: { images?: boolean }): Promise<string> {
  return popup.images === true ? seedFullCampaignWithImages(page, testInfo) : seedFullCampaign(page, testInfo)
}

/** Opens a tab of the campaign, waiting until it shows. */
export async function openCampaign(page: Page, id: string, tab?: string): Promise<void> {
  await page.goto(tab == null ? `/campaign/${id}` : `/campaign/${id}?tab=${tab}`)
  await expect(page.locator('[data-test="campaign-header"]')).toBeVisible()
}
