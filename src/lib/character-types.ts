import { createStartingFeatures } from "./required-features"

export interface CharacterEntry {
  id: string
  name: string
  description: string
  /** Markdown. */
  highlights?: string
}

export interface DamageFields {
  damage?: string
  damageType?: string
  damageRecurring?: boolean
}

export interface GainFields {
  gain?: string
  gainType?: string
  gainRecurring?: boolean
}

/** An ability score also adds the proficiency bonus. A custom value is used as entered. */
export type AttackSource = 'spellcasting' | keyof AbilityScores | 'custom'

export interface AttackSaveFields {
  /** Separate from attackBonus, so that a bonus of +0 can be stored. */
  attackRoll?: boolean
  /** Absent means 'strength'. */
  attackAbility?: AttackSource
  /** Absent means true. Only for an ability score attackAbility. */
  attackProficient?: boolean
  /** Only for a 'custom' attackAbility. Nothing is added to it. */
  attackBonus?: number
  saveAbility?: keyof AbilityScores
  /** Absent means 'constitution'. 'none' is for a save with no DC of the character's, such as a creature's own save. */
  saveDCAbility?: AttackSource | 'none'
  /** Only for a 'custom' saveDCAbility. Nothing is added to it. */
  saveDC?: number
}

export interface UseableEntry extends CharacterEntry {
  spentUses?: number
  maxUses?: number
  rechargeOn?: 'short-rest' | 'long-rest'
}

export interface AbilityScores {
  strength: number
  dexterity: number
  constitution: number
  intelligence: number
  wisdom: number
  charisma: number
}

export interface SavingThrows {
  strength: boolean
  dexterity: boolean
  constitution: boolean
  intelligence: boolean
  wisdom: boolean
  charisma: boolean
}

export interface Skills {
  acrobatics: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  animalHandling: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  arcana: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  athletics: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  deception: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  history: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  insight: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  intimidation: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  investigation: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  medicine: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  nature: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  perception: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  performance: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  persuasion: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  religion: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  sleightOfHand: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  stealth: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
  survival: { proficient: boolean; expertise: boolean; advantage?: boolean; disadvantage?: boolean }
}

export type ActionType = 'attack' | 'ability' | 'class-feature' | 'feat' | 'species-ability' | 'other' | string

export type ItemRarity = "common" | "uncommon" | "rare" | "very-rare" | "legendary" | "artifact"

export type SenseType = "darkvision" | "blindsight" | "tremorsense" | "truesight"

export type AdvantageKind = "advantage" | "disadvantage"

/** "attacks" and "saving-throws" cover every one of theirs; the rest are narrower. Skill checks are separate. */
export type RollTarget =
  | "attacks" | "weapon-attacks" | "melee-weapon-attacks" | "ranged-weapon-attacks" | "spell-attacks"
  | "initiative" | "saving-throws" | `${keyof AbilityScores}-save`

/** "this-weapon" is only for a weapon's own attacks. */
export type ItemRollTarget = RollTarget | "this-weapon"

/**
 * Nothing is in both lists of a pair, each list is in the order the forms offer it (see
 * withAdvantageTargets), and an empty one is absent.
 */
export interface AdvantageGrants<Roll extends ItemRollTarget = RollTarget> {
  skillAdvantage?: (keyof Skills)[]
  skillDisadvantage?: (keyof Skills)[]
  rollAdvantage?: Roll[]
  rollDisadvantage?: Roll[]
}

// The advantage lists don't need a magic item (see isItemRollAdvantageActive), unlike every field below (see
// isItemModifierActive)
export interface ItemModifiers extends AdvantageGrants<ItemRollTarget> {
  armorClass?: number
  initiative?: number
  // Added to the weapon's own attack and damage rolls
  weaponBonus?: number
  savingThrows?: Partial<Record<keyof AbilityScores, number>>
  abilityScores?: Partial<Record<keyof AbilityScores, number>>
  resistances?: string[]
  immunities?: string[]
  vulnerabilities?: string[]
  conditionImmunities?: string[]
  senses?: Partial<Record<SenseType, number>>
  speed?: number
  flySpeed?: number
  swimSpeed?: number
  climbSpeed?: number
  burrowSpeed?: number
  carryingCapacityBonus?: number
  carryingCapacityMultiplier?: number
  abilityScoreFloors?: Partial<Record<keyof AbilityScores, number>>
  abilityScoreMaxCaps?: Partial<Record<keyof AbilityScores, number>>
  languages?: string[]
  proficiencies?: string[]
  /** Magic items only. */
  grantedSpells?: ItemSpellGrant[]
}

/**
 * Adds only the casts the item pays for. Casting the spell with the character's own slots still needs it
 * prepared.
 */
export interface ItemSpellGrant {
  spellId: string
  chargesPerCast: number
}

// Top-level damage and gain are for a non-weapon item used as an action. A weapon's damage is in
// weaponStats.
export interface Equipment extends Omit<UseableEntry, "spentUses">, DamageFields, GainFields {
  // Separate from consumedUses, since a magic consumable can need both
  spentCharges?: number
  // Quantity consumed by actions, which any rest takes off `quantity`, regardless of rechargeOn
  consumedUses?: number
  quantity: number
  weight: number
  equipped: boolean
  type: "weapon" | "armor" | "tool" | "consumable" | "treasure" | "other"
  weaponStats?: {
    damage: string
    damageType: string
    damageRecurring?: boolean
    weaponRange: string
    attackAbility: "str" | "dex" | "finesse"
    proficient: boolean
  }
  armorStats?: {
    baseAC: number
    armorType: "light" | "medium" | "heavy" | "shield"
  }
  magic?: boolean
  requiresAttunement?: boolean
  attuned?: boolean
  rarity?: ItemRarity
  modifiers?: ItemModifiers
  actionKind?: ActionKind
}

// The advantage lists apply only while the spell is in effect (see activeSpells)
export interface Spell extends CharacterEntry, DamageFields, GainFields, AdvantageGrants {
  level: number;
  school: string;
  castingTime: string;
  /** Only for a spell cast as a reaction. */
  trigger?: string;
  range: string;
  components: string;
  duration: string;
  /** Independent of attackSave: a spell can call for both. */
  attackRoll?: boolean;
  /** An ability abbreviation ("DEX"). Older or imported text is kept as written. */
  attackSave?: string;
  prepared: boolean;
  known: boolean;
  atHigherLevel?: string;
  damagePerSlotLevel?: string;
  gainPerSlotLevel?: string;
  concentration?: boolean;
  ritual?: boolean;
}

export type FeatureKind = 'class-feature' | 'species-trait' | 'feat' | 'background'
export type ActionKind = 'action' | 'bonus-action' | 'reaction' | 'other'

export type HitPointsMode = 'flat' | 'per-level' | 'rolled'

export type SpellSlotLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9

export interface FeatureEffects extends AdvantageGrants {
  /** Every tier carries it, since it's set once for the whole feature. */
  spellcastingAbility?: keyof AbilityScores
  hitDiceSize?: number
  hitPointsMode?: HitPointsMode
  hitPointsFlatValue?: number
  hitPointsPerLevelAmount?: number
  /**
   * By position: index 0 is level 1. 0 or a missing index is a roll not recorded yet. Excludes the
   * Constitution modifier.
   */
  hitPointsRolledLevels?: number[]
  savingThrowProficiencies?: (keyof AbilityScores)[]
  skillProficiencies?: { skill: keyof Skills; expertise?: boolean }[]
  otherProficiencies?: string[]
  size?: string
  /** One of CREATURE_TYPES or a homebrew type. */
  creatureType?: string
  speed?: number
  flySpeed?: number
  swimSpeed?: number
  climbSpeed?: number
  burrowSpeed?: number
  senses?: Partial<Record<SenseType, number>>
  resistances?: string[]
  immunities?: string[]
  vulnerabilities?: string[]
  conditionImmunities?: string[]
  languages?: string[]
  carryingCapacityBonus?: number
  carryingCapacityMultiplier?: number
  abilityScores?: Partial<Record<keyof AbilityScores, number>>
  abilityScoreFloors?: Partial<Record<keyof AbilityScores, number>>
  abilityScoreMaxCaps?: Partial<Record<keyof AbilityScores, number>>
  abilityScoreBaseMax?: Partial<Record<keyof AbilityScores, number>>
  hpBonusPerLevel?: number
  /**
   * Each tier is a row of the class's table, so unlike other effects the tiers don't add up: only the
   * highest one reached counts.
   */
  spellSlots?: Partial<Record<SpellSlotLevel, number>>
  /** As with spellSlots, only the highest tier reached counts. */
  preparedSpells?: number
  abilityScoreImprovementLevels?: number[]
  /** Tiers add up. A spell named again in a later tier takes that tier's settings below. */
  grantedSpellIds?: string[]
  /** These spells are always prepared as well. */
  grantedSpellsUseSlots?: boolean
  /** For each spell, per recharge. */
  grantedSpellsFreeCasts?: number
}

export interface FeatureLevelEffect {
  level: number
  effects: FeatureEffects
}

export type RequiredFeatureType = 'Hit Points' | 'Ability Score Improvement' | 'Creature Type' | 'Size'

// Persisted, and shown as labels. A "(legacy)" type works like its required type but can't be picked for a
// new feature.
export type FeatureTypeValue =
  | 'Custom' | 'Action' | 'Spellcasting' | 'Hit Points' | 'Ability Score Improvement' | 'Size' | 'Creature Type'
  | 'Saving Throw Proficiency' | 'Skill Proficiency' | 'Advantage/Disadvantage' | 'Other Proficiency'
  | 'Speed' | 'Senses' | 'Damage Resistance/Immunity/Vulnerability' | 'Condition Immunity' | 'Language' | 'Carrying Capacity'
  | 'Ability Scores' | 'Max HP Bonus' | 'Granted Spells'
  | `${RequiredFeatureType} (legacy)`

export type MaxUsesMode = 'flat' | 'per-level' | 'proficiency-bonus'

// Its own advantage lists, unlike those of its levelEffects, apply only while it's in effect (see
// activeFeatures)
export interface Feature extends UseableEntry, DamageFields, GainFields, AttackSaveFields, AdvantageGrants {
  source: FeatureKind
  actionKind?: ActionKind
  type?: ActionType
  /** Only for a 'reaction' actionKind. */
  trigger?: string
  range?: string
  /** Absent for a feature that doesn't last. */
  duration?: string
  concentration?: boolean
  level?: number
  // Absent means 'flat'. The other modes ignore maxUses.
  maxUsesMode?: MaxUsesMode
  maxUsesPerLevel?: number
  /**
   * The feature whose uses this one spends, such as Channel Divinity. Ignored when that feature has no limited
   * uses or no longer exists, and when this one has limited uses of its own.
   */
  usesFromFeatureId?: string
  // Absent only until migrateCharacter backfills it
  featureType?: FeatureTypeValue
  // Every tier the character has reached applies, not only the highest
  levelEffects?: FeatureLevelEffect[]
  /** Ids of spells the feature no longer gives are ignored. */
  spentFreeCastsBySpellId?: Record<string, number>
}

export type ActionSectionKey = 'action' | 'bonus-action' | 'reaction' | 'other'

/** Keys are `<source>:<id>` (see action-layout.ts). A card in neither list goes at the end of main. */
export interface ActionSectionLayout {
  main?: string[]
  more?: string[]
}

/** No two entries share a kind, a name and what they apply to. */
export interface CombatAdvantage {
  /** e.g. "Help". */
  name: string
  kind: AdvantageKind
  /** Null for a reminder, which the sheet applies to nothing. */
  appliesTo: keyof Skills | RollTarget | null
}

export type PortraitShape = "round" | "square"

export interface Character {
  id: string
  name: string
  pronouns?: string
  race: string
  class: string
  level: number
  background: string
  alignment: string
  experiencePoints: number

  abilityScores: AbilityScores
  abilityScoreOverrides?: Partial<Record<keyof AbilityScores, number>>
  useCalculatedAbilityScores?: Partial<Record<keyof AbilityScores, boolean>>
  savingThrows: SavingThrows
  skills: Skills

  armorClass: number
  hitPoints: {
    current: number
    maximum: number
    temporary: number
    temporaryMaximum?: number
  }
  useCalculatedMaximumHp?: boolean
  deathSaves: {
    successes: number
    failures: number
  }
  hitDice: string
  speed: number
  flySpeed?: number
  swimSpeed?: number
  climbSpeed?: number
  burrowSpeed?: number
  useCalculatedSpeed?: boolean
  useCalculatedFlySpeed?: boolean
  useCalculatedSwimSpeed?: boolean
  useCalculatedClimbSpeed?: boolean
  useCalculatedBurrowSpeed?: boolean
  senses?: Partial<Record<SenseType, number>>
  useCalculatedSenses?: Partial<Record<SenseType, boolean>>
  initiative: number
  proficiencyBonus: number
  useCalculatedInitiative?: boolean
  useCalculatedProficiencyBonus?: boolean
  useCalculatedArmorClass?: boolean
  passivePerception?: number
  useCalculatedPassivePerception?: boolean
  passiveInsight?: number
  useCalculatedPassiveInsight?: boolean
  passiveInvestigation?: number
  useCalculatedPassiveInvestigation?: boolean

  equipment: Equipment[]
  attunementLimit?: number
  useCalculatedAttunementLimit?: boolean
  carryingCapacity?: number
  useCalculatedCarryingCapacity?: boolean
  spells: Spell[]
  spellcastingAbility: keyof AbilityScores | ""
  spellSaveDC: number
  useCalculatedSpellSaveDC?: boolean
  spellAttackBonus: number
  useCalculatedSpellAttackBonus?: boolean
  spentSpellSlots?: Partial<Record<SpellSlotLevel, number>>

  languages: string[]
  otherProficiencies: string[]
  damageResistances?: string[]
  damageImmunities?: string[]
  damageVulnerabilities?: string[]
  conditionImmunities?: string[]

  /** Missing: every card in main, in the default order. */
  actionLayout?: Partial<Record<ActionSectionKey, ActionSectionLayout>>

  personalityTraits: string
  ideals: string
  bonds: string
  flaws: string
  backstory: string
  notes: string

  heroicInspiration?: boolean

  sheetColor?: string
  /** Hex. Missing: the theme's own. */
  sheetBackground?: string

  edition?: "2014" | "2024"
  spentHitDice?: number
  hitDiceSize?: number
  appearance?: string
  coins?: { cp: number; sp: number; ep: number; gp: number; pp: number }
  age?: string
  height?: string
  weight?: string
  eyes?: string
  skin?: string
  hair?: string
  /** Image hosting isn't set up, so images are links to other hosts. */
  highlightImageUrl?: string
  portraitUrl?: string
  /** Missing: round. */
  portraitShape?: PortraitShape

  conditions?: string[]
  /** 0–6. Separate from `conditions`, which have no levels. */
  exhaustionLevel?: number
  /** At most one of these and activeFeatureIds needs concentration. Ids of deleted spells are ignored. */
  activeSpellIds?: string[]
  activeFeatureIds?: string[]
  /** Any rest clears them. */
  combatAdvantages?: CombatAdvantage[]

  subclass?: string
  classFeatures?: Feature[]
  speciesTraits?: Feature[]
  feats?: Feature[]
  backgroundFeatures?: Feature[]

  spellcastingClass?: string
  alliesAndOrganizations?: string
  treasure?: string

  isPublic?: boolean
  /**
   * The campaigns with a card linked to the character, so that its shared sheet can link to those that are shared.
   * Kept up to date by the owner's client as campaign cards are (useLinkedCharacterRefresh), and never written by
   * saving the character, so that a save from an older copy can't undo it. May still list a campaign it has left.
   */
  campaignIds?: string[]
}

export function createDefaultCharacter(): Character {
  return {
    id: crypto.randomUUID(),
    name: "",
    race: "",
    class: "",
    level: 1,
    background: "",
    alignment: "",
    experiencePoints: 0,

    abilityScores: {
      strength: 10,
      dexterity: 10,
      constitution: 10,
      intelligence: 10,
      wisdom: 10,
      charisma: 10,
    },

    savingThrows: {
      strength: false,
      dexterity: false,
      constitution: false,
      intelligence: false,
      wisdom: false,
      charisma: false,
    },

    skills: {
      acrobatics: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      animalHandling: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      arcana: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      athletics: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      deception: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      history: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      insight: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      intimidation: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      investigation: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      medicine: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      nature: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      perception: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      performance: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      persuasion: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      religion: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      sleightOfHand: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      stealth: { proficient: false, expertise: false, advantage: false, disadvantage: false },
      survival: { proficient: false, expertise: false, advantage: false, disadvantage: false },
    },

    armorClass: 10,
    useCalculatedArmorClass: true,
    hitPoints: {
      current: 8,
      maximum: 8,
      temporary: 0,
    },
    useCalculatedMaximumHp: true,
    deathSaves: {
      successes: 0,
      failures: 0,
    },
    hitDice: "1d8",
    speed: 30,
    useCalculatedSpeed: true,
    useCalculatedFlySpeed: true,
    useCalculatedSwimSpeed: true,
    useCalculatedClimbSpeed: true,
    useCalculatedBurrowSpeed: true,
    initiative: 0,
    proficiencyBonus: 2,
    useCalculatedProficiencyBonus: true,

    equipment: [],
    useCalculatedCarryingCapacity: true,
    spells: [],
    spellcastingAbility: "",
    spellSaveDC: 8,
    spellAttackBonus: 0,
    spentSpellSlots: {},

    languages: [],
    otherProficiencies: [],
    damageResistances: [],
    damageImmunities: [],
    damageVulnerabilities: [],
    conditionImmunities: [],


    personalityTraits: "",
    ideals: "",
    bonds: "",
    flaws: "",
    backstory: "",
    notes: "",
    heroicInspiration: false,

    edition: "2024",
    spentHitDice: 0,
    appearance: "",
    coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    age: "",
    height: "",
    weight: "",
    eyes: "",
    skin: "",
    hair: "",
    highlightImageUrl: "",
    portraitUrl: "",
    portraitShape: "round",

    conditions: [],

    subclass: "",
    useCalculatedSenses: { darkvision: true, blindsight: true, tremorsense: true, truesight: true },
    ...createStartingFeatures(),
    feats: [],
    backgroundFeatures: [],

    spellcastingClass: "",
    alliesAndOrganizations: "",
    treasure: "",
  }
}
