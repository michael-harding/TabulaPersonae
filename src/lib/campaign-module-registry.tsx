import type { JSXElement } from "solid-js"

import type { CampaignModuleId } from "@/lib/campaign-types"
import { CampaignSettingModule } from "@/components/campaign/campaign-setting-module"
import { CharactersModule } from "@/components/campaign/characters-module"
import { EntryCardsModule } from "@/components/campaign/entry-cards-module"
import { InitiativeModule } from "@/components/campaign/initiative-module"
import { PartyInventoryModule } from "@/components/campaign/party-inventory-module"
import { PlayersModule } from "@/components/campaign/players-module"
import { SearchModule } from "@/components/campaign/search-module"
import { SessionNotesModule } from "@/components/campaign/session-notes-module"

/** Campaign modules read and write the campaign through useCampaign, so they take no props. */
export interface CampaignModuleDefinition {
  label: string
  description: string
  render: () => JSXElement
}

export const CAMPAIGN_MODULE_REGISTRY: Record<CampaignModuleId, CampaignModuleDefinition> = {
  search: {
    label: "Search",
    description: "Search the setting, cards, session notes and party items, tags included",
    render: () => <SearchModule />,
  },
  "campaign-setting": {
    label: "Campaign Setting",
    description: "The campaign's name, highlight image and setting",
    render: () => <CampaignSettingModule />,
  },
  links: {
    label: "Links",
    description: "Links to rules, maps, music and anything else the party uses",
    render: () => <EntryCardsModule kind="links" />,
  },
  locations: {
    label: "Locations",
    description: "Places and their maps",
    render: () => <EntryCardsModule kind="locations" />,
  },
  npcs: {
    label: "NPCs",
    description: "The characters the party meets",
    render: () => <EntryCardsModule kind="npcs" />,
  },
  groups: {
    label: "Groups",
    description: "Factions, guilds and other organizations",
    render: () => <EntryCardsModule kind="groups" />,
  },
  players: {
    label: "Players",
    description: "Who is in the campaign, and the link to invite more",
    render: () => <PlayersModule />,
  },
  characters: {
    label: "Characters",
    description: "The party's characters and who plays them",
    render: () => <CharactersModule />,
  },
  initiative: {
    label: "Initiative Tracker",
    description: "The turn order in combat",
    render: () => <InitiativeModule />,
  },
  "session-notes": {
    label: "Session Notes",
    description: "Notes from each session, with their NPCs, locations, groups and tags",
    render: () => <SessionNotesModule />,
  },
  "party-inventory": {
    label: "Party Inventory",
    description: "Items and coins the party shares",
    render: () => <PartyInventoryModule />,
  },
}

export const CAMPAIGN_MODULES = (Object.keys(CAMPAIGN_MODULE_REGISTRY) as CampaignModuleId[])
  .map((id) => ({ id, label: CAMPAIGN_MODULE_REGISTRY[id].label }))
