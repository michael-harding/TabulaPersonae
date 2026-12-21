import type { ActionKind, AttackSaveFields, Character, Equipment, Feature, FeatureTypeValue, ItemSpellGrant, SenseType, Spell, SpellSlotLevel } from "./character-types"
import { actionCardKey } from "./action-layout"
import { ABILITY_KEYS, calculateEquippedAC, clampCharacterLevel, EXHAUSTION, getActiveFeatureEffects, getEffectiveMovementSpeeds, getEffectiveSenses, givesSpellSlots, hasChargesTracking, inferFeatureType, makeSizeTrait, makeSpellcastingFeature, normalizeDamageTypes, parseHitDiceSize, parseTypedSave, safeFeatures, SENSE_TYPES, SPELL_SLOT_LEVELS } from "./character-utils"
import { ensureRequiredFeatures, FEATURE_LIST_FIELDS, type FeatureListField } from "./required-features"
import { normalizeHex } from "./sheet-color"

// Exported for the legacy-character test fixtures, which must leave out exactly these keys
export const CALCULATED_VALUE_FLAGS = [
  "useCalculatedArmorClass",
  "useCalculatedSpeed",
  "useCalculatedFlySpeed",
  "useCalculatedSwimSpeed",
  "useCalculatedClimbSpeed",
  "useCalculatedBurrowSpeed",
  // Holds a value per sense rather than one boolean, so it has its own backfill in migrateCharacter
  "useCalculatedSenses",
] as const

// Free text until these became a menu of the standard damage types plus custom entries.
const DAMAGE_TYPE_LIST_FIELDS = ["damageResistances", "damageImmunities", "damageVulnerabilities"] as const

/** Read by migrations to carry their data over, never written back. */
interface RetiredFields {
  /** Before size was a Species Trait: a custom size, used when `useCalculatedSize` was false. */
  size?: unknown
  useCalculatedSize?: unknown
  /** Before spell slots were a Class Feature: `{ 1: { total, used }, ..., 9: { total, used } }`. */
  spellSlots?: unknown
  /** Before actions were all features, spells or items: lists of custom actions. */
  attacks?: unknown
  bonusActions?: unknown
  reactions?: unknown
  otherActions?: unknown
}
const RETIRED_FIELDS: (keyof RetiredFields)[] = ["size", "useCalculatedSize", "spellSlots", "attacks", "bonusActions", "reactions", "otherActions"]

/** Any earlier version of the app may have written it, so any field may be missing. */
type StoredCharacter = Partial<Character> & RetiredFields

// `unknown`: the value comes straight from JSON.parse or Firestore. Only its being an object is checked, not
// the type of each field, so a hand-edited file can still hold a string where a number belongs.
function isStoredCharacter(value: unknown): value is StoredCharacter {
  return typeof value === "object" && value != null && !Array.isArray(value)
}

/**
 * These were plain character fields before features granted them. Nothing calculates from those fields any
 * more, so a character with only them would lose its spellcasting and hit dice. Each becomes its own
 * feature, because the edit form infers one type per feature and could drop the other on save.
 */
function importLegacyFeatureGrants(raw: StoredCharacter): Feature[] | undefined {
  const activeEffects = getActiveFeatureEffects(raw)
  const additions: Feature[] = []

  // An invalid value never worked, and would be written out as an invalid effect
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

// What every new character was saved with, so a stored "Medium" is no evidence that anyone chose it. Nor is
// a custom-size flag beside it: the migration that added the flag stored `false` for the old default too.
const OLD_DEFAULT_SIZE = "Medium"

/**
 * Checks every tier, not only those reached: a second size trait would contend with this one once both
 * applied.
 */
const grantsSize = (feature: Feature) => (feature.levelEffects ?? []).some((tier) => tier.effects?.size)

function importCustomSize(raw: StoredCharacter): Feature | undefined {
  const size = typeof raw.size === "string" ? raw.size.trim() : ""
  if (size === "") return undefined
  const entered = raw.useCalculatedSize !== true && size !== OLD_DEFAULT_SIZE
  if (!entered || FEATURE_LIST_FIELDS.some((field) => safeFeatures(raw[field]).some(grantsSize))) return undefined
  return makeSizeTrait(size, "Grants this character's size, carried over from when size was entered directly.")
}

/** Every new character was saved with nine empty levels, so those count as having no slots. */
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
 * The totals become a row from the character's current level on, the only level they are known to be right
 * for.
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

const RETIRED_GOLD = "#eab308"
const LOGO_GOLD = "#d2aa32"

const OLD_SPELLCASTING_TYPE = "Spellcasting Ability"

const RETIRED_FEATURE_TYPES = new Map<string | undefined, FeatureTypeValue>([
  ["", "Custom"],
  [OLD_SPELLCASTING_TYPE, "Spellcasting"],
  ["Prepared Spells", "Spellcasting"],
  ["Spells", "Granted Spells"],
])

function replaceRetiredType(feature: Feature): Feature {
  const featureType = RETIRED_FEATURE_TYPES.get(feature.featureType)
  if (!featureType) return feature
  // The Name field was hidden for this type, so a feature carrying its name got it from the app, not the player
  const namedByApp = feature.featureType as string === OLD_SPELLCASTING_TYPE && feature.name === OLD_SPELLCASTING_TYPE
  return { ...feature, featureType, name: namedByApp ? featureType : feature.name }
}

/** Must not be gated on CALCULATED_VALUE_FLAGS: see migrateCharacter. */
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
 * `Equipment.uses` did two jobs: charges spent on some items, and quantity consumed on others. Each value
 * moves to the field for what it was used for.
 */
function backfillEquipmentUses(equipment: Equipment[]): Equipment[] | undefined {
  let changed = false
  const next = equipment.map((item) => {
    const legacy = item as Equipment & { uses?: number }
    if (!('uses' in legacy)) return item
    changed = true
    const { uses, ...rest } = legacy
    return hasChargesTracking(item) ? { ...rest, spentCharges: uses } : { ...rest, consumedUses: uses }
  })
  return changed ? next : undefined
}

type EntryWithTypedAttack = AttackSaveFields & { highlights?: string; attackSave?: unknown }

/**
 * An attack bonus was typed in by hand, where 0 meant no attack roll, and Attack/Save was free text. A typed
 * bonus becomes a custom one, and text that is only an ability and a DC becomes a save with that custom DC.
 * Any other text can't be a save without guessing, so it moves to the end of Highlights, which the card
 * shows in the same place.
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

const CUSTOM_ACTION_LISTS: [keyof RetiredFields, ActionKind][] = [
  ['attacks', 'action'],
  ['bonusActions', 'bonus-action'],
  ['reactions', 'reaction'],
  ['otherActions', 'other'],
]

// A custom action's type could be stored as one of these rather than as the label shown
const CUSTOM_ACTION_TYPE_LABELS = new Map([
  ['attack', 'Attack'],
  ['ability', 'Ability'],
  ['class-feature', 'Class Feature'],
  ['feat', 'Feat'],
  ['species-ability', 'Species Ability'],
  ['other', 'Other'],
  ['weapon', 'Attack'],
  ['spell', 'Ability'],
])

/** A custom action never said where it came from, so each becomes a Class Feature. */
function importCustomActions(raw: StoredCharacter): Feature[] {
  return CUSTOM_ACTION_LISTS.flatMap(([field, actionKind]) => {
    const stored = raw[field]
    if (!Array.isArray(stored)) return []
    const actions = stored
      .filter((entry): entry is Partial<Feature> => typeof entry === 'object' && entry != null)
      .map((action) => renameFields(action, { uses: "spentUses" }))
    return (migrateTypedAttacks(actions) ?? actions).map(({ trigger, ...action }): Feature => ({
      ...action,
      ...(actionKind === 'reaction' && trigger ? { trigger } : {}),
      id: action.id ?? crypto.randomUUID(),
      name: action.name ?? "",
      description: action.description ?? "",
      source: 'class-feature',
      featureType: 'Action',
      actionKind,
      ...(action.type ? { type: CUSTOM_ACTION_TYPE_LABELS.get(action.type) ?? action.type } : {}),
    }))
  })
}

const CUSTOM_ACTION_KEY = "custom:"

/** A custom action keeps its id as a feature, so only its key's source changes. */
function renameCustomActionKeys(layout: NonNullable<Character["actionLayout"]>): NonNullable<Character["actionLayout"]> | undefined {
  let changed = false
  const rename = (keys: string[]) => keys.map((key) => {
    if (!key.startsWith(CUSTOM_ACTION_KEY)) return key
    changed = true
    return actionCardKey("feature", key.slice(CUSTOM_ACTION_KEY.length))
  })
  const next = Object.fromEntries(Object.entries(layout).map(([section, lists]) => [section, {
    ...lists,
    ...(lists?.main ? { main: rename(lists.main) } : {}),
    ...(lists?.more ? { more: rename(lists.more) } : {}),
  }]))
  return changed ? next : undefined
}

type SpellWithItemLink = Spell & { grantedBy?: unknown; freeCast?: unknown }

/**
 * A spell used to name the item that gave it (`grantedBy`) and whether casting it was free (`freeCast`).
 * Items now name the spells cast from them, so a free cast moves to its item as one that spends no charges.
 * Any other link never let the spell be cast from the item, so it is dropped.
 * Accepted loss: a moved free cast works only while the item's modifiers apply, and one on an item that is
 * no longer magic is dropped when the item is next saved.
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
    list.push({ spellId: spell.id, chargesPerCast: 0 })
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

/** Old name to new. A blank value is dropped, and a value already under the new name is kept. */
function renameFields<T extends object>(entry: T, newNames: Record<string, string>): T {
  if (!Object.keys(newNames).some((oldName) => oldName in entry)) return entry
  const moved: Record<string, unknown> = {}
  const kept: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(entry)) {
    if (!Object.hasOwn(newNames, name)) kept[name] = value
    else if (value != null && value !== "") moved[newNames[name]] = value
  }
  return { ...moved, ...kept } as T
}

/** Returns `list` itself when no entry changes. */
function mapChanged<T>(list: T[], change: (entry: T) => T): T[] {
  const next = list.map(change)
  return next.some((entry, i) => entry !== list[i]) ? next : list
}

const renameSpellFields = (spell: Spell): Spell =>
  renameFields(spell, { damagePerLevel: "damagePerSlotLevel", gainPerLevel: "gainPerSlotLevel" })

function renameFeatureFields(feature: Feature): Feature {
  const renamed = renameFields(feature, { uses: "spentUses", spellCastsSpent: "spentFreeCastsBySpellId" })
  if (!Array.isArray(renamed.levelEffects)) return renamed
  const levelEffects = mapChanged(renamed.levelEffects, (tier) => {
    if (!tier?.effects) return tier
    const effects = renameFields(tier.effects, { grantedSpells: "grantedSpellIds", grantedSpellsSlots: "grantedSpellsUseSlots" })
    return effects === tier.effects ? tier : { ...tier, effects }
  })
  return levelEffects === renamed.levelEffects ? renamed : { ...renamed, levelEffects }
}

function renameEquipmentFields(item: Equipment): Equipment {
  const renamed = renameFields(item, { charges: "spentCharges" })
  const grants = renamed.modifiers?.grantedSpells
  if (!Array.isArray(grants)) return renamed
  const grantedSpells = mapChanged(grants, (grant) => renameFields(grant, { charges: "chargesPerCast" }))
  return grantedSpells === grants ? renamed : { ...renamed, modifiers: { ...renamed.modifiers, grantedSpells } }
}

/**
 * A character saved before a calculated/custom toggle existed gets it set to calculated when its stored
 * value matches the calculation, so that nothing changes on screen, and to custom otherwise.
 * A missing toggle also marks a save from before features granted spellcasting and hit dice, as they shipped
 * together. No other migration may rely on that check: a PDF import starts from createDefaultCharacter, so
 * it has every toggle.
 */
// `unknown`: persisted JSON that nothing has looked at yet. isStoredCharacter turns it into a typed value.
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
    const renamed = mapChanged(current, renameFeatureFields)
    const backfilled = backfillFeatureTypes(renamed) ?? renamed
    const retyped = mapChanged(backfilled, replaceRetiredType)
    const attacksMigrated = migrateTypedAttacks(retyped) ?? retyped
    if (attacksMigrated !== current) patch[field] = attacksMigrated
    featureLists[field] = attacksMigrated
  }

  const customActions = importCustomActions(raw)
  if (customActions.length > 0) featureLists.classFeatures = patch.classFeatures = [...featureLists.classFeatures, ...customActions]
  const actionLayout = raw.actionLayout && renameCustomActionKeys(raw.actionLayout)
  if (actionLayout) patch.actionLayout = actionLayout

  // After the types are settled, which it relies on
  const legacySlots = readLegacySpellSlots(raw)
  if (legacySlots) {
    const classFeatures = withLegacySpellSlots(featureLists, legacySlots.totals, raw.level ?? 1)
    if (classFeatures) featureLists.classFeatures = patch.classFeatures = classFeatures
    if (raw.spentSpellSlots == null && Object.keys(legacySlots.spent).length > 0) patch.spentSpellSlots = legacySlots.spent
  }

  // After the featureType backfill, which it relies on. Runs on every load, since an imported file can lack
  // a required feature at any time.
  Object.assign(patch, ensureRequiredFeatures(featureLists))

  // Exhaustion was an on/off condition before it had levels, which proves level 1 and nothing more
  if (Array.isArray(raw.conditions) && raw.conditions.includes(EXHAUSTION)) {
    patch.conditions = raw.conditions.filter((condition) => condition !== EXHAUSTION)
    if (raw.exhaustionLevel == null) patch.exhaustionLevel = 1
  }

  // The Gold preset was retired for Logo gold. Left alone, its value would count as a picked colour and be
  // used as is, which is unreadable on light backgrounds.
  if (typeof raw.sheetColor === "string" && normalizeHex(raw.sheetColor) === RETIRED_GOLD) patch.sheetColor = LOGO_GOLD

  if (Array.isArray(raw.equipment)) {
    const renamed = mapChanged(raw.equipment, renameEquipmentFields)
    const migrated = backfillEquipmentUses(renamed) ?? renamed
    if (migrated !== raw.equipment) patch.equipment = migrated
  }

  if (Array.isArray(raw.spells)) {
    const equipment = (patch.equipment as Equipment[] | undefined) ?? (Array.isArray(raw.equipment) ? raw.equipment : [])
    const moved = moveItemSpellGrants(raw.spells, equipment)
    if (moved) {
      patch.spells = moved.spells
      if (moved.equipment.some((item, i) => item !== equipment[i])) patch.equipment = moved.equipment
    }
    const spells = moved?.spells ?? raw.spells
    const renamed = mapChanged(spells, renameSpellFields)
    if (renamed !== spells) patch.spells = renamed
  }

  for (const field of DAMAGE_TYPE_LIST_FIELDS) {
    // Free text could hold "fire" where the menu and grants say "Fire", which would show as two entries
    const stored: unknown = raw[field] // legacy data — may be absent or not a string list
    if (!Array.isArray(stored) || !stored.every((value) => typeof value === "string")) continue
    const normalized = normalizeDamageTypes(stored)
    if (normalized !== stored) patch[field] = normalized
  }

  // Trusted, not checked: a record this app wrote has every required field (see isStoredCharacter)
  const retired = RETIRED_FIELDS.filter((field) => field in raw)
  if (Object.keys(patch).length === 0 && retired.length === 0) return raw as Character
  const migrated: StoredCharacter = { ...raw, ...patch }
  for (const field of retired) delete migrated[field]
  return migrated as Character
}

// `unknown`: the parsed contents of a storage key or import file, before any check
export function migrateCharacters(raw: unknown): Character[] {
  return Array.isArray(raw) ? raw.filter(isStoredCharacter).map(migrateCharacter) : []
}
