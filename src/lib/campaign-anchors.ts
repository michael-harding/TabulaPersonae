import type { Campaign, CampaignEntryKind, CampaignModuleId } from "@/lib/campaign-types"

/** The id of an entry's card, for links to it from elsewhere on the page (session notes' tags). */
export const entryAnchor = (kind: CampaignEntryKind, id: string) => `${kind}-${id}`

/** The id of a session's notes, for links to them from the cards they tag. */
export const sessionAnchor = (id: string) => `session-notes-${id}`

/** The id of the Campaign Setting module, for links to it from search results. */
export const SETTING_ANCHOR = "campaign-setting"

/** The id of a party item, for links to it from search results. */
export const partyItemAnchor = (id: string) => `party-item-${id}`

/**
 * The address of an element on the page showing the campaign: the first tab with the module, then the element.
 * Null when no tab shows the module.
 */
export function anchorHref(pagePath: string, campaign: Campaign, module: CampaignModuleId, anchor: string): string | null {
  const tab = campaign.tabConfig.tabs.find((t) => t.modules.includes(module))
  return tab == null ? null : `${pagePath}?tab=${encodeURIComponent(tab.id)}#${anchor}`
}
