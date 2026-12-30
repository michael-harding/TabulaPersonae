import { campaignTags, plainText, searchCampaign, taggedWith } from "@/lib/campaign-search"
import { createDefaultCampaign, type Campaign, type CampaignEntry, type CampaignSession, type PartyItem } from "@/lib/campaign-types"

const entry = (id: string, title: string, overrides: Partial<CampaignEntry> = {}): CampaignEntry =>
  ({ id, order: 0, title, description: "", url: "", ally: false, antagonist: false, tags: [], ...overrides })

const session = (id: string, overrides: Partial<CampaignSession> = {}): CampaignSession =>
  ({ id, title: `Session ${id}`, date: "2026-12-01", body: "", npcIds: [], locationIds: [], groupIds: [], tags: [], ...overrides })

const item = (id: string, name: string, description = ""): PartyItem =>
  ({ id, order: 0, name, description, quantity: 1, weight: 0, equipped: false, type: "other" } as PartyItem)

const makeCampaign = (overrides: Partial<Campaign> = {}): Campaign => ({
  ...createDefaultCampaign("owner", "Ann"),
  id: "c1",
  name: "Lost Mine",
  ...overrides,
})

const ids = (results: { kind: string; id: string }[]) => results.map((result) => `${result.kind}:${result.id}`)

describe("plainText", () => {
  it("drops markdown's marks, keeping the words", () => {
    expect(plainText("# The Inn\n\n**Toblen** runs [the inn](https://example.com) with _Grista_.\n- `stew`"))
      .toBe("The Inn Toblen runs the inn with Grista. stew")
  })
})

describe("searchCampaign", () => {
  const campaign = makeCampaign({
    setting: "The Sword Coast, where the caravan road runs north.",
    npcs: {
      gundren: entry("gundren", "Gundren", { description: "A dwarf **merchant** heading to Phandalin.", tags: ["Merchant"] }),
      sildar: entry("sildar", "Sildar", { order: 1, tags: ["Lords' Alliance"] }),
    },
    locations: { phandalin: entry("phandalin", "Phandalin", { tags: ["Caravan Route"] }) },
    groups: { redbrands: entry("redbrands", "Redbrands") },
    links: { wiki: entry("wiki", "Merchant prices") },
    inventory: { equipment: { rope: item("rope", "Rope", "Fifty feet, for the caravan.") }, coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 } },
  })
  const sessions = [
    session("2", { title: "Into Phandalin", body: "The party met Toblen at the inn.", npcIds: ["sildar"] }),
    session("1", { title: "", body: "", tags: ["Caravan Route"] }),
  ]

  it("finds nothing for an empty query", () => {
    expect(searchCampaign(campaign, sessions, "  ")).toEqual([])
  })

  it("lists matches by kind, those matching in their title first", () => {
    expect(ids(searchCampaign(campaign, sessions, "merchant"))).toEqual(["npcs:gundren", "links:wiki"])
    expect(ids(searchCampaign(campaign, sessions, "phandalin"))).toEqual(["npcs:gundren", "locations:phandalin", "session:2"])
  })

  it("ignores case", () => {
    expect(ids(searchCampaign(campaign, sessions, "REDBRANDS"))).toEqual(["groups:redbrands"])
  })

  it("quotes the plain text around a match in the description", () => {
    const [gundren] = searchCampaign(campaign, sessions, "merchant")

    expect(gundren.excerpt).toBe("A dwarf merchant heading to Phandalin.")
  })

  it("shortens a long quote around the match", () => {
    const long = makeCampaign({ setting: `${"a".repeat(100)} dragon ${"b".repeat(100)}` })
    const [setting] = searchCampaign(long, [], "dragon")

    // 40 characters either side, the spaces among them
    expect(setting.excerpt).toBe(`…${"a".repeat(39)} dragon ${"b".repeat(39)}…`)
  })

  it("matches tags, quoting nothing", () => {
    const results = searchCampaign(campaign, sessions, "caravan route")

    expect(ids(results)).toEqual(["locations:phandalin", "session:1"])
    expect(results.every((result) => result.excerpt == null)).toBe(true)
  })

  it("searches the setting, the session notes and the party items", () => {
    expect(ids(searchCampaign(campaign, sessions, "caravan"))).toEqual(["setting:setting", "locations:phandalin", "session:1", "item:rope"])
    expect(ids(searchCampaign(campaign, sessions, "toblen"))).toEqual(["session:2"])
  })

  it("finds a session by the NPCs, locations and groups it has", () => {
    expect(ids(searchCampaign(campaign, sessions, "sildar"))).toEqual(["npcs:sildar", "session:2"])
  })

  it("names an untitled session, and links each result to its element in its module", () => {
    const [phandalin, untitled] = searchCampaign(campaign, sessions, "caravan route")

    expect(phandalin).toMatchObject({ module: "locations", anchor: "locations-phandalin" })
    expect(untitled).toMatchObject({ title: "Untitled session", module: "session-notes", anchor: "session-notes-1" })
    expect(searchCampaign(campaign, sessions, "rope")[0]).toMatchObject({ module: "party-inventory", anchor: "party-item-rope" })
    expect(searchCampaign(campaign, sessions, "sword coast")[0]).toMatchObject({ title: "Campaign Setting", module: "campaign-setting", anchor: "campaign-setting" })
  })
})

describe("taggedWith", () => {
  const campaign = makeCampaign({
    npcs: { toblen: entry("toblen", "Toblen", { tags: ["Merchant"] }), sildar: entry("sildar", "Sildar") },
    links: { prices: entry("prices", "Prices", { tags: ["merchant "] }) },
  })

  it("is everything with the tag, ignoring case and spaces at either end", () => {
    expect(ids(taggedWith(campaign, [session("1", { tags: ["MERCHANT"] })], "Merchant"))).toEqual(["npcs:toblen", "links:prices", "session:1"])
  })

  it("doesn't match part of a tag", () => {
    expect(taggedWith(campaign, [], "Merch")).toEqual([])
  })
})

describe("campaignTags", () => {
  it("is each tag once, as first written, alphabetically", () => {
    const campaign = makeCampaign({
      npcs: { a: entry("a", "A", { tags: ["merchant", "Zhentarim"] }) },
      locations: { b: entry("b", "B", { tags: ["Caravan Route", "Merchant"] }) },
    })

    expect(campaignTags(campaign, [session("1", { tags: ["caravan route", "Inn"] })])).toEqual(["Caravan Route", "Inn", "merchant", "Zhentarim"])
  })
})
