import { isFromNewerApp, migrateCampaign, migratedFields, needsMigration } from "@/lib/campaign-migrations"
import { CAMPAIGN_SCHEMA_VERSION, createDefaultCampaign, type Campaign, type CampaignTabConfig } from "@/lib/campaign-types"

const campaign = (schemaVersion: string, tabConfig?: CampaignTabConfig): Campaign => {
  const base = createDefaultCampaign("owner", "Ann")
  return { ...base, schemaVersion, tabConfig: tabConfig ?? base.tabConfig }
}

/** The default tabs as they were before Search existed. */
const OLD_TABS: CampaignTabConfig = {
  tabs: [
    { id: "campaign", label: "Campaign", modules: ["campaign-setting", "links", "locations", "npcs", "groups"] },
    { id: "players", label: "Players", modules: ["players", "characters", "initiative"] },
    { id: "session-notes", label: "Session Notes", modules: ["session-notes"] },
    { id: "inventory", label: "Inventory", modules: ["party-inventory"] },
  ],
}

describe("needsMigration", () => {
  it.each([
    ["0.0.0", true],
    [CAMPAIGN_SCHEMA_VERSION, false],
    ["99.0.0", false],
  ])("is %s: %s", (version, expected) => {
    expect(needsMigration(campaign(version))).toBe(expected)
  })
})

describe("isFromNewerApp", () => {
  it.each([
    ["0.0.0", false],
    [CAMPAIGN_SCHEMA_VERSION, false],
    ["99.0.0", true],
  ])("is %s: %s", (version, expected) => {
    expect(isFromNewerApp(campaign(version))).toBe(expected)
  })
})

describe("migrateCampaign", () => {
  it("stamps an unversioned campaign with this app's version", () => {
    expect(migrateCampaign(campaign("0.0.0", OLD_TABS)).schemaVersion).toBe(CAMPAIGN_SCHEMA_VERSION)
  })

  it("puts Search at the top of the tab holding the session notes, where their own search was", () => {
    const migrated = migrateCampaign(campaign("0.0.0", OLD_TABS))

    expect(migrated.tabConfig.tabs.map((tab) => tab.modules)).toEqual([
      ["campaign-setting", "links", "locations", "npcs", "groups"],
      ["players", "characters", "initiative"],
      ["search", "session-notes"],
      ["party-inventory"],
    ])
  })

  it("puts Search on the first tab when no tab holds the session notes", () => {
    const tabs: CampaignTabConfig = { tabs: [{ id: "a", label: "A", modules: ["npcs"] }, { id: "b", label: "B", modules: ["links"] }] }

    expect(migrateCampaign(campaign("0.0.0", tabs)).tabConfig.tabs.map((tab) => tab.modules)).toEqual([["search", "npcs"], ["links"]])
  })

  it("leaves a campaign with no tabs without any", () => {
    expect(migrateCampaign(campaign("0.0.0", { tabs: [] })).tabConfig).toEqual({ tabs: [] })
  })

  it("leaves a current campaign without Search as it is: a member took it out", () => {
    const current = campaign(CAMPAIGN_SCHEMA_VERSION, OLD_TABS)

    expect(migrateCampaign(current)).toBe(current)
  })

  it("leaves a campaign from a newer app as it is", () => {
    const newer = campaign("99.0.0", OLD_TABS)

    expect(migrateCampaign(newer)).toBe(newer)
  })

  it("gives the same result each time, as every member's device migrates it alike", () => {
    const stored = campaign("0.0.0", OLD_TABS)

    expect(migrateCampaign(structuredClone(stored))).toEqual(migrateCampaign(structuredClone(stored)))
  })
})

describe("migratedFields", () => {
  it("is the fields the migration changed, the version among them", () => {
    const stored = campaign("0.0.0", OLD_TABS)

    expect(migratedFields(stored, migrateCampaign(stored)).sort()).toEqual(["schemaVersion", "tabConfig"])
  })

  it("is only the version when the steps changed nothing else", () => {
    const stored = campaign("0.0.0")

    expect(migratedFields(stored, migrateCampaign(stored))).toEqual(["schemaVersion"])
  })
})
