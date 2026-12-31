import { createDefaultCharacter } from "@/lib/character-types"
import {
  CAMPAIGN_MODULE_IDS,
  CAMPAIGN_SCHEMA_VERSION,
  DEFAULT_CAMPAIGN_TAB_CONFIG,
  createDefaultCampaign,
  createCampaignCharacter,
  createCampaignPlayer,
  CAMPAIGN_INVITE_DAYS,
  inviteExpired,
  inviteExpiresAt,
  invitePath,
  parseInviteLink,
  characterSnapshot,
  staleSnapshotFields,
  nextOrder,
  parseCampaign,
  parseCampaignOpenedTimes,
  parseCampaignSession,
  parsePublicCampaign,
  PUBLIC_CAMPAIGN_FIELDS,
  publicCampaignData,
  publicCampaignPath,
  publicCampaignTabs,
  sortedEntries,
} from "@/lib/campaign-types"

const stored = (overrides: Record<string, unknown> = {}) => ({
  ownerId: "owner",
  memberIds: ["owner"],
  members: { owner: { displayName: "Ann", pronouns: "", joinedAt: { toMillis: () => 1000 } } },
  name: "The Lost Mine",
  ...overrides,
})

describe("createDefaultCampaign", () => {
  it("starts unshared", () => {
    expect(createDefaultCampaign("owner", "Ann").isPublic).toBe(false)
  })

  it("makes the creator its owner and only member", () => {
    const campaign = createDefaultCampaign("owner", "Ann")

    expect(campaign.ownerId).toBe("owner")
    expect(campaign.memberIds).toEqual(["owner"])
    expect(campaign.members).toEqual({ owner: { displayName: "Ann", pronouns: "", joinedAt: null, contacts: [] } })
  })

  it("starts with every collection empty and the default tabs", () => {
    const campaign = createDefaultCampaign("owner", "Ann")

    expect(campaign.characters).toEqual({})
    expect(campaign.players).toEqual({})
    expect(campaign.npcs).toEqual({})
    expect(campaign.groups).toEqual({})
    expect(campaign.inventory.equipment).toEqual({})
    expect(campaign.initiative).toEqual({ entries: {}, savedNames: [] })
    expect(campaign.tabConfig).toEqual(DEFAULT_CAMPAIGN_TAB_CONFIG)
  })

  it("gives each campaign its own id", () => {
    expect(createDefaultCampaign("owner", "Ann").id).not.toBe(createDefaultCampaign("owner", "Ann").id)
  })

  it("is stamped with this app's version of the data model", () => {
    expect(createDefaultCampaign("owner", "Ann").schemaVersion).toBe(CAMPAIGN_SCHEMA_VERSION)
  })
})

describe("DEFAULT_CAMPAIGN_TAB_CONFIG", () => {
  it("names only campaign modules", () => {
    const modules = DEFAULT_CAMPAIGN_TAB_CONFIG.tabs.flatMap((tab) => tab.modules)

    expect(modules.every((id) => CAMPAIGN_MODULE_IDS.has(id))).toBe(true)
  })

  it("puts Search above the setting and links on the Campaign tab", () => {
    expect(DEFAULT_CAMPAIGN_TAB_CONFIG.tabs[0]).toEqual({
      id: "campaign",
      label: "Campaign",
      modules: ["search", "campaign-setting", "links"],
    })
  })

  it("puts Search above locations, groups and NPCs on their own tab, second", () => {
    expect(DEFAULT_CAMPAIGN_TAB_CONFIG.tabs[1]).toEqual({
      id: "npcs-locations",
      label: "NPCs/Locations",
      modules: ["search", "locations", "groups", "npcs"],
    })
  })

  it("puts Search above the session notes", () => {
    expect(DEFAULT_CAMPAIGN_TAB_CONFIG.tabs.find((tab) => tab.id === "session-notes")?.modules).toEqual(["search", "session-notes"])
  })
})

describe("parseInviteLink", () => {
  it.each([
    ["a link", "https://tabulapersonae.app/campaign/abc-123?invite=t1", { campaignId: "abc-123", token: "t1" }],
    ["a link with spaces around it", "  https://tabulapersonae.app/campaign/abc-123?invite=t1 ", { campaignId: "abc-123", token: "t1" }],
    ["a link to a tab", "https://tabulapersonae.app/campaign/abc-123?tab=players&invite=t1#npcs-1", { campaignId: "abc-123", token: "t1" }],
  ])("reads %s", (_, raw, expected) => {
    expect(parseInviteLink(raw)).toEqual(expected)
  })

  it.each([
    ["blank", "  "],
    ["a campaign id", "0b6e2c1d-9f1a-4c5e-8f43-2a1d6c7e9b10"],
    ["a link without a token", "https://tabulapersonae.app/campaign/abc-123"],
    ["a link with an empty token", "https://tabulapersonae.app/campaign/abc-123?invite="],
    ["a link to something else", "https://tabulapersonae.app/character/abc-123?invite=t1"],
    ["a path", "/campaign/abc-123?invite=t1"],
  ])("refuses %s", (_, raw) => {
    expect(parseInviteLink(raw)).toBeNull()
  })

  it("reads the link invitePath makes", () => {
    expect(parseInviteLink(`https://x.example${invitePath("abc-123", "a b")}`)).toEqual({ campaignId: "abc-123", token: "a b" })
  })
})

describe("invite expiry", () => {
  const DAY = 24 * 60 * 60 * 1000

  it("expires the given number of days after it was made", () => {
    const invite = { token: "t1", createdAt: 1000 }

    expect(inviteExpiresAt(invite)).toBe(1000 + CAMPAIGN_INVITE_DAYS * DAY)
    expect(inviteExpired(invite, 1000 + CAMPAIGN_INVITE_DAYS * DAY - 1)).toBe(false)
    expect(inviteExpired(invite, 1000 + CAMPAIGN_INVITE_DAYS * DAY)).toBe(true)
  })

  it("hasn't expired while waiting for the server's time", () => {
    const invite = { token: "t1", createdAt: null }

    expect(inviteExpiresAt(invite)).toBeNull()
    expect(inviteExpired(invite, Date.now())).toBe(false)
  })

  it("has expired with no token", () => {
    expect(inviteExpired({ token: "", createdAt: null }, 0)).toBe(true)
  })

  it("is new in a new campaign", () => {
    const { invite } = createDefaultCampaign("u1", "Ann")

    expect(invite.createdAt).toBeNull()
    expect(invite.token).not.toBe(createDefaultCampaign("u1", "Ann").invite.token)
  })
})

describe("characterSnapshot", () => {
  it("copies what a card shows of the character", () => {
    const character = {
      ...createDefaultCharacter(), name: "Tordek", pronouns: "he/him", race: "Dwarf", class: "Fighter", subclass: "Champion", level: 5,
      background: "Soldier", portraitUrl: "https://images.example.com/t.png", isPublic: true,
    }

    expect(characterSnapshot(character)).toEqual({
      characterName: "Tordek", pronouns: "he/him", species: "Dwarf", className: "Fighter", subclass: "Champion", level: 5,
      background: "Soldier", portraitUrl: "https://images.example.com/t.png", characterIsPublic: true,
    })
  })

  it("fills in fields an older character lacks", () => {
    const older = { ...createDefaultCharacter(), pronouns: undefined, subclass: undefined, portraitUrl: undefined, isPublic: undefined }

    expect(characterSnapshot(older)).toMatchObject({ pronouns: "", subclass: "", portraitUrl: "", characterIsPublic: false })
  })
})

describe("staleSnapshotFields", () => {
  it("is only what changed", () => {
    const character = { ...createDefaultCharacter(), name: "Tordek", level: 6 }
    const card = createCampaignCharacter(0, "u1", { ...characterSnapshot({ ...character, level: 5 }), characterId: character.id })

    expect(staleSnapshotFields(card, character)).toEqual({ level: 6 })
  })

  it("brings the species and pronouns up to date", () => {
    const character = { ...createDefaultCharacter(), race: "Elf", pronouns: "they/them" }
    const card = createCampaignCharacter(0, "u1", { ...characterSnapshot({ ...character, race: "", pronouns: undefined }), characterId: character.id })

    expect(staleSnapshotFields(card, character)).toEqual({ species: "Elf", pronouns: "they/them" })
  })
})

describe("createCampaignCharacter", () => {
  it("is a blank card at the given place, with a new id", () => {
    const card = createCampaignCharacter(3, "u1")

    expect(card).toMatchObject({ order: 3, userId: "u1", characterId: null, characterName: "", level: null, characterIsPublic: false })
    expect(card.id).not.toBe(createCampaignCharacter(3, "u1").id)
  })

  it("takes the fields given", () => {
    expect(createCampaignCharacter(0, "u1", { characterName: "Tordek" })).toMatchObject({ userId: "u1", characterName: "Tordek" })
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
      sheetColor: "",
      sheetBackground: "",
      invite: { token: "", createdAt: null },
      characters: {},
      links: {},
      npcs: {},
      locations: {},
      groups: {},
      inventory: { equipment: {}, coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 } },
      initiative: { entries: {}, savedNames: [] },
      tabConfig: DEFAULT_CAMPAIGN_TAB_CONFIG,
    })
  })

  it("reads the campaign's colors", () => {
    const campaign = parseCampaign("c1", stored({ sheetColor: "#3b82f6", sheetBackground: "#180f08" }))

    expect(campaign).toMatchObject({ sheetColor: "#3b82f6", sheetBackground: "#180f08" })
  })

  it("reads the invite's time from the server timestamp", () => {
    const campaign = parseCampaign("c1", stored({ invite: { token: "t1", createdAt: { toMillis: () => 5000 } } }))

    expect(campaign?.invite).toEqual({ token: "t1", createdAt: 5000 })
  })

  it("reads a member's join time from the server timestamp", () => {
    expect(parseCampaign("c1", stored())?.members.owner).toEqual({ displayName: "Ann", pronouns: "", joinedAt: 1000, contacts: [] })
  })

  it("reads a member's pronouns, copied from their profile", () => {
    const campaign = parseCampaign("c1", stored({
      members: { owner: { displayName: "Ann", pronouns: "she/her", joinedAt: null } },
    }))
    expect(campaign?.members.owner.pronouns).toBe("she/her")
  })

  it("reads a member's contacts, dropping any that aren't objects", () => {
    const campaign = parseCampaign("c1", stored({
      members: { owner: { displayName: "Ann", pronouns: "", joinedAt: null, contacts: [{ label: "Discord", value: "ann#1" }, "ann@example.com", { label: 3 }] } },
    }))

    expect(campaign?.members.owner.contacts).toEqual([{ label: "Discord", value: "ann#1" }, { label: "", value: "" }])
  })

  it("reads a player without an account, with no contacts when the list is missing or not a list", () => {
    const campaign = parseCampaign("c1", stored({
      players: {
        pl1: { id: "stale", order: 2, name: "Cleo", pronouns: "she/her", contacts: [{ label: "Phone", value: "555-0101" }] },
        pl2: { name: "Dev", contacts: "none" },
        pl3: "Eve",
      },
    }))

    expect(campaign?.players).toEqual({
      pl1: { id: "pl1", order: 2, name: "Cleo", pronouns: "she/her", contacts: [{ label: "Phone", value: "555-0101" }] },
      pl2: { id: "pl2", order: 0, name: "Dev", pronouns: "", contacts: [] },
    })
  })

  it("has no players when the campaign has none stored", () => {
    expect(parseCampaign("c1", stored())?.players).toEqual({})
  })

  it("leaves the join time null before the server has set it", () => {
    const campaign = parseCampaign("c1", stored({ members: { owner: { displayName: "Ann", pronouns: "", joinedAt: null } } }))

    expect(campaign?.members.owner.joinedAt).toBeNull()
  })

  it("takes each item's id from its key", () => {
    const campaign = parseCampaign("c1", stored({ npcs: { n1: { id: "stale", order: 3, title: "Sildar" } } }))

    expect(campaign?.npcs).toEqual({ n1: { id: "n1", order: 3, title: "Sildar", description: "", url: "", ally: false, antagonist: false, tags: [] } })
  })

  it("reads an entry's tags, keeping only text", () => {
    const campaign = parseCampaign("c1", stored({ npcs: { n1: { title: "Sildar", tags: ["Merchant", 3, "Caravan Route"] } }, links: { l1: { tags: "Merchant" } } }))

    expect(campaign?.npcs.n1.tags).toEqual(["Merchant", "Caravan Route"])
    expect(campaign?.links.l1.tags).toEqual([])
  })

  it("reads an NPC's ally and antagonist marks, taking anything but true as unmarked", () => {
    const campaign = parseCampaign("c1", stored({ npcs: { n1: { title: "Sildar", ally: true, antagonist: "yes" } } }))

    expect(campaign?.npcs.n1).toMatchObject({ ally: true, antagonist: false })
  })

  it("reads groups as entries", () => {
    const campaign = parseCampaign("c1", stored({ groups: { g1: { order: 1, title: "Zhentarim", url: "https://example.com/z.png" } } }))

    expect(campaign?.groups).toEqual({ g1: { id: "g1", order: 1, title: "Zhentarim", description: "", url: "https://example.com/z.png", ally: false, antagonist: false, tags: [] } })
  })

  it("drops an item that is not an object", () => {
    const campaign = parseCampaign("c1", stored({ links: { l1: "https://example.com", l2: { title: "Wiki" } } }))

    expect(Object.keys(campaign?.links ?? {})).toEqual(["l2"])
  })

  it("reads a character card, leaving unknown or missing fields empty", () => {
    const campaign = parseCampaign("c1", stored({
      characters: { p1: { userId: "u1", characterId: "ch1", characterName: "Tordek", level: "3", characterIsPublic: true } },
    }))

    expect(campaign?.characters.p1).toMatchObject({
      id: "p1",
      userId: "u1",
      characterId: "ch1",
      characterName: "Tordek",
      playerName: "",
      pronouns: "",
      species: "",
      className: "",
      level: null,
      characterIsPublic: true,
    })
  })

  it("reads a typed-in card's player, pronouns and species", () => {
    const campaign = parseCampaign("c1", stored({
      characters: { p1: { userId: "u1", playerName: "Dee", characterName: "Cy", pronouns: "she/her", species: "Elf" } },
    }))

    expect(campaign?.characters.p1).toMatchObject({ playerName: "Dee", pronouns: "she/her", species: "Elf" })
  })

  it("reads a card with no character as unlinked", () => {
    const campaign = parseCampaign("c1", stored({ characters: { p1: { userId: "u1", characterName: "Cy" } } }))

    expect(campaign?.characters.p1).toMatchObject({ userId: "u1", characterId: null, characterIsPublic: false })
  })

  it("reads initiative rows and saved names", () => {
    const campaign = parseCampaign("c1", stored({
      initiative: { entries: { r1: { name: "Goblin", initiative: 12, order: 0 } }, savedNames: ["Goblin", 4] },
    }))

    expect(campaign?.initiative).toEqual({
      entries: { r1: { id: "r1", order: 0, name: "Goblin", initiative: 12, campaignCharacterId: null } },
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

  it.each([
    ["as stored", "1.2.3", "1.2.3"],
    ["as 0.0.0 when there is none, as before versions existed", undefined, "0.0.0"],
    ["as 0.0.0 when it isn't major.minor.patch", "v2", "0.0.0"],
  ])("reads the data model version %s", (_label, schemaVersion, expected) => {
    expect(parseCampaign("c1", stored({ schemaVersion }))?.schemaVersion).toBe(expected)
  })
})

describe("parseCampaign sharing", () => {
  it("reads whether the campaign is shared", () => {
    expect(parseCampaign("c1", stored({ isPublic: true }))?.isPublic).toBe(true)
  })

  it("reads a campaign from before sharing as unshared", () => {
    expect(parseCampaign("c1", stored())?.isPublic).toBe(false)
  })
})

describe("publicCampaignData", () => {
  const card = createCampaignCharacter(0, "owner", { characterName: "Mira" })
  const campaign = { ...createDefaultCampaign("owner", "Ann"), name: "Lost Mine", isPublic: true, characters: { [card.id]: card } }

  it("holds only the shareable fields", () => {
    expect(Object.keys(publicCampaignData(campaign)).sort()).toEqual([...PUBLIC_CAMPAIGN_FIELDS].sort())
  })

  it("leaves out the players without an account, and everyone's contacts and pronouns", () => {
    const player = createCampaignPlayer(0, { name: "Cleo", pronouns: "xe/xem", contacts: [{ label: "Phone", value: "555-0101" }] })
    const withContacts = {
      ...campaign,
      members: { owner: { displayName: "Ann", pronouns: "ze/hir", joinedAt: 1000, contacts: [{ label: "Email", value: "ann@example.com" }] } },
      players: { [player.id]: player },
    }

    const data = JSON.stringify(publicCampaignData(withContacts))

    expect(data).not.toContain("555-0101")
    expect(data).not.toContain("ann@example.com")
    expect(data).not.toContain("xe/xem")
    expect(data).not.toContain("ze/hir")
    expect(parsePublicCampaign("c1", JSON.parse(data))?.players).toEqual({})
  })

  it("leaves out whose each character card is, and who plays it", () => {
    const data = publicCampaignData({ ...campaign, characters: { [card.id]: { ...card, playerName: "Dee" } } })

    expect(data.characters[card.id]).toMatchObject({ characterName: "Mira" })
    expect(data.characters[card.id]).not.toHaveProperty("userId")
    expect(data.characters[card.id]).not.toHaveProperty("playerName")
  })

  it("reads back as the campaign's content, with nobody in it", () => {
    const parsed = parsePublicCampaign("c1", JSON.parse(JSON.stringify(publicCampaignData(campaign))))

    expect(parsed).toMatchObject({ id: "c1", name: "Lost Mine", ownerId: "", memberIds: [], members: {}, isPublic: true })
    expect(parsed?.invite.token).toBe("")
    expect(parsed?.characters[card.id]).toMatchObject({ characterName: "Mira", userId: "" })
  })
})

describe("parsePublicCampaign", () => {
  it("returns null for data that isn't an object", () => {
    expect(parsePublicCampaign("c1", null)).toBeNull()
  })

  it("ignores membership written into the copy", () => {
    const parsed = parsePublicCampaign("c1", { memberIds: ["u1"], members: { u1: { displayName: "Ann" } }, invite: { token: "t" } })

    expect(parsed).toMatchObject({ memberIds: [], members: {}, invite: { token: "" } })
  })
})

describe("publicCampaignTabs", () => {
  it("leaves out the Players module", () => {
    expect(publicCampaignTabs(DEFAULT_CAMPAIGN_TAB_CONFIG).find((tab) => tab.id === "players")?.modules).toEqual(["characters", "initiative"])
  })

  it("leaves out a tab left empty", () => {
    const tabs = publicCampaignTabs({ tabs: [
      { id: "a", label: "A", modules: ["players"] },
      { id: "b", label: "B", modules: ["session-notes"] },
    ] })

    expect(tabs.map((tab) => tab.id)).toEqual(["b"])
  })
})

describe("publicCampaignPath", () => {
  it("is the public page, open at a tab when one is given", () => {
    expect(publicCampaignPath("c1")).toBe("/share/campaign/c1")
    expect(publicCampaignPath("c1", "session notes")).toBe("/share/campaign/c1?tab=session%20notes")
  })
})

describe("parseCampaignSession", () => {
  it("reads a session", () => {
    expect(parseCampaignSession("s1", { title: "Session 1", date: "2026-12-01", body: "Met Sildar", npcIds: ["n1"], groupIds: ["g1"], tags: ["Caravan Route"] }))
      .toEqual({ id: "s1", title: "Session 1", date: "2026-12-01", body: "Met Sildar", npcIds: ["n1"], locationIds: [], groupIds: ["g1"], tags: ["Caravan Route"] })
  })

  it("leaves every field empty for data that isn't a session", () => {
    expect(parseCampaignSession("s1", null))
      .toEqual({ id: "s1", title: "", date: "", body: "", npcIds: [], locationIds: [], groupIds: [], tags: [] })
  })
})

describe("parseCampaignOpenedTimes", () => {
  it("reads each campaign's time, in milliseconds, by id", () => {
    expect(parseCampaignOpenedTimes({ a: { toMillis: () => 1000 }, b: { toMillis: () => 2000 } })).toEqual({ a: 1000, b: 2000 })
  })

  it("drops a time that isn't a timestamp", () => {
    expect(parseCampaignOpenedTimes({ a: { toMillis: () => 1000 }, b: 42, c: null, d: "yesterday" })).toEqual({ a: 1000 })
  })

  it("is empty for a missing or malformed field", () => {
    expect(parseCampaignOpenedTimes(null)).toEqual({})
    expect(parseCampaignOpenedTimes(undefined)).toEqual({})
    expect(parseCampaignOpenedTimes(["a"])).toEqual({})
    expect(parseCampaignOpenedTimes("a")).toEqual({})
  })
})
