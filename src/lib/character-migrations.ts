import type { AbilityScores, AttackSaveFields, Character, Equipment, Feature, ItemSpellGrant, SenseType, Spell, SpellSlotLevel } from "./character-types"
import { ABILITY_ABBREVIATIONS, ABILITY_KEYS, calculateEquippedAC, clampCharacterLevel, EXHAUSTION, getActiveFeatureEffects, getEffectiveMovementSpeeds, getEffectiveSenses, givesSpellSlots, hasChargesTracking, inferFeatureType, makeSizeTrait, makeSpellcastingFeature, normalizeDamageTypes, parseHitDiceSize, safeFeatures, SENSE_TYPES, SPELL_SLOT_LEVELS, SPELLCASTING_FEATURE_NAME } from "./character-utils"
import { ensureRequiredFeatures, FEATURE_LIST_FIELDS, type FeatureListField } from "./required-features"

// Exported for the legacy-character test fixtures, which must leave out exactly these keys
export const CALCULATED_VALUE_FLAGS = [
  "useCalculatedArmorClass",
  "useCalculatedSpeed",
  "useCalculatedFlySpeed",
  "useCalculatedSwimSpeed",
  "useCalculatedClimbSpeed",
  "useCalculatedBurrowSpeed",
  // useCalculatedSenses is object-valued (per-sense), not boolean like its siblings above, so it's
  // listed here purely as an early-return presence sentinel — its actual backfill logic lives in
  // the dedicated block below, not in the generic backfill() helper.
  "useCalculatedSenses",
] as const

// Free text until these became a menu of the standard damage types plus custom entries.
const DAMAGE_TYPE_LIST_FIELDS = ["damageResistances", "damageImmunities", "damageVulnerabilities"] as const

/**
 * Fields an earlier version of the app stored that the current model no longer has. A migration
 * may read them, to carry their data over, but never writes them back.
 */
interface RetiredFields {
  /** Before size was a Species Trait: a custom size, used when `useCalculatedSize` was false. */
  size?: unknown
  useCalculatedSize?: unknown
  /** Before spell slots were a Class Feature: `{ 1: { total, used }, ..., 9: { total, used } }`. */
  spellSlots?: unknown
}
const RETIRED_FIELDS: (keyof RetiredFields)[] = ["size", "useCalculatedSize", "spellSlots"]

/**
 * A character record as read back from storage or an import file. Any earlier version of the app
 * may have written it, so every field of the current model may be missing.
 */
type StoredCharacter = Partial<Character> & RetiredFields

// `unknown`: the value comes straight from JSON.parse or Firestore, so nothing is known about it.
// This guard is where stored data starts being trusted. It checks that the value is an object and
// not an array. It does not check the type of each field: a hand-edited file can still hold a
// string where a number belongs, exactly as it could before this was typed. Validating every field
// belongs with the schema-version migration work.
function isStoredCharacter(value: unknown): value is StoredCharacter {
  return typeof value === "object" && value != null && !Array.isArray(value)
}

/**
 * Spellcasting ability and hit die size used to be plain `character.spellcastingAbility`/
 * `hitDice`/`hitDiceSize` fields; they're now derived exclusively from a Class Feature/Species
 * Trait/Feat's `levelEffects` (see getEffectiveSpellcastingAbility/getEffectiveHitDiceSize in
 * character-utils.ts, which never read the legacy fields). A character saved before this system
 * existed has the legacy fields but no Feature granting the equivalent effect, so it silently
 * loses spellcasting/hit-dice functionality unless one is synthesized here. Two separate Features
 * (not one combined one) because the Features-tab edit form infers a single type per feature from
 * its effects (spellcastingAbility is checked before hitDiceSize) — combining them risks the edit
 * form silently dropping one on save.
 */
function importLegacyFeatureGrants(raw: StoredCharacter): Feature[] | undefined {
  const activeEffects = getActiveFeatureEffects(raw)
  const additions: Feature[] = []

  // The legacy value is copied into a new Feature, so it must be a real ability: anything else
  // (which never worked as a spellcasting ability anyway) would be written out as an invalid effect.
  if (raw.spellcastingAbility && ABILITY_KEYS.includes(raw.spellcastingAbility) && !activeEffects.spellcastingAbility) {
    additions.push({
      id: crypto.randomUUID(),
      name: "Spellcasting",
      description: "Grants this character's spellcasting ability, carried over from before Class Features tracked it directly.",
      source: "class-feature",
      levelEffects: [{ level: 1, effects: { spellcastingAbility: raw.spellcastingAbility } }],
    })
  }

  const legacyHitDiceSize = raw.hitDiceSize ?? (raw.hitDice ? parseHitDiceSize(raw.hitDice) : undefined)
  if (legacyHitDiceSize && !activeEffects.hitDiceSize) {
    additions.push({
      id: crypto.randomUUID(),
      name: "Hit Points",
      description: "Grants this character's hit die, used to calculate Max HP and spend Hit Dice on a short rest. Carried over from before Class Features tracked it directly.",
      source: "class-feature",
      levelEffects: [{ level: 1, effects: { hitDiceSize: legacyHitDiceSize } }],
    })
  }

  return additions.length > 0 ? [...safeFeatures(raw.classFeatures), ...additions] : undefined
}

// What every new character was saved with, and what the old Size field showed until changed. A
// stored "Medium" is no evidence that anyone chose it, with or without the custom-size flag: the
// migration that added the flag stored `false` for the old default as well (see migrateCharacter).
const OLD_DEFAULT_SIZE = "Medium"

/**
 * Size is a Species Trait (set on the Features tab), no longer a field with a custom override. A
 * size the user entered becomes a Species Trait granting it, so it is kept in the place it now
 * belongs: a stored custom size (the flag false, or absent from before it existed) other than the
 * old default, which only the user could have set. Nothing is added when a Feature grants a size at
 * any level, not only the current one: a second trait would contend with it once both applied.
 */
const grantsSize = (feature: Feature) => (feature.levelEffects ?? []).some((tier) => tier.effects?.size)

function importCustomSize(raw: StoredCharacter): Feature | undefined {
  const size = typeof raw.size === "string" ? raw.size.trim() : ""
  if (size === "") return undefined
  const entered = raw.useCalculatedSize !== true && size !== OLD_DEFAULT_SIZE
  if (!entered || FEATURE_LIST_FIELDS.some((field) => safeFeatures(raw[field]).some(grantsSize))) return undefined
  return makeSizeTrait(size, "Grants this character's size, carried over from when size was entered directly.")
}

/**
 * Spell slots entered on the character, before a Spellcasting feature gave them: the levels with
 * slots, and how many of those were spent. A character with none has nothing to carry over: every
 * new character was saved with nine empty levels.
 */
function readLegacySpellSlots(raw: StoredCharacter): { totals: Partial<Record<SpellSlotLevel, number>>; spent: Partial<Record<SpellSlotLevel, number>> } | undefined {
  // `unknown` entries: the retired field is read straight from storage or an import file
  const stored = raw.spellSlots
  if (typeof stored !== "object" || stored == null) return undefined
  const entries = stored as Record<string, unknown>
  const totals: Partial<Record<SpellSlotLevel, number>> = {}
  const spent: Partial<Record<SpellSlotLevel, number>> = {}
  for (const slotLevel of SPELL_SLOT_LEVELS) {
    const entry = entries[slotLevel]
    if (typeof entry !== "object" || entry == null) continue
    const { total, used } = entry as { total?: unknown; used?: unknown }
    const count = typeof total === "number" && Number.isFinite(total) ? Math.floor(total) : 0
    if (count <= 0) continue
    totals[slotLevel] = count
    const usedCount = typeof used === "number" && Number.isFinite(used) ? Math.min(count, Math.floor(used)) : 0
    if (usedCount > 0) spent[slotLevel] = usedCount
  }
  return Object.keys(totals).length > 0 ? { totals, spent } : undefined
}

/**
 * Spell slots are given by the Spellcasting class feature, no longer entered on the character. The
 * stored totals become a row of that feature from the character's current level on: the only level
 * they are known to be right for. A character with a Spellcasting class feature (for its ability)
 * gets the row added to it, with the same ability; one without gets a new feature. Nothing is added
 * when a feature already gives slots.
 */
function withLegacySpellSlots(lists: Record<FeatureListField, Feature[]>, totals: Partial<Record<SpellSlotLevel, number>>, characterLevel: number): Feature[] | undefined {
  if (FEATURE_LIST_FIELDS.some((field) => lists[field].some(givesSpellSlots))) return undefined
  const classFeatures = lists.classFeatures
  const index = classFeatures.findIndex((feature) => feature.featureType === "Spellcasting")
  if (index === -1) {
    return [...classFeatures, makeSpellcastingFeature({ spellSlots: totals }, characterLevel, "Grants this character's spell slots, carried over from when they were entered directly. Add a level for each change in your class's spell slot table.")]
  }
  const target = classFeatures[index]
  const tiers = target.levelEffects ?? []
  const rowLevel = clampCharacterLevel(characterLevel)
  const ability = [...tiers].reverse().find((tier) => tier.effects.spellcastingAbility)?.effects.spellcastingAbility
  const levelEffects = tiers.some((tier) => tier.level === rowLevel)
    ? tiers.map((tier) => (tier.level === rowLevel ? { ...tier, effects: { ...tier.effects, spellSlots: totals } } : tier))
    : [...tiers, { level: rowLevel, effects: { ...(ability ? { spellcastingAbility: ability } : {}), spellSlots: totals } }]
  return classFeatures.map((feature, i) => (i === index ? { ...target, levelEffects } : feature))
}

// What the Spellcasting type was called when it only granted the ability. Its Name field was hidden
// then, so a feature carrying this name got it from the type, not from the player.
const OLD_SPELLCASTING_TYPE = "Spellcasting Ability"

/**
 * The Spellcasting Ability type became Spellcasting, which also gives the spell slots. Its features
 * keep their ability; one still named after the old type takes the new type's default name.
 */
function retypeSpellcastingAbility(features: Feature[]): Feature[] | undefined {
  // A stored type the current FeatureTypeValue no longer has
  const isOld = (feature: Feature) => (feature.featureType as string | undefined) === OLD_SPELLCASTING_TYPE
  if (!features.some(isOld)) return undefined
  return features.map((feature) => isOld(feature)
    ? { ...feature, featureType: "Spellcasting", name: feature.name === OLD_SPELLCASTING_TYPE ? SPELLCASTING_FEATURE_NAME : feature.name }
    : feature)
}

/**
 * A feature with no mechanical type was stored with featureType '' before the Custom type took that
 * role. Its name, highlights and description are all it has, which is exactly a Custom feature.
 */
function retypeUntypedFeatures(features: Feature[]): Feature[] | undefined {
  const isUntyped = (feature: Feature) => (feature.featureType as string | undefined) === ""
  if (!features.some(isUntyped)) return undefined
  return features.map((feature) => (isUntyped(feature) ? { ...feature, featureType: "Custom" } : feature))
}

/**
 * Backfills the persisted featureType onto any Feature that predates the field, using the same
 * inference the live edit-modal used to run on every open (see inferFeatureType in
 * character-utils.ts) — but exactly once, here, rather than as permanent runtime machinery. Runs
 * unconditionally, not gated behind CALCULATED_VALUE_FLAGS: see the note on migrateCharacter below
 * for why nesting it inside that gate would silently skip PDF-imported characters.
 */
function backfillFeatureTypes(features: Feature[]): Feature[] | undefined {
  let changed = false
  const next = features.map((f) => {
    if ('featureType' in f) return f
    changed = true
    return { ...f, featureType: inferFeatureType(f.actionKind, f.levelEffects) }
  })
  return changed ? next : undefined
}

/**
 * `Equipment.uses` was a single field doing double duty: magic-item charges spent (bounded by
 * maxUses, reset by rechargeOn) for one set of items, and action-triggered quantity consumption
 * (bounded by quantity, decremented on any rest) for another. It's since split into `charges` and
 * `consumedUses` so an item can track both independently. Relocate any still-persisted `uses` value
 * to whichever new field matches what it was actually being used for on that item — this moves real
 * data to its correct home, it doesn't fabricate a value that was never there.
 */
function backfillEquipmentUses(equipment: Equipment[]): Equipment[] | undefined {
  let changed = false
  const next = equipment.map((item) => {
    const legacy = item as Equipment & { uses?: number }
    if (!('uses' in legacy)) return item
    changed = true
    const { uses, ...rest } = legacy
    return hasChargesTracking(item) ? { ...rest, charges: uses } : { ...rest, consumedUses: uses }
  })
  return changed ? next : undefined
}

/** A feature or custom action as stored before its attack roll and save were calculated. */
type EntryWithTypedAttack = AttackSaveFields & { highlights?: string; attackSave?: unknown }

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

/** The save a typed Attack/Save names: an ability and a DC and nothing else, or null. */
function parseTypedSave(text: string): { saveAbility: keyof AbilityScores; saveDC: number } | null {
  const abilityFirst = ABILITY_THEN_DC.exec(text)
  if (abilityFirst) return { saveAbility: SAVE_ABILITY_NAMES[abilityFirst[1].toLowerCase()], saveDC: Number(abilityFirst[2]) }
  const dcFirst = DC_THEN_ABILITY.exec(text)
  if (dcFirst) return { saveAbility: SAVE_ABILITY_NAMES[dcFirst[2].toLowerCase()], saveDC: Number(dcFirst[1]) }
  return null
}

/**
 * Features and custom actions had an attack bonus typed in by hand, where 0 meant no attack roll,
 * and features a free-text Attack/Save ("DEX save DC 13"). Both are now calculated from a source,
 * one of which is a custom value used as entered. A typed bonus becomes a custom one of the same
 * value; a 0 made no attack roll and is dropped. Attack/Save text that names an ability and a DC and
 * nothing else becomes a save with that custom DC. Any other text, which no save can hold without
 * guessing (an ability without a DC, a note), moves to the end of the entry's Highlights, which the
 * card shows where it showed the text. No ability source is ever invented. Runs while an entry still
 * has an Attack/Save, or a bonus with no source, the proof that it was stored before the change.
 */
function migrateTypedAttacks<T extends object>(entries: T[]): T[] | undefined {
  let changed = false
  const next = entries.map((item) => {
    const entry = item as T & EntryWithTypedAttack
    const typedBonus = 'attackBonus' in entry && !('attackAbility' in entry)
    if (!('attackSave' in entry) && !typedBonus) return item
    changed = true
    const { attackSave, ...rest } = entry
    const migrated: T & EntryWithTypedAttack = { ...rest } as T & EntryWithTypedAttack
    if (typedBonus) {
      if (entry.attackBonus) Object.assign(migrated, { attackRoll: true, attackAbility: 'custom' })
      else delete migrated.attackBonus
    }
    const text = typeof attackSave === 'string' ? attackSave.trim() : ''
    if (text) {
      const save = parseTypedSave(text)
      if (save) Object.assign(migrated, { saveAbility: save.saveAbility, saveDCAbility: 'custom', saveDC: save.saveDC })
      else migrated.highlights = entry.highlights?.trim() ? `${entry.highlights.trimEnd()}\n\n${text}` : text
    }
    return migrated
  })
  return changed ? next : undefined
}

/** The custom action lists of the Actions module. */
const CUSTOM_ACTION_FIELDS = ['attacks', 'bonusActions', 'reactions', 'otherActions'] as const

/** What a spell stored before items and features named the spells they give. */
type SpellWithItemLink = Spell & { grantedBy?: unknown; freeCast?: unknown }

/**
 * A spell used to name the magic item that gave it (`grantedBy`, an item id) and whether casting it
 * spent no slot (`freeCast`). The item now names the spells cast from it (`modifiers.grantedSpells`).
 * A free cast from an item that still exists moves there as a cast that spends no charges. Any other
 * link is dropped: it never let the spell be cast from the item, and the item now names only the
 * spells that are, so the spell keeps working as before, cast with slots while it's prepared, just no
 * longer showing the item. A link to a deleted item, which nothing showed, is dropped too. The retired
 * fields leave every spell. Runs while any spell still has either field, the proof that it was stored
 * before the move.
 *
 * Not every old free cast keeps working. One used to spend no slot whatever state the item was in;
 * a grant now only applies while the item is magic, equipped and (if it needs it) attuned, like the
 * item's other modifiers. A grant moved onto an item that is no longer magic is never shown and is
 * dropped the next time the item is saved. Losing those is accepted.
 */
function moveItemSpellGrants(spells: Spell[], equipment: Equipment[]): { spells: Spell[]; equipment: Equipment[] } | undefined {
  const linked = spells as SpellWithItemLink[]
  if (!linked.some((spell) => "grantedBy" in spell || "freeCast" in spell)) return undefined
  const additions = new Map<string, ItemSpellGrant[]>()
  for (const spell of linked) {
    if (spell.freeCast !== true || typeof spell.grantedBy !== "string" || spell.grantedBy === "") continue
    const item = equipment.find((candidate) => candidate.id === spell.grantedBy)
    if (!item) continue
    const list = additions.get(item.id) ?? []
    list.push({ spellId: spell.id, charges: 0 })
    additions.set(item.id, list)
  }
  const nextEquipment = equipment.map((item) => {
    const added = additions.get(item.id)
    if (!added) return item
    const existing = item.modifiers?.grantedSpells ?? []
    const fresh = added.filter((grant) => !existing.some((other) => other.spellId === grant.spellId))
    if (fresh.length === 0) return item
    return { ...item, modifiers: { ...item.modifiers, grantedSpells: [...existing, ...fresh] } }
  })
  const nextSpells = linked.map((spell) => {
    if (!("grantedBy" in spell) && !("freeCast" in spell)) return spell
    const rest = { ...spell }
    delete rest.grantedBy
    delete rest.freeCast
    return rest as Spell
  })
  return { spells: nextSpells, equipment: nextEquipment }
}

/**
 * Flags introduced after launch default to "calculated" for brand-new characters (see
 * createDefaultCharacter), but characters saved before a given flag existed have no such key in
 * their persisted JSON. Back-fill those based on whether the character's existing value already
 * matches what the calculation produces: if so, switching to calculated changes nothing on screen
 * (and the character gains future recalculation for free); if the stored value differs, keep it in
 * custom mode so the manually-entered value isn't silently replaced by a different one.
 *
 * "Some CALCULATED_VALUE_FLAGS key is missing" also doubles as the signal for "this save predates
 * the whole branch that introduced Feature-based spellcasting/hit-dice" (they shipped together),
 * so the legacy-Feature-grant import below is gated on the same check. The featureType backfill
 * further below is deliberately NOT part of this gate: a PDF-imported character is merged as
 * `{ ...createDefaultCharacter(), ...parsed }` (see pdf-parser.ts's mergeWithDefault), which
 * already carries every CALCULATED_VALUE_FLAGS key from the default — so a featureType backfill
 * nested inside this gate would never run for PDF-imported Features (pdf-parser.ts constructs
 * Features without featureType too). Genuinely legacy JSON-imported/stored characters still hit
 * this gate correctly, since they lack the flags.
 */
// `unknown`: `raw` is persisted character JSON (localStorage, Firebase, an import file) that
// nothing has looked at yet. isStoredCharacter above is what turns it into a typed value.
export function migrateCharacter(raw: unknown): Character {
  if (!isStoredCharacter(raw)) {
    const received = Array.isArray(raw) ? "an array" : raw == null ? String(raw) : `a ${typeof raw}`
    throw new TypeError(`Cannot migrate a character record that is not an object (received ${received})`)
  }

  const patch: Record<string, unknown> = {}

  if (!CALCULATED_VALUE_FLAGS.every((flag) => flag in raw)) {
    const backfill = (flag: (typeof CALCULATED_VALUE_FLAGS)[number], storedValue: unknown, calculatedValue: unknown) => {
      if (flag in raw) return
      patch[flag] = storedValue == null || storedValue === calculatedValue
    }

    backfill("useCalculatedArmorClass", raw.armorClass, calculateEquippedAC(raw).ac)
    const movement = getEffectiveMovementSpeeds(raw)
    backfill("useCalculatedSpeed", raw.speed, movement.walk)
    backfill("useCalculatedFlySpeed", raw.flySpeed, movement.fly)
    backfill("useCalculatedSwimSpeed", raw.swimSpeed, movement.swim)
    backfill("useCalculatedClimbSpeed", raw.climbSpeed, movement.climb)
    backfill("useCalculatedBurrowSpeed", raw.burrowSpeed, movement.burrow)

    if (!("useCalculatedSenses" in raw)) {
      const senseTotals = getEffectiveSenses(raw)
      const useCalculatedSenses: Partial<Record<SenseType, boolean>> = {}
      for (const sense of SENSE_TYPES) {
        const stored = raw.senses?.[sense]
        useCalculatedSenses[sense] = stored == null || stored === senseTotals[sense]
      }
      patch.useCalculatedSenses = useCalculatedSenses
    }

    const importedFeatures = importLegacyFeatureGrants(raw)
    if (importedFeatures) patch.classFeatures = importedFeatures
  }

  const sizeTrait = importCustomSize(raw)
  if (sizeTrait) patch.speciesTraits = [...safeFeatures(raw.speciesTraits), sizeTrait]

  const featureLists = {} as Record<FeatureListField, Feature[]>
  for (const field of FEATURE_LIST_FIELDS) {
    const current = safeFeatures((patch[field] as Feature[] | undefined) ?? raw[field])
    const backfilled = backfillFeatureTypes(current) ?? current
    const untypedRetyped = retypeUntypedFeatures(backfilled) ?? backfilled
    const retyped = retypeSpellcastingAbility(untypedRetyped) ?? untypedRetyped
    const attacksMigrated = migrateTypedAttacks(retyped) ?? retyped
    if (attacksMigrated !== current) patch[field] = attacksMigrated
    featureLists[field] = attacksMigrated
  }

  for (const field of CUSTOM_ACTION_FIELDS) {
    const stored: unknown = raw[field] // legacy data — may be absent or not a list
    if (!Array.isArray(stored)) continue
    const migrated = migrateTypedAttacks(stored.filter((entry): entry is object => typeof entry === 'object' && entry != null))
    if (migrated) patch[field] = migrated
  }

  // After the types are settled, which it relies on: the slots join the Spellcasting class feature
  const legacySlots = readLegacySpellSlots(raw)
  if (legacySlots) {
    const classFeatures = withLegacySpellSlots(featureLists, legacySlots.totals, raw.level ?? 1)
    if (classFeatures) featureLists.classFeatures = patch.classFeatures = classFeatures
    if (raw.spentSpellSlots == null && Object.keys(legacySlots.spent).length > 0) patch.spentSpellSlots = legacySlots.spent
  }

  // After the backfill, which it relies on: a feature's type is what makes it the required one.
  // Runs on every load, not once: an imported file can lack a required feature at any time. The
  // starting values go even to a character saved before these were required, since every character
  // has these features; nothing the character already has is overwritten (see ensureRequiredFeatures).
  Object.assign(patch, ensureRequiredFeatures(featureLists))

  // Exhaustion was an on/off condition before it had levels. The stored condition proves level 1
  // and nothing more, so that is what it becomes; a stored level is never second-guessed.
  if (Array.isArray(raw.conditions) && raw.conditions.includes(EXHAUSTION)) {
    patch.conditions = raw.conditions.filter((condition) => condition !== EXHAUSTION)
    if (raw.exhaustionLevel == null) patch.exhaustionLevel = 1
  }

  if (Array.isArray(raw.equipment)) {
    const backfilledEquipment = backfillEquipmentUses(raw.equipment)
    if (backfilledEquipment) patch.equipment = backfilledEquipment
  }

  if (Array.isArray(raw.spells)) {
    const equipment = (patch.equipment as Equipment[] | undefined) ?? (Array.isArray(raw.equipment) ? raw.equipment : [])
    const moved = moveItemSpellGrants(raw.spells, equipment)
    if (moved) {
      patch.spells = moved.spells
      if (moved.equipment.some((item, i) => item !== equipment[i])) patch.equipment = moved.equipment
    }
  }

  for (const field of DAMAGE_TYPE_LIST_FIELDS) {
    // Lists saved as free text can hold "fire" where the menu and feature/equipment grants say
    // "Fire", which would show as a second, different entry. Only the casing of real values is
    // changed; a missing list is left missing.
    const stored: unknown = raw[field] // legacy data — may be absent or not a string list
    if (!Array.isArray(stored) || !stored.every((value) => typeof value === "string")) continue
    const normalized = normalizeDamageTypes(stored)
    if (normalized !== stored) patch[field] = normalized
  }

  // Trusted, not checked: a record this app wrote has every required field (id, name, ...), so once
  // the fields added since are backfilled it is a complete `Character`. See isStoredCharacter.
  const retired = RETIRED_FIELDS.filter((field) => field in raw)
  if (Object.keys(patch).length === 0 && retired.length === 0) return raw as Character
  const migrated: StoredCharacter = { ...raw, ...patch }
  // Their data has been carried over above; they are no longer part of a character
  for (const field of retired) delete migrated[field]
  return migrated as Character
}

// `unknown`: the parsed contents of a storage key or import file, before any check.
// Entries that are not objects cannot be characters and are dropped.
export function migrateCharacters(raw: unknown): Character[] {
  return Array.isArray(raw) ? raw.filter(isStoredCharacter).map(migrateCharacter) : []
}
