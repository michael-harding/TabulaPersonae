import type { JSXElement } from 'solid-js'

import type { Character } from '@/lib/character-types'
import { DEFAULT_TAB_CONFIG, type ModuleId, type UserTabConfig } from '@/lib/tab-config-types'
import { ActionsModule } from '@/components/actions-module'
import { AbilityScoresModule } from '@/components/ability-scores-module'
import { CombatStatsModule } from '@/components/combat-stats-module'
import { SkillsProficienciesModule } from '@/components/skills-proficiencies-module'
import { SpellsModule } from '@/components/spells-module'
import { FeaturesModule } from '@/components/features-module'
import { EquipmentInventoryModule } from '@/components/equipment-inventory-module'
import { CharacterBasicInfoModule } from '@/components/character-basic-info-module'
import { CharacterNotesModule } from '@/components/character-notes-module'
import { CharacterCampaignsModule, PublicCharacterCampaignsModule } from '@/components/character-campaigns-module'

export interface ModuleProps {
  character: Character
  onUpdate: (character: Character) => void
}

export interface ModuleDefinition {
  label: string
  description: string
  publicSafe: boolean
  render: (props: ModuleProps) => JSXElement
  /** What a shared sheet shows instead, when it differs from the owner's read-only view. */
  renderPublic?: (props: ModuleProps) => JSXElement
}

export const MODULE_REGISTRY: Record<ModuleId, ModuleDefinition> = {
  'actions': {
    label: 'Actions & Attacks',
    description: 'Weapon attacks, bonus actions, reactions, and other actions',
    publicSafe: true,
    render: (props) => <ActionsModule {...props} />,
  },
  'ability-scores': {
    label: 'Ability Scores',
    description: 'Strength, Dexterity, Constitution, Intelligence, Wisdom, Charisma',
    publicSafe: true,
    render: (props) => <AbilityScoresModule {...props} />,
  },
  'combat-stats': {
    label: 'Combat Stats',
    description: 'Armor class, hit points, speed, initiative, hit dice, and death saves',
    publicSafe: true,
    render: (props) => <CombatStatsModule {...props} />,
  },
  'skills': {
    label: 'Skills & Proficiencies',
    description: 'Skill checks, saving throws, and proficiency bonuses',
    publicSafe: true,
    render: (props) => <SkillsProficienciesModule {...props} />,
  },
  'spells': {
    label: 'Spells',
    description: 'Spell slots, prepared spells, and spellcasting stats',
    publicSafe: true,
    render: (props) => <SpellsModule {...props} />,
  },
  'features': {
    label: 'Features & Traits',
    description: 'Class features, species traits, and feats',
    publicSafe: true,
    render: (props) => <FeaturesModule {...props} />,
  },
  'inventory': {
    label: 'Inventory',
    description: 'Equipment, weapons, and magic items',
    publicSafe: true,
    render: (props) => <EquipmentInventoryModule {...props} />,
  },
  'character-info': {
    label: 'Character Info',
    description: 'Name, race, class, background, alignment, and appearance',
    publicSafe: true,
    render: (props) => <CharacterBasicInfoModule {...props} />,
  },
  'notes': {
    label: 'Notes',
    description: 'Personality traits, ideals, bonds, flaws, backstory, and notes',
    publicSafe: true,
    render: (props) => <CharacterNotesModule {...props} />,
  },
  'campaigns': {
    label: 'Campaigns',
    description: 'Links to the campaigns this character plays in',
    publicSafe: true,
    render: (props) => <CharacterCampaignsModule {...props} />,
    // The owner's view lists the viewer's own campaigns, which only members can open
    renderPublic: (props) => <PublicCharacterCampaignsModule {...props} />,
  },
}

export const ALL_MODULE_IDS = Object.keys(MODULE_REGISTRY) as ModuleId[]

export const PUBLIC_SAFE_MODULE_IDS = new Set(
  (Object.entries(MODULE_REGISTRY) as [ModuleId, ModuleDefinition][])
    .filter(([, def]) => def.publicSafe)
    .map(([id]) => id)
)

/** The tabs of a shared sheet: the default layout, with only the modules that are safe to show anyone. */
export const PUBLIC_TAB_CONFIG: UserTabConfig = {
  tabs: DEFAULT_TAB_CONFIG.tabs
    .map((tab) => ({ ...tab, modules: tab.modules.filter((m) => PUBLIC_SAFE_MODULE_IDS.has(m)) }))
    .filter((tab) => tab.modules.length > 0),
}

/** The path of a shared sheet, open at the tab holding a module when one is given. */
export function publicSheetPath(characterId: string, moduleId?: ModuleId): string {
  const path = `/share/${characterId}`
  const tab = moduleId == null ? undefined : PUBLIC_TAB_CONFIG.tabs.find((t) => t.modules.includes(moduleId))
  return tab == null ? path : `${path}?tab=${encodeURIComponent(tab.id)}`
}
