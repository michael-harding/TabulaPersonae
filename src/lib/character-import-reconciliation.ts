import type { AbilityScores, Character } from "./character-types"
import {
  getCalculatedAbilityScore,
  isCalculated,
  ABILITY_KEYS,
  CUSTOMIZABLE_VALUES,
  type CustomizableValueKey,
} from "./character-utils"

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value)
}

function reconcileAbilityScoreOverrides(character: Character): Character {
  const overrides = character.abilityScoreOverrides
  if (!overrides || typeof overrides !== "object") return character

  const nextFlags: Partial<Record<keyof AbilityScores, boolean>> = { ...(character.useCalculatedAbilityScores ?? {}) }
  let touched = false

  for (const ability of ABILITY_KEYS) {
    const overrideValue = overrides[ability]
    if (!isFiniteNumber(overrideValue)) continue
    const calculated = getCalculatedAbilityScore(character, ability)
    nextFlags[ability] = overrideValue === calculated
    touched = true
  }

  return touched ? { ...character, useCalculatedAbilityScores: nextFlags } : character
}

// Maximum HP is nested in hitPoints, so it has its own functions below. The movement speeds are left to
// character-migrations.ts.
const SCALAR_FIELDS = [
  "armorClass",
  "initiative",
  "proficiencyBonus",
  "passivePerception",
  "passiveInsight",
  "passiveInvestigation",
  "attunementLimit",
  "carryingCapacity",
  "spellSaveDC",
  "spellAttackBonus",
] as const satisfies (CustomizableValueKey & keyof Character)[]

type ScalarField = (typeof SCALAR_FIELDS)[number]

function reconcileScalarField(character: Character, field: ScalarField): Character {
  const value = character[field]
  if (!isFiniteNumber(value)) return character
  const spec = CUSTOMIZABLE_VALUES[field]
  return { ...character, [spec.toggle]: value === spec.calculated(character) }
}

// Compared without temporaryMaximum, which calculateMaxHitPoints leaves out as well
function reconcileMaximumHp(character: Character): Character {
  const maximum = character.hitPoints?.maximum
  if (!isFiniteNumber(maximum)) return character
  return { ...character, useCalculatedMaximumHp: maximum === CUSTOMIZABLE_VALUES.maximumHp.calculated(character) }
}

function freshenMaximumHp(character: Character): Character {
  if (!isCalculated(character, "maximumHp")) return character
  const calculated = CUSTOMIZABLE_VALUES.maximumHp.calculated(character)
  if (character.hitPoints?.maximum === calculated) return character
  return { ...character, hitPoints: { ...character.hitPoints, maximum: calculated } }
}

/**
 * For use before export. The stored value of a calculated field is rewritten only when its form is saved, so
 * it can go stale while the sheet shows the right number. Importing it would then find a mismatch and take
 * the field for custom.
 */
export function freshenCalculatedFields(character: Character): Character {
  let next = character
  for (const field of SCALAR_FIELDS) {
    if (!isCalculated(next, field)) continue
    const calculated = CUSTOMIZABLE_VALUES[field].calculated(next)
    if (next[field] === calculated) continue
    next = { ...next, [field]: calculated }
  }
  return freshenMaximumHp(next)
}

/**
 * Infers whether each value is calculated or custom by comparing it with the calculation. Only for import,
 * so that it can't fight a later deliberate toggle. The character must already have been through
 * migrateCharacter.
 */
export function reconcileImportedCharacter(imported: Character): Character {
  try {
    let character = reconcileAbilityScoreOverrides(imported)
    for (const field of SCALAR_FIELDS) {
      character = reconcileScalarField(character, field)
    }
    return reconcileMaximumHp(character)
  } catch (error) {
    console.error("Failed to reconcile calculated fields on imported character:", error)
    return imported
  }
}

export function reconcileImportedCharacters(imported: Character[]): Character[] {
  return imported.map(reconcileImportedCharacter)
}
