import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFString, type PDFObject } from "pdf-lib"

import type { AbilityScores, ActionKind, Character, Equipment, Feature, FeatureEffects, FeatureKind, FeatureTypeValue, Skills, Spell, SpellSlotLevel } from "./character-types"
import { createDefaultCharacter } from "./character-types"
import { ABILITY_KEYS, CREATURE_TYPES, getAbilityModifier, getProficiencyBonus, makeSizeTrait, makeSpellcastingFeature, parseTypedSave, SENSE_LABELS, SENSE_TYPES, splitConcentrationDuration } from "./character-utils"

/** Holds only the fields the sheet had. mergeWithDefault fills the gaps. */
export type ParsedCharacter = Omit<Partial<Character>, "abilityScores" | "savingThrows" | "skills"> & {
  abilityScores?: Partial<AbilityScores>
  savingThrows?: Partial<Character["savingThrows"]>
  skills?: Partial<Skills>
}

export function parseIntField(value: string | undefined): number {
  if (!value) return 0
  const cleaned = value.replace(/[^\d-]/g, "")
  const n = parseInt(cleaned, 10)
  return isNaN(n) ? 0 : n
}

/**
 * The attack bonus column of a weapon row. Text that can be neither a bonus nor a save without guessing
 * ("DC 13" with no ability, "1d20+5") is returned as a note.
 */
export function parseWeaponAttackField(raw: string | undefined): { bonus?: number; save?: NonNullable<ReturnType<typeof parseTypedSave>>; note?: string } {
  const value = raw?.trim() ?? ""
  if (!value) return {}
  // A minus sign may be the typographic one (U+2212)
  const modifier = /^([+\-\u2212]?)\s*(\d+)$/.exec(value)
  if (modifier) {
    const magnitude = Number(modifier[2])
    return { bonus: modifier[1] && modifier[1] !== "+" && magnitude ? -magnitude : magnitude }
  }
  const save = parseTypedSave(value)
  return save ? { save } : { note: value }
}

interface WeaponRow {
  name: string
  attack: string
  damage: string
  notes: string
}

// "Simple, Finesse, Thrown, Range (20/60)"
function weaponRangeFromNotes(notes: string): string {
  const range = /range\s*\(?\s*(\d+\s*\/\s*\d+)/i.exec(notes)?.[1].replace(/\s/g, "")
  const reach = /\breach\b/i.test(notes) ? "10 ft" : "5 ft"
  if (!range) return reach
  return /\bthrown\b/i.test(notes) ? `${reach}, thrown ${range} ft` : `${range} ft`
}

const TRAILING_MODIFIER = /\s*([+\-\u2212])\s*(\d+)$/

function trailingModifier(damage: string): number {
  const [, sign, magnitude] = TRAILING_MODIFIER.exec(damage) ?? []
  return Number(magnitude ?? 0) * (sign === "+" ? 1 : -1)
}

/**
 * The sheet gives a weapon's final attack bonus and damage, while the app adds the ability modifier,
 * proficiency and magic bonus itself, so they are taken back out. The notes rarely name the ability, so it is
 * the one that gives the sheet's numbers. Numbers that none gives, such as with Shillelagh or a fighting style,
 * are kept in the highlights.
 */
function weaponFieldsFromRow(
  row: WeaponRow,
  character: Pick<ParsedCharacter, "abilityScores" | "proficiencyBonus" | "level">,
): Pick<Equipment, "type" | "equipped" | "weaponStats" | "highlights" | "description" | "magic" | "requiresAttunement" | "modifiers"> {
  type AttackAbility = NonNullable<Equipment["weaponStats"]>["attackAbility"]
  const { bonus: attackBonus, note } = parseWeaponAttackField(row.attack)
  const { damage, damageType } = parseDamageTypeField(row.damage)
  const strength = getAbilityModifier(character.abilityScores?.strength ?? 10)
  const dexterity = getAbilityModifier(character.abilityScores?.dexterity ?? 10)
  const abilityModifiers: Record<AttackAbility, number> = { str: strength, dex: dexterity, finesse: Math.max(strength, dexterity) }
  const magicBonus = Number(/\+([1-3])\b/.exec(row.name)?.[1] ?? 0)
  const proficiencyBonus = character.proficiencyBonus ?? getProficiencyBonus(character.level ?? 1)
  // A blowgun's damage is a number, with no dice
  const isFlatDamage = /^\d+$/.test(damage)
  const damageModifier = trailingModifier(damage)

  const givesSheetNumbers = (ability: AttackAbility) => {
    const bonus = abilityModifiers[ability] + magicBonus
    const givesAttack = attackBonus == null || attackBonus === bonus || attackBonus === bonus + proficiencyBonus
    const givesDamage = !damage || (isFlatDamage ? Number(damage) >= bonus : damageModifier === bonus)
    return givesAttack && givesDamage
  }
  const abilityFromNotes = /\bfinesse\b/i.test(row.notes) ? "finesse" : /\bammunition\b/i.test(row.notes) ? "dex" : "str"
  // Finesse is before Dexterity because a weapon that isn't a bow uses Dexterity by choice
  const matchingAbility = ([abilityFromNotes, "finesse", "dex", "str"] as const).find(givesSheetNumbers)
  const attackAbility = matchingAbility ?? abilityFromNotes
  const addedByApp = abilityModifiers[attackAbility] + magicBonus
  const sheetNumbers = [row.attack && `attack ${row.attack}`, row.damage && `damage ${row.damage}`].filter(Boolean).join(", ")
  const highlights = matchingAbility ? note : `Imported sheet: ${sheetNumbers}`
  return {
    type: "weapon",
    equipped: true,
    weaponStats: {
      damage: isFlatDamage ? String(Math.max(0, Number(damage) - addedByApp)) : damage.replace(TRAILING_MODIFIER, ""),
      damageType,
      weaponRange: weaponRangeFromNotes(row.notes),
      attackAbility,
      proficient: attackBonus == null || attackBonus - addedByApp >= proficiencyBonus,
    },
    ...(highlights ? { highlights } : {}),
    description: row.notes,
    ...(magicBonus > 0 ? { magic: true, requiresAttunement: false, modifiers: { weaponBonus: magicBonus } } : {}),
  }
}

/**
 * The app calculates a feature's attack bonus but uses its damage as entered, so the damage keeps the sheet's
 * total.
 */
function unarmedStrikeTrait(row: WeaponRow, character: Pick<ParsedCharacter, "abilityScores" | "proficiencyBonus" | "level">): Feature {
  const { bonus, note } = parseWeaponAttackField(row.attack)
  const damageFields = parseDamageTypeField(row.damage)
  const proficiencyBonus = character.proficiencyBonus ?? getProficiencyBonus(character.level ?? 1)
  const abilityModifier = (ability: keyof AbilityScores) => getAbilityModifier(character.abilityScores?.[ability] ?? 10)
  // With no dice, the damage is 1 + the modifier
  const damageModifier = /^\d+$/.test(damageFields.damage) ? Number(damageFields.damage) - 1 : trailingModifier(damageFields.damage)
  // A Monk's uses Dexterity
  const possibleAbilities = (["strength", "dexterity"] as const).filter((ability) => bonus == null || bonus === abilityModifier(ability) + proficiencyBonus)
  const attackAbility = possibleAbilities.find((ability) => abilityModifier(ability) === damageModifier) ?? possibleAbilities[0]
  return {
    id: crypto.randomUUID(),
    name: row.name,
    description: row.notes || "A melee attack with a punch, kick, head-butt or similar blow.",
    source: "species-trait",
    actionKind: "action",
    range: weaponRangeFromNotes(row.notes),
    attackRoll: true,
    ...(attackAbility ? { attackAbility } : { attackAbility: "custom", attackBonus: bonus }),
    ...damageFields,
    ...(note ? { highlights: note } : {}),
  }
}

export function parseCheckbox(value: string | boolean | undefined): boolean {
  if (typeof value === "boolean") return value
  if (!value) return false
  const lower = value.toLowerCase()
  return lower === "yes" || lower === "on" || lower === "true"
}

export function parseClassLevel(value: string): { class: string; level: number } {
  const trimmed = value.trim()
  if (!trimmed) return { class: "", level: 1 }
  // "Fighter 5 / Wizard 2"
  const classLevels = [...trimmed.matchAll(/\s(\d+)\s*(?:\/|$)/g)].map(([, level]) => Number(level))
  if (classLevels.length > 1) return { class: trimmed, level: classLevels.reduce((total, level) => total + level, 0) }
  const parts = trimmed.split(/\s+/)
  const last = parts[parts.length - 1]
  const n = parseInt(last, 10)
  if (!isNaN(n) && String(n) === last && parts.length > 1) {
    return { class: parts.slice(0, -1).join(" "), level: n }
  }
  return { class: trimmed, level: 1 }
}

export function parseSpeedField(value: string | undefined): number {
  if (!value) return 30
  const match = /(\d+)/.exec(value)
  return match ? parseInt(match[1], 10) : 30
}

export function parseDamageTypeField(value: string | undefined): { damage: string; damageType: string } {
  if (!value?.trim()) return { damage: "", damageType: "" }
  const trimmed = value.trim()
  const lastSpace = trimmed.lastIndexOf(" ")
  if (lastSpace === -1) return { damage: trimmed, damageType: "" }
  return { damage: trimmed.slice(0, lastSpace), damageType: trimmed.slice(lastSpace + 1) }
}

// The first element's heading is null when there is content before the first heading
export function splitIntoSections(text: string): Array<{ heading: string | null; content: string }> {
  const headingRe = /^===\s*(.+?)\s*===\s*$/gm
  const parts = text.split(/^===\s*.+?\s*===\s*$/m)
  const headings = [...text.matchAll(headingRe)].map(m => m[1].trim())
  return parts.map((content, i) => ({
    heading: i === 0 ? null : headings[i - 1],
    content: content.trim(),
  }))
}

export function parseProficienciesLang(value: string | undefined): { languages: string[]; otherProficiencies: string[] } {
  if (!value?.trim()) return { languages: [], otherProficiencies: [] }

  const languages: string[] = []
  const otherProficiencies: string[] = []

  if (/===/.test(value)) {
    // D&D Beyond sectioned format: === LANGUAGES ===, === ARMOR ===, etc.
    for (const { heading, content } of splitIntoSections(value)) {
      if (!content) continue
      const tokens = content.split(/[,\n]/).map(t => t.trim()).filter(Boolean)
      if (heading?.toUpperCase().includes("LANGUAGE")) tokens.forEach(t => languages.push(t))
      else tokens.forEach(t => otherProficiencies.push(t))
    }
  } else {
    // Without sections, only the names tell languages from other proficiencies
    const DND_LANGUAGES = new Set([
      "common", "elvish", "dwarvish", "gnomish", "halfling", "orc",
      "abyssal", "celestial", "draconic", "deep speech", "infernal",
      "primordial", "sylvan", "undercommon", "giant", "goblin",
      "common sign language",
    ])
    const tokens = value.split(/[,\n]/).map(t => t.trim()).filter(Boolean)
    for (const token of tokens) {
      if (DND_LANGUAGES.has(token.toLowerCase())) languages.push(token)
      else otherProficiencies.push(token)
    }
  }

  return { languages, otherProficiencies }
}

function classifyFeatureSection(label: string): FeatureKind | null {
  const u = label.toUpperCase()
  if (/\bFEATS\b/.test(u)) return "feat"
  if (/FEATURE/.test(u)) return "class-feature"
  if (/TRAIT/.test(u) || /SPECIES/.test(u)) return "species-trait"
  return null
}

function extractStarItemName(line: string): string {
  const withoutStar = line.replace(/^\s*\*\s*/, "").trim()
  const bulletIdx = withoutStar.indexOf("•")
  return bulletIdx === -1 ? withoutStar : withoutStar.slice(0, bulletIdx).trim()
}

function buildFeatureDescription(lines: string[]): string {
  return lines
    .map(line => (/^\s*\|/.test(line) ? line.replace(/^\s*\|\s*/, "").trim() : line.trim()))
    .filter(Boolean)
    .join("\n")
}

export function parseFeaturesTraitsText(text: string): {
  classFeatures: Feature[]
  speciesTraits: Feature[]
  feats: Feature[]
} {
  const output = { classFeatures: [] as Feature[], speciesTraits: [] as Feature[], feats: [] as Feature[] }
  // Partial because classifyFeatureSection never returns "background"
  const kindToKey: Partial<Record<FeatureKind, keyof typeof output>> = {
    "class-feature": "classFeatures",
    "species-trait": "speciesTraits",
    "feat": "feats",
  }

  let currentKind: FeatureKind | null = null
  let pendingName: string | null = null
  let pendingLines: string[] = []
  let pendingActionKind: ActionKind | undefined = undefined

  function flush() {
    if (pendingName == null || currentKind == null) return
    const key = kindToKey[currentKind]
    if (!key) return
    const name = pendingName
    const description = buildFeatureDescription(pendingLines)
    const feature: Feature = { id: crypto.randomUUID(), name, description, source: currentKind }
    if (pendingActionKind) feature.actionKind = pendingActionKind
    output[key].push(feature)
    pendingName = null
    pendingLines = []
    pendingActionKind = undefined
  }

  for (const { heading, content } of splitIntoSections(text)) {
    if (heading == null) continue // discard preamble before first ===
    const kind = classifyFeatureSection(heading)
    if (kind != null) {
      flush()
      currentKind = kind
    }
    if (currentKind == null) continue

    for (const line of content.split("\n")) {
      if (/^\s*\*\s+\S/.test(line)) {
        flush()
        pendingName = extractStarItemName(line)
        pendingLines = []
      } else if (pendingName != null) {
        if (/^\s*\|/.test(line) && pendingActionKind == null) {
          const kind = extractActionKind(line)
          if (kind) pendingActionKind = kind
        }
        pendingLines.push(line)
      }
    }
    flush()
  }

  return output
}

// e.g. "• 1 Bonus Action" or ": Reaction"
function extractActionKind(text: string): ActionKind | undefined {
  const m = /(?:•|:)\s*(?:\d+\s+)?(bonus\s+action|action|reaction)\s*(?:\(.*?\))?\s*$/i.exec(text.trim())
  if (!m) return undefined
  const kind = m[1].toLowerCase().replace(/\s+/, " ")
  if (kind === "bonus action") return "bonus-action"
  if (kind === "action") return "action"
  if (kind === "reaction") return "reaction"
  return undefined
}

function classifyActionSection(label: string): ActionKind | "skip" {
  const u = label.toUpperCase()
  if (u.includes("BONUS")) return "bonus-action"
  if (u.includes("REACTION")) return "reaction"
  return "skip"
}

export function parseActionsText(text: string): Feature[] {
  const features: Feature[] = []

  for (const { heading, content } of splitIntoSections(text)) {
    if (heading == null) continue
    const actionKind = classifyActionSection(heading)
    if (actionKind === "skip") continue

    const blocks = content.split(/\n\n+/).map(b => b.trim()).filter(Boolean)
    for (const block of blocks) {
      const lines = block.split("\n").map(l => l.trim()).filter(Boolean)
      if (lines.length === 0) continue
      const firstLine = lines[0]
      const bulletIdx = firstLine.indexOf("•")
      const name = bulletIdx === -1 ? firstLine : firstLine.slice(0, bulletIdx).trim()
      if (!name) continue
      const description = lines.slice(1).join("\n")
      features.push({ id: crypto.randomUUID(), name, description, source: "class-feature", actionKind })
    }
  }

  return features
}

const ABILITY_ABBREVIATIONS: Record<string, keyof AbilityScores> = {
  str: "strength", dex: "dexterity", con: "constitution",
  int: "intelligence", wis: "wisdom", cha: "charisma",
}

export function parseSpellcastingAbility(value: string | undefined): keyof AbilityScores | "" {
  if (!value?.trim()) return ""
  const lower = value.trim().toLowerCase()
  const full: Array<keyof AbilityScores> = [
    "strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma",
  ]
  if (full.includes(lower as keyof AbilityScores)) return lower as keyof AbilityScores
  return ABILITY_ABBREVIATIONS[lower] ?? ""
}

/** The column writes concentration into the text: "Concentration up to 10 minutes". */
export function parseSpellDuration(text: string): Pick<Spell, "duration" | "concentration"> {
  const { concentration, duration } = splitConcentrationDuration(text)
  return concentration ? { duration, concentration } : { duration }
}

/**
 * "DEX 15" keeps only its ability, since the DC is calculated from the character. "+7" is an attack roll.
 * Anything else is kept as written.
 */
export function parseSpellSaveHit(raw: string | undefined): Pick<Spell, "attackRoll" | "attackSave"> {
  const value = raw?.trim() ?? ""
  if (!value || value === "--") return {}
  const save = value.match(/^(str|dex|con|int|wis|cha)\b/i)
  if (save) return { attackSave: save[1].toUpperCase() }
  if (/^[+-]\d+$/.test(value)) return { attackRoll: true }
  return { attackSave: value }
}

export function normalizeCastingTime(raw: string): string {
  const t = raw.trim().toLowerCase()
  if (!t) return raw
  if (/^(1\s*)?b(onus)?\s*a(ction)?$/.test(t) || t === "ba") return "1 bonus action"
  if (/^(1\s*)?r(eaction)?$/.test(t)) return "1 reaction"
  if (/^(1\s*)?a(ction)?$/.test(t)) return "1 action"
  return raw
}

export function countCheckedDeathSaves(fields: Record<string, string | boolean>, prefix: string): number {
  let count = 0
  for (let i = 1; i <= 3; i++) {
    if (parseCheckbox(fields[`${prefix} ${i}`])) count++
  }
  return count
}

// D&D Beyond embeds long text as hex-encoded UTF-16 starting with FEFF (the BOM)
export function decodeDndbeyondHexString(raw: string): string {
  const cleanHex = raw.replace(/[\s\n]/g, "")
  if (!/^[0-9A-Fa-f]+$/i.test(cleanHex) || cleanHex.length < 4 || cleanHex.length % 2 !== 0) return raw
  if (!cleanHex.toUpperCase().startsWith("FEFF")) return raw

  const bytes: number[] = []
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes.push(parseInt(cleanHex.slice(i, i + 2), 16))
  }

  // Skips the BOM
  let result = ""
  for (let i = 2; i < bytes.length - 1; i += 2) {
    const code = (bytes[i] << 8) | bytes[i + 1]
    if (code > 0) result += String.fromCharCode(code)
  }
  return result
}

// PDF text fields store a line break as the two characters "\n", and put a backslash before a bracket
function decodeValue(raw: string): string {
  if (!raw) return ""
  const decoded = decodeDndbeyondHexString(raw)
  return decoded.replace(/\\([nr()\\])/g, (_, escaped: string) => ({ n: "\n", r: "" })[escaped] ?? escaped)
}

// D&D Beyond marks it with "P", "E" (expertise) or a bullet
function isProficient(raw: string): boolean {
  return decodeValue(raw).trim().length > 0
}

// A ticked checkbox holds the name of its "on" state (/Inspired, /Yes), and an unticked one /Off or nothing
function isCheckboxOn(raw: string): boolean {
  const state = decodeValue(raw).trim()
  return state.length > 0 && state.toLowerCase() !== "off"
}

function isExpertise(raw: string): boolean {
  const decoded = decodeValue(raw).trim().toUpperCase()
  return decoded === "E" || decoded === "★"
}

// In "4 Slots OO", each O is a slot not yet spent
function parseSpellSlotHeader(raw: string): { total: number; used: number } | null {
  if (!raw) return null
  const match = /(\d+)\s+Slots?\s*([O○●]*)/i.exec(raw)
  if (!match) return null
  const total = parseInt(match[1], 10)
  const openCount = (match[2].match(/O/gi) ?? []).length
  return { total, used: Math.max(0, total - openCount) }
}

function parseWeight(raw: string): number {
  if (!raw || raw.trim() === "--") return 0
  const match = /(\d+(?:\.\d+)?)/.exec(raw)
  return match ? parseFloat(match[1]) : 0
}

function makeGrantingFeature(name: string, featureType: FeatureTypeValue, source: FeatureKind, effects: FeatureEffects, granted: string): Feature {
  return {
    id: crypto.randomUUID(),
    name,
    description: `Grants this character's ${granted}, from the imported character sheet.`,
    source,
    featureType,
    levelEffects: [{ level: 1, effects }],
  }
}

function isTextOnly(feature: Feature): boolean {
  return !feature.featureType && !feature.actionKind
}

/**
 * The sheet often lists the granting feature as well, but only as text. That one then gets the effects, as
 * adding the grant would show the feature twice.
 */
function withGrant(features: Feature[] | undefined, grant: Feature, name = new RegExp(`^${grant.name}$`, "i")): Feature[] {
  const listed = features?.find((feature) => isTextOnly(feature) && name.test(feature.name))
  if (!features || !listed) return [...(features ?? []), grant]
  const { featureType, levelEffects } = grant
  return features.map((feature) =>
    feature === listed ? { ...feature, description: feature.description || grant.description, featureType, levelEffects } : feature,
  )
}

function abilityScoreIncreases(description: string): Partial<AbilityScores> {
  const increases: Partial<AbilityScores> = {}
  const toEach = /\byour ability scores each increase by (\d+)/i.exec(description)?.[1]
  for (const ability of ABILITY_KEYS) {
    const amount = new RegExp(`\\b${ability} score increases by (\\d+)`, "i").exec(description)?.[1] ?? toEach
    if (amount) increases[ability] = Number(amount)
  }
  return increases
}

// The text alone doesn't tell these from a feature whose bonus stays the same at every level
const HP_PER_LEVEL_FEATURES = /^(?:tough|dwarven toughness)$/i

/**
 * The sheet gives the total for the character's level ("Your HP maximum increases by 18."), and the app a bonus
 * per level. A sentence that goes on, even on the next line, may add a condition or give another amount, so it
 * is left as text.
 */
function withMaxHpBonus(feature: Feature, characterLevel: number): Feature {
  if (!isTextOnly(feature) || !HP_PER_LEVEL_FEATURES.test(feature.name)) return feature
  // With the m flag, $ is the end of a line, and (?![^]) the end of the text
  const total = Number(/^your (?:hp|hit points?) maximum increases by (\d+)(?:\.$|(?![^]))/im.exec(feature.description)?.[1] ?? 0)
  if (!total || total % characterLevel !== 0) return feature
  return { ...feature, featureType: "Max HP Bonus", levelEffects: [{ level: 1, effects: { hpBonusPerLevel: total / characterLevel } }] }
}

interface SpellRow {
  spell: Spell
  /** The class or feature that gives the spell, e.g. "Paladin’s Smite (Always Prepared)". */
  source: string
  notes: string
}

const ALWAYS_PREPARED_SUFFIX = /\s*\(always prepared\)$/i

function withSpellsGranted(feature: Feature, rows: SpellRow[]): Feature {
  const describedAsPrepared = /\balways have\b[^.]*\bprepared\b/i.test(feature.description)
  // A tier has one setting for all its spells, so spells that differ go in separate tiers
  const tiers = new Map<string, FeatureEffects>()
  let rechargeOn: Feature["rechargeOn"]
  for (const spell of new Set(rows.map((row) => row.spell))) {
    const spellRows = rows.filter((row) => row.spell === spell)
    // "1/LR, 30 ft. Cube, V/S/M"
    const freeCastByRow = spellRows.map((row) => /(?:^|,\s*)(\d+)\/(LR|SR)\b/.exec(row.notes))
    const freeCast = freeCastByRow.find((match) => match != null)
    const hasSlotCastRow = freeCast != null && freeCastByRow.some((match) => match == null)
    const freeCasts = Number(freeCast?.[1] ?? 0)
    if (freeCast) rechargeOn ??= freeCast[2] === "SR" ? "short-rest" : "long-rest"
    const usesSlots = spell.level > 0 && (describedAsPrepared || hasSlotCastRow || spellRows.some((row) => ALWAYS_PREPARED_SUFFIX.test(row.source)))
    const key = `${usesSlots}:${freeCasts}`
    tiers.set(key, {
      grantedSpellIds: [...(tiers.get(key)?.grantedSpellIds ?? []), spell.id],
      ...(usesSlots ? { grantedSpellsUseSlots: true } : {}),
      ...(freeCasts ? { grantedSpellsFreeCasts: freeCasts } : {}),
    })
  }
  return {
    ...feature,
    featureType: "Granted Spells",
    levelEffects: [...tiers.values()].map((effects) => ({ level: 1, effects })),
    ...(rechargeOn ? { rechargeOn } : {}),
  }
}

// "1 / Long Rest • Special" or "Lay On Hands: Healing Pool: 10 / Long Rest • 1 Bonus Action"
const LIMITED_USES = /^(?:.*:\s*)?(\d+)\s*\/\s*(short|long) rest\s*(?:•|$)/im

/** Only an action can have limited uses, so a feature that is no other kind of action becomes "other". */
function withLimitedUses(feature: Feature): Feature {
  if (!isTextOnly(feature) && !feature.actionKind) return feature
  const [, uses, rest] = LIMITED_USES.exec(feature.description) ?? []
  if (!Number(uses)) return feature
  return {
    ...feature,
    actionKind: feature.actionKind ?? "other",
    maxUses: Number(uses),
    rechargeOn: rest.toLowerCase() === "short" ? "short-rest" : "long-rest",
  }
}

/** Must come after everything that reads the sheet's ability scores, as it lowers them. */
function applySpeciesTraitText(character: ParsedCharacter): void {
  const abilityScores = { ...character.abilityScores }
  // Never set to undefined, which would replace the default traits in mergeWithDefault
  character.speciesTraits &&= character.speciesTraits.map((trait) => {
    if (!isTextOnly(trait)) return trait
    if (/^creature type$/i.test(trait.name)) {
      // The first one named: "Your creature type is Undead, rather than Humanoid."
      const named = new RegExp(`\\b(?:${CREATURE_TYPES.join("|")})\\b`, "i").exec(trait.description)?.[0].toLowerCase()
      const creatureType = CREATURE_TYPES.find((type) => type.toLowerCase() === named)
      return creatureType ? { ...trait, featureType: "Creature Type", levelEffects: [{ level: 1, effects: { creatureType } }] } : trait
    }
    if (/^ability score increase$/i.test(trait.name)) {
      const increases = abilityScoreIncreases(trait.description)
      const abilities = ABILITY_KEYS.filter((ability) => increases[ability] != null)
      if (abilities.length === 0 || abilities.some((ability) => abilityScores[ability] == null)) return trait
      // The sheet's scores already include the increase, which the app adds itself
      for (const ability of abilities) abilityScores[ability] = (abilityScores[ability] ?? 0) - (increases[ability] ?? 0)
      return { ...trait, featureType: "Ability Scores", levelEffects: [{ level: 1, effects: { abilityScores: increases } }] }
    }
    return trait
  })
  if (character.abilityScores) character.abilityScores = abilityScores
}

/** The fields must be in the order they have on the sheet. */
export function mapFieldsToCharacter(fields: Record<string, string | boolean>): ParsedCharacter {
  const result: ParsedCharacter = {}
  const f = (key: string): string => {
    const raw = fields[key]
    return typeof raw === "string" ? decodeValue(raw).trim() : ""
  }

  // May have a "[player: Name]" suffix
  const rawName = f("CharacterName")
  const nameMatch = rawName.match(/^(.*?)\s*\[player:/i)
  const characterName = nameMatch ? nameMatch[1].trim() : rawName
  if (characterName) result.name = characterName

  // D&D Beyond's field name has a double space
  const classLevel = f("CLASS  LEVEL") || f("CLASS LEVEL")
  if (classLevel) {
    const parsed = parseClassLevel(classLevel)
    if (parsed.class) result.class = parsed.class
    result.level = parsed.level
  }

  const race = f("RACE")
  if (race) result.race = race

  const background = f("BACKGROUND")
  if (background) result.background = background

  const alignment = f("ALIGNMENT")
  if (alignment) result.alignment = alignment

  const xp = f("EXPERIENCE POINTS")
  if (xp) result.experiencePoints = parseIntField(xp)

  const abilityEntries: Array<[string, keyof AbilityScores]> = [
    ["STR", "strength"], ["DEX", "dexterity"], ["CON", "constitution"],
    ["INT", "intelligence"], ["WIS", "wisdom"], ["CHA", "charisma"],
  ]
  const abilityScores: Partial<AbilityScores> = {}
  for (const [key, ability] of abilityEntries) {
    const val = f(key)
    if (val) abilityScores[ability] = parseIntField(val)
  }
  if (Object.keys(abilityScores).length > 0) result.abilityScores = abilityScores

  // Any content at all means proficient
  const stProfMap: Array<[string, keyof AbilityScores]> = [
    ["StrProf", "strength"], ["DexProf", "dexterity"], ["ConProf", "constitution"],
    ["IntProf", "intelligence"], ["WisProf", "wisdom"], ["ChaProf", "charisma"],
  ]
  const savingThrows: Partial<Record<keyof AbilityScores, boolean>> = {}
  for (const [key, ability] of stProfMap) {
    const raw = fields[key] as string | undefined
    if (raw != null) savingThrows[ability] = isProficient(raw)
  }
  if (Object.keys(savingThrows).length > 0) result.savingThrows = savingThrows

  const PDF_SKILL_PROF_MAP: Record<string, keyof Skills> = {
    AcrobaticsProf: "acrobatics",
    AnimalHandlingProf: "animalHandling",
    ArcanaProf: "arcana",
    AthleticsProf: "athletics",
    DeceptionProf: "deception",
    HistoryProf: "history",
    InsightProf: "insight",
    IntimidationProf: "intimidation",
    InvestigationProf: "investigation",
    MedicineProf: "medicine",
    NatureProf: "nature",
    PerceptionProf: "perception",
    PerformanceProf: "performance",
    PersuasionProf: "persuasion",
    ReligionProf: "religion",
    SleightOfHandProf: "sleightOfHand",
    StealthProf: "stealth",
    SurvivalProf: "survival",
  }
  const defaultSkill = { proficient: false, expertise: false }
  const skills: Skills = {
    acrobatics: { ...defaultSkill }, animalHandling: { ...defaultSkill }, arcana: { ...defaultSkill },
    athletics: { ...defaultSkill }, deception: { ...defaultSkill }, history: { ...defaultSkill },
    insight: { ...defaultSkill }, intimidation: { ...defaultSkill }, investigation: { ...defaultSkill },
    medicine: { ...defaultSkill }, nature: { ...defaultSkill }, perception: { ...defaultSkill },
    performance: { ...defaultSkill }, persuasion: { ...defaultSkill }, religion: { ...defaultSkill },
    sleightOfHand: { ...defaultSkill }, stealth: { ...defaultSkill }, survival: { ...defaultSkill },
  }
  let hasAnySkill = false
  for (const [pdfKey, skillKey] of Object.entries(PDF_SKILL_PROF_MAP)) {
    const raw = fields[pdfKey] as string | undefined
    if (raw != null) {
      skills[skillKey] = { proficient: isProficient(raw), expertise: isExpertise(raw) }
      hasAnySkill = true
    }
  }
  if (hasAnySkill) result.skills = skills

  const ac = f("AC")
  if (ac) result.armorClass = parseIntField(ac)

  const initiative = f("Init")
  if (initiative) result.initiative = parseIntField(initiative)

  const speed = f("Speed")
  if (/\d/.test(speed)) result.speed = parseSpeedField(speed)

  const profBonus = f("ProfBonus")
  if (profBonus) result.proficiencyBonus = parseIntField(profBonus)

  const hp: Partial<Character["hitPoints"]> = {}
  const maxHP = f("MaxHP")
  if (maxHP) hp.maximum = parseIntField(maxHP)
  const currentHP = f("CurrentHP")
  if (currentHP) hp.current = parseIntField(currentHP)
  else if (hp.maximum != null) hp.current = hp.maximum
  const tempHP = f("TempHP")
  if (tempHP && tempHP !== "--") hp.temporary = parseIntField(tempHP)
  if (Object.keys(hp).length > 0) result.hitPoints = hp as Character["hitPoints"]

  // Holds the hit dice, e.g. "2d10", or "5d10+2d6" for several classes
  const hitDice = f("Total")
  const hitDiceTerms = [...hitDice.matchAll(/(\d*)d(\d+)/gi)].map(([, count, size]) => ({ count: Number(count || 1), size: Number(size) }))
  // 0 for dice that differ in size, as a Hit Points feature holds only one
  const hitDiceSize = new Set(hitDiceTerms.map((term) => term.size)).size === 1 ? hitDiceTerms[0].size : 0
  if (hitDiceSize) result.hitDice = `${hitDiceTerms.reduce((total, term) => total + term.count, 0)}d${hitDiceSize}`
  else if (hitDice) result.hitDice = hitDice

  const coinEntries: Array<[string, keyof NonNullable<Character["coins"]>]> = [
    ["CP", "cp"], ["SP", "sp"], ["EP", "ep"], ["GP", "gp"], ["PP", "pp"],
  ]
  const coins: Partial<NonNullable<Character["coins"]>> = {}
  for (const [key, coinKey] of coinEntries) {
    const raw = f(key)
    if (raw != null && raw !== "") coins[coinKey] = parseIntField(raw)
  }
  if (Object.keys(coins).length > 0) result.coins = coins as NonNullable<Character["coins"]>

  const equipment: Equipment[] = []
  for (let i = 0; i <= 25; i++) {
    const eqName = f(`Eq Name${i}`)
    if (!eqName) continue
    const qty = parseIntField(f(`Eq Qty${i}`)) || 1
    const weight = parseWeight(f(`Eq Weight${i}`))
    equipment.push({
      id: crypto.randomUUID(),
      name: eqName,
      quantity: qty,
      weight,
      description: "",
      equipped: false,
      type: "other",
    })
  }

  const profLang = f("ProficienciesLang")
  if (profLang) {
    const { languages, otherProficiencies } = parseProficienciesLang(profLang)
    result.languages = languages
    result.otherProficiencies = otherProficiencies
  }

  // Each set of fields is one continuous text split across PDF pages
  const allClassFeatures: Feature[] = []
  const allSpeciesTraits: Feature[] = []
  const allFeats: Feature[] = []

  const featuresText = [f("FeaturesTraits1"), f("FeaturesTraits2"), f("FeaturesTraits3")]
    .filter(Boolean).join("\n\n")
  if (featuresText) {
    const parsed = parseFeaturesTraitsText(featuresText)
    allClassFeatures.push(...parsed.classFeatures)
    allSpeciesTraits.push(...parsed.speciesTraits)
    allFeats.push(...parsed.feats)
  }

  if (allClassFeatures.length > 0) result.classFeatures = allClassFeatures
  if (allSpeciesTraits.length > 0) result.speciesTraits = allSpeciesTraits
  if (allFeats.length > 0) result.feats = allFeats

  const bioEntries: Array<[string, keyof Pick<Character, "age" | "height" | "weight" | "eyes" | "skin" | "hair" | "alignment" | "appearance" | "alliesAndOrganizations" | "personalityTraits" | "ideals" | "bonds" | "flaws" | "backstory">]> = [
    ["AGE", "age"], ["HEIGHT", "height"], ["WEIGHT", "weight"],
    ["EYES", "eyes"], ["SKIN", "skin"], ["HAIR", "hair"],
    ["ALIGNMENT", "alignment"],
    ["Appearance", "appearance"],
    ["AlliesOrganizations", "alliesAndOrganizations"],
    // D&D Beyond's name for it has a trailing space, which extractPdfFields trims
    ["PersonalityTraits", "personalityTraits"],
    ["Ideals", "ideals"], ["Bonds", "bonds"],
    ["Flaws", "flaws"], ["Backstory", "backstory"],
  ]
  for (const [pdfKey, charKey] of bioEntries) {
    const val = f(pdfKey)
    if (val) result[charKey] = val
  }
  const size = f("SIZE")
  if (size) {
    result.speciesTraits = withGrant(result.speciesTraits, makeSizeTrait(size, "Grants this character's size, from the imported character sheet."))
  }
  if (result.speed != null) {
    result.speciesTraits = withGrant(result.speciesTraits, makeGrantingFeature("Speed", "Speed", "species-trait", { speed: result.speed }, "walking speed"))
  }
  const senses = f("AdditionalSenses")
  for (const sense of SENSE_TYPES) {
    const range = Number(new RegExp(`${sense}\\s+(\\d+)`, "i").exec(senses)?.[1] ?? 0)
    if (!range) continue
    const grant = makeGrantingFeature(SENSE_LABELS[sense], "Senses", "species-trait", { senses: { [sense]: range } }, sense)
    result.speciesTraits = withGrant(result.speciesTraits, grant, new RegExp(`\\b${sense}\\b`, "i"))
  }

  if (hitDiceSize) {
    result.classFeatures = withGrant(result.classFeatures, makeGrantingFeature("Hit Points", "Hit Points", "class-feature", { hitDiceSize }, "hit die"))
  }

  const spellcastingClass = f("spellCastingClass0")
  if (spellcastingClass) result.spellcastingClass = spellcastingClass

  const spellcastingAbility = parseSpellcastingAbility(f("spellCastingAbility0"))
  if (spellcastingAbility) result.spellcastingAbility = spellcastingAbility

  // Each level's header gives its slots: "2 Slots OO"
  const slotTotals: Partial<Record<SpellSlotLevel, number>> = {}
  const spentSlots: Partial<Record<SpellSlotLevel, number>> = {}
  for (let i = 1; i <= 9; i++) {
    const headerRaw = f(`spellSlotHeader${i}`)
    if (!headerRaw) continue
    const parsed = parseSpellSlotHeader(headerRaw)
    if (parsed && parsed.total > 0) {
      slotTotals[i as SpellSlotLevel] = parsed.total
      if (parsed.used > 0) spentSlots[i as SpellSlotLevel] = parsed.used
    }
  }
  const hasSlots = Object.keys(slotTotals).length > 0
  if (spellcastingAbility || hasSlots) {
    result.classFeatures = withGrant(
      result.classFeatures,
      makeSpellcastingFeature(
        { spellcastingAbility: spellcastingAbility || undefined, spellSlots: hasSlots ? slotTotals : undefined },
        result.level ?? 1,
        "Grants this character's spellcasting ability and spell slots, from the imported character sheet. Add a level for each change in your class's spell slot table.",
      ),
      /^(spellcasting|pact magic)$/i,
    )
    if (Object.keys(spentSlots).length > 0) result.spentSpellSlots = spentSlots
  }

  const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
  const spells: Spell[] = []
  const spellRows: SpellRow[] = []
  // A header's number is unrelated to those of the spells under it (spellHeader3 can come just before
  // spellName20), so only the fields' order on the page gives a spell's level
  let currentLevel = 0
  for (const key of Object.keys(fields)) {
    const value = f(key)
    if (!value) continue
    if (/^spellHeader\d+$/.test(key)) {
      const levelMatch = value.match(/(\d+)(?:st|nd|rd|th)?\s*LEVEL/i)
      currentLevel = levelMatch ? parseInt(levelMatch[1], 10) : 0
      continue
    }
    const i = /^spellName(\d+)$/.exec(key)?.[1]
    if (!i) continue
    const preparedRaw = f(`spellPrepared${i}`)
    const prepared = preparedRaw.trim().toUpperCase() === "P"
    const source = f(`spellSource${i}`)
    const notes = f(`spellNotes${i}`)
    // A feature's spell has one row for its free casts and another for casting it with slots
    const listed = spellRows.find((row) => source && row.source === source && row.spell.level === currentLevel && sameName(row.spell.name, value))
    if (listed) {
      listed.spell.prepared ||= prepared
      spellRows.push({ spell: listed.spell, source, notes })
      continue
    }
    const spell: Spell = {
      id: crypto.randomUUID(),
      name: value,
      level: currentLevel,
      school: "",
      castingTime: normalizeCastingTime(f(`spellCastingTime${i}`)),
      range: f(`spellRange${i}`),
      components: f(`spellComponents${i}`),
      ...parseSpellDuration(f(`spellDuration${i}`)),
      ...parseSpellSaveHit(f(`spellSaveHit${i}`)),
      description: notes,
      prepared,
      known: true,
    }
    spells.push(spell)
    spellRows.push({ spell, source, notes })
  }
  if (spells.length > 0) result.spells = spells

  for (let i = 1; i <= 6; i++) {
    const name = f(i === 1 ? "Wpn Name" : `Wpn Name ${i}`)
    if (!name) continue
    const row: WeaponRow = { name, attack: f(`Wpn${i} AtkBonus`), damage: f(`Wpn${i} Damage`), notes: f(`Wpn Notes ${i}`) }
    // D&D Beyond also lists attack cantrips here, and gives their damage nowhere else
    const spell = spells.find((candidate) => sameName(candidate.name, name))
    if (spell) {
      Object.assign(spell, parseDamageTypeField(row.damage))
      continue
    }
    const { save } = parseWeaponAttackField(row.attack)
    if (save) {
      // No weapon calls for a save instead of an attack roll, so this is something like a breath weapon
      result.classFeatures = [...(result.classFeatures ?? []), {
        id: crypto.randomUUID(),
        name,
        description: row.notes,
        source: "class-feature",
        actionKind: "action",
        ...save,
        saveDCAbility: "custom",
        ...parseDamageTypeField(row.damage),
      }]
      continue
    }
    if (sameName(name, "Unarmed Strike")) {
      result.speciesTraits = [...(result.speciesTraits ?? []), unarmedStrikeTrait(row, result)]
      continue
    }
    const weapon = weaponFieldsFromRow(row, result)
    const listed = equipment.findIndex((item) => item.type === "other" && sameName(item.name, name))
    if (listed >= 0) equipment[listed] = { ...equipment[listed], ...weapon }
    else equipment.push({ id: crypto.randomUUID(), name, quantity: 1, weight: 0, ...weapon })
  }
  if (equipment.length > 0) result.equipment = equipment

  applySpeciesTraitText(result)

  for (const field of ["classFeatures", "speciesTraits", "feats"] as const) {
    result[field] &&= result[field].map((feature) => {
      const rows = spellRows.filter((row) => sameName(row.source.replace(ALWAYS_PREPARED_SUFFIX, ""), feature.name))
      if (isTextOnly(feature) && rows.length > 0) return withSpellsGranted(feature, rows)
      // Uses come first, as only an action can have them and withMaxHpBonus leaves an action alone
      return withMaxHpBonus(withLimitedUses(feature), result.level ?? 1)
    })
  }
  // D&D Beyond lists some headings of the class's rules as features, such as "Proficiencies"
  result.classFeatures &&= result.classFeatures.filter((feature) => feature.description || !isTextOnly(feature))

  const inspirationRaw = fields["Inspiration"] as string | undefined
  if (inspirationRaw != null) result.heroicInspiration = isCheckboxOn(inspirationRaw)

  return result
}

function mergeSkills(defaults: Skills, parsed?: Partial<Skills>): Skills {
  if (!parsed) return defaults
  const result = { ...defaults }
  for (const key of Object.keys(defaults) as Array<keyof Skills>) {
    if (parsed[key]) result[key] = { ...defaults[key], ...parsed[key] }
  }
  return result
}

export function mergeWithDefault(parsed: ParsedCharacter): Character {
  const d = createDefaultCharacter()
  return {
    ...d,
    ...parsed,
    id: crypto.randomUUID(),
    edition: "2024",
    abilityScores: { ...d.abilityScores, ...parsed.abilityScores },
    savingThrows: { ...d.savingThrows, ...parsed.savingThrows },
    skills: mergeSkills(d.skills, parsed.skills),
    hitPoints: { ...d.hitPoints, ...parsed.hitPoints },
    deathSaves: { ...d.deathSaves, ...parsed.deathSaves },
    coins: { ...d.coins, ...parsed.coins } as NonNullable<Character["coins"]>,
  }
}

// D&D Beyond stores the character in Widget annotations, not an AcroForm. Each one's /V key holds the
// field's value.

// A checkbox's value is a PDF name (/Off) rather than a string. A hex string is returned as raw digits, for
// decodeDndbeyondHexString.
function pdfObjectText(object: PDFObject | undefined): string {
  if (object instanceof PDFString || object instanceof PDFHexString) return object.asString()
  if (object instanceof PDFName) return object.decodeText()
  return ""
}

async function extractPdfFields(arrayBuffer: ArrayBuffer | Uint8Array): Promise<Record<string, string>> {
  const doc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true })
  const { context } = doc
  const result: Record<string, string> = {}

  for (let pageIdx = 0; pageIdx < doc.getPageCount(); pageIdx++) {
    const page = doc.getPage(pageIdx)
    const annotsRef = page.node.get(PDFName.of("Annots"))
    if (!annotsRef) continue

    const annots = context.lookup(annotsRef)
    if (!(annots instanceof PDFArray)) continue

    for (let i = 0; i < annots.size(); i++) {
      try {
        const annot = context.lookup(annots.get(i))
        if (!(annot instanceof PDFDict)) continue
        // pdf-lib interns names, so the same name is always the same object
        if (annot.get(PDFName.of("Subtype")) !== PDFName.of("Widget")) continue

        // Trim trailing whitespace from field names (D&D Beyond has inconsistent padding)
        const name = pdfObjectText(annot.get(PDFName.of("T"))).trim()
        if (!name) continue

        result[name] = pdfObjectText(annot.get(PDFName.of("V")))
      } catch { /* skip unreadable annotations */ }
    }
  }

  return result
}

export async function parsePdfBuffer(input: Uint8Array | ArrayBuffer): Promise<ParsedCharacter> {
  const fields = await extractPdfFields(input)
  return mapFieldsToCharacter(fields)
}

export async function parsePdfCharacterSheet(file: File): Promise<ParsedCharacter> {
  const arrayBuffer = await file.arrayBuffer()
  return parsePdfBuffer(arrayBuffer)
}
