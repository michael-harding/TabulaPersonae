import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFString, type PDFObject } from "pdf-lib"

import type { AbilityScores, ActionKind, Attack, Character, Equipment, Feature, FeatureKind, Skills, Spell, SpellSlotLevel } from "./character-types"
import { createDefaultCharacter } from "./character-types"
import { makeSizeTrait, makeSpellcastingFeature, parseTypedSave, splitConcentrationDuration } from "./character-utils"

/**
 * What a PDF yields: only the fields the sheet actually held. The grouped fields can be partly
 * filled too (three of the six ability scores), so they are partial as well. mergeWithDefault
 * fills every gap from createDefaultCharacter().
 */
export type ParsedCharacter = Omit<Partial<Character>, "abilityScores" | "savingThrows" | "skills"> & {
  abilityScores?: Partial<AbilityScores>
  savingThrows?: Partial<Character["savingThrows"]>
  skills?: Partial<Skills>
}

// --- Primitive parsers (exported for unit tests) ---

export function parseIntField(value: string | undefined): number {
  if (!value) return 0
  const cleaned = value.replace(/[^\d-]/g, "")
  const n = parseInt(cleaned, 10)
  return isNaN(n) ? 0 : n
}

/**
 * What a weapon's typed attack bonus makes its attack. A modifier ("+5", "-1", "+0") is a custom
 * attack bonus, as entered. A save ("DC 13 DEX") is a save with that custom DC. Anything else ("DC 13"
 * with no ability, "1d20+5") is no value either can hold without guessing, so it is kept as written,
 * in the card's highlights. A blank one makes no attack roll.
 */
export function parseWeaponAttackField(raw: string | undefined): Pick<Attack, "attackRoll" | "attackAbility" | "attackBonus" | "saveAbility" | "saveDCAbility" | "saveDC" | "highlights"> {
  const value = raw?.trim() ?? ""
  if (!value) return {}
  // A minus sign may be the typographic one (U+2212)
  const modifier = /^([+\-\u2212]?)\s*(\d+)$/.exec(value)
  if (modifier) {
    const magnitude = Number(modifier[2])
    return { attackRoll: true, attackAbility: "custom", attackBonus: modifier[1] && modifier[1] !== "+" && magnitude ? -magnitude : magnitude }
  }
  const save = parseTypedSave(value)
  if (save) return { saveAbility: save.saveAbility, saveDCAbility: "custom", saveDC: save.saveDC }
  return { highlights: value }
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

// Splits text on === HEADING === lines. The first element has heading: null if there is
// content before the first heading. Used by parseProficienciesLang, parseFeaturesTraitsText,
// and parseActionsText so section-splitting logic lives in one place.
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
    // Plain comma/newline list — classify by known D&D language names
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
  // classifyFeatureSection never produces "background" (it has no /BACKGROUND/ case — see
  // Phase 2 plan: teaching the PDF importer to recognize Background sections is a deliberate,
  // separate follow-up), so this mapping is intentionally partial rather than exhaustive over FeatureKind.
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

// Detects an action kind from inline patterns like "• 1 Bonus Action", ": Bonus Action",
// "• Reaction", ": 1 Action", etc. Used to annotate features from their pipe sub-items.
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

    // Items are separated by blank lines within the section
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

/**
 * A spell's DURATION column, where concentration is written into the text ("Concentration up to 10
 * minutes"): read as the concentration setting and the duration without it ("up to 10 minutes").
 */
export function parseSpellDuration(text: string): Pick<Spell, "duration" | "concentration"> {
  const { concentration, duration } = splitConcentrationDuration(text)
  return concentration ? { duration, concentration } : { duration }
}

/**
 * A spell's SAVE/HIT column: "DEX 15" is a save, kept as its ability (the DC is the character's,
 * calculated live); "+7" is a spell attack roll. Anything else is kept as written.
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

// --- D&D Beyond PDF-specific helpers ---

// D&D Beyond embeds long text as hex-encoded UTF-16 strings starting with FEFF (BOM).
// This also handles the "FEFF2022" pattern for bullet/proficiency markers.
export function decodeDndbeyondHexString(raw: string): string {
  const cleanHex = raw.replace(/[\s\n]/g, "")
  if (!/^[0-9A-Fa-f]+$/i.test(cleanHex) || cleanHex.length < 4 || cleanHex.length % 2 !== 0) return raw
  if (!cleanHex.toUpperCase().startsWith("FEFF")) return raw

  const bytes: number[] = []
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes.push(parseInt(cleanHex.slice(i, i + 2), 16))
  }

  // Skip BOM (first 2 bytes), decode UTF-16 BE pairs
  let result = ""
  for (let i = 2; i < bytes.length - 1; i += 2) {
    const code = (bytes[i] << 8) | bytes[i + 1]
    if (code > 0) result += String.fromCharCode(code)
  }
  return result
}

// Returns the decoded display value of a field (handles FEFF hex encoding).
// PDF text fields store line breaks as literal "\n" (two chars) — normalize to real newline.
function decodeValue(raw: string): string {
  if (!raw) return ""
  const decoded = decodeDndbeyondHexString(raw)
  return decoded.replace(/\\n/g, "\n").replace(/\\r/g, "")
}

// A proficiency field is "marked" when it has any non-empty content after decoding.
// D&D Beyond uses "P" for proficiency, "E" for expertise, or a bullet character (FEFF2022).
function isProficient(raw: string): boolean {
  return decodeValue(raw).trim().length > 0
}

// A checkbox's value is the name of its "on" state when ticked (/Inspired for Heroic Inspiration,
// /Yes for most others) and /Off, or no value at all, when not.
function isCheckboxOn(raw: string): boolean {
  const state = decodeValue(raw).trim()
  return state.length > 0 && state.toLowerCase() !== "off"
}

function isExpertise(raw: string): boolean {
  const decoded = decodeValue(raw).trim().toUpperCase()
  return decoded === "E" || decoded === "★"
}

// Parse "N Slots OO..." → { total: N, used: (N - count of 'O') }
function parseSpellSlotHeader(raw: string): { total: number; used: number } | null {
  if (!raw) return null
  const match = /(\d+)\s+Slots?\s*([O○●]*)/i.exec(raw)
  if (!match) return null
  const total = parseInt(match[1], 10)
  const openCount = (match[2].match(/O/gi) ?? []).length
  return { total, used: Math.max(0, total - openCount) }
}

// Parse "N lb." → N (0 for "--" or blank)
function parseWeight(raw: string): number {
  if (!raw || raw.trim() === "--") return 0
  const match = /(\d+(?:\.\d+)?)/.exec(raw)
  return match ? parseFloat(match[1]) : 0
}

export function mapFieldsToCharacter(fields: Record<string, string | boolean>): ParsedCharacter {
  const result: ParsedCharacter = {}
  const f = (key: string): string => {
    const raw = fields[key]
    return typeof raw === "string" ? decodeValue(raw).trim() : ""
  }

  // --- Identity ---
  // CharacterName may include "[player: Michael]" suffix — strip it
  const rawName = f("CharacterName")
  const nameMatch = rawName.match(/^(.*?)\s*\[player:/i)
  const characterName = nameMatch ? nameMatch[1].trim() : rawName
  if (characterName) result.name = characterName

  // "CLASS  LEVEL" has a double space; trim normalizes the key on extraction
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

  // --- Ability scores ---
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

  // --- Saving throws ---
  // D&D Beyond uses "StrProf", "DexProf", etc. — non-empty = proficient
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

  // --- Skills ---
  // D&D Beyond uses "AthleticsProf", "AcrobaticsProf", etc.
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

  // --- Combat stats ---
  const ac = f("AC")
  if (ac) result.armorClass = parseIntField(ac)

  const initiative = f("Init")
  if (initiative) result.initiative = parseIntField(initiative)

  const speed = f("Speed")
  if (speed) result.speed = parseSpeedField(speed)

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

  // "Total" is the hit dice field (e.g. "2d10")
  const hitDice = f("Total")
  if (hitDice) result.hitDice = hitDice

  // --- Weapon attacks ---
  // First weapon uses "Wpn Name", subsequent use "Wpn Name 2", "Wpn Name 3", etc.
  const attacks: Attack[] = []
  const weaponSlots = [
    { name: "Wpn Name", atk: "Wpn1 AtkBonus", dmg: "Wpn1 Damage", notes: "Wpn Notes 1" },
    { name: "Wpn Name 2", atk: "Wpn2 AtkBonus", dmg: "Wpn2 Damage", notes: "Wpn Notes 2" },
    { name: "Wpn Name 3", atk: "Wpn3 AtkBonus", dmg: "Wpn3 Damage", notes: "Wpn Notes 3" },
    { name: "Wpn Name 4", atk: "Wpn4 AtkBonus", dmg: "Wpn4 Damage", notes: "Wpn Notes 4" },
    { name: "Wpn Name 5", atk: "Wpn5 AtkBonus", dmg: "Wpn5 Damage", notes: "Wpn Notes 5" },
    { name: "Wpn Name 6", atk: "Wpn6 AtkBonus", dmg: "Wpn6 Damage", notes: "Wpn Notes 6" },
  ]
  for (const slot of weaponSlots) {
    const wpnName = f(slot.name)
    if (!wpnName) continue
    const { damage, damageType } = parseDamageTypeField(f(slot.dmg))
    const notesText = f(slot.notes)
    attacks.push({
      id: crypto.randomUUID(),
      name: wpnName,
      type: "attack",
      ...parseWeaponAttackField(f(slot.atk)),
      damage,
      damageType,
      description: notesText,
    })
  }
  if (attacks.length > 0) result.attacks = attacks

  // --- Coins ---
  const coinEntries: Array<[string, keyof NonNullable<Character["coins"]>]> = [
    ["CP", "cp"], ["SP", "sp"], ["EP", "ep"], ["GP", "gp"], ["PP", "pp"],
  ]
  const coins: Partial<NonNullable<Character["coins"]>> = {}
  for (const [key, coinKey] of coinEntries) {
    const raw = f(key)
    if (raw != null && raw !== "") coins[coinKey] = parseIntField(raw)
  }
  if (Object.keys(coins).length > 0) result.coins = coins as NonNullable<Character["coins"]>

  // --- Equipment ---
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
  if (equipment.length > 0) result.equipment = equipment

  // --- Proficiencies & Languages ---
  const profLang = f("ProficienciesLang")
  if (profLang) {
    const { languages, otherProficiencies } = parseProficienciesLang(profLang)
    result.languages = languages
    result.otherProficiencies = otherProficiencies
  }

  // --- Features (pages 1–3) ---
  // FeaturesTraits1/2/3 are one continuous text split across PDF pages; concatenate before parsing.
  // Actions1/2 likewise.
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

  // --- Biography (page 3) ---
  const bioEntries: Array<[string, keyof Pick<Character, "age" | "height" | "weight" | "eyes" | "skin" | "hair" | "alignment" | "appearance" | "alliesAndOrganizations" | "personalityTraits" | "ideals" | "bonds" | "flaws" | "backstory">]> = [
    ["AGE", "age"], ["HEIGHT", "height"], ["WEIGHT", "weight"],
    ["EYES", "eyes"], ["SKIN", "skin"], ["HAIR", "hair"],
    ["ALIGNMENT", "alignment"],
    ["Appearance", "appearance"],
    ["AlliesOrganizations", "alliesAndOrganizations"],
    // D&D Beyond has trailing space on "PersonalityTraits " — handled by trimming in extractPdfFields
    ["PersonalityTraits", "personalityTraits"],
    ["Ideals", "ideals"], ["Bonds", "bonds"],
    ["Flaws", "flaws"], ["Backstory", "backstory"],
  ]
  for (const [pdfKey, charKey] of bioEntries) {
    const val = f(pdfKey)
    if (val) result[charKey] = val
  }
  // Size is granted by a Species Trait, so the sheet's size becomes one
  const size = f("SIZE")
  if (size) {
    result.speciesTraits = [...(result.speciesTraits ?? []), makeSizeTrait(size, "Grants this character's size, from the imported character sheet.")]
  }

  // --- Spellcasting (page 4) ---
  const spellcastingClass = f("spellCastingClass0")
  if (spellcastingClass) result.spellcastingClass = spellcastingClass

  const spellcastingAbility = parseSpellcastingAbility(f("spellCastingAbility0"))
  if (spellcastingAbility) result.spellcastingAbility = spellcastingAbility

  // Parse spell slots from section headers: "2 Slots OO". The spellcasting ability and the slots are
  // given by a Spellcasting class feature, so the sheet's become one, from the sheet's level on.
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
    result.classFeatures = [
      ...(result.classFeatures ?? []),
      makeSpellcastingFeature(
        { spellcastingAbility: spellcastingAbility || undefined, spellSlots: hasSlots ? slotTotals : undefined },
        result.level ?? 1,
        "Grants this character's spellcasting ability and spell slots, from the imported character sheet. Add a level for each change in your class's spell slot table.",
      ),
    ]
    if (Object.keys(spentSlots).length > 0) result.spentSpellSlots = spentSlots
  }

  // Parse individual spells
  const spells: Spell[] = []
  // Determine level ranges from section headers
  const levelBySpellIndex: Record<number, number> = {}
  let currentLevel = 0
  for (let i = 0; i <= 49; i++) {
    // Check if there's a section header before this spell
    const header = f(`spellHeader${i}`)
    if (header) {
      const levelMatch = header.match(/(\d+)(?:st|nd|rd|th)?\s*LEVEL/i)
      currentLevel = levelMatch ? parseInt(levelMatch[1], 10) : 0
    }
    levelBySpellIndex[i] = currentLevel
    const spellName = f(`spellName${i}`)
    if (!spellName) continue
    const preparedRaw = f(`spellPrepared${i}`)
    const prepared = preparedRaw.trim().toUpperCase() === "P"
    spells.push({
      id: crypto.randomUUID(),
      name: spellName,
      level: levelBySpellIndex[i],
      school: "",
      castingTime: normalizeCastingTime(f(`spellCastingTime${i}`)),
      range: f(`spellRange${i}`),
      components: f(`spellComponents${i}`),
      ...parseSpellDuration(f(`spellDuration${i}`)),
      ...parseSpellSaveHit(f(`spellSaveHit${i}`)),
      description: f(`spellNotes${i}`),
      prepared,
      known: true,
    })
  }
  if (spells.length > 0) result.spells = spells

  // --- Heroic Inspiration ---
  const inspirationRaw = fields["Inspiration"] as string | undefined
  if (inspirationRaw != null) result.heroicInspiration = isCheckboxOn(inspirationRaw)

  return result
}

// --- Merge helpers ---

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

// --- PDF field extraction via Widget annotations ---
// D&D Beyond exports PDFs with character data stored in Widget annotations (not AcroForm).
// The /V key on each Widget annotation contains the field value.

// The text of a field's name or value. D&D Beyond writes both as PDF strings; a checkbox's value
// is a PDF name instead (/Inspired, /Off). No other PDF object type holds text this parser reads.
// A hex string is returned as its raw hex digits, not decoded: decodeDndbeyondHexString does that.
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
