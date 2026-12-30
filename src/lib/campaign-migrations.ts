import { CAMPAIGN_SCHEMA_VERSION, type Campaign, type CampaignTabConfig } from "@/lib/campaign-types"
import { compareSchemaVersions, isNewerMajor } from "@/lib/schema-version"

/**
 * Brings a campaign stamped with an older version up to the step's. Must give the same result from the same
 * campaign, wherever it runs: every member's device migrates the campaign for itself until one of them saves it.
 */
interface MigrationStep {
  version: string
  migrate: (campaign: Campaign) => Campaign
}

/**
 * Search took over from the Session Notes' own search, so it goes where that was. A campaign stamped 1.0.0 or later
 * that has no Search has had it taken out, and is left as it is.
 */
function addSearchModule(tabConfig: CampaignTabConfig): CampaignTabConfig {
  if (tabConfig.tabs.some((tab) => tab.modules.includes("search"))) return tabConfig
  const target = tabConfig.tabs.find((tab) => tab.modules.includes("session-notes")) ?? tabConfig.tabs[0]
  if (target == null) return tabConfig
  return {
    ...tabConfig,
    tabs: tabConfig.tabs.map((tab) => (tab === target ? { ...tab, modules: ["search", ...tab.modules] } : tab)),
  }
}

/** In order of version. Each must end at a version no later than CAMPAIGN_SCHEMA_VERSION. */
const STEPS: readonly MigrationStep[] = [
  { version: "1.0.0", migrate: (campaign) => ({ ...campaign, tabConfig: addSearchModule(campaign.tabConfig) }) },
]

/** Written by an app newer than this one, in a way this one can't read correctly, so it must not be edited here. */
export function isFromNewerApp(campaign: Pick<Campaign, "schemaVersion">): boolean {
  return isNewerMajor(campaign.schemaVersion, CAMPAIGN_SCHEMA_VERSION)
}

/** Stamped with a version older than this app's. */
export function needsMigration(campaign: Pick<Campaign, "schemaVersion">): boolean {
  return compareSchemaVersions(campaign.schemaVersion, CAMPAIGN_SCHEMA_VERSION) < 0
}

/**
 * The campaign as this version of the app has it, stamped with its version. One stamped with this version or a
 * later one is returned as it is.
 */
export function migrateCampaign(campaign: Campaign): Campaign {
  if (!needsMigration(campaign)) return campaign
  const migrated = STEPS
    .filter((step) => compareSchemaVersions(campaign.schemaVersion, step.version) < 0)
    .reduce((current, step) => step.migrate(current), campaign)
  return { ...migrated, schemaVersion: CAMPAIGN_SCHEMA_VERSION }
}

/** The top-level fields a migration changed, the version among them. */
export function migratedFields(stored: Campaign, migrated: Campaign): (keyof Campaign)[] {
  return (Object.keys(migrated) as (keyof Campaign)[])
    .filter((field) => JSON.stringify(migrated[field]) !== JSON.stringify(stored[field]))
}
