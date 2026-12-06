import { AI_IMPORT_PROMPT } from "@/lib/ai-import-prompt"
import { reconcileImportedCharacter } from "@/lib/character-import-reconciliation"
import { migrateCharacter } from "@/lib/character-migrations"
import { createDefaultCharacter, type Character } from "@/lib/character-types"
import {
  allFeatures,
  getEffectiveHitDiceSize,
  getEffectiveSize,
  getEffectiveSpellcastingAbility,
  getEffectiveValue,
  getEntryAttack,
  getEquippedWeaponAttacks,
  getSpellSlots,
  isCalculated,
} from "@/lib/character-utils"
import { REQUIRED_FEATURE_TYPES } from "@/lib/required-features"

/** The prompt's ```json blocks, in order, with each "<random UUID>" filled in as the chatbot is asked to. */
function jsonBlocks(): unknown[] {
  return [...AI_IMPORT_PROMPT.matchAll(/```json\n([\s\S]*?)\n```/g)].map(([, block]) =>
    JSON.parse(block.replaceAll('"<random UUID>"', () => JSON.stringify(crypto.randomUUID()))),
  )
}

/** What the Import dialog's JSON import does to a single character (see sidebar-menu.tsx). */
const importCharacter = (raw: unknown): Character => reconcileImportedCharacter(migrateCharacter(raw))

describe("AI_IMPORT_PROMPT", () => {
  it("has only valid JSON in its code blocks", () => {
    // template, spell slots, spells, equipment, features
    expect(jsonBlocks()).toHaveLength(5)
  })

  // Kept short for a player who reads the prompt
  const NOT_ON_A_PAPER_SHEET = ["highlightImageUrl", "portraitUrl", "portraitShape"]

  it("has a template with every field a new character has, apart from the calculated ones and those no paper sheet has", () => {
    const [template] = jsonBlocks() as [Record<string, unknown>]
    // Left out on purpose: the calculated/custom toggles, which import infers from the sheet's
    // values, slots spent (spellSlots carries them), and the spell DC and attack bonus, which only
    // a spellcaster is asked to add.
    const leftOut = (key: string) =>
      key.startsWith("useCalculated") || ["spentSpellSlots", "spellSaveDC", "spellAttackBonus", ...NOT_ON_A_PAPER_SHEET].includes(key)
    const missing = Object.keys(createDefaultCharacter()).filter((key) => !leftOut(key) && !(key in template))
    expect(missing).toEqual([])
  })

  // The JSON import only takes a file with an id, then gives the character a new one (saveImportedCharacters)
  it("asks the chatbot to make up no id for the character, only for its spells, items and features", () => {
    const template = AI_IMPORT_PROMPT.match(/```json\n([\s\S]*?)\n```/)![1]
    expect(JSON.parse(template.replaceAll('"<random UUID>"', '"x"')).id).toBe("imported")
  })

  it("leaves out the fields no paper sheet has", () => {
    expect(AI_IMPORT_PROMPT).not.toMatch(new RegExp(NOT_ON_A_PAPER_SHEET.join("|")))
  })

  it("imports the template unchanged without error", () => {
    const [template] = jsonBlocks()
    const imported = importCharacter(template)
    expect(getEffectiveHitDiceSize(imported)).toBe(8)
    expect(REQUIRED_FEATURE_TYPES.every((type) =>
      [...(imported.classFeatures ?? []), ...(imported.speciesTraits ?? [])].some((f) => f.featureType === type),
    )).toBe(true)
  })

  describe("a character filled in as the prompt asks", () => {
    function filledIn(): Character {
      const [template, spellSlots, spells, equipment, features] = jsonBlocks() as [Record<string, unknown>, ...unknown[][]]
      const raw = {
        ...template,
        name: "Thorin",
        class: "Fighter",
        level: 5,
        size: "Small",
        abilityScores: { strength: 16, dexterity: 12, constitution: 14, intelligence: 10, wisdom: 10, charisma: 8 },
        // Chain mail, as the sheet's AC
        armorClass: 16,
        proficiencyBonus: 3,
        initiative: 1,
        // 10 + 2 at level 1, then 4 × (6 + 2)
        hitPoints: { current: 30, maximum: 44, temporary: 0 },
        hitDice: "5d10",
        speed: 25,
        senses: { darkvision: 60, blindsight: 0, tremorsense: 0, truesight: 0 },
        spellcastingAbility: "intelligence",
        // 8 + 3 + 0
        spellSaveDC: 11,
        spellAttackBonus: 3,
        spellSlots,
        spells,
        equipment,
        // The examples are all one kind of list here; each keeps its own source
        classFeatures: features,
      }
      return importCharacter(JSON.parse(JSON.stringify(raw)))
    }

    it("gets its hit die, spellcasting ability and spell slots from features made on import", () => {
      const imported = filledIn()
      expect(getEffectiveHitDiceSize(imported)).toBe(10)
      expect(getEffectiveSpellcastingAbility(imported)).toBe("intelligence")
      const slots = getSpellSlots(imported)
      expect(slots[1]).toEqual({ total: 4, used: 1 })
      expect(slots[2]).toEqual({ total: 2, used: 0 })
    })

    it("gets its size from a species trait made on import", () => {
      expect(getEffectiveSize(filledIn()).size).toBe("Small")
    })

    it("keeps none of the fields import has carried over", () => {
      const imported = filledIn()
      expect(imported).not.toHaveProperty("size")
      expect(imported).not.toHaveProperty("spellSlots")
    })

    it("treats the sheet's numbers that match the calculation as calculated", () => {
      const imported = filledIn()
      for (const key of ["armorClass", "maximumHp", "proficiencyBonus", "initiative", "spellSaveDC", "spellAttackBonus"] as const) {
        expect(isCalculated(imported, key), key).toBe(true)
      }
      expect(getEffectiveValue(imported, "armorClass")).toBe(16)
      expect(getEffectiveValue(imported, "maximumHp")).toBe(44)
    })

    it("shows the sheet's speed and senses, which no feature grants", () => {
      const imported = filledIn()
      expect(getEffectiveValue(imported, "speed")).toBe(25)
      expect(imported.useCalculatedSenses?.darkvision).toBe(false)
      expect(imported.senses?.darkvision).toBe(60)
    })

    it("makes an attack from an equipped weapon, with the bonus calculated", () => {
      const [longsword] = getEquippedWeaponAttacks(filledIn())
      expect(longsword).toMatchObject({ name: "Longsword", attackBonus: 6, damage: "1d8+3" })
    })

    it("makes an unarmed strike a species trait with its bonus calculated, as the PDF import does", () => {
      const imported = filledIn()
      expect(imported.equipment.map((item) => item.name)).not.toContain("Unarmed Strike")
      const unarmedStrike = allFeatures(imported).find((feature) => feature.name === "Unarmed Strike")
      expect(unarmedStrike).toMatchObject({ source: "species-trait", actionKind: "action", attackAbility: "strength", damage: "4" })
      expect(unarmedStrike && getEntryAttack(imported, unarmedStrike)?.bonus).toBe(6)
    })

    it("turns a feature's typed save into a save with that DC", () => {
      const breath = filledIn().classFeatures?.find((f) => f.name === "Breath Weapon")
      expect(breath).toMatchObject({ featureType: "Action", saveAbility: "dexterity", saveDCAbility: "custom", saveDC: 13 })
      expect(breath).not.toHaveProperty("attackSave")
    })
  })
})
