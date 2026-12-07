import { createDefaultCharacter } from "@/lib/character-types"
import {
  CAMPAIGN_MODULE_IDS,
  DEFAULT_CAMPAIGN_TAB_CONFIG,
  createDefaultCampaign,
  createPlayer,
  campaignIdFromInvite,
  characterSnapshot,
  staleSnapshotFields,
  nextOrder,
  parseCampaign,
  parseCampaignSession,
  sortedEntries,
} from "@/lib/campaign-types"

const stored = (overrides: Record<string, unknown> = {}) => ({
  ownerId: "owner",
  memberIds: ["owner"],
  members: { owner: { displayName: "Ann", joinedAt: { toMillis: () => 1000 } } },
  name: "The Lost Mine",
  ...overrides,
})

describe("createDefaultCampaign", () => {
  it("makes the creator its owner and only member", () => {
    const campaign = createDefaultCampaign("owner", "Ann")

    expect(campaign.ownerId).toBe("owner")
    expect(campaign.memberIds).toEqual(["owner"])
    expect(campaign.members).toEqual({ owner: { displayName: "Ann", joinedAt: null } })
  })

  it("starts with every collection empty and the default tabs", () => {
    const campaign = createDefaultCampaign("owner", "Ann")

    expect(campaign.players).toEqual({})
    expect(campaign.npcs).toEqual({})
    expect(campaign.inventory.equipment).toEqual({})
    expect(campaign.initiative).toEqual({ entries: {}, savedNames: [] })
    expect(campaign.tabConfig).toEqual(DEFAULT_CAMPAIGN_TAB_CONFIG)
  })

  it("gives each campaign its own id", () => {
    expect(createDefaultCampaign("owner", "Ann").id).not.toBe(createDefaultCampaign("owner", "Ann").id)
  })
})

describe("DEFAULT_CAMPAIGN_TAB_CONFIG", () => {
  it("names only campaign modules", () => {
    const modules = DEFAULT_CAMPAIGN_TAB_CONFIG.tabs.flatMap((tab) => tab.modules)

    expect(modules.every((id) => CAMPAIGN_MODULE_IDS.has(id))).toBe(true)
  })

  it("puts setting, links, locations and NPCs on the Campaign tab", () => {
    expect(DEFAULT_CAMPAIGN_TAB_CONFIG.tabs[0]).toEqual({
      id: "campaign",
      label: "Campaign",
      modules: ["campaign-setting", "links", "locations", "npcs"],
    })
  })
})

describe("campaignIdFromInvite", () => {
  it.each([
    ["an id", "0b6e2c1d-9f1a-4c5e-8f43-2a1d6c7e9b10", "0b6e2c1d-9f1a-4c5e-8f43-2a1d6c7e9b10"],
    ["an id with spaces around it", "  abc-123 ", "abc-123"],
    ["a link", "https://tabulapersonae.app/campaign/abc-123", "abc-123"],
    ["a link to a tab", "https://tabulapersonae.app/campaign/abc-123?tab=players#npcs-1", "abc-123"],
    ["a link to its settings", "http://localhost:5173/campaign/abc-123/settings", "abc-123"],
  ])("reads %s", (_, raw, id) => {
    expect(campaignIdFromInvite(raw)).toBe(id)
  })

  it.each([
    ["blank", "  "],
    ["a link to something else", "https://tabulapersonae.app/character/abc-123"],
    ["a path", "/campaign/abc-123"],
    ["text with a slash", "abc/123"],
  ])("refuses %s", (_, raw) => {
    expect(campaignIdFromInvite(raw)).toBeNull()
  })
})

describe("characterSnapshot", () => {
  it("copies what a card shows of the character", () => {
    const character = { ...createDefaultCharacter(), name: "Tordek", class: "Fighter", subclass: "Champion", level: 5, background: "Soldier", portraitUrl: "https://images.example.com/t.png", isPublic: true }

    expect(characterSnapshot(character)).toEqual({
      characterName: "Tordek", className: "Fighter", subclass: "Champion", level: 5, background: "Soldier",
      portraitUrl: "https://images.example.com/t.png", characterIsPublic: true,
    })
  })

  it("fills in fields an older character lacks", () => {
    const older = { ...createDefaultCharacter(), subclass: undefined, portraitUrl: undefined, isPublic: undefined }

    expect(characterSnapshot(older)).toMatchObject({ subclass: "", portraitUrl: "", characterIsPublic: false })
  })
})

describe("staleSnapshotFields", () => {
  it("is only what changed", () => {
    const character = { ...createDefaultCharacter(), name: "Tordek", level: 6 }
    const player = createPlayer(0, { ...characterSnapshot({ ...character, level: 5 }), characterId: character.id })

    expect(staleSnapshotFields(player, character)).toEqual({ level: 6 })
  })
})

describe("createPlayer", () => {
  it("is a blank card at the given place, with a new id", () => {
    const player = createPlayer(3)

    expect(player).toMatchObject({ order: 3, userId: null, characterId: null, playerName: "", level: null, characterIsPublic: false })
    expect(player.id).not.toBe(createPlayer(3).id)
  })

  it("takes the fields given", () => {
    expect(createPlayer(0, { userId: "u1", playerName: "Ann" })).toMatchObject({ userId: "u1", playerName: "Ann" })
  })
})

describe("sortedEntries", () => {
  it("sorts by order", () => {
    const map = { b: { id: "b", order: 2 }, a: { id: "a", order: 1 } }

    expect(sortedEntries(map).map((item) => item.id)).toEqual(["a", "b"])
  })

  it("breaks a tie by id, so two players adding at once see the same order", () => {
    const map = { z: { id: "z", order: 1 }, m: { id: "m", order: 1 } }

    expect(sortedEntries(map).map((item) => item.id)).toEqual(["m", "z"])
  })
})

describe("nextOrder", () => {
  it("is 0 for an empty collection", () => {
    expect(nextOrder({})).toBe(0)
  })

  it("comes after the highest order", () => {
    expect(nextOrder({ a: { id: "a", order: 4 }, b: { id: "b", order: 1 } })).toBe(5)
  })
})

describe("parseCampaign", () => {
  it.each([
    ["null", null],
    ["a string", "campaign"],
    ["a document without an owner", { memberIds: ["owner"] }],
    ["a document without members", { ownerId: "owner" }],
  ])("returns null for %s", (_label, data) => {
    expect(parseCampaign("c1", data)).toBeNull()
  })

  it("fills in every missing collection", () => {
    const campaign = parseCampaign("c1", stored())

    expect(campaign).toMatchObject({
      id: "c1",
      name: "The Lost Mine",
      setting: "",
      highlightImageUrl: "",
      players: {},
      links: {},
      npcs: {},
      locations: {},
      inventory: { equipment: {}, coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 } },
      initiative: { entries: {}, savedNames: [] },
      tabConfig: DEFAULT_CAMPAIGN_TAB_CONFIG,
    })
  })

  it("reads a member's join time from the server timestamp", () => {
    expect(parseCampaign("c1", stored())?.members.owner).toEqual({ displayName: "Ann", joinedAt: 1000 })
  })

  it("leaves the join time null before the server has set it", () => {
    const campaign = parseCampaign("c1", stored({ members: { owner: { displayName: "Ann", joinedAt: null } } }))

    expect(campaign?.members.owner.joinedAt).toBeNull()
  })

  it("takes each item's id from its key", () => {
    const campaign = parseCampaign("c1", stored({ npcs: { n1: { id: "stale", order: 3, title: "Sildar" } } }))

    expect(campaign?.npcs).toEqual({ n1: { id: "n1", order: 3, title: "Sildar", description: "", url: "" } })
  })

  it("drops an item that is not an object", () => {
    const campaign = parseCampaign("c1", stored({ links: { l1: "https://example.com", l2: { title: "Wiki" } } }))

    expect(Object.keys(campaign?.links ?? {})).toEqual(["l2"])
  })

  it("reads a player card, leaving unknown or missing fields empty", () => {
    const campaign = parseCampaign("c1", stored({
      players: { p1: { userId: "u1", characterId: "ch1", playerName: "Bo", level: "3", characterIsPublic: true } },
    }))

    expect(campaign?.players.p1).toMatchObject({
      id: "p1",
      userId: "u1",
      characterId: "ch1",
      playerName: "Bo",
      characterName: "",
      level: null,
      characterIsPublic: true,
    })
  })

  it("reads a card with no user or character as null", () => {
    const campaign = parseCampaign("c1", stored({ players: { p1: { playerName: "Cy" } } }))

    expect(campaign?.players.p1).toMatchObject({ userId: null, characterId: null, characterIsPublic: false })
  })

  it("reads initiative rows and saved names", () => {
    const campaign = parseCampaign("c1", stored({
      initiative: { entries: { r1: { name: "Goblin", initiative: 12, order: 0 } }, savedNames: ["Goblin", 4] },
    }))

    expect(campaign?.initiative).toEqual({
      entries: { r1: { id: "r1", order: 0, name: "Goblin", initiative: 12, playerId: null } },
      savedNames: ["Goblin"],
    })
  })

  it("reads party items, which are never equipped", () => {
    const campaign = parseCampaign("c1", stored({
      inventory: { equipment: { i1: { name: "Rope", type: "other", quantity: 2, equipped: true } }, coins: { gp: 30 } },
    }))

    expect(campaign?.inventory.equipment.i1).toMatchObject({ id: "i1", name: "Rope", quantity: 2, weight: 0, equipped: false })
    expect(campaign?.inventory.coins).toEqual({ cp: 0, sp: 0, ep: 0, gp: 30, pp: 0 })
  })

  it("keeps the campaign's own tabs, dropping modules this version doesn't know", () => {
    const campaign = parseCampaign("c1", stored({
      tabConfig: { tabs: [{ id: "t", label: "All", modules: ["npcs", "future-module"] }] },
    }))

    expect(campaign?.tabConfig).toEqual({ tabs: [{ id: "t", label: "All", modules: ["npcs"] }] })
  })

  it("falls back to the default tabs when they can't be read", () => {
    expect(parseCampaign("c1", stored({ tabConfig: "tabs" }))?.tabConfig).toEqual(DEFAULT_CAMPAIGN_TAB_CONFIG)
  })

  it("keeps only string member ids", () => {
    expect(parseCampaign("c1", stored({ memberIds: ["owner", 3] }))?.memberIds).toEqual(["owner"])
  })
})

describe("parseCampaignSession", () => {
  it("reads a session", () => {
    expect(parseCampaignSession("s1", { title: "Session 1", date: "2026-12-01", body: "Met Sildar", npcIds: ["n1"] }))
      .toEqual({ id: "s1", title: "Session 1", date: "2026-12-01", body: "Met Sildar", npcIds: ["n1"], locationIds: [] })
  })

  it("leaves every field empty for data that isn't a session", () => {
    expect(parseCampaignSession("s1", null))
      .toEqual({ id: "s1", title: "", date: "", body: "", npcIds: [], locationIds: [] })
  })
})
