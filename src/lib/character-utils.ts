import type { AbilityScores, ActionKind, AdvantageGrants, AdvantageKind, AttackSaveFields, Character, CombatAdvantage, Equipment, ItemModifiers, ItemRollTarget, RollTarget, Feature, FeatureEffects, FeatureKind, FeatureLevelEffect, FeatureTypeValue, HitPointsMode, SenseType, Skills, Spell, SpellSlotLevel, UseableEntry } from "./character-types"
import { rollMany, parseDiceString, type DieSize } from "./dice"
import { FEATURE_LIST_FIELDS, type FeatureListField } from "./required-features"

export function getAbilityModifier(score: number): number {
  return Math.floor((Math.max(0, score) - 10) / 2)
}

export function getProficiencyBonus(level: number): number {
  return Math.ceil(Math.max(1, level) / 4) + 1
}

type ProficiencyBonusCharacter = Partial<Pick<Character, "level" | "proficiencyBonus" | "useCalculatedProficiencyBonus">>

/**
 * Reads the stored value only when custom. A calculated bonus's stored value goes stale after a level
 * change, so nothing may read character.proficiencyBonus directly. A character with no toggle predates
 * calculated defaults and stays custom.
 */
export function getEffectiveProficiencyBonus(character: ProficiencyBonusCharacter): number {
  const spec = CUSTOMIZABLE_VALUES.proficiencyBonus
  return isCalculated(character, "proficiencyBonus") ? spec.calculated(character) : spec.custom(character)
}

export function getSkillModifier(
  abilityScore: number,
  proficiencyBonus: number,
  isProficient: boolean,
  hasExpertise: boolean,
): number {
  const abilityMod = getAbilityModifier(abilityScore)
  let bonus = abilityMod

  if (isProficient) {
    bonus += proficiencyBonus
  }

  if (hasExpertise) {
    bonus += proficiencyBonus
  }

  return bonus
}

export function getSavingThrowModifier(
  abilityScore: number,
  proficiencyBonus: number,
  isProficient: boolean,
  itemBonus: number = 0,
): number {
  const abilityMod = getAbilityModifier(abilityScore)
  return (isProficient ? abilityMod + proficiencyBonus : abilityMod) + itemBonus
}

export function isItemModifierActive(
  item: Pick<Equipment, "equipped" | "magic" | "requiresAttunement" | "attuned">
): boolean {
  if (!item.equipped || !item.magic) return false
  if (item.requiresAttunement && !item.attuned) return false
  return true
}

/** One item or one feature, never a lump category. */
export interface SourcedBonus {
  source: string
  amount: number
}

export interface EquipmentModifierTotals {
  armorClass: number
  initiative: number
  savingThrows: Record<keyof AbilityScores, number>
  abilityScores: Record<keyof AbilityScores, number>
  abilityScoreGrants: Record<keyof AbilityScores, SourcedBonus[]>
  resistances: string[]
  immunities: string[]
  vulnerabilities: string[]
  conditionImmunities: string[]
  senses: Record<SenseType, number>
  senseGrants: Record<SenseType, SourcedBonus[]>
  speed: number
  flySpeed: number
  swimSpeed: number
  climbSpeed: number
  burrowSpeed: number
  carryingCapacityBonus: number
  carryingCapacityMultiplier: number
  abilityScoreFloors: Partial<Record<keyof AbilityScores, number>>
  abilityScoreFloorSources: Partial<Record<keyof AbilityScores, string>>
  abilityScoreMaxCaps: Partial<Record<keyof AbilityScores, number>>
  abilityScoreMaxCapSources: Partial<Record<keyof AbilityScores, string>>
  languages: string[]
  proficiencies: string[]
}

function dedupUnion(...lists: (string[] | undefined)[]): string[] {
  return Array.from(new Set(lists.flatMap((l) => l ?? [])))
}

export const ABILITY_KEYS: (keyof AbilityScores)[] = ["strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma"]

export const ABILITY_DISPLAY_NAMES: Record<keyof AbilityScores, string> = {
  strength: "Strength", dexterity: "Dexterity", constitution: "Constitution",
  intelligence: "Intelligence", wisdom: "Wisdom", charisma: "Charisma",
}

export const ABILITY_ABBREVIATIONS: Record<keyof AbilityScores, string> = {
  strength: "STR", dexterity: "DEX", constitution: "CON", intelligence: "INT", wisdom: "WIS", charisma: "CHA",
}

const SAVE_ABILITY_NAMES: Record<string, keyof AbilityScores> = Object.fromEntries(ABILITY_KEYS.flatMap((ability) => [
  [ability, ability],
  [ABILITY_ABBREVIATIONS[ability].toLowerCase(), ability],
]))
const SAVE_ABILITY = `(${Object.keys(SAVE_ABILITY_NAMES).join("|")})`
const SAVE_WORDS = String.raw`(?:\s+(?:save|saving\s+throw))?`
// "DEX save DC 13", "Dexterity saving throw, DC 13", "DEX DC 13"
const ABILITY_THEN_DC = new RegExp(String.raw`^${SAVE_ABILITY}${SAVE_WORDS}[\s,;:-]*DC\s*(\d+)$`, "i")
// "DC 13 DEX save", "DC 13 Dexterity"
const DC_THEN_ABILITY = new RegExp(String.raw`^DC\s*(\d+)\s+${SAVE_ABILITY}${SAVE_WORDS}$`, "i")

/**
 * Null for text with anything more ("half on a success") or less (no ability), which a save could hold only
 * by guessing.
 */
export function parseTypedSave(text: string): { saveAbility: keyof AbilityScores; saveDC: number } | null {
  const abilityFirst = ABILITY_THEN_DC.exec(text)
  if (abilityFirst) return { saveAbility: SAVE_ABILITY_NAMES[abilityFirst[1].toLowerCase()], saveDC: Number(abilityFirst[2]) }
  const dcFirst = DC_THEN_ABILITY.exec(text)
  if (dcFirst) return { saveAbility: SAVE_ABILITY_NAMES[dcFirst[2].toLowerCase()], saveDC: Number(dcFirst[1]) }
  return null
}

export const ABILITY_TITLE_CASE: Record<keyof AbilityScores, string> = {
  strength: "Str", dexterity: "Dex", constitution: "Con", intelligence: "Int", wisdom: "Wis", charisma: "Cha",
}

export const FEATURE_KIND_LABELS: Record<FeatureKind, string> = {
  "class-feature": "Class Feature",
  "species-trait": "Species Trait",
  "feat": "Feat",
  "background": "Background",
}

export function featureSourceLabel(feature: Pick<Feature, "name" | "source">): string {
  return `${feature.name} ${FEATURE_KIND_LABELS[feature.source]}`
}

// For migration only: once a feature has a stored featureType, that is the source of truth
export function inferFeatureType(actionKind: ActionKind | undefined, levelEffects: FeatureLevelEffect[] | undefined): FeatureTypeValue {
  if (actionKind) return 'Action'
  const effects = levelEffects?.[0]?.effects
  if (effects?.spellcastingAbility || effects?.spellSlots) return 'Spellcasting'
  if (
    effects?.hitDiceSize ||
    effects?.hitPointsMode != null ||
    effects?.hitPointsFlatValue != null ||
    effects?.hitPointsPerLevelAmount != null ||
    (effects?.hitPointsRolledLevels?.length ?? 0) > 0
  ) return 'Hit Points'
  if (effects?.size) return 'Size'
  if (effects?.creatureType) return 'Creature Type'
  if (effects?.savingThrowProficiencies?.length) return 'Saving Throw Proficiency'
  if (effects?.skillProficiencies?.length) return 'Skill Proficiency'
  if (effects && advantageKinds(effects).length > 0) return 'Advantage/Disadvantage'
  if (effects?.otherProficiencies?.length) return 'Other Proficiency'
  if (
    effects?.speed != null ||
    effects?.flySpeed != null ||
    effects?.swimSpeed != null ||
    effects?.climbSpeed != null ||
    effects?.burrowSpeed != null
  ) return 'Speed'
  if (effects?.senses && Object.values(effects.senses).some((v) => v != null)) return 'Senses'
  if (effects?.resistances?.length || effects?.immunities?.length || effects?.vulnerabilities?.length) return 'Damage Resistance/Immunity/Vulnerability'
  if (effects?.conditionImmunities?.length) return 'Condition Immunity'
  if (effects?.languages?.length) return 'Language'
  if (effects?.carryingCapacityBonus != null || effects?.carryingCapacityMultiplier != null) return 'Carrying Capacity'
  if (effects?.abilityScores && Object.values(effects.abilityScores).some((v) => v != null)) return 'Ability Scores'
  if (effects?.abilityScoreFloors && Object.values(effects.abilityScoreFloors).some((v) => v != null)) return 'Ability Scores'
  if (effects?.abilityScoreMaxCaps && Object.values(effects.abilityScoreMaxCaps).some((v) => v != null)) return 'Ability Scores'
  if (effects?.abilityScoreBaseMax && Object.values(effects.abilityScoreBaseMax).some((v) => v != null)) return 'Ability Scores'
  if (effects?.hpBonusPerLevel != null) return 'Max HP Bonus'
  return 'Custom'
}

export const ZERO_ABILITY_SCORES: Record<keyof AbilityScores, number> = {
  strength: 0, dexterity: 0, constitution: 0, intelligence: 0, wisdom: 0, charisma: 0,
}

/**
 * Epic Boons, capstone features and homebrew raise it per ability, through
 * FeatureEffects.abilityScoreBaseMax
 */
export const DEFAULT_ABILITY_SCORE_MAX = 20

export const ZERO_SENSES: Record<SenseType, number> = {
  darkvision: 0, blindsight: 0, tremorsense: 0, truesight: 0,
}

export function getEquipmentModifierTotals(equipment: Equipment[] | undefined): EquipmentModifierTotals {
  const totals: EquipmentModifierTotals = {
    armorClass: 0,
    initiative: 0,
    savingThrows: { ...ZERO_ABILITY_SCORES },
    abilityScores: { ...ZERO_ABILITY_SCORES },
    abilityScoreGrants: { strength: [], dexterity: [], constitution: [], intelligence: [], wisdom: [], charisma: [] },
    resistances: [],
    immunities: [],
    vulnerabilities: [],
    conditionImmunities: [],
    senses: { ...ZERO_SENSES },
    senseGrants: { darkvision: [], blindsight: [], tremorsense: [], truesight: [] },
    speed: 0,
    flySpeed: 0,
    swimSpeed: 0,
    climbSpeed: 0,
    burrowSpeed: 0,
    carryingCapacityBonus: 0,
    carryingCapacityMultiplier: 1,
    abilityScoreFloors: {},
    abilityScoreFloorSources: {},
    abilityScoreMaxCaps: {},
    abilityScoreMaxCapSources: {},
    languages: [],
    proficiencies: [],
  }
  const resistanceLists: string[][] = []
  const immunityLists: string[][] = []
  const vulnerabilityLists: string[][] = []
  const conditionImmunityLists: string[][] = []
  const languageLists: string[][] = []
  const proficiencyLists: string[][] = []

  for (const item of equipment ?? []) {
    if (!isItemModifierActive(item) || !item.modifiers) continue
    const mods = item.modifiers
    totals.armorClass += Number(mods.armorClass ?? 0)
    totals.initiative += Number(mods.initiative ?? 0)
    for (const ability of ABILITY_KEYS) {
      totals.savingThrows[ability] += Number(mods.savingThrows?.[ability] ?? 0)
      const abilityAmount = Number(mods.abilityScores?.[ability] ?? 0)
      if (abilityAmount) {
        totals.abilityScores[ability] += abilityAmount
        totals.abilityScoreGrants[ability].push({ source: item.name, amount: abilityAmount })
      }
      if (mods.abilityScoreFloors?.[ability] != null && mods.abilityScoreFloors[ability]! > (totals.abilityScoreFloors[ability] ?? -Infinity)) {
        totals.abilityScoreFloors[ability] = mods.abilityScoreFloors[ability]
        totals.abilityScoreFloorSources[ability] = item.name
      }
      if (mods.abilityScoreMaxCaps?.[ability] != null && mods.abilityScoreMaxCaps[ability]! < (totals.abilityScoreMaxCaps[ability] ?? Infinity)) {
        totals.abilityScoreMaxCaps[ability] = mods.abilityScoreMaxCaps[ability]
        totals.abilityScoreMaxCapSources[ability] = item.name
      }
    }
    for (const sense of SENSE_TYPES) {
      const senseAmount = Number(mods.senses?.[sense] ?? 0)
      if (senseAmount) {
        totals.senses[sense] += senseAmount
        totals.senseGrants[sense].push({ source: item.name, amount: senseAmount })
      }
    }
    totals.speed += Number(mods.speed ?? 0)
    totals.flySpeed += Number(mods.flySpeed ?? 0)
    totals.swimSpeed += Number(mods.swimSpeed ?? 0)
    totals.climbSpeed += Number(mods.climbSpeed ?? 0)
    totals.burrowSpeed += Number(mods.burrowSpeed ?? 0)
    totals.carryingCapacityBonus += Number(mods.carryingCapacityBonus ?? 0)
    if (mods.carryingCapacityMultiplier != null) {
      totals.carryingCapacityMultiplier = Math.max(totals.carryingCapacityMultiplier, mods.carryingCapacityMultiplier)
    }
    resistanceLists.push(mods.resistances ?? [])
    immunityLists.push(mods.immunities ?? [])
    vulnerabilityLists.push(mods.vulnerabilities ?? [])
    conditionImmunityLists.push(mods.conditionImmunities ?? [])
    languageLists.push(mods.languages ?? [])
    proficiencyLists.push(mods.proficiencies ?? [])
  }

  totals.resistances = dedupUnion(...resistanceLists)
  totals.immunities = dedupUnion(...immunityLists)
  totals.vulnerabilities = dedupUnion(...vulnerabilityLists)
  totals.conditionImmunities = dedupUnion(...conditionImmunityLists)
  totals.languages = dedupUnion(...languageLists)
  totals.proficiencies = dedupUnion(...proficiencyLists)

  return totals
}

export interface EquipmentSkillEffectTotals {
  advantage: Partial<Record<keyof Skills, string[]>>
  disadvantage: Partial<Record<keyof Skills, string[]>>
}

// Applies to any equipped item, magic or not: mundane chainmail still imposes Stealth disadvantage
export function getEquipmentSkillEffectTotals(equipment: Equipment[] | undefined): EquipmentSkillEffectTotals {
  const totals: EquipmentSkillEffectTotals = { advantage: {}, disadvantage: {} }
  for (const item of equipment ?? []) {
    if (!item.equipped || !item.modifiers) continue
    for (const skill of item.modifiers.skillAdvantage ?? []) {
      (totals.advantage[skill] ??= []).push(item.name)
    }
    for (const skill of item.modifiers.skillDisadvantage ?? []) {
      (totals.disadvantage[skill] ??= []).push(item.name)
    }
  }
  return totals
}

export interface FeatureEffectTotals {
  spellcastingAbility?: keyof AbilityScores
  spellcastingAbilitySource?: string
  hitDiceSize?: number
  hitDiceSizeSource?: string
  hitDiceSizeSourceFeatureId?: string
  hitPointsMode?: HitPointsMode
  hitPointsFlatValue?: number
  hitPointsPerLevelAmount?: number
  hitPointsRolledLevels?: number[]
  size?: string
  sizeSource?: string
  savingThrowProficiencies: Partial<Record<keyof AbilityScores, string>>
  skillProficiencies: Partial<Record<keyof Skills, { expertise: boolean; source: string }>>
  skillAdvantageGrants: Partial<Record<keyof Skills, string[]>>
  skillDisadvantageGrants: Partial<Record<keyof Skills, string[]>>
  rollAdvantageGrants: Partial<Record<RollTarget, string[]>>
  rollDisadvantageGrants: Partial<Record<RollTarget, string[]>>
  /** These map each name to the feature that grants it. The first source wins. */
  otherProficiencies: Record<string, string>
  resistances: Record<string, string>
  immunities: Record<string, string>
  vulnerabilities: Record<string, string>
  conditionImmunities: Record<string, string>
  languages: Record<string, string>
  senses: Record<SenseType, number>
  senseGrants: Record<SenseType, SourcedBonus[]>
  abilityScores: Record<keyof AbilityScores, number>
  abilityScoreGrants: Record<keyof AbilityScores, SourcedBonus[]>
  abilityScoreFloors: Partial<Record<keyof AbilityScores, number>>
  abilityScoreFloorSources: Partial<Record<keyof AbilityScores, string>>
  abilityScoreMaxCaps: Partial<Record<keyof AbilityScores, number>>
  abilityScoreMaxCapSources: Partial<Record<keyof AbilityScores, string>>
  abilityScoreBaseMax: Partial<Record<keyof AbilityScores, number>>
  abilityScoreBaseMaxSources: Partial<Record<keyof AbilityScores, string>>
  /**
   * Overrides, not bonuses: the last source wins. A species' speed is absolute ("25 ft"), so adding it to
   * another would double-count.
   */
  speed?: number
  speedSource?: string
  flySpeed?: number
  flySpeedSource?: string
  swimSpeed?: number
  swimSpeedSource?: string
  climbSpeed?: number
  climbSpeedSource?: string
  burrowSpeed?: number
  burrowSpeedSource?: string
  carryingCapacityBonus: number
  carryingCapacityMultiplier: number
  hpBonusPerLevel: number
  hpBonusPerLevelGrants: SourcedBonus[]
  spellSlots: Record<SpellSlotLevel, number>
  preparedSpells: number
  preparedSpellsGrants: SourcedBonus[]
  abilityScoreImprovementLevels: number[]
}

export const SPELL_SLOT_LEVELS: readonly SpellSlotLevel[] = [1, 2, 3, 4, 5, 6, 7, 8, 9]

const ZERO_SPELL_SLOTS: Record<SpellSlotLevel, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 }

export function ordinal(level: number): string {
  const suffixes = ["th", "st", "nd", "rd"]
  const v = level % 100
  return level + (suffixes[(v - 20) % 10] ?? suffixes[v] ?? suffixes[0])
}

// Every tier reached, not only the highest, so that a feature's tiers accumulate
function getQualifyingLevelEffects(feature: Feature, level: number): FeatureEffects[] {
  return (feature.levelEffects ?? [])
    .filter((tier) => tier.level <= level)
    .sort((a, b) => a.level - b.level)
    .map((tier) => tier.effects)
}

/** calculateMaxHitPoints reads the last qualifying tier that does (see getActiveFeatureEffects). */
export function setsMaxHitPoints(effects: FeatureEffects): boolean {
  return effects.hitPointsMode != null ||
    effects.hitPointsFlatValue != null ||
    effects.hitPointsPerLevelAmount != null ||
    (effects.hitPointsRolledLevels?.length ?? 0) > 0
}

export function getActiveLevelEffect(feature: Feature, level: number): FeatureEffects | undefined {
  const tiers = getQualifyingLevelEffects(feature, level)
  return tiers.length > 0 ? tiers[tiers.length - 1] : undefined
}

type FeatureEffectCharacter = Pick<Character, "classFeatures" | "speciesTraits" | "feats" | "backgroundFeatures"> & Partial<Pick<Character, "level">>

export function getActiveFeatureEffects(character: FeatureEffectCharacter): FeatureEffectTotals {
  const totals: FeatureEffectTotals = {
    savingThrowProficiencies: {},
    skillProficiencies: {},
    skillAdvantageGrants: {},
    skillDisadvantageGrants: {},
    rollAdvantageGrants: {},
    rollDisadvantageGrants: {},
    otherProficiencies: {},
    resistances: {},
    immunities: {},
    vulnerabilities: {},
    conditionImmunities: {},
    languages: {},
    senses: { ...ZERO_SENSES },
    senseGrants: { darkvision: [], blindsight: [], tremorsense: [], truesight: [] },
    abilityScores: { ...ZERO_ABILITY_SCORES },
    abilityScoreGrants: { strength: [], dexterity: [], constitution: [], intelligence: [], wisdom: [], charisma: [] },
    abilityScoreFloors: {},
    abilityScoreFloorSources: {},
    abilityScoreMaxCaps: {},
    abilityScoreMaxCapSources: {},
    abilityScoreBaseMax: {},
    abilityScoreBaseMaxSources: {},
    carryingCapacityBonus: 0,
    carryingCapacityMultiplier: 1,
    hpBonusPerLevel: 0,
    hpBonusPerLevelGrants: [],
    spellSlots: { ...ZERO_SPELL_SLOTS },
    preparedSpells: 0,
    preparedSpellsGrants: [],
    abilityScoreImprovementLevels: [],
  }
  const level = character.level ?? 1

  for (const features of [safeFeatures(character.classFeatures), safeFeatures(character.speciesTraits), safeFeatures(character.feats), safeFeatures(character.backgroundFeatures)]) {
    for (const feature of features) {
      const tiers = getQualifyingLevelEffects(feature, level)
      if (tiers.length === 0) continue

      const sourceLabel = featureSourceLabel(feature)

      for (const effects of tiers) {
        if (effects.spellcastingAbility) {
          totals.spellcastingAbility = effects.spellcastingAbility
          totals.spellcastingAbilitySource = sourceLabel
        }
        if (effects.hitDiceSize) {
          totals.hitDiceSize = effects.hitDiceSize
          totals.hitDiceSizeSource = sourceLabel
          totals.hitDiceSizeSourceFeatureId = feature.id
        }
        if (setsMaxHitPoints(effects)) {
          totals.hitPointsMode = effects.hitPointsMode
          totals.hitPointsFlatValue = effects.hitPointsFlatValue
          totals.hitPointsPerLevelAmount = effects.hitPointsPerLevelAmount
          totals.hitPointsRolledLevels = effects.hitPointsRolledLevels
        }
        for (const asiLevel of effects.abilityScoreImprovementLevels ?? []) {
          if (!totals.abilityScoreImprovementLevels.includes(asiLevel)) totals.abilityScoreImprovementLevels.push(asiLevel)
        }
        if (effects.size) {
          totals.size = effects.size
          totals.sizeSource = sourceLabel
        }
        for (const ability of effects.savingThrowProficiencies ?? []) {
          if (!totals.savingThrowProficiencies[ability]) {
            totals.savingThrowProficiencies[ability] = sourceLabel
          }
        }
        for (const grant of effects.skillProficiencies ?? []) {
          const existing = totals.skillProficiencies[grant.skill]
          totals.skillProficiencies[grant.skill] = {
            expertise: (existing?.expertise ?? false) || !!grant.expertise,
            source: existing?.source ?? sourceLabel,
          }
        }
        for (const skill of effects.skillAdvantage ?? []) {
          (totals.skillAdvantageGrants[skill] ??= []).push(sourceLabel)
        }
        for (const skill of effects.skillDisadvantage ?? []) {
          (totals.skillDisadvantageGrants[skill] ??= []).push(sourceLabel)
        }
        for (const target of effects.rollAdvantage ?? []) {
          (totals.rollAdvantageGrants[target] ??= []).push(sourceLabel)
        }
        for (const target of effects.rollDisadvantage ?? []) {
          (totals.rollDisadvantageGrants[target] ??= []).push(sourceLabel)
        }
        for (const prof of effects.otherProficiencies ?? []) {
          if (!totals.otherProficiencies[prof]) {
            totals.otherProficiencies[prof] = sourceLabel
          }
        }
        for (const r of effects.resistances ?? []) {
          if (!totals.resistances[r]) totals.resistances[r] = sourceLabel
        }
        for (const i of effects.immunities ?? []) {
          if (!totals.immunities[i]) totals.immunities[i] = sourceLabel
        }
        for (const v of effects.vulnerabilities ?? []) {
          if (!totals.vulnerabilities[v]) totals.vulnerabilities[v] = sourceLabel
        }
        for (const c of effects.conditionImmunities ?? []) {
          if (!totals.conditionImmunities[c]) totals.conditionImmunities[c] = sourceLabel
        }
        for (const l of effects.languages ?? []) {
          if (!totals.languages[l]) totals.languages[l] = sourceLabel
        }
        for (const sense of SENSE_TYPES) {
          const senseAmount = Number(effects.senses?.[sense] ?? 0)
          if (senseAmount) {
            totals.senses[sense] += senseAmount
            totals.senseGrants[sense].push({ source: sourceLabel, amount: senseAmount })
          }
        }
        for (const ability of ABILITY_KEYS) {
          const abilityAmount = Number(effects.abilityScores?.[ability] ?? 0)
          if (abilityAmount) {
            totals.abilityScores[ability] += abilityAmount
            totals.abilityScoreGrants[ability].push({ source: sourceLabel, amount: abilityAmount })
          }
          if (effects.abilityScoreFloors?.[ability] != null && effects.abilityScoreFloors[ability]! > (totals.abilityScoreFloors[ability] ?? -Infinity)) {
            totals.abilityScoreFloors[ability] = effects.abilityScoreFloors[ability]
            totals.abilityScoreFloorSources[ability] = sourceLabel
          }
          if (effects.abilityScoreMaxCaps?.[ability] != null && effects.abilityScoreMaxCaps[ability]! < (totals.abilityScoreMaxCaps[ability] ?? Infinity)) {
            totals.abilityScoreMaxCaps[ability] = effects.abilityScoreMaxCaps[ability]
            totals.abilityScoreMaxCapSources[ability] = sourceLabel
          }
          if (effects.abilityScoreBaseMax?.[ability] != null && effects.abilityScoreBaseMax[ability]! > (totals.abilityScoreBaseMax[ability] ?? -Infinity)) {
            totals.abilityScoreBaseMax[ability] = effects.abilityScoreBaseMax[ability]
            totals.abilityScoreBaseMaxSources[ability] = sourceLabel
          }
        }
        if (effects.speed != null) { totals.speed = effects.speed; totals.speedSource = sourceLabel }
        if (effects.flySpeed != null) { totals.flySpeed = effects.flySpeed; totals.flySpeedSource = sourceLabel }
        if (effects.swimSpeed != null) { totals.swimSpeed = effects.swimSpeed; totals.swimSpeedSource = sourceLabel }
        if (effects.climbSpeed != null) { totals.climbSpeed = effects.climbSpeed; totals.climbSpeedSource = sourceLabel }
        if (effects.burrowSpeed != null) { totals.burrowSpeed = effects.burrowSpeed; totals.burrowSpeedSource = sourceLabel }
        totals.carryingCapacityBonus += Number(effects.carryingCapacityBonus ?? 0)
        if (effects.carryingCapacityMultiplier != null) {
          totals.carryingCapacityMultiplier = Math.max(totals.carryingCapacityMultiplier, effects.carryingCapacityMultiplier)
        }
        // Right only for a single tier, which the Features form enforces. calculateMaxHitPoints multiplies
        // this by the character's level, so a second tier in an imported file would be counted in full
        // again.
        const hpBonusPerLevelAmount = Number(effects.hpBonusPerLevel ?? 0)
        if (hpBonusPerLevelAmount) {
          totals.hpBonusPerLevel += hpBonusPerLevelAmount
          totals.hpBonusPerLevelGrants.push({ source: sourceLabel, amount: hpBonusPerLevelAmount })
        }
      }

      // Each tier is a whole row of the class's table, so only the highest one reached counts (tiers are in
      // level order). Separate features still add up.
      const highestTier = tiers[tiers.length - 1]
      const slotRow = highestTier.spellSlots
      for (const slotLevel of SPELL_SLOT_LEVELS) {
        totals.spellSlots[slotLevel] += Math.max(0, Number(slotRow?.[slotLevel] ?? 0))
      }
      const prepared = Math.max(0, Number(highestTier.preparedSpells ?? 0))
      if (prepared) {
        totals.preparedSpells += prepared
        totals.preparedSpellsGrants.push({ source: sourceLabel, amount: prepared })
      }
    }
  }

  totals.abilityScoreImprovementLevels.sort((a, b) => a - b)
  return totals
}

export interface SpellSlotState {
  total: number
  used: number
}

/** The spent count can exceed the total once the feature is edited or the character's level lowered. */
export function getSpellSlots(
  character: FeatureEffectCharacter & Pick<Character, "spentSpellSlots">,
): Record<SpellSlotLevel, SpellSlotState> {
  const totals = getActiveFeatureEffects(character).spellSlots
  const slots = {} as Record<SpellSlotLevel, SpellSlotState>
  for (const slotLevel of SPELL_SLOT_LEVELS) {
    const total = totals[slotLevel]
    slots[slotLevel] = { total, used: Math.min(total, Math.max(0, character.spentSpellSlots?.[slotLevel] ?? 0)) }
  }
  return slots
}

export function getPreparedSpellsLimit(character: FeatureEffectCharacter): { total: number; breakdown: string } | undefined {
  const { preparedSpells, preparedSpellsGrants } = getActiveFeatureEffects(character)
  if (preparedSpellsGrants.length === 0) return undefined
  const [first, ...rest] = preparedSpellsGrants
  const breakdown = `${first.amount} (${first.source})` + rest.map((grant) => formatTerm(grant.amount, grant.source)).join("")
  return { total: preparedSpells, breakdown }
}

export function withSpentSpellSlots(character: Character, slotLevel: SpellSlotLevel, used: number): Character {
  return { ...character, spentSpellSlots: { ...character.spentSpellSlots, [slotLevel]: Math.max(0, used) } }
}

const FEATURE_LIST_BY_KIND: Record<FeatureKind, FeatureListField> = {
  "class-feature": "classFeatures",
  "species-trait": "speciesTraits",
  "background": "backgroundFeatures",
  "feat": "feats",
}

export function featureListField(kind: FeatureKind): FeatureListField {
  return FEATURE_LIST_BY_KIND[kind]
}

export function allFeatures(character: Pick<Character, FeatureListField>): Feature[] {
  return Object.values(FEATURE_LIST_BY_KIND).flatMap((field) => safeFeatures(character[field]))
}

export function givesSpellSlots(feature: Feature): boolean {
  return (feature.levelEffects ?? []).some((tier) => Object.values(tier.effects.spellSlots ?? {}).some((count) => (count ?? 0) > 0))
}

/**
 * The fallback is a class feature only: a species trait or feat granting just an ability isn't where a
 * class's slots go.
 */
export function findSpellcastingFeature(character: FeatureEffectCharacter): Feature | undefined {
  const spellcasting = allFeatures(character).filter((feature) => feature.featureType === "Spellcasting")
  return spellcasting.find(givesSpellSlots) ?? spellcasting.find((feature) => feature.source === "class-feature")
}

export const MAX_CHARACTER_LEVEL = 20

export function clampCharacterLevel(level: number): number {
  return Math.min(MAX_CHARACTER_LEVEL, Math.max(1, Math.floor(level) || 1))
}

export function makeSpellcastingFeature(
  effects: Pick<FeatureEffects, "spellcastingAbility" | "spellSlots">,
  level: number,
  description: string,
): Feature {
  return {
    id: crypto.randomUUID(),
    name: "Spellcasting",
    description,
    source: "class-feature",
    featureType: "Spellcasting",
    levelEffects: [{
      level: clampCharacterLevel(level),
      effects: {
        ...(effects.spellcastingAbility ? { spellcastingAbility: effects.spellcastingAbility } : {}),
        ...(effects.spellSlots ? { spellSlots: effects.spellSlots } : {}),
      },
    }],
  }
}

export function withFeatureSaved(character: Character, feature: Feature): Character {
  const next = { ...character }
  let found = false
  for (const field of Object.values(FEATURE_LIST_BY_KIND)) {
    const list = safeFeatures(character[field])
    if (!list.some((f) => f.id === feature.id)) continue
    next[field] = list.map((f) => (f.id === feature.id ? feature : f))
    found = true
  }
  if (!found) {
    const field = featureListField(feature.source)
    next[field] = [...safeFeatures(character[field]), feature]
  }
  return next
}

// Never falls back to the legacy `character.spellcastingAbility`, so removing the granting feature clears it
// from every calculation
export function getEffectiveSpellcastingAbility(
  character: Pick<Character, "classFeatures" | "speciesTraits" | "feats" | "level">
): keyof AbilityScores | "" {
  return getActiveFeatureEffects(character).spellcastingAbility ?? ""
}

// Never falls back to the legacy `hitDiceSize` or `hitDice`. Callers must treat undefined as no valid hit
// die, not guess a default.
export function getEffectiveHitDiceSize(
  character: Pick<Character, "classFeatures" | "speciesTraits" | "feats" | "level">
): number | undefined {
  return getActiveFeatureEffects(character).hitDiceSize
}

export function getEffectiveSavingThrowProficiency(
  character: Pick<Character, "savingThrows" | "classFeatures" | "speciesTraits" | "feats" | "level">,
  ability: keyof AbilityScores,
): { proficient: boolean; granted: boolean; grantedBy?: string } {
  const own = character.savingThrows?.[ability] ?? false
  const grantedBy = getActiveFeatureEffects(character).savingThrowProficiencies[ability]
  return { proficient: own || !!grantedBy, granted: !!grantedBy, grantedBy }
}

export function getEffectiveSkillProficiency(
  character: Pick<Character, "skills" | "classFeatures" | "speciesTraits" | "feats" | "level">,
  skill: keyof Skills,
): { proficient: boolean; expertise: boolean; granted: boolean; expertiseGranted: boolean; grantedBy?: string } {
  const own = character.skills?.[skill]
  const grant = getActiveFeatureEffects(character).skillProficiencies[skill]
  return {
    proficient: (own?.proficient ?? false) || !!grant,
    expertise: (own?.expertise ?? false) || (grant?.expertise ?? false),
    granted: !!grant,
    expertiseGranted: !!grant?.expertise,
    grantedBy: grant?.source,
  }
}

export type SkillAdvantageState = "advantage" | "disadvantage" | "none"

export interface EffectiveSkillAdvantage {
  state: SkillAdvantageState
  isManualOverride: boolean
  advantageSources: string[]
  disadvantageSources: string[]
}

export function spellSourceLabel(spell: Pick<Spell, "name">): string {
  return `${spell.name} Spell`
}

// A value set by hand on the skill always wins over every other source
export function getEffectiveSkillAdvantage(
  character: Pick<Character, "skills" | "equipment" | "classFeatures" | "speciesTraits" | "feats" | "level">
    & Partial<Pick<Character, "spells" | "activeSpellIds" | "activeFeatureIds" | "combatAdvantages">>,
  skill: keyof Skills,
): EffectiveSkillAdvantage {
  const own = character.skills?.[skill]
  const manualAdvantage = own?.advantage ?? false
  const manualDisadvantage = own?.disadvantage ?? false

  const equipTotals = getEquipmentSkillEffectTotals(character.equipment)
  const featureTotals = getActiveFeatureEffects(character)
  const inEffect = activeAdvantageSources(character)
  const inEffectSources = (key: "skillAdvantage" | "skillDisadvantage") =>
    inEffect.filter(({ grants }) => grants[key]?.includes(skill)).map(({ label }) => label)
  const combatSources = (kind: AdvantageKind) => (character.combatAdvantages ?? [])
    .filter((entry) => entry.kind === kind && entry.appliesTo === skill).map((entry) => entry.name)
  // One source can cover the skill twice, e.g. a feature that names it at several levels
  const advantageSources = dedupUnion(
    equipTotals.advantage[skill], featureTotals.skillAdvantageGrants[skill], inEffectSources("skillAdvantage"), combatSources("advantage"),
  )
  const disadvantageSources = dedupUnion(
    equipTotals.disadvantage[skill], featureTotals.skillDisadvantageGrants[skill], inEffectSources("skillDisadvantage"), combatSources("disadvantage"),
  )

  if (manualAdvantage || manualDisadvantage) {
    return {
      state: manualAdvantage ? "advantage" : "disadvantage",
      isManualOverride: true,
      advantageSources,
      disadvantageSources,
    }
  }

  return { state: advantageState(advantageSources, disadvantageSources), isManualOverride: false, advantageSources, disadvantageSources }
}

/** 5e: any advantage and any disadvantage cancel out, however many there are of each */
function advantageState(advantageSources: string[], disadvantageSources: string[]): SkillAdvantageState {
  if (advantageSources.length > 0 && disadvantageSources.length > 0) return "none"
  if (advantageSources.length > 0) return "advantage"
  return disadvantageSources.length > 0 ? "disadvantage" : "none"
}

export interface RollAdvantage {
  /** Both only for a thrown weapon (see getWeaponAttackAdvantage). */
  kinds: AdvantageKind[]
  /** Also names the sources when they cancel out. */
  tooltip: string
}

export interface SourcedRollAdvantage extends RollAdvantage {
  sources: Record<AdvantageKind, string[]>
}

type RollAdvantageCharacter = FeatureEffectCharacter
  & Partial<Pick<Character, "equipment" | "spells" | "activeSpellIds" | "activeFeatureIds" | "combatAdvantages">>

/** The item needn't be magic, unlike for its other modifiers. */
export function isItemRollAdvantageActive(item: Pick<Equipment, "equipped" | "magic" | "requiresAttunement" | "attuned">): boolean {
  return item.magic ? isItemModifierActive(item) : item.equipped
}

function getRollAdvantage(character: RollAdvantageCharacter, targets: RollTarget[], weaponId?: string): SourcedRollAdvantage {
  const covers = (granted: ItemRollTarget[] | undefined, itemId?: string) =>
    (granted ?? []).some((target) => (target === "this-weapon" ? itemId != null && itemId === weaponId : targets.includes(target)))
  const features = getActiveFeatureEffects(character)
  const inEffect = activeAdvantageSources(character)
  const sources = (kind: AdvantageKind) => {
    const key = kind === "advantage" ? "rollAdvantage" : "rollDisadvantage"
    const featureGrants = kind === "advantage" ? features.rollAdvantageGrants : features.rollDisadvantageGrants
    // One source can cover the roll twice, e.g. with both attacks and weapon attacks
    return dedupUnion(
      (character.equipment ?? []).filter((item) => isItemRollAdvantageActive(item) && covers(item.modifiers?.[key], item.id)).map((item) => item.name),
      targets.flatMap((target) => featureGrants[target] ?? []),
      inEffect.filter(({ grants }) => covers(grants[key])).map(({ label }) => label),
      (character.combatAdvantages ?? [])
        .filter((entry) => entry.kind === kind && targets.some((target) => target === entry.appliesTo)).map((entry) => entry.name),
    )
  }
  const advantage = sources("advantage")
  const disadvantage = sources("disadvantage")
  const given = { advantage, disadvantage }
  const state = advantageState(advantage, disadvantage)
  if (state === "advantage") return { kinds: [state], tooltip: `Advantage — granted by ${advantage.join(", ")}`, sources: given }
  if (state === "disadvantage") return { kinds: [state], tooltip: `Disadvantage — granted by ${disadvantage.join(", ")}`, sources: given }
  return {
    kinds: [],
    sources: given,
    tooltip: advantage.length > 0 ? `Advantage (${advantage.join(", ")}) and disadvantage (${disadvantage.join(", ")}) cancel out` : "",
  }
}

export function getInitiativeAdvantage(character: RollAdvantageCharacter): SourcedRollAdvantage {
  return getRollAdvantage(character, ["initiative"])
}

export function getSavingThrowAdvantage(character: RollAdvantageCharacter, ability: keyof AbilityScores): SourcedRollAdvantage {
  return getRollAdvantage(character, ["saving-throws", `${ability}-save`])
}

export function getSpellAttackAdvantage(character: RollAdvantageCharacter): SourcedRollAdvantage {
  return getRollAdvantage(character, ["attacks", "spell-attacks"])
}

type WeaponAttackMode = "melee" | "ranged"

// The longest reach, in feet, a single distance is read as: a reach weapon's 10, or 15 with a longer arm
const MAX_REACH = 15
// A normal and a long range: "20/60", "150 ft / 600 ft"
const SPLIT_RANGE = /\d+[a-z.'\s]*\/\s*\d+/i
const FEET_PER_MILE = 5280

/** A typed range with its numbers ready to read as feet: "1,000 ft" as "1000 ft", "1 mile" as "5280 ft". */
const rangeInFeet = (range: string) => range
  .replace(/(\d),(?=\d{3}(?!\d))/g, "$1")
  .replace(/(\d+(?:\.\d+)?)[\s-]*miles?\b/gi, (_match, miles: string) => `${Number(miles) * FEET_PER_MILE} ft`)

/**
 * "5 ft" is melee, "150/600 ft" ranged and "5 ft, thrown 20/60" both. A thrown weapon is often given only
 * its thrown range ("20/60"), and is still a melee weapon. Text that says "ranged" is melee as well only if
 * it also says so or gives a reach ("5 ft, ranged 20/60").
 */
export function attackModesAtRange(range: string | undefined, thrown: boolean): WeaponAttackMode[] {
  const text = rangeInFeet(range ?? "")
  const distances = (text.replace(SPLIT_RANGE, "").match(/\d+(\.\d+)?/g) ?? []).map(Number)
  const hasReach = distances.some((distance) => distance <= MAX_REACH)
  const hasRange = SPLIT_RANGE.test(text) || distances.some((distance) => distance > MAX_REACH)
  const saysRanged = /\branged\b/i.test(text)
  const ranged = hasRange || saysRanged || /\b(thrown|miles?)\b/i.test(text)
  const melee = /\b(melee|reach|touch)\b/i.test(text)
    || (saysRanged ? hasReach && hasRange : hasReach || (ranged && thrown))
  return [...(melee ? ["melee" as const] : []), ...(ranged ? ["ranged" as const] : [])]
}

function getWeaponModesAdvantage(character: RollAdvantageCharacter, modes: WeaponAttackMode[], weaponId?: string): SourcedRollAdvantage {
  const inMode = (mode: WeaponAttackMode) => getRollAdvantage(character, ["attacks", "weapon-attacks", `${mode}-weapon-attacks`], weaponId)
  if (modes.length === 0) return getRollAdvantage(character, ["attacks", "weapon-attacks"], weaponId)
  if (modes.length === 1) return inMode(modes[0])
  const melee = inMode("melee")
  const ranged = inMode("ranged")
  if (melee.tooltip === ranged.tooltip) return melee
  const sources = (kind: AdvantageKind) => dedupUnion(melee.sources[kind], ranged.sources[kind]).map((source) => {
    if (!ranged.sources[kind].includes(source)) return `${source} (melee)`
    return melee.sources[kind].includes(source) ? source : `${source} (ranged)`
  })
  return {
    sources: { advantage: sources("advantage"), disadvantage: sources("disadvantage") },
    kinds: ADVANTAGE_KINDS.filter((kind) => melee.kinds.includes(kind) || ranged.kinds.includes(kind)),
    tooltip: [...(melee.tooltip ? [`Melee: ${melee.tooltip}`] : []), ...(ranged.tooltip ? [`Ranged: ${ranged.tooltip}`] : [])].join(" · "),
  }
}

export function getWeaponAttackAdvantage(character: RollAdvantageCharacter, weapon: Pick<Equipment, "id" | "weaponStats">): SourcedRollAdvantage {
  const usesDexterity = weapon.weaponStats?.attackAbility === "dex"
  const modes = attackModesAtRange(weapon.weaponStats?.weaponRange, !usesDexterity)
  return getWeaponModesAdvantage(character, modes.length > 0 ? modes : [usesDexterity ? "ranged" : "melee"], weapon.id)
}

export function getEntryAttackAdvantage(character: RollAdvantageCharacter, entry: AttackSaveFields & { range?: string }): SourcedRollAdvantage | undefined {
  if (!entry.attackRoll) return undefined
  const source = entry.attackAbility ?? "strength"
  if (source === "spellcasting") return getSpellAttackAdvantage(character)
  const modes = attackModesAtRange(entry.range, source === "strength")
  return getWeaponModesAdvantage(character, modes.length === 0 && source === "strength" ? ["melee"] : modes)
}

export function withAdvantageTooltip(tooltip: string | undefined, advantage: RollAdvantage | undefined): string {
  return [tooltip, advantage?.tooltip].filter((text) => !!text).join(" · ")
}

export function withAdvantageLabel(label: string, kinds: AdvantageKind[] | undefined): string {
  return [label, ...(kinds ?? [])].join(", ")
}

// Optional because character-migrations.ts calls the calculations for records saved before these fields were
// guaranteed
type AbilityScoreCharacter = Partial<Pick<Character, "abilityScores" | "equipment">>
  & Pick<Character, "abilityScoreOverrides" | "useCalculatedAbilityScores">
  & FeatureEffectCharacter

function getCalculatedAbilityScoreFromTotals(
  character: AbilityScoreCharacter,
  ability: keyof AbilityScores,
  itemTotals: EquipmentModifierTotals,
  featureTotals: FeatureEffectTotals,
): number {
  const base = Number(character.abilityScores?.[ability] ?? 10)
  const itemBonus = itemTotals.abilityScores[ability]
  const featureBonus = featureTotals.abilityScores[ability]
  const floor = Math.max(itemTotals.abilityScoreFloors[ability] ?? -Infinity, featureTotals.abilityScoreFloors[ability] ?? -Infinity)
  const cap = Math.min(itemTotals.abilityScoreMaxCaps[ability] ?? Infinity, featureTotals.abilityScoreMaxCaps[ability] ?? Infinity)
  return Math.min(Math.max(base + itemBonus + featureBonus, floor), cap)
}

function getEffectiveAbilityScoreFromTotals(
  character: AbilityScoreCharacter,
  ability: keyof AbilityScores,
  itemTotals: EquipmentModifierTotals,
  featureTotals: FeatureEffectTotals,
): number {
  const calculated = getCalculatedAbilityScoreFromTotals(character, ability, itemTotals, featureTotals)
  return isAbilityScoreCalculated(character, ability) ? calculated : (character.abilityScoreOverrides?.[ability] ?? calculated)
}

export function isAbilityScoreCalculated(character: Pick<Character, "useCalculatedAbilityScores">, ability: keyof AbilityScores): boolean {
  return character.useCalculatedAbilityScores?.[ability] ?? true
}

export function getCalculatedAbilityScore(character: AbilityScoreCharacter, ability: keyof AbilityScores): number {
  return getCalculatedAbilityScoreFromTotals(character, ability, getEquipmentModifierTotals(character.equipment), getActiveFeatureEffects(character))
}

export function getEffectiveAbilityScore(character: AbilityScoreCharacter, ability: keyof AbilityScores): number {
  return getEffectiveAbilityScoreFromTotals(character, ability, getEquipmentModifierTotals(character.equipment), getActiveFeatureEffects(character))
}

// Only for the editable base score: item bonuses, floors and caps can push the effective score past this
export function getAbilityScoreBaseMax(character: FeatureEffectCharacter, ability: keyof AbilityScores): number {
  return Math.max(DEFAULT_ABILITY_SCORE_MAX, getActiveFeatureEffects(character).abilityScoreBaseMax[ability] ?? -Infinity)
}

export function getEffectiveAbilityScores(character: AbilityScoreCharacter): AbilityScores {
  const itemTotals = getEquipmentModifierTotals(character.equipment)
  const featureTotals = getActiveFeatureEffects(character)
  const result = {} as AbilityScores
  for (const ability of ABILITY_KEYS) {
    result[ability] = getEffectiveAbilityScoreFromTotals(character, ability, itemTotals, featureTotals)
  }
  return result
}

export function getPassiveScore(
  abilityScore: number,
  proficiencyBonus: number,
  isProficient: boolean,
  hasExpertise: boolean,
): number {
  return 10 + getSkillModifier(abilityScore, proficiencyBonus, isProficient, hasExpertise)
}

type SensesCharacter = Partial<Pick<Character, "equipment">> & FeatureEffectCharacter

// No fallback: only a feature or item gives a sense. character.senses holds the custom overrides, and is
// never read here.
export function getEffectiveSenses(character: SensesCharacter): Record<SenseType, number> {
  const itemTotals = getEquipmentModifierTotals(character.equipment).senses
  const featureTotals = getActiveFeatureEffects(character).senses
  const result = {} as Record<SenseType, number>
  for (const sense of SENSE_TYPES) {
    result[sense] = itemTotals[sense] + featureTotals[sense]
  }
  return result
}

export function isSenseCalculated(character: Pick<Character, "useCalculatedSenses">, sense: SenseType): boolean {
  return character.useCalculatedSenses?.[sense] ?? true
}

export function getCustomSense(character: Pick<Character, "senses">, sense: SenseType): number {
  return character.senses?.[sense] ?? 0
}

export interface MovementSpeeds {
  walk: number
  fly: number
  swim: number
  climb: number
  burrow: number
}

type MovementCharacter = Partial<Pick<Character, "equipment">> & FeatureEffectCharacter

// No fallback to 30 ft: only a feature or item gives a calculated speed. character.speed and its siblings
// hold the custom overrides, and are never read here.
export function getEffectiveMovementSpeeds(character: MovementCharacter): MovementSpeeds {
  const itemTotals = getEquipmentModifierTotals(character.equipment)
  const featureTotals = getActiveFeatureEffects(character)
  return {
    walk: (featureTotals.speed ?? 0) + itemTotals.speed,
    fly: (featureTotals.flySpeed ?? 0) + itemTotals.flySpeed,
    swim: (featureTotals.swimSpeed ?? 0) + itemTotals.swimSpeed,
    climb: (featureTotals.climbSpeed ?? 0) + itemTotals.climbSpeed,
    burrow: (featureTotals.burrowSpeed ?? 0) + itemTotals.burrowSpeed,
  }
}

export interface MovementSpeedGrants {
  walk?: string
  fly?: string
  swim?: string
  climb?: string
  burrow?: string
}

export function getMovementSpeedGrants(character: FeatureEffectCharacter): MovementSpeedGrants {
  const totals = getActiveFeatureEffects(character)
  return {
    walk: totals.speedSource,
    fly: totals.flySpeedSource,
    swim: totals.swimSpeedSource,
    climb: totals.climbSpeedSource,
    burrow: totals.burrowSpeedSource,
  }
}

export interface EffectiveGrantList {
  own: string[]
  granted: string[]
}

export interface EffectiveProficiencyList extends EffectiveGrantList {
  /** The granting feature's name, or "equipment". */
  grantedBy: Record<string, string>
}

function mergeGrantList(
  own: string[] | undefined,
  itemGranted: string[],
  featureGranted: Record<string, string>,
): EffectiveProficiencyList {
  const ownList = own ?? []
  const granted = dedupUnion(itemGranted, Object.keys(featureGranted)).filter((v) => !ownList.includes(v))
  const grantedBy: Record<string, string> = {}
  for (const v of granted) {
    // The feature is the more specific source, and still applies if the item is unequipped
    grantedBy[v] = featureGranted[v] ?? "equipment"
  }
  return { own: ownList, granted, grantedBy }
}

export function getEffectiveConditionImmunities(
  character: Pick<Character, "conditionImmunities" | "equipment"> & FeatureEffectCharacter
): EffectiveProficiencyList {
  const itemGranted = getEquipmentModifierTotals(character.equipment).conditionImmunities
  const featureGranted = getActiveFeatureEffects(character).conditionImmunities
  return mergeGrantList(character.conditionImmunities, itemGranted, featureGranted)
}

export function getEffectiveDamageResistances(
  character: Pick<Character, "damageResistances" | "equipment"> & FeatureEffectCharacter
): EffectiveProficiencyList {
  const itemGranted = getEquipmentModifierTotals(character.equipment).resistances
  const featureGranted = getActiveFeatureEffects(character).resistances
  return mergeGrantList(character.damageResistances, itemGranted, featureGranted)
}

export function getEffectiveDamageImmunities(
  character: Pick<Character, "damageImmunities" | "equipment"> & FeatureEffectCharacter
): EffectiveProficiencyList {
  const itemGranted = getEquipmentModifierTotals(character.equipment).immunities
  const featureGranted = getActiveFeatureEffects(character).immunities
  return mergeGrantList(character.damageImmunities, itemGranted, featureGranted)
}

export function getEffectiveDamageVulnerabilities(
  character: Pick<Character, "damageVulnerabilities" | "equipment"> & FeatureEffectCharacter
): EffectiveProficiencyList {
  const itemGranted = getEquipmentModifierTotals(character.equipment).vulnerabilities
  const featureGranted = getActiveFeatureEffects(character).vulnerabilities
  return mergeGrantList(character.damageVulnerabilities, itemGranted, featureGranted)
}

export function getEffectiveLanguages(
  character: Pick<Character, "languages" | "equipment"> & FeatureEffectCharacter
): EffectiveProficiencyList {
  const itemGranted = getEquipmentModifierTotals(character.equipment).languages
  const featureGranted = getActiveFeatureEffects(character).languages
  return mergeGrantList(character.languages, itemGranted, featureGranted)
}

export function getEffectiveProficiencies(
  character: Pick<Character, "otherProficiencies" | "equipment"> & FeatureEffectCharacter
): EffectiveProficiencyList {
  const itemGranted = getEquipmentModifierTotals(character.equipment).proficiencies
  const featureGranted = getActiveFeatureEffects(character).otherProficiencies
  return mergeGrantList(character.otherProficiencies, itemGranted, featureGranted)
}

type CarryingCapacityCharacter = AbilityScoreCharacter & FeatureEffectCharacter

export function getCarryingCapacityBreakdown(character: CarryingCapacityCharacter): { capacity: number; breakdown: string } {
  const strengthScore = getEffectiveAbilityScore(character, "strength")
  const itemTotals = getEquipmentModifierTotals(character.equipment)
  const featureTotals = getActiveFeatureEffects(character)
  const bonus = itemTotals.carryingCapacityBonus + featureTotals.carryingCapacityBonus
  const multiplier = Math.max(itemTotals.carryingCapacityMultiplier, featureTotals.carryingCapacityMultiplier)
  const capacity = Math.floor((strengthScore * 15 + bonus) * multiplier)

  let breakdown = `${strengthScore} (${ABILITY_TITLE_CASE.strength}) × 15`
  breakdown += formatBonusTerm(bonus, "item/feature bonus")
  if (multiplier !== 1) breakdown = `(${breakdown}) × ${multiplier} (multiplier)`

  return { capacity, breakdown }
}

export function getEffectiveCarryingCapacity(character: CarryingCapacityCharacter): number {
  return getCarryingCapacityBreakdown(character).capacity
}

// No fallback to Medium: only a feature gives a size
export function getEffectiveSize(character: FeatureEffectCharacter): { size: string; source?: string } {
  const featureTotals = getActiveFeatureEffects(character)
  return { size: featureTotals.size ?? "", source: featureTotals.sizeSource }
}

export function makeSizeTrait(size: string, description: string): Feature {
  return {
    id: crypto.randomUUID(),
    name: "Size",
    description,
    source: "species-trait",
    featureType: "Size",
    levelEffects: [{ level: 1, effects: { size } }],
  }
}

export function speciesGrantTooltip(value: number | string, source: string | undefined): string {
  if (!source) return "No species trait grants this — add one in Features, or switch to custom entry"
  const formatted = typeof value === "number" ? `${value} ft` : value
  return `${formatted} (${source})`
}

type BaseHitPointsCharacter = Partial<Pick<Character, "abilityScores" | "equipment">> & Pick<Character, "abilityScoreOverrides" | "useCalculatedAbilityScores"> & FeatureEffectCharacter

// The mode is missing only on older data, which means 'per-level'. Never reads hitPoints.maximum, which is
// the custom value.
export function calculateMaxHitPoints(character: BaseHitPointsCharacter): { hp: number; breakdown: string } {
  const featureTotals = getActiveFeatureEffects(character)
  const hitDiceSize = featureTotals.hitDiceSize
  const mode: HitPointsMode = featureTotals.hitPointsMode ?? 'per-level'
  const level = character.level ?? 1
  const abilityScoreCharacter: AbilityScoreCharacter = { ...character, abilityScores: character.abilityScores ?? ({} as AbilityScores), equipment: character.equipment ?? [] }
  const conMod = getAbilityModifier(getEffectiveAbilityScore(abilityScoreCharacter, "constitution"))

  let hp: number
  let breakdown: string

  if (mode === 'flat') {
    hp = featureTotals.hitPointsFlatValue ?? 0
    breakdown = `${hp} (Fixed Hit Points)`
  } else if (mode === 'rolled') {
    const rolls = featureTotals.hitPointsRolledLevels ?? []
    const terms: string[] = []
    const missing: number[] = []
    hp = 0
    for (let lvl = 1; lvl <= level; lvl++) {
      const amount = rolls[lvl - 1]
      // 0 or missing means not recorded yet, as a real roll is at least 1
      if (!amount) { missing.push(lvl); continue }
      const total = amount + conMod
      hp += total
      terms.push(`${total} (Level ${lvl}: ${amount}${formatTerm(conMod, "Constitution")})`)
    }
    breakdown = terms.length > 0 ? terms.join(" + ") : "No rolled HP entered yet"
    if (missing.length > 0) {
      breakdown += ` — missing roll${missing.length > 1 ? "s" : ""} for level${missing.length > 1 ? "s" : ""} ${missing.join(", ")} (contributing 0 until entered)`
    }
  } else {
    if (!hitDiceSize) {
      return { hp: 0, breakdown: "No class feature grants a Hit Die — add one in Features, or switch to custom entry" }
    }
    const perLevelAverage = Math.floor(hitDiceSize / 2) + 1
    const perLevelAmount = featureTotals.hitPointsPerLevelAmount ?? perLevelAverage
    const additionalLevels = level - 1

    breakdown = `${hitDiceSize} (Level 1 d${hitDiceSize} Hit Die)${formatTerm(conMod, "Constitution")}`
    if (additionalLevels > 0) {
      const perLevelLabel = featureTotals.hitPointsPerLevelAmount != null ? `${perLevelAmount} HP/level` : `${perLevelAmount} avg d${hitDiceSize}`
      breakdown += ` + ${additionalLevels} × (${perLevelLabel}${formatTerm(conMod, "Constitution")})`
    }
    hp = hitDiceSize + conMod + additionalLevels * (perLevelAmount + conMod)
  }

  for (const grant of featureTotals.hpBonusPerLevelGrants) {
    const amount = grant.amount * level
    hp += amount
    breakdown += formatBonusTerm(amount, grant.source)
  }

  return { hp, breakdown }
}

type MaxHpCharacter = { hitPoints?: { maximum?: number; temporaryMaximum?: number }; useCalculatedMaximumHp?: boolean } & BaseHitPointsCharacter

// A custom maximum is used as typed, so hpBonusPerLevel must never apply to it. temporaryMaximum is a
// separate buff or curse, added either way.
export function getEffectiveMaxHp(character?: MaxHpCharacter): number {
  if (!character) return 1
  const spec = CUSTOMIZABLE_VALUES.maximumHp
  const baseHp = isCalculated(character, "maximumHp") ? spec.calculated(character) : spec.custom(character)
  return Math.max(1, baseHp + (character.hitPoints?.temporaryMaximum ?? 0))
}

/**
 * Losing a level is not damage, so it never drops a conscious character to 0. A custom maximum doesn't
 * follow the level, so nothing moves.
 */
export function applyLevelChange(previous: Character, next: Character): Character {
  if ((previous.level ?? 1) === (next.level ?? 1)) return next
  const change = getEffectiveMaxHp(next) - getEffectiveMaxHp(previous)
  if (change === 0) return next
  const current = next.hitPoints?.current ?? 0
  const floor = Math.min(current, 1)
  return { ...next, hitPoints: { ...next.hitPoints, current: Math.max(floor, Math.min(current + change, getEffectiveMaxHp(next))) } }
}

export function getSpellSaveDC(character: Character): number {
  const ability = getEffectiveSpellcastingAbility(character)
  if (!ability) return 8
  const abilityMod = getAbilityModifier(getEffectiveAbilityScore(character, ability))
  return 8 + getEffectiveProficiencyBonus(character) + abilityMod
}

export function getSpellAttackBonus(character: Character): number {
  const ability = getEffectiveSpellcastingAbility(character)
  if (!ability) return 0
  const abilityMod = getAbilityModifier(getEffectiveAbilityScore(character, ability))
  return getEffectiveProficiencyBonus(character) + abilityMod
}

export function computeSpellModifier(character: Character): number {
  const ability = getEffectiveSpellcastingAbility(character)
  if (!ability) return 0
  return getAbilityModifier(getEffectiveAbilityScore(character, ability))
}

export function getSpellAttackBreakdown(character: Character): string {
  const ability = getEffectiveSpellcastingAbility(character)
  if (!ability) return "No spellcasting ability set"
  return `${formatLeadingTerm(computeSpellModifier(character), ABILITY_TITLE_CASE[ability])}${formatTerm(getEffectiveProficiencyBonus(character), "Prof")}`
}

export function getSpellSaveDCBreakdown(character: Character): string {
  const ability = getEffectiveSpellcastingAbility(character)
  if (!ability) return "No spellcasting ability set"
  return `8${formatTerm(getEffectiveProficiencyBonus(character), "Prof")}${formatTerm(computeSpellModifier(character), ABILITY_TITLE_CASE[ability])}`
}

export function getEffectiveSpellSaveDC(character: Character): number {
  return getEffectiveValue(character, "spellSaveDC")
}

export function getEffectiveSpellAttackBonus(character: Character): number {
  return getEffectiveValue(character, "spellAttackBonus")
}

export function getEffectiveSpellSaveDCTooltip(character: Character): string {
  return isCalculated(character, "spellSaveDC") ? getSpellSaveDCBreakdown(character) : "Custom"
}

export function getEffectiveSpellAttackTooltip(character: Character): string {
  return isCalculated(character, "spellAttackBonus") ? getSpellAttackBreakdown(character) : "Custom"
}

export interface EntryAttack {
  bonus: number
  tooltip: string
}

export interface EntrySave {
  label: string
  /** Absent, like its tooltip, for a 'none' saveDCAbility. */
  dc?: number
  tooltip?: string
}

export function getEntryAttack(character: Character, entry: AttackSaveFields): EntryAttack | null {
  if (!entry.attackRoll) return null
  const source = entry.attackAbility ?? "strength"
  if (source === "custom") return { bonus: entry.attackBonus ?? 0, tooltip: "Custom" }
  if (source === "spellcasting") {
    return { bonus: getEffectiveSpellAttackBonus(character), tooltip: getEffectiveSpellAttackTooltip(character) }
  }
  const abilityMod = getAbilityModifier(getEffectiveAbilityScore(character, source))
  const proficient = entry.attackProficient ?? true
  const profBonus = proficient ? getEffectiveProficiencyBonus(character) : 0
  return {
    bonus: abilityMod + profBonus,
    tooltip: `${formatLeadingTerm(abilityMod, ABILITY_TITLE_CASE[source])}${proficient ? formatTerm(profBonus, "Prof") : ""}`,
  }
}

export function getEntrySave(character: Character, entry: AttackSaveFields): EntrySave | null {
  if (!entry.saveAbility) return null
  const label = `${ABILITY_ABBREVIATIONS[entry.saveAbility]} Save`
  const source = entry.saveDCAbility ?? "constitution"
  if (source === "none") return { label }
  if (source === "custom") return { label, dc: entry.saveDC ?? 0, tooltip: "Custom" }
  if (source === "spellcasting") {
    return { label, dc: getEffectiveSpellSaveDC(character), tooltip: getEffectiveSpellSaveDCTooltip(character) }
  }
  const abilityMod = getAbilityModifier(getEffectiveAbilityScore(character, source))
  const profBonus = getEffectiveProficiencyBonus(character)
  return {
    label,
    dc: 8 + profBonus + abilityMod,
    tooltip: `8${formatTerm(profBonus, "Prof")}${formatTerm(abilityMod, ABILITY_TITLE_CASE[source])}`,
  }
}

export function getCalculatedPassiveScore(character: Character, skill: keyof Skills): number {
  const proficiency = getEffectiveSkillProficiency(character, skill)
  return getPassiveScore(
    getEffectiveAbilityScore(character, SKILL_ABILITY_MAP[skill]),
    getEffectiveProficiencyBonus(character),
    proficiency.proficient,
    proficiency.expertise,
  )
}

/**
 * Every reader of these values must go through this table, so that the modules, the stats bar, import and
 * the Level Up summary agree on what the sheet shows.
 */
interface CustomizableValue<C> {
  toggle: keyof Character
  /** For a character with no toggle stored. */
  calculatedByDefault: boolean
  calculated: (character: C) => number
  custom: (character: C) => number
}

export const CUSTOMIZABLE_VALUES = {
  maximumHp: {
    toggle: "useCalculatedMaximumHp", calculatedByDefault: false,
    // Before temporaryMaximum, which getEffectiveMaxHp adds to either
    calculated: (c: BaseHitPointsCharacter) => calculateMaxHitPoints(c).hp,
    custom: (c: Pick<MaxHpCharacter, "hitPoints">) => c.hitPoints?.maximum ?? 1,
  },
  proficiencyBonus: {
    toggle: "useCalculatedProficiencyBonus", calculatedByDefault: false,
    calculated: (c: ProficiencyBonusCharacter) => getProficiencyBonus(c.level ?? 1),
    custom: (c: ProficiencyBonusCharacter) => c.proficiencyBonus ?? 2,
  },
  armorClass: {
    toggle: "useCalculatedArmorClass", calculatedByDefault: true,
    calculated: (c: Character) => calculateEquippedAC(c).ac,
    custom: (c: Character) => c.armorClass ?? 10,
  },
  initiative: {
    toggle: "useCalculatedInitiative", calculatedByDefault: false,
    calculated: (c: Character) => calculateInitiative(c).initiative,
    custom: (c: Character) => c.initiative ?? 0,
  },
  speed: {
    toggle: "useCalculatedSpeed", calculatedByDefault: true,
    calculated: (c: Character) => getEffectiveMovementSpeeds(c).walk,
    custom: (c: Character) => c.speed ?? 30,
  },
  flySpeed: {
    toggle: "useCalculatedFlySpeed", calculatedByDefault: true,
    calculated: (c: Character) => getEffectiveMovementSpeeds(c).fly,
    custom: (c: Character) => c.flySpeed ?? 0,
  },
  swimSpeed: {
    toggle: "useCalculatedSwimSpeed", calculatedByDefault: true,
    calculated: (c: Character) => getEffectiveMovementSpeeds(c).swim,
    custom: (c: Character) => c.swimSpeed ?? 0,
  },
  climbSpeed: {
    toggle: "useCalculatedClimbSpeed", calculatedByDefault: true,
    calculated: (c: Character) => getEffectiveMovementSpeeds(c).climb,
    custom: (c: Character) => c.climbSpeed ?? 0,
  },
  burrowSpeed: {
    toggle: "useCalculatedBurrowSpeed", calculatedByDefault: true,
    calculated: (c: Character) => getEffectiveMovementSpeeds(c).burrow,
    custom: (c: Character) => c.burrowSpeed ?? 0,
  },
  passivePerception: {
    toggle: "useCalculatedPassivePerception", calculatedByDefault: true,
    calculated: (c: Character) => getCalculatedPassiveScore(c, "perception"),
    custom: (c: Character) => c.passivePerception ?? getCalculatedPassiveScore(c, "perception"),
  },
  passiveInsight: {
    toggle: "useCalculatedPassiveInsight", calculatedByDefault: true,
    calculated: (c: Character) => getCalculatedPassiveScore(c, "insight"),
    custom: (c: Character) => c.passiveInsight ?? getCalculatedPassiveScore(c, "insight"),
  },
  passiveInvestigation: {
    toggle: "useCalculatedPassiveInvestigation", calculatedByDefault: true,
    calculated: (c: Character) => getCalculatedPassiveScore(c, "investigation"),
    custom: (c: Character) => c.passiveInvestigation ?? getCalculatedPassiveScore(c, "investigation"),
  },
  attunementLimit: {
    toggle: "useCalculatedAttunementLimit", calculatedByDefault: true,
    calculated: () => BASE_ATTUNEMENT_LIMIT,
    custom: (c: Character) => c.attunementLimit ?? BASE_ATTUNEMENT_LIMIT,
  },
  carryingCapacity: {
    toggle: "useCalculatedCarryingCapacity", calculatedByDefault: true,
    calculated: (c: Character) => getEffectiveCarryingCapacity(c),
    custom: (c: Character) => c.carryingCapacity ?? getEffectiveCarryingCapacity(c),
  },
  spellSaveDC: {
    toggle: "useCalculatedSpellSaveDC", calculatedByDefault: true,
    calculated: (c: Character) => getSpellSaveDC(c),
    custom: (c: Character) => c.spellSaveDC ?? getSpellSaveDC(c),
  },
  spellAttackBonus: {
    toggle: "useCalculatedSpellAttackBonus", calculatedByDefault: true,
    calculated: (c: Character) => getSpellAttackBonus(c),
    custom: (c: Character) => c.spellAttackBonus ?? getSpellAttackBonus(c),
  },
} as const satisfies Record<string, CustomizableValue<never>>

export type CustomizableValueKey = keyof typeof CUSTOMIZABLE_VALUES

type CalculatedToggles = Partial<Pick<Character, (typeof CUSTOMIZABLE_VALUES)[CustomizableValueKey]["toggle"]>>

export function isCalculated(character: CalculatedToggles, key: CustomizableValueKey): boolean {
  const spec = CUSTOMIZABLE_VALUES[key]
  return character[spec.toggle] ?? spec.calculatedByDefault
}

export function getCustomValue(character: Character, key: CustomizableValueKey): number {
  return CUSTOMIZABLE_VALUES[key].custom(character)
}

export function getEffectiveValue(character: Character, key: CustomizableValueKey): number {
  return isCalculated(character, key) ? CUSTOMIZABLE_VALUES[key].calculated(character) : getCustomValue(character, key)
}

const SAVE_ABILITY_START = /^(str|dex|con|int|wis|cha|strength|dexterity|constitution|intelligence|wisdom|charisma)\b/i
// Includes what joins the DC to the text ("DEX save, DC 13")
const TYPED_DC = /[\s,;:-]*\bDC\s*\d+\b/gi

/**
 * Null for text that doesn't start with an ability, which is shown as written. A DC typed into the text is
 * dropped, because the character's own DC replaces it.
 */
export function spellSaveLabel(attackSave: string | undefined): string | null {
  const value = attackSave?.trim() ?? ""
  if (!SAVE_ABILITY_START.test(value)) return null
  const abbreviation = value.toUpperCase()
  if ((Object.values(ABILITY_ABBREVIATIONS) as string[]).includes(abbreviation)) return `${abbreviation} Save`
  return value.replace(TYPED_DC, "").trim()
}

export const SKILL_ABILITY_MAP = {
  acrobatics: "dexterity",
  animalHandling: "wisdom",
  arcana: "intelligence",
  athletics: "strength",
  deception: "charisma",
  history: "intelligence",
  insight: "wisdom",
  intimidation: "charisma",
  investigation: "intelligence",
  medicine: "wisdom",
  nature: "intelligence",
  perception: "wisdom",
  performance: "charisma",
  persuasion: "charisma",
  religion: "intelligence",
  sleightOfHand: "dexterity",
  stealth: "dexterity",
  survival: "wisdom",
} as const

export const SKILL_DISPLAY_NAMES = {
  acrobatics: "Acrobatics",
  animalHandling: "Animal Handling",
  arcana: "Arcana",
  athletics: "Athletics",
  deception: "Deception",
  history: "History",
  insight: "Insight",
  intimidation: "Intimidation",
  investigation: "Investigation",
  medicine: "Medicine",
  nature: "Nature",
  perception: "Perception",
  performance: "Performance",
  persuasion: "Persuasion",
  religion: "Religion",
  sleightOfHand: "Sleight of Hand",
  stealth: "Stealth",
  survival: "Survival",
} as const

export const SKILL_KEYS = Object.keys(SKILL_DISPLAY_NAMES) as (keyof Skills)[]

export const ADVANTAGE_KINDS: readonly AdvantageKind[] = ["advantage", "disadvantage"]

const ROLL_TARGET_LABELS: Record<ItemRollTarget, string> = {
  "this-weapon": "This Weapon's Attacks",
  "attacks": "Attack Rolls",
  "weapon-attacks": "Weapon Attacks",
  "melee-weapon-attacks": "Melee Weapon Attacks",
  "ranged-weapon-attacks": "Ranged Weapon Attacks",
  "spell-attacks": "Spell Attacks",
  "initiative": "Initiative",
  "saving-throws": "Saving Throws",
  "strength-save": "Strength Saves",
  "dexterity-save": "Dexterity Saves",
  "constitution-save": "Constitution Saves",
  "intelligence-save": "Intelligence Saves",
  "wisdom-save": "Wisdom Saves",
  "charisma-save": "Charisma Saves",
}

export type AdvantageTarget = ItemRollTarget | keyof Skills

const isRollTarget = <Roll extends ItemRollTarget>(target: Roll | keyof Skills): target is Roll => target in ROLL_TARGET_LABELS

/** In the order the forms offer them. */
export const ITEM_ADVANTAGE_TARGETS: readonly AdvantageTarget[] = [...(Object.keys(ROLL_TARGET_LABELS) as ItemRollTarget[]), ...SKILL_KEYS]

export const ADVANTAGE_TARGETS = ITEM_ADVANTAGE_TARGETS.filter((target): target is RollTarget | keyof Skills => target !== "this-weapon")

export function advantageTargetLabel(target: AdvantageTarget): string {
  return isRollTarget(target) ? ROLL_TARGET_LABELS[target] : SKILL_DISPLAY_NAMES[target]
}

export function advantageTargets<Roll extends ItemRollTarget>(grants: AdvantageGrants<Roll>, kind: AdvantageKind): (Roll | keyof Skills)[] {
  return kind === "advantage"
    ? [...(grants.rollAdvantage ?? []), ...(grants.skillAdvantage ?? [])]
    : [...(grants.rollDisadvantage ?? []), ...(grants.skillDisadvantage ?? [])]
}

/** An empty list is undefined, so that it's absent once stored. */
export function withAdvantageTargets<Roll extends ItemRollTarget>(kind: AdvantageKind, targets: (Roll | keyof Skills)[]): AdvantageGrants<Roll> {
  const ordered = [...targets].sort((a, b) => ITEM_ADVANTAGE_TARGETS.indexOf(a) - ITEM_ADVANTAGE_TARGETS.indexOf(b))
  const rolls = ordered.filter((target): target is Roll => isRollTarget(target))
  const skills = ordered.filter((target): target is Exclude<typeof target, Roll> => !isRollTarget(target))
  const rollList = rolls.length > 0 ? rolls : undefined
  const skillList = skills.length > 0 ? skills : undefined
  return kind === "advantage"
    ? { rollAdvantage: rollList, skillAdvantage: skillList }
    : { rollDisadvantage: rollList, skillDisadvantage: skillList }
}

export function advantageParts(grants: AdvantageGrants<ItemRollTarget>): string[] {
  return advantageKinds(grants).map((kind) =>
    `${kind === "advantage" ? "Advantage" : "Disadvantage"}: ${advantageTargets(grants, kind).map(advantageTargetLabel).join(", ")}`)
}

export function advantageKinds(grants: AdvantageGrants<ItemRollTarget>): AdvantageKind[] {
  return ADVANTAGE_KINDS.filter((kind) => advantageTargets(grants, kind).length > 0)
}

export function formatModifier(modifier: number): string {
  return modifier >= 0 ? `+${modifier}` : `${modifier}`
}

export function parseHitDiceSize(hitDice: string): number {
  return parseDiceString(hitDice)?.sides ?? 8
}

export function rollHitDice(count: number, dieSize: DieSize, conMod: number): { total: number; rolls: number[] } {
  const { rolls } = rollMany(count, dieSize)
  const adjusted = rolls.map((r) => Math.max(1, r + conMod))
  return { rolls: adjusted, total: adjusted.reduce((a, b) => a + b, 0) }
}

export function safeFeatures(raw: Feature[] | string | undefined): Feature[] {
  if (!raw || typeof raw === 'string') return []
  return raw
}

type RechargeOn = NonNullable<UseableEntry['rechargeOn']>

export const RECHARGE_ON_LABELS: Record<RechargeOn, string> = {
  'short-rest': 'Short Rest',
  'long-rest': 'Long Rest',
}

export const RECHARGE_ON_OPTIONS: { value: '' | RechargeOn; label: string }[] = [
  { value: '', label: 'None' },
  ...(Object.entries(RECHARGE_ON_LABELS) as [RechargeOn, string][]).map(([value, label]) => ({ value, label })),
]

export const ACTION_KIND_LABELS: Record<ActionKind, string> = {
  'action': 'Action',
  'bonus-action': 'Bonus Action',
  'reaction': 'Reaction',
  'other': 'Other',
}

export const ACTION_KIND_OPTIONS: { value: ActionKind; label: string }[] =
  (Object.entries(ACTION_KIND_LABELS) as [ActionKind, string][]).map(([value, label]) => ({ value, label }))

export const DAMAGE_TYPES = ["slashing","piercing","bludgeoning","fire","cold","lightning","thunder","acid","poison","psychic","necrotic","radiant","force"]
export const DAMAGE_TYPE_OPTIONS = DAMAGE_TYPES.map((t) => t.charAt(0).toUpperCase() + t.slice(1))

export const TEMP_HP_GAIN_TYPE = "Temp HP"
export const GAIN_TYPE_OPTIONS = ["Healing", TEMP_HP_GAIN_TYPE]

/** Returns `values` itself when nothing changes, so that callers can compare by reference. */
export function normalizeDamageTypes(values: string[]): string[] {
  const seen = new Set<string>()
  const normalized: string[] = []
  for (const value of values) {
    const trimmed = value.trim()
    const key = trimmed.toLowerCase()
    if (!trimmed || seen.has(key)) continue
    seen.add(key)
    normalized.push(DAMAGE_TYPE_OPTIONS.find((option) => option.toLowerCase() === key) ?? trimmed)
  }
  const unchanged = normalized.length === values.length && normalized.every((value, i) => value === values[i])
  return unchanged ? values : normalized
}

export const CONDITIONS = [
  "Blinded", "Charmed", "Deafened", "Exhaustion", "Frightened",
  "Grappled", "Incapacitated", "Invisible", "Paralyzed", "Petrified",
  "Poisoned", "Prone", "Restrained", "Stunned", "Unconscious",
]

export const EXHAUSTION = "Exhaustion"
export const MAX_EXHAUSTION_LEVEL = 6

// 2014 PHB, Appendix A. The levels are cumulative.
const EXHAUSTION_2014 = [
  "Disadvantage on ability checks",
  "Speed halved",
  "Disadvantage on attack rolls and saving throws",
  "Hit point maximum halved",
  "Speed reduced to 0",
  "Death",
]

/** Only shown to the player: nothing is applied to calculated values. */
export function getExhaustionEffects(edition: "2014" | "2024", level: number): string[] {
  const clamped = Math.min(Math.max(Math.floor(level), 0), MAX_EXHAUSTION_LEVEL)
  if (clamped === 0) return []
  if (edition === "2014") return EXHAUSTION_2014.slice(0, clamped)
  if (clamped === MAX_EXHAUSTION_LEVEL) return ["Death"]
  return [`d20 Tests −${2 * clamped}`, `Speed −${5 * clamped} ft`]
}

export function displayedConditions(character: Pick<Character, "conditions" | "exhaustionLevel">): string[] {
  const level = character.exhaustionLevel ?? 0
  return [...(character.conditions ?? []), ...(level > 0 ? [`${EXHAUSTION} ${level}`] : [])]
}

export function combatAdvantageLabel(entry: Pick<CombatAdvantage, "name" | "appliesTo">): string {
  return entry.appliesTo == null ? entry.name : `${entry.name} (${advantageTargetLabel(entry.appliesTo)})`
}

/** A label can't tell entries apart: a reminder named "Help (Stealth)" reads the same as "Help" on Stealth. */
export function combatAdvantageKey(entry: Pick<CombatAdvantage, "name" | "appliesTo">): string {
  return `${entry.appliesTo ?? "reminder"}:${entry.name}`
}

export function combatAdvantagesOfKind(character: Pick<Character, "combatAdvantages">, kind: AdvantageKind): CombatAdvantage[] {
  return (character.combatAdvantages ?? []).filter((entry) => entry.kind === kind)
}

export function hasCombatAdvantage(character: Pick<Character, "combatAdvantages">, entry: CombatAdvantage): boolean {
  const name = entry.name.trim().toLowerCase()
  return (character.combatAdvantages ?? []).some((existing) =>
    existing.kind === entry.kind && existing.appliesTo === entry.appliesTo && existing.name.trim().toLowerCase() === name)
}

export function withCombatAdvantageKeys(
  character: Pick<Character, "combatAdvantages">,
  kind: AdvantageKind,
  keys: string[],
): CombatAdvantage[] {
  return (character.combatAdvantages ?? []).filter((entry) => entry.kind !== kind || keys.includes(combatAdvantageKey(entry)))
}

const CONCENTRATION_LEAD = /^\s*concentration\b[\s,:;-]*/i

/** Some sheets write it with no comma: "Concentration up to 1 minute". */
export function splitConcentrationDuration(text: string): { concentration: boolean; duration: string } {
  const lead = CONCENTRATION_LEAD.exec(text)
  return lead
    ? { concentration: true, duration: text.slice(lead[0].length).trim() }
    : { concentration: false, duration: text.trim() }
}

const bareDuration = (duration: string | undefined) => splitConcentrationDuration(duration ?? "").duration

/**
 * The text as stored, even a "Concentration" lead-in that disagrees with the concentration setting, so that
 * nothing in it is hidden.
 */
export function lastingDurationLabel(duration: string | undefined): string | null {
  const d = (duration ?? "").trim()
  return !d || bareDuration(d).toLowerCase() === "instantaneous" ? null : d
}

export function isSustained(entry: { concentration?: boolean; duration?: string }): boolean {
  return !!entry.concentration || lastingDurationLabel(entry.duration) != null
}

export const isReactionSpell = (spell: Pick<Spell, "castingTime">): boolean => spell.castingTime.toLowerCase().includes("reaction")

const concentrationFirst = <T extends { concentration?: boolean }>(entries: T[]): T[] =>
  [...entries.filter((entry) => entry.concentration), ...entries.filter((entry) => !entry.concentration)]

export function activeSpells(character: Partial<Pick<Character, "activeSpellIds" | "spells">>): Spell[] {
  const byId = new Map((character.spells ?? []).map((spell) => [spell.id, spell]))
  const active = (character.activeSpellIds ?? [])
    .map((id) => byId.get(id))
    .filter((spell): spell is Spell => !!spell && isSustained(spell))
  return concentrationFirst(active)
}

type ActiveEffectCharacter = FeatureEffectCharacter & Partial<Pick<Character, "spells" | "activeSpellIds" | "activeFeatureIds">>

export function activeFeatures(character: FeatureEffectCharacter & Pick<Character, "activeFeatureIds">): Feature[] {
  const ids = character.activeFeatureIds ?? []
  if (ids.length === 0) return []
  const level = character.level ?? 1
  const byId = new Map(allFeatures(character).map((feature) => [feature.id, feature]))
  return concentrationFirst(ids
    .map((id) => byId.get(id))
    .filter((feature): feature is Feature => !!feature && !!feature.actionKind && (feature.level ?? 1) <= level && isSustained(feature)))
}

export function activeEffects(character: ActiveEffectCharacter): (Spell | Feature)[] {
  return concentrationFirst<Spell | Feature>([...activeSpells(character), ...activeFeatures(character)])
}

function activeAdvantageSources(character: ActiveEffectCharacter): { label: string; grants: AdvantageGrants }[] {
  return [
    ...activeSpells(character).map((spell) => ({ label: spellSourceLabel(spell), grants: spell })),
    ...activeFeatures(character).map((feature) => ({ label: featureSourceLabel(feature), grants: feature })),
  ]
}

const concentratedOn = (character: ActiveEffectCharacter): (Spell | Feature)[] =>
  activeEffects(character).filter((effect) => effect.concentration)

/** Only one can be held at a time, spell or feature. */
function withConcentrationEnded<T extends ActiveEffectCharacter>(character: T, kept?: Spell | Feature): T {
  const ended = (effect: Spell | Feature) => !!effect.concentration && effect !== kept
  const spellIds = new Set(activeSpells(character).filter(ended).map((spell) => spell.id))
  const featureIds = new Set(activeFeatures(character).filter(ended).map((feature) => feature.id))
  return {
    ...character,
    ...(spellIds.size > 0 ? { activeSpellIds: (character.activeSpellIds ?? []).filter((id) => !spellIds.has(id)) } : {}),
    ...(featureIds.size > 0 ? { activeFeatureIds: (character.activeFeatureIds ?? []).filter((id) => !featureIds.has(id)) } : {}),
  }
}

export function withSpellActivated<T extends ActiveEffectCharacter>(character: T, spell: Spell): T {
  if (!isSustained(spell)) return character
  const next = spell.concentration ? withConcentrationEnded(character) : character
  return { ...next, activeSpellIds: [...(next.activeSpellIds ?? []).filter((id) => id !== spell.id), spell.id] }
}

export function withSpellEnded<T extends Pick<Character, "activeSpellIds">>(character: T, spellId: string): T {
  return { ...character, activeSpellIds: (character.activeSpellIds ?? []).filter((id) => id !== spellId) }
}

type FeatureUsesCharacter = ProficiencyBonusCharacter & Pick<Character, FeatureListField>

export function featuresWithLimitedUses(character: FeatureUsesCharacter): Feature[] {
  return allFeatures(character).filter((feature) => effectiveMaxUses(feature, character) > 0)
}

/** The other feature whose uses this one spends, if any (see Feature.usesFromFeatureId). */
export function featureUsesSource(feature: Feature, character: FeatureUsesCharacter): Feature | undefined {
  if (!feature.usesFromFeatureId || effectiveMaxUses(feature, character) > 0) return undefined
  return featuresWithLimitedUses(character).find((other) => other.id === feature.usesFromFeatureId)
}

export function hasUseLeft(feature: Feature, character: FeatureUsesCharacter): boolean {
  const counted = featureUsesSource(feature, character) ?? feature
  const max = effectiveMaxUses(counted, character)
  return max <= 0 || remainingUses(counted.spentUses, max) > 0
}

/** A feature that doesn't last is used here only to spend another's uses: its own are spent on its tracker. */
export function withFeatureUsed(character: Character, feature: Feature): Character {
  const source = featureUsesSource(feature, character)
  if ((!source && !isSustained(feature)) || !hasUseLeft(feature, character)) return character
  const counted = source ?? feature
  const spent = effectiveMaxUses(counted, character) > 0
    ? withFeatureSaved(character, { ...counted, spentUses: (counted.spentUses ?? 0) + 1 })
    : character
  if (!isSustained(feature)) return spent
  const next = feature.concentration ? withConcentrationEnded(spent) : spent
  return { ...next, activeFeatureIds: [...(next.activeFeatureIds ?? []).filter((id) => id !== feature.id), feature.id] }
}

export function withFeatureEnded<T extends Pick<Character, "activeFeatureIds">>(character: T, featureId: string): T {
  return { ...character, activeFeatureIds: (character.activeFeatureIds ?? []).filter((id) => id !== featureId) }
}

export interface FeatureSpellGrant {
  spellId: string
  /** That of the last tier reached that gives the spell, or of the first one not yet reached. */
  level: number
  active: boolean
  castableWithSlots: boolean
  freeCasts: number
}

/**
 * A spell named again in a later tier takes that tier's settings, so a feature can give more free casts at a
 * higher level.
 */
export function getFeatureSpellGrants(feature: Feature, characterLevel: number): FeatureSpellGrant[] {
  const grants = new Map<string, FeatureSpellGrant>()
  const tiers = [...(feature.levelEffects ?? [])].sort((a, b) => a.level - b.level)
  for (const tier of tiers) {
    const active = tier.level <= characterLevel
    for (const spellId of tier.effects.grantedSpellIds ?? []) {
      // Tiers are in level order, so one not reached only lists a spell that no earlier tier gives
      if (!active && grants.has(spellId)) continue
      grants.set(spellId, {
        spellId,
        level: tier.level,
        active,
        castableWithSlots: !!tier.effects.grantedSpellsUseSlots,
        freeCasts: Math.max(0, Math.floor(Number(tier.effects.grantedSpellsFreeCasts ?? 0))),
      })
    }
  }
  return [...grants.values()]
}

export function featureSpellCastsSpent(feature: Pick<Feature, "spentFreeCastsBySpellId">, spellId: string): number {
  return Math.max(0, Number(feature.spentFreeCastsBySpellId?.[spellId] ?? 0))
}

/** `remaining` and `total` are absent for an item that spends no charges, whose casts aren't counted. */
export interface FreeCast {
  /** 1 for a feature, the charges per cast for an item. */
  cost: number
  remaining?: number
  total?: number
}

export interface SpellGrantSource {
  /** `feature:<id>` or `item:<id>`. */
  key: string
  kind: "feature" | "item"
  sourceId: string
  name: string
  /** Without the feature's kind, for where the card already says where the spell comes from. */
  shortName: string
  active: boolean
  /** Only for a feature tier not reached yet. */
  fromLevel?: number
  alwaysPrepared: boolean
  free?: FreeCast
}

type SpellGrantCharacter = FeatureEffectCharacter & Partial<Pick<Character, "equipment">>

/** Includes inactive sources, so that a spell can show where it will come from. */
export function getSpellGrantSources(character: SpellGrantCharacter): Map<string, SpellGrantSource[]> {
  const sources = new Map<string, SpellGrantSource[]>()
  const add = (spellId: string, source: SpellGrantSource) => {
    const list = sources.get(spellId)
    if (list) list.push(source)
    else sources.set(spellId, [source])
  }
  const level = character.level ?? 1

  for (const field of FEATURE_LIST_FIELDS) {
    for (const feature of safeFeatures(character[field])) {
      for (const grant of getFeatureSpellGrants(feature, level)) {
        add(grant.spellId, {
          key: `feature:${feature.id}`,
          kind: "feature",
          sourceId: feature.id,
          name: featureSourceLabel(feature),
          shortName: feature.name,
          active: grant.active,
          ...(grant.active ? {} : { fromLevel: grant.level }),
          alwaysPrepared: grant.castableWithSlots,
          ...(grant.freeCasts > 0
            ? { free: { cost: 1, total: grant.freeCasts, remaining: Math.max(0, grant.freeCasts - featureSpellCastsSpent(feature, grant.spellId)) } }
            : {}),
        })
      }
    }
  }

  for (const item of character.equipment ?? []) {
    if (!item.magic) continue
    for (const grant of item.modifiers?.grantedSpells ?? []) {
      const cost = Math.max(0, Math.floor(Number(grant.chargesPerCast)))
      const free: FreeCast = hasChargesTracking(item) && cost > 0
        ? { cost, total: item.maxUses ?? 0, remaining: Math.max(0, (item.maxUses ?? 0) - (item.spentCharges ?? 0)) }
        : { cost: 0 }
      add(grant.spellId, {
        key: `item:${item.id}`,
        kind: "item",
        sourceId: item.id,
        name: item.name,
        shortName: item.name,
        active: isItemModifierActive(item),
        alwaysPrepared: false,
        free,
      })
    }
  }
  return sources
}

export function isAlwaysPrepared(sources: readonly SpellGrantSource[] | undefined): boolean {
  return (sources ?? []).some((source) => source.active && source.alwaysPrepared)
}

export function freeCastSources(sources: readonly SpellGrantSource[] | undefined): (SpellGrantSource & { free: FreeCast })[] {
  return (sources ?? []).filter((source): source is SpellGrantSource & { free: FreeCast } => source.active && !!source.free)
}

export function canAffordFreeCast(free: FreeCast): boolean {
  return free.remaining == null || free.remaining >= free.cost
}

export function inactiveGrantReason(source: SpellGrantSource): string {
  return source.kind === "item" ? "Item not currently equipped/attuned" : `From level ${source.fromLevel}`
}

export function isSpellReady(spell: Pick<Spell, "level" | "known" | "prepared">, sources?: readonly SpellGrantSource[]): boolean {
  if (spell.level === 0 ? (spell.known ?? true) : !!spell.prepared) return true
  return isAlwaysPrepared(sources) || freeCastSources(sources).length > 0
}

export function canCastWithSlots(spell: Pick<Spell, "level" | "prepared">, sources?: readonly SpellGrantSource[]): boolean {
  return spell.level > 0 && (!!spell.prepared || isAlwaysPrepared(sources))
}

export function withFreeCastSpent(character: Character, source: Pick<SpellGrantSource, "kind" | "sourceId" | "free">, spellId: string): Character {
  if (source.kind === "feature") {
    for (const field of FEATURE_LIST_FIELDS) {
      const features = safeFeatures(character[field])
      if (!features.some((feature) => feature.id === source.sourceId)) continue
      return {
        ...character,
        [field]: features.map((feature) => feature.id === source.sourceId
          ? { ...feature, spentFreeCastsBySpellId: { ...feature.spentFreeCastsBySpellId, [spellId]: featureSpellCastsSpent(feature, spellId) + 1 } }
          : feature),
      }
    }
    return character
  }
  const cost = source.free?.cost ?? 0
  if (cost <= 0) return character
  return {
    ...character,
    equipment: (character.equipment ?? []).map((item) => item.id === source.sourceId && hasChargesTracking(item)
      ? { ...item, spentCharges: Math.min(item.maxUses ?? 0, (item.spentCharges ?? 0) + cost) }
      : item),
  }
}

export function withSpellCastsRecharged<T extends Pick<Feature, "spentFreeCastsBySpellId">>(feature: T): T {
  if (!feature.spentFreeCastsBySpellId) return feature
  const rest = { ...feature }
  delete rest.spentFreeCastsBySpellId
  return rest
}

/** Ends a spell that was deleted or is no longer ready, which would otherwise have no card to end it from. */
export function withSpells(character: Character, spells: Spell[]): Character {
  return withActiveEffectsReconciled({ ...character, spells }, character)
}

/**
 * Ends whatever no longer has an action card to end it from, then all but one of any that need
 * concentration. `before` is the character before the change. Returns the same object when nothing ends.
 */
export function withActiveEffectsReconciled(character: Character, before: Character = character): Character {
  return withOneConcentration(withActiveFeaturesReconciled(withActiveSpellsReconciled(character)), before)
}

/** Keeps what wasn't concentrated on before, as casting or using it would. */
function withOneConcentration(character: Character, before: Character): Character {
  const held = concentratedOn(character)
  if (held.length <= 1) return character
  const heldBefore = new Set(concentratedOn(before).map((effect) => effect.id))
  const started = held.filter((effect) => !heldBefore.has(effect.id))
  return withConcentrationEnded(character, (started.length > 0 ? started : held).at(-1))
}

function withActiveFeaturesReconciled(character: Character): Character {
  const ids = character.activeFeatureIds ?? []
  const usable = new Set(activeFeatures(character).map((feature) => feature.id))
  const kept = ids.filter((id) => usable.has(id))
  return kept.length === ids.length ? character : { ...character, activeFeatureIds: kept }
}

function withActiveSpellsReconciled(character: Character): Character {
  const ids = character.activeSpellIds
  if (!ids || ids.length === 0) return character
  const sources = getSpellGrantSources(character)
  const spellsById = new Map((character.spells ?? []).map((spell) => [spell.id, spell]))
  const kept = ids.filter((id) => {
    const spell = spellsById.get(id)
    return !!spell && isSpellReady(spell, sources.get(id))
  })
  return kept.length === ids.length ? character : { ...character, activeSpellIds: kept }
}

export function withSpellDeleted(character: Character, spellId: string): Character {
  const next: Character = { ...character }
  for (const field of FEATURE_LIST_FIELDS) {
    const features = safeFeatures(character[field])
    if (!features.some((feature) => namesSpell(feature, spellId))) continue
    next[field] = features.map((feature) => {
      if (!namesSpell(feature, spellId)) return feature
      const levelEffects = feature.levelEffects?.map((tier) => tier.effects.grantedSpellIds?.includes(spellId)
        ? { ...tier, effects: { ...tier.effects, grantedSpellIds: tier.effects.grantedSpellIds.filter((id) => id !== spellId) } }
        : tier)
      const spentFreeCasts = { ...feature.spentFreeCastsBySpellId }
      delete spentFreeCasts[spellId]
      const rest: Feature = { ...feature, levelEffects }
      if (Object.keys(spentFreeCasts).length > 0) rest.spentFreeCastsBySpellId = spentFreeCasts
      else delete rest.spentFreeCastsBySpellId
      return rest
    })
  }
  if ((character.equipment ?? []).some((item) => item.modifiers?.grantedSpells?.some((grant) => grant.spellId === spellId))) {
    next.equipment = character.equipment.map((item) => {
      const grants = item.modifiers?.grantedSpells
      if (!grants?.some((grant) => grant.spellId === spellId)) return item
      const remaining = grants.filter((grant) => grant.spellId !== spellId)
      const modifiers: ItemModifiers = { ...item.modifiers, grantedSpells: remaining }
      if (remaining.length === 0) delete modifiers.grantedSpells
      return { ...item, modifiers }
    })
  }
  return withSpells(next, (character.spells ?? []).filter((spell) => spell.id !== spellId))
}

function namesSpell(feature: Feature, spellId: string): boolean {
  return (feature.levelEffects ?? []).some((tier) => tier.effects.grantedSpellIds?.includes(spellId)) ||
    feature.spentFreeCastsBySpellId?.[spellId] != null
}

const PARSED_DURATION = /^(?:up to\s+)?(\d+)\s+(round|minute|hour)s?$/i

/**
 * Only "N rounds/minutes/hours" and "up to N ..." are read. Anything longer or written another way ("Until
 * dispelled") ends only when the user ends it.
 */
export function durationEndsOnRest(duration: string | undefined): "any-rest" | "long-rest" | null {
  const match = PARSED_DURATION.exec(bareDuration(duration))
  if (!match) return null
  const amount = Number(match[1])
  const unit = match[2].toLowerCase()
  if (unit !== "hour" || amount < 2) return "any-rest"
  return amount <= 8 ? "long-rest" : null
}

function restOutlasts(duration: string | undefined, rest: "short" | "long"): boolean {
  const endsOn = durationEndsOnRest(duration)
  return endsOn === "any-rest" || (endsOn === "long-rest" && rest === "long")
}

export function spellsEndedByRest(character: Pick<Character, "activeSpellIds" | "spells">, rest: "short" | "long"): Spell[] {
  return activeSpells(character).filter((spell) => restOutlasts(spell.duration, rest))
}

export function featuresEndedByRest(character: Parameters<typeof activeFeatures>[0], rest: "short" | "long"): Feature[] {
  return activeFeatures(character).filter((feature) => restOutlasts(feature.duration, rest))
}

export function withEffectsEndedByRest(character: Character, rest: "short" | "long"): Character {
  const afterSpells = spellsEndedByRest(character, rest).reduce((next, spell) => withSpellEnded(next, spell.id), character)
  return featuresEndedByRest(character, rest).reduce((next, feature) => withFeatureEnded(next, feature.id), afterSpells)
}

export const SENSE_TYPES: SenseType[] = ["darkvision", "blindsight", "tremorsense", "truesight"]
export const SENSE_LABELS: Record<SenseType, string> = {
  darkvision: "Darkvision",
  blindsight: "Blindsight",
  tremorsense: "Tremorsense",
  truesight: "Truesight",
}

export const SIZES = ["Tiny", "Small", "Medium", "Large", "Huge", "Gargantuan"]

export const CREATURE_TYPES = [
  "Aberration", "Beast", "Celestial", "Construct", "Dragon", "Elemental", "Fey",
  "Fiend", "Giant", "Humanoid", "Monstrosity", "Ooze", "Plant", "Undead",
]

export const BASE_ATTUNEMENT_LIMIT = 3

export interface DerivedWeaponAttack {
  id: string
  itemId: string
  name: string
  type: "attack"
  attackBonus: number
  attackBonusTooltip: string
  damage: string
  damageTooltip: string
  damageType: string
  damageRecurring?: boolean
  range: string
  highlights?: string
  description: string
  isDerived: true
}

export function getEquippedWeaponAttacks(
  character: Pick<Character, "equipment" | "abilityScores" | "abilityScoreOverrides" | "useCalculatedAbilityScores">
    & ProficiencyBonusCharacter & FeatureEffectCharacter
): DerivedWeaponAttack[] {
  const equipment = character.equipment ?? []
  const profBonus = getEffectiveProficiencyBonus(character)
  const itemTotals = getEquipmentModifierTotals(equipment)
  const featureTotals = getActiveFeatureEffects(character)
  const strMod = getAbilityModifier(getEffectiveAbilityScoreFromTotals(character, "strength", itemTotals, featureTotals))
  const dexMod = getAbilityModifier(getEffectiveAbilityScoreFromTotals(character, "dexterity", itemTotals, featureTotals))

  return equipment
    .filter((item): item is Equipment & { weaponStats: NonNullable<Equipment["weaponStats"]> } =>
      item.equipped && item.type === "weapon" && item.weaponStats != null
    )
    .map((item) => {
      const { damage, damageType, damageRecurring, weaponRange, attackAbility, proficient } = item.weaponStats
      const bonus = isItemModifierActive(item) ? (item.modifiers?.weaponBonus ?? 0) : 0
      const usesDex = attackAbility === "dex" || (attackAbility === "finesse" && dexMod > strMod)
      const abilityMod = usesDex ? dexMod : strMod
      const abilityLabel = usesDex ? ABILITY_TITLE_CASE.dexterity : ABILITY_TITLE_CASE.strength
      const attackBonus = abilityMod + bonus + (proficient ? profBonus : 0)
      const damageMod = abilityMod + bonus
      const damageStr = `${damage}${formatModifier(damageMod)}`
      const bonusTerm = formatBonusTerm(bonus, "Weapon Bonus")
      const abilityTerm = formatLeadingTerm(abilityMod, abilityLabel)
      const attackBonusTooltip = `${abilityTerm}${bonusTerm}${proficient ? formatTerm(profBonus, "Prof") : ""}`
      // With no dice entered, the ability modifier leads, so it carries its own sign
      const damageTooltip = `${damage ? `${damage}${formatTerm(abilityMod, abilityLabel)}` : abilityTerm}${bonusTerm}`
      return {
        id: `weapon-${item.id}`,
        itemId: item.id,
        name: item.name,
        type: "attack" as const,
        attackBonus,
        attackBonusTooltip,
        damage: damageStr,
        damageTooltip,
        damageType,
        damageRecurring,
        range: weaponRange,
        highlights: item.highlights,
        description: item.description,
        isDerived: true as const,
      }
    })
}

export function formatBonusTerm(bonus: number, label: string): string {
  if (bonus === 0) return ""
  return bonus > 0 ? ` + ${bonus} (${label})` : ` - ${Math.abs(bonus)} (${label})`
}

/** Shown even at zero, for a term that is always part of the formula */
export function formatTerm(amount: number, label: string): string {
  return amount >= 0 ? ` + ${amount} (${label})` : ` - ${Math.abs(amount)} (${label})`
}

export function formatLeadingTerm(amount: number, label: string): string {
  return `${formatModifier(amount)} (${label})`
}

export function calculateEquippedAC(
  character: AbilityScoreCharacter
): { ac: number; breakdown: string; isEquippedArmor: boolean } {
  const equipment = character.equipment ?? []
  const itemTotals = getEquipmentModifierTotals(equipment)
  const featureTotals = getActiveFeatureEffects(character)
  const dexMod = getAbilityModifier(getEffectiveAbilityScoreFromTotals(character, "dexterity", itemTotals, featureTotals))
  const itemBonus = itemTotals.armorClass

  const equippedArmor = equipment.filter(
    (item): item is Equipment & { armorStats: NonNullable<Equipment["armorStats"]> } =>
      item.equipped && item.type === "armor" && item.armorStats != null
  )

  const bodyArmor = equippedArmor.find((item) => item.armorStats.armorType !== "shield")
  const shieldActive = equippedArmor.some((item) => item.armorStats.armorType === "shield")

  const dexLabel = ABILITY_TITLE_CASE.dexterity

  if (!bodyArmor) {
    const base = 10 + dexMod
    const ac = (shieldActive ? base + 2 : base) + itemBonus
    let breakdown = `10${formatTerm(dexMod, dexLabel)}`
    if (shieldActive) breakdown += " + 2 (shield)"
    breakdown += formatBonusTerm(itemBonus, "item bonus")
    return { ac, breakdown, isEquippedArmor: false }
  }

  const { baseAC, armorType } = bodyArmor.armorStats
  let ac: number
  let breakdown: string

  if (armorType === "light") {
    ac = baseAC + dexMod
    breakdown = `${baseAC} (${bodyArmor.name})${formatTerm(dexMod, dexLabel)}`
  } else if (armorType === "medium") {
    const dexBonus = Math.min(dexMod, 2)
    ac = baseAC + dexBonus
    breakdown = `${baseAC} (${bodyArmor.name})${formatTerm(dexBonus, `${dexLabel}, max +2`)}`
  } else {
    ac = baseAC
    breakdown = `${baseAC} (${bodyArmor.name})`
  }

  if (shieldActive) {
    ac += 2
    breakdown += " + 2 (shield)"
  }

  ac += itemBonus
  breakdown += formatBonusTerm(itemBonus, "item bonus")

  return { ac, breakdown, isEquippedArmor: true }
}

export function calculateInitiative(
  character: Pick<Character, "abilityScores" | "equipment" | "abilityScoreOverrides" | "useCalculatedAbilityScores">
    & FeatureEffectCharacter
): { initiative: number; breakdown: string } {
  const itemTotals = getEquipmentModifierTotals(character.equipment)
  const featureTotals = getActiveFeatureEffects(character)
  const dexMod = getAbilityModifier(getEffectiveAbilityScoreFromTotals(character, "dexterity", itemTotals, featureTotals))
  const itemBonus = itemTotals.initiative
  return {
    initiative: dexMod + itemBonus,
    breakdown: `${formatLeadingTerm(dexMod, ABILITY_TITLE_CASE.dexterity)}${formatBonusTerm(itemBonus, "item bonus")}`,
  }
}

export function remainingUses(used: number | undefined, max: number | undefined): number {
  return (max ?? 0) - (used ?? 0)
}

export function spentFromRemaining(remaining: number, max: number | undefined): number {
  return (max ?? 0) - remaining
}

export function effectiveMaxUses(feature: Feature, character: ProficiencyBonusCharacter): number {
  switch (feature.maxUsesMode) {
    case 'per-level': return (feature.maxUsesPerLevel ?? 0) * (character.level ?? 1)
    case 'proficiency-bonus': return getEffectiveProficiencyBonus(character)
    default: return feature.maxUses ?? 0
  }
}

export function hasChargesTracking(item: Pick<Equipment, "magic" | "maxUses">): boolean {
  return !!item.magic && (item.maxUses ?? 0) > 0
}

export function effectiveEquipmentMaxUses(item: Pick<Equipment, "type" | "quantity" | "magic" | "maxUses">): number {
  if (hasChargesTracking(item)) return item.maxUses ?? 0
  if (item.type === "consumable") return item.quantity
  return item.maxUses ?? 0
}

export function effectiveEquipmentUses(item: Pick<Equipment, "spentCharges" | "consumedUses" | "magic" | "maxUses">): number {
  return hasChargesTracking(item) ? (item.spentCharges ?? 0) : (item.consumedUses ?? 0)
}

export function reconcileEquipmentRest(item: Equipment, restTypes: Array<"short-rest" | "long-rest">): Equipment {
  let next = item
  const consumed = item.consumedUses ?? 0
  if (item.type === "consumable" && consumed > 0) {
    next = { ...next, quantity: Math.max(0, next.quantity - consumed), consumedUses: 0 }
  }
  if (hasChargesTracking(item) && item.rechargeOn && restTypes.includes(item.rechargeOn)) {
    next = { ...next, spentCharges: 0 }
  }
  return next
}
