import type { JSXElement } from "solid-js"

import type { CampaignModuleId } from "@/lib/campaign-types"

/** Campaign modules read and write the campaign through useCampaign, so they take no props. */
export interface CampaignModuleDefinition {
  label: string
  description: string
  // undefined: not built yet
  render?: () => JSXElement
}

export const CAMPAIGN_MODULE_REGISTRY: Record<CampaignModuleId, CampaignModuleDefinition> = {
  "campaign-setting": {
    label: "Campaign Setting",
    description: "The campaign's name, highlight image and setting",
  },
  links: {
    label: "Links",
    description: "Links to rules, maps, music and anything else the party uses",
  },
  locations: {
    label: "Locations",
    description: "Places and their maps",
  },
  npcs: {
    label: "NPCs",
    description: "The characters the party meets",
  },
  players: {
    label: "Players",
    description: "Who is playing, and their characters",
  },
  initiative: {
    label: "Initiative Tracker",
    description: "The turn order in combat",
  },
  "session-notes": {
    label: "Session Notes",
    description: "Notes from each session, tagged with NPCs and locations",
  },
  "party-inventory": {
    label: "Party Inventory",
    description: "Items and coins the party shares",
  },
}

export const CAMPAIGN_MODULES = (Object.keys(CAMPAIGN_MODULE_REGISTRY) as CampaignModuleId[])
  .map((id) => ({ id, label: CAMPAIGN_MODULE_REGISTRY[id].label }))
