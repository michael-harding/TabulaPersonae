import type { AbilityScores, AttackSaveFields, Character, Feature, FeatureEffects, HitPointsMode, SenseType, Skills } from "./character-types"
import {
  ABILITY_DISPLAY_NAMES,
  ABILITY_KEYS,
  CUSTOMIZABLE_VALUES,
  FEATURE_KIND_LABELS,
  SENSE_LABELS,
  SENSE_TYPES,
  SKILL_ABILITY_MAP,
  SKILL_DISPLAY_NAMES,
  SKILL_KEYS,
  SPELL_SLOT_LEVELS,
  applyLevelChange,
  clampCharacterLevel,
  effectiveMaxUses,
  formatModifier,
  getActiveFeatureEffects,
  getCalculatedAbilityScore,
  getCustomSense,
  getEffectiveAbilityScores,
  getEffectiveHitDiceSize,
  getEffectiveMaxHp,
  getEffectiveProficiencyBonus,
  getEffectiveSavingThrowProficiency,
  getEffectiveSenses,
  getEffectiveSkillProficiency,
  getEffectiveSpellcastingAbility,
  getEffectiveValue,
  getEntryAttack,
  getEntrySave,
  getEquipmentModifierTotals,
  getEquippedWeaponAttacks,
  getPreparedSpellsLimit,
  getSavingThrowModifier,
  getSkillModifier,
  getSpellSlots,
  isAbilityScoreCalculated,
  isCalculated,
  isSenseCalculated,
  ordinal,
  safeFeatures,
  setsMaxHitPoints,
  withFeatureSaved,
  type CustomizableValueKey,
} from "./character-utils"
import { formatFeatureEffectsLine, spellNameResolver } from "./feature-effect-lines"
import { effectFeatureType, FEATURE_LIST_FIELDS } from "./required-features"

export function levelsGained(from: number, to: number): number[] {
  const levels: number[] = []
  for (let level = from + 1; level <= to; level++) levels.push(level)
  return levels
}

export interface HitPointsSource {
  feature: Feature
  tierIndex: number
  effects: FeatureEffects
  mode: HitPointsMode
}

/**
 * Must find the tier calculateMaxHitPoints uses: the last qualifying one that sets them, in the order
 * getActiveFeatureEffects folds the features. Null when none does, and Max HP comes from the hit die alone.
 */
export function findHitPointsSource(character: Character): HitPointsSource | null {
  const level = character.level ?? 1
  let source: HitPointsSource | null = null
  for (const field of FEATURE_LIST_FIELDS) {
    for (const feature of safeFeatures(character[field])) {
      const tiers = (feature.levelEffects ?? [])
        .map((tier, tierIndex) => ({ tier, tierIndex }))
        .filter(({ tier }) => tier.level <= level && setsMaxHitPoints(tier.effects))
        // Stable, so tiers of the same level keep their order, as in getActiveFeatureEffects
        .sort((a, b) => a.tier.level - b.tier.level)
      const last = tiers[tiers.length - 1]
      if (last) {
        source = { feature, tierIndex: last.tierIndex, effects: last.tier.effects, mode: last.tier.effects.hitPointsMode ?? "per-level" }
      }
    }
  }
  return source
}

export interface LevelUpInput {
  level: number
  /** Only for a Hit Points feature with a single value. */
  flatHitPoints: number
  /** Only for a Hit Points feature with rolled values. */
  rolledHitPointsByLevel: Record<number, number>
}

function withTierEffects(feature: Feature, tierIndex: number, effects: FeatureEffects): Feature {
  return {
    ...feature,
    levelEffects: (feature.levelEffects ?? []).map((tier, index) => (index === tierIndex ? { ...tier, effects } : tier)),
  }
}

/** Everything else that depends on level is calculated from it, so nothing else is written. */
export function applyLevelUp(character: Character, input: LevelUpInput): Character {
  const fromLevel = character.level ?? 1
  const level = clampCharacterLevel(input.level)
  let next: Character = { ...character, level }

  const source = findHitPointsSource(next)
  if (source?.mode === "flat") {
    next = withFeatureSaved(next, withTierEffects(source.feature, source.tierIndex, {
      ...source.effects,
      hitPointsFlatValue: Math.max(1, input.flatHitPoints),
    }))
  } else if (source?.mode === "rolled") {
    const rolls = [...(source.effects.hitPointsRolledLevels ?? [])]
    while (rolls.length < level) rolls.push(0)
    for (const gained of levelsGained(fromLevel, level)) {
      const roll = input.rolledHitPointsByLevel[gained]
      if (roll != null) rolls[gained - 1] = Math.max(0, roll)
    }
    next = withFeatureSaved(next, withTierEffects(source.feature, source.tierIndex, { ...source.effects, hitPointsRolledLevels: rolls }))
  }

  return applyLevelChange(character, next)
}

export type LevelUpChangeGroup =
  | "Hit Points" | "Combat" | "Ability Scores" | "Saving Throws" | "Skills" | "Senses" | "Spellcasting" | "Feature Uses" | "Attacks" | "Inventory"

export const LEVEL_UP_CHANGE_GROUPS: readonly LevelUpChangeGroup[] = [
  "Hit Points", "Combat", "Ability Scores", "Saving Throws", "Skills", "Senses", "Spellcasting", "Feature Uses", "Attacks", "Inventory",
]

export interface LevelUpChange {
  id: string
  group: LevelUpChangeGroup
  label: string
  before: string
  after: string
}

export interface LevelUpManualValue {
  id: string
  label: string
  value: string
  reason: string
}

export interface LevelUpGainedFeature {
  id: string
  name: string
  kind: string
  gains: { level: number; text: string }[]
}

export interface LevelUpSummary {
  changes: LevelUpChange[]
  manualValues: LevelUpManualValue[]
  gainedFeatures: LevelUpGainedFeature[]
  abilityScoreImprovementLevels: number[]
  spellcasting: boolean
}

/**
 * While `custom`, a level up leaves the value alone, so a change to the calculated one becomes a reminder to
 * update it by hand.
 */
interface TrackedValue {
  id: string
  group: LevelUpChangeGroup
  label: string
  value: (character: Character) => string
  custom?: (character: Character) => boolean
  customValue?: (character: Character) => string
}

const feet = (distance: number) => `${distance} ft`

function customizable(
  key: CustomizableValueKey,
  id: string,
  group: LevelUpChangeGroup,
  label: string,
  format: (value: number) => string = String,
): TrackedValue {
  return {
    id, group, label,
    value: (c) => format(CUSTOMIZABLE_VALUES[key].calculated(c)),
    custom: (c) => !isCalculated(c, key),
    customValue: (c) => format(getEffectiveValue(c, key)),
  }
}

const MOVEMENT_VALUES = [
  { key: "speed", id: "walk", label: "Speed" },
  { key: "flySpeed", id: "fly", label: "Fly Speed" },
  { key: "swimSpeed", id: "swim", label: "Swim Speed" },
  { key: "climbSpeed", id: "climb", label: "Climb Speed" },
  { key: "burrowSpeed", id: "burrow", label: "Burrow Speed" },
] as const satisfies { key: CustomizableValueKey; id: string; label: string }[]

const PASSIVE_VALUES = [
  { key: "passivePerception", skill: "perception" },
  { key: "passiveInsight", skill: "insight" },
  { key: "passiveInvestigation", skill: "investigation" },
] as const satisfies { key: CustomizableValueKey; skill: keyof Skills }[]

function savingThrow(character: Character, ability: keyof AbilityScores): number {
  return getSavingThrowModifier(
    getEffectiveAbilityScores(character)[ability],
    getEffectiveProficiencyBonus(character),
    getEffectiveSavingThrowProficiency(character, ability).proficient,
    getEquipmentModifierTotals(character.equipment).savingThrows[ability],
  )
}

function skillModifier(character: Character, skill: keyof Skills): number {
  const proficiency = getEffectiveSkillProficiency(character, skill)
  return getSkillModifier(
    getEffectiveAbilityScores(character)[SKILL_ABILITY_MAP[skill]],
    getEffectiveProficiencyBonus(character),
    proficiency.proficient,
    proficiency.expertise,
  )
}

// Uses the same getters and defaults as the module that shows each value, so that the summary says what the
// sheet will show
function trackedValues(before: Character, after: Character): TrackedValue[] {
  const values: TrackedValue[] = [
    {
      id: "max-hp", group: "Hit Points", label: "Max HP",
      value: (c) => String(getEffectiveMaxHp({ ...c, useCalculatedMaximumHp: true })),
      custom: (c) => !isCalculated(c, "maximumHp"),
      customValue: (c) => String(getEffectiveMaxHp(c)),
    },
    { id: "current-hp", group: "Hit Points", label: "Current HP", value: (c) => String(c.hitPoints?.current ?? 0) },
    {
      id: "hit-dice", group: "Hit Points", label: "Hit Dice",
      value: (c) => {
        const die = getEffectiveHitDiceSize(c)
        return die == null ? "None" : `${c.level ?? 1}d${die}`
      },
    },
    customizable("proficiencyBonus", "proficiency-bonus", "Combat", "Proficiency Bonus", formatModifier),
    customizable("armorClass", "armor-class", "Combat", "Armor Class"),
    customizable("initiative", "initiative", "Combat", "Initiative", formatModifier),
    ...MOVEMENT_VALUES.map((field) => customizable(field.key, `movement-${field.id}`, "Combat", field.label, feet)),
    ...ABILITY_KEYS.map((ability): TrackedValue => ({
      id: `ability-${ability}`, group: "Ability Scores", label: ABILITY_DISPLAY_NAMES[ability],
      value: (c) => String(getCalculatedAbilityScore(c, ability)),
      custom: (c) => !isAbilityScoreCalculated(c, ability),
      customValue: (c) => String(getEffectiveAbilityScores(c)[ability]),
    })),
    ...ABILITY_KEYS.map((ability): TrackedValue => ({
      id: `save-${ability}`, group: "Saving Throws", label: ABILITY_DISPLAY_NAMES[ability],
      value: (c) => formatModifier(savingThrow(c, ability)),
    })),
    ...SKILL_KEYS.map((skill): TrackedValue => ({
      id: `skill-${skill}`, group: "Skills", label: SKILL_DISPLAY_NAMES[skill],
      value: (c) => formatModifier(skillModifier(c, skill)),
    })),
    ...PASSIVE_VALUES.map((field) => customizable(field.key, `passive-${field.skill}`, "Skills", `Passive ${SKILL_DISPLAY_NAMES[field.skill]}`)),
    ...SENSE_TYPES.map((sense: SenseType): TrackedValue => ({
      id: `sense-${sense}`, group: "Senses", label: SENSE_LABELS[sense],
      value: (c) => feet(getEffectiveSenses(c)[sense]),
      custom: (c) => !isSenseCalculated(c, sense),
      customValue: (c) => feet(getCustomSense(c, sense)),
    })),
    {
      id: "spellcasting-ability", group: "Spellcasting", label: "Spellcasting Ability",
      value: (c) => {
        const ability = getEffectiveSpellcastingAbility(c)
        return ability ? ABILITY_DISPLAY_NAMES[ability] : "None"
      },
    },
    customizable("spellSaveDC", "spell-save-dc", "Spellcasting", "Spell Save DC"),
    customizable("spellAttackBonus", "spell-attack-bonus", "Spellcasting", "Spell Attack Bonus", formatModifier),
    ...SPELL_SLOT_LEVELS.map((slotLevel): TrackedValue => ({
      id: `spell-slots-${slotLevel}`, group: "Spellcasting", label: `${ordinal(slotLevel)} Level Spell Slots`,
      value: (c) => String(getSpellSlots(c)[slotLevel].total),
    })),
    { id: "prepared-spells", group: "Spellcasting", label: "Prepared Spells", value: (c) => String(getPreparedSpellsLimit(c)?.total ?? 0) },
    customizable("carryingCapacity", "carrying-capacity", "Inventory", "Carrying Capacity", (lb) => `${lb} lb`),
  ]

  for (const field of FEATURE_LIST_FIELDS) {
    for (const feature of safeFeatures(before[field])) {
      if ((feature.maxUsesMode ?? "flat") === "flat") continue
      values.push({
        id: `feature-uses-${feature.id}`, group: "Feature Uses", label: feature.name,
        value: (c) => String(effectiveMaxUses(safeFeatures(c[field]).find((f) => f.id === feature.id) ?? feature, c)),
      })
    }
  }

  const weaponIds = new Set([...getEquippedWeaponAttacks(before), ...getEquippedWeaponAttacks(after)].map((attack) => attack.id))
  for (const id of weaponIds) {
    const attackOf = (c: Character) => getEquippedWeaponAttacks(c).find((attack) => attack.id === id)
    const name = (attackOf(after) ?? attackOf(before))?.name ?? ""
    values.push(
      { id: `${id}-attack`, group: "Attacks", label: `${name} Attack Bonus`, value: (c) => formatModifier(attackOf(c)?.attackBonus ?? 0) },
      { id: `${id}-damage`, group: "Attacks", label: `${name} Damage`, value: (c) => attackOf(c)?.damage ?? "" },
    )
  }

  // Custom ones are listed by handEnteredAttacks instead
  const entryIds = new Set([...actionEntries(before), ...actionEntries(after)].map((entry) => entry.id))
  for (const id of entryIds) {
    const entryOf = (c: Character) => actionEntries(c).find((entry) => entry.id === id)
    const entry = entryOf(after) ?? entryOf(before)
    if (!entry) continue
    if (entry.attackRoll && entry.attackAbility !== "custom") {
      values.push({
        id: `attack-bonus-${id}`, group: "Attacks", label: `${entry.name} Attack Bonus`,
        value: (c) => { const e = entryOf(c); const attack = e && getEntryAttack(c, e); return attack ? formatModifier(attack.bonus) : "" },
      })
    }
    if (entry.saveAbility && entry.saveDCAbility !== "custom") {
      values.push({
        id: `save-dc-${id}`, group: "Attacks", label: `${entry.name} Save DC`,
        value: (c) => { const e = entryOf(c); const save = e && getEntrySave(c, e); return save?.dc != null ? String(save.dc) : "" },
      })
    }
  }

  return values
}

function actionEntries(character: Character): (AttackSaveFields & Pick<Feature, "id" | "name" | "highlights">)[] {
  return [
    ...(character.attacks ?? []),
    ...(character.bonusActions ?? []),
    ...(character.reactions ?? []),
    ...(character.otherActions ?? []),
    ...FEATURE_LIST_FIELDS.flatMap((field) => safeFeatures(character[field])),
  ]
}

const TYPED_DC = /\bDC\s*\d+/i

const typedDCLines = (highlights: string | undefined) =>
  (highlights ?? "").split("\n").map((line) => line.trim()).filter((line) => TYPED_DC.test(line))

/**
 * These don't follow the proficiency bonus. Highlights can hold a typed DC too, where migrateTypedAttacks
 * and the PDF import put text that no save could hold.
 */
function handEnteredAttacks(character: Character): LevelUpManualValue[] {
  const values: LevelUpManualValue[] = []
  for (const entry of actionEntries(character)) {
    const attack = entry.attackAbility === "custom" ? getEntryAttack(character, entry) : null
    if (attack) {
      values.push({ id: `attack-bonus-${entry.id}`, label: `${entry.name} Attack Bonus`, value: formatModifier(attack.bonus), reason: "Entered by hand" })
    }
    const save = entry.saveDCAbility === "custom" ? getEntrySave(character, entry) : null
    if (save) {
      values.push({ id: `save-dc-${entry.id}`, label: `${entry.name} Save DC`, value: `${save.label} DC ${save.dc}`, reason: "Entered by hand" })
    }
    const typedDCs = typedDCLines(entry.highlights)
    if (typedDCs.length > 0) {
      values.push({ id: `typed-dc-${entry.id}`, label: `${entry.name} Highlights`, value: typedDCs.join("; "), reason: "Entered by hand" })
    }
  }
  return values
}

function gainedFeatures(character: Character, fromLevel: number, toLevel: number): LevelUpGainedFeature[] {
  const gainedAt = (level: number) => level > fromLevel && level <= toLevel
  const spellName = spellNameResolver(character.spells)
  const gained: LevelUpGainedFeature[] = []
  for (const field of FEATURE_LIST_FIELDS) {
    for (const feature of safeFeatures(character[field])) {
      const gains: { level: number; text: string }[] = []
      if (feature.level != null && gainedAt(feature.level)) gains.push({ level: feature.level, text: "Becomes available" })
      const type = effectFeatureType(feature.featureType ?? "Custom")
      for (const tier of feature.levelEffects ?? []) {
        if (!gainedAt(tier.level)) continue
        gains.push({ level: tier.level, text: formatFeatureEffectsLine(type, tier.effects, spellName) || "New benefits" })
      }
      if (gains.length === 0) continue
      gained.push({ id: feature.id, name: feature.name, kind: FEATURE_KIND_LABELS[feature.source], gains: gains.sort((a, b) => a.level - b.level) })
    }
  }
  return gained.sort((a, b) => a.gains[0].level - b.gains[0].level)
}

export function getLevelUpSummary(before: Character, after: Character): LevelUpSummary {
  const fromLevel = before.level ?? 1
  const toLevel = after.level ?? 1
  const changes: LevelUpChange[] = []
  const manualValues: LevelUpManualValue[] = []

  for (const tracked of trackedValues(before, after)) {
    const valueBefore = tracked.value(before)
    const valueAfter = tracked.value(after)
    if (valueBefore === valueAfter) continue
    if (tracked.custom?.(before)) {
      manualValues.push({ id: tracked.id, label: tracked.label, value: tracked.customValue?.(before) ?? valueBefore, reason: "Custom value" })
    } else {
      changes.push({ id: tracked.id, group: tracked.group, label: tracked.label, before: valueBefore, after: valueAfter })
    }
  }

  if (getEffectiveProficiencyBonus(before) !== getEffectiveProficiencyBonus(after)) {
    manualValues.push(...handEnteredAttacks(before))
  }

  const afterEffects = getActiveFeatureEffects(after)
  const spellSlots = getSpellSlots(after)
  return {
    changes,
    manualValues,
    gainedFeatures: gainedFeatures(after, fromLevel, toLevel),
    abilityScoreImprovementLevels: afterEffects.abilityScoreImprovementLevels.filter((level) => level > fromLevel && level <= toLevel),
    spellcasting: !!afterEffects.spellcastingAbility
      || SPELL_SLOT_LEVELS.some((slotLevel) => spellSlots[slotLevel].total > 0)
      || afterEffects.preparedSpellsGrants.length > 0
      || (after.spells ?? []).length > 0,
  }
}

