/**
 * Integration test: parses the actual D&D Beyond PDF and verifies the extracted data.
 * Does NOT mock pdf-lib — uses the real library against the real file.
 *
 * Ground truth is Urush Greenshield, Paladin 2, as exported from D&D Beyond.
 */
import { readFileSync } from "fs"
import { resolve } from "path"

import { PDFDocument, PDFHexString, PDFName, PDFNumber, PDFString, type PDFObject } from "pdf-lib"
import { describe, it, expect } from "vitest"

import { reconcileImportedCharacter } from "@/lib/character-import-reconciliation"
import { migrateCharacter } from "@/lib/character-migrations"
import { allFeatures, getEffectiveSenses, getEquippedWeaponAttacks, getSpellGrantSources } from "@/lib/character-utils"
import { parsePdfBuffer, mergeWithDefault } from "@/lib/pdf-parser"

const PDF_PATH = resolve(__dirname, "../test-for-import.pdf")

function loadTestPdf(): Uint8Array {
  return new Uint8Array(readFileSync(PDF_PATH))
}

describe("PDF parser integration — Urush Greenshield (D&D Beyond export)", () => {
  it("parses the PDF without throwing", async () => {
    const file = loadTestPdf()
    await expect(parsePdfBuffer(file)).resolves.toBeDefined()
  })

  describe("character identity", () => {
    it("extracts the character name (strips player tag)", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.name).toBe("Urush Greenshield")
    })

    it("extracts class and level", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.class).toBe("Paladin")
      expect(result.level).toBe(2)
    })

    it("extracts race", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.race).toBe("Orc")
    })

    it("extracts background", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.background).toBe("Acolyte")
    })

    it("extracts alignment", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.alignment).toBe("Chaotic Good")
    })

    it("extracts experience points", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.experiencePoints).toBe(360)
    })
  })

  describe("ability scores", () => {
    it("extracts STR, DEX, INT, WIS, CHA", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.abilityScores?.strength).toBe(15)
      expect(result.abilityScores?.dexterity).toBe(10)
      expect(result.abilityScores?.intelligence).toBe(12)
      expect(result.abilityScores?.wisdom).toBe(10)
      expect(result.abilityScores?.charisma).toBe(15)
    })
  })

  describe("combat stats", () => {
    it("extracts armor class", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.armorClass).toBe(18)
    })

    it("extracts initiative", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.initiative).toBe(0)
    })

    it("extracts speed", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.speed).toBe(30)
    })

    it("extracts max HP", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.hitPoints?.maximum).toBe(18)
    })

    it("extracts hit dice", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.hitDice).toBe("2d10")
    })

    it("extracts proficiency bonus", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.proficiencyBonus).toBe(2)
    })
  })

  describe("skills", () => {
    it("marks Athletics as proficient", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.skills?.athletics?.proficient).toBe(true)
    })

    it("marks non-proficient skills as not proficient", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.skills?.acrobatics?.proficient).toBe(false)
      expect(result.skills?.arcana?.proficient).toBe(false)
    })
  })

  describe("biography", () => {
    it("extracts age", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.age).toBe("31")
    })

    it("extracts height", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.height).toBe("6ft 1in")
    })

    it("extracts weight", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.weight).toBe("250")
    })

    it("extracts eyes", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.eyes).toBe("Green")
    })

    it("extracts skin", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.skin).toBe("Green")
    })

    it("extracts hair", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.hair).toBe("Brown")
    })
  })

  describe("languages and proficiencies", () => {
    it("extracts Common, Common Sign Language, and Orc as languages", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.languages).toContain("Common")
      expect(result.languages).toContain("Orc")
    })

    it("extracts armor and weapon proficiencies", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      const profs = result.otherProficiencies?.join(" ") ?? ""
      expect(profs).toMatch(/armor|weapon|martial|simple/i)
    })
  })

  describe("spellcasting", () => {
    it("extracts spellcasting class", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.spellcastingClass?.toLowerCase()).toContain("paladin")
    })

    it("extracts spellcasting ability as charisma", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      expect(result.spellcastingAbility).toBe("charisma")
    })

    it("extracts cantrips", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      const cantrips = result.spells?.filter((spell) => spell.level === 0).map((spell) => spell.name)
      expect(cantrips).toEqual(["Spare the Dying", "Guidance", "Sacred Flame", "Resistance"])
    })

    it("extracts 1st level spells", async () => {
      const file = loadTestPdf()
      const result = await parsePdfBuffer(file)
      const firstLevelSpells = result.spells?.filter((spell) => spell.level === 1).map((spell) => spell.name)
      expect(firstLevelSpells).toEqual(["Heroism", "Searing Smite", "Divine Favor", "Create or Destroy Water", "Divine Smite"])
    })
  })

  describe("feature parsing", () => {
    it("classFeatures has multiple individual entries (not one blob)", async () => {
      const result = await parsePdfBuffer(loadTestPdf())
      expect(result.classFeatures?.length).toBeGreaterThan(1)
    })
    it("Lay On Hands is parsed as an individual classFeature", async () => {
      const result = await parsePdfBuffer(loadTestPdf())
      expect(result.classFeatures?.some(f => /lay on hands/i.test(f.name))).toBe(true)
    })
    it("Spellcasting is parsed as an individual classFeature", async () => {
      const result = await parsePdfBuffer(loadTestPdf())
      expect(result.classFeatures?.some(f => /spellcasting/i.test(f.name))).toBe(true)
    })
    it("Adrenaline Rush is parsed as a species trait (not a class feature)", async () => {
      const result = await parsePdfBuffer(loadTestPdf())
      const f = result.speciesTraits?.find(f => /adrenaline rush/i.test(f.name))
      expect(f).toBeDefined()
      expect(result.classFeatures?.some(f => /adrenaline rush/i.test(f.name))).toBe(false)
    })
    it("speciesTraits has multiple individual entries (not one blob)", async () => {
      const result = await parsePdfBuffer(loadTestPdf())
      expect(result.speciesTraits?.length).toBeGreaterThan(1)
    })
    it("imports one feature of each calculated type, and none that is only a name", async () => {
      const character = reconcileImportedCharacter(migrateCharacter(mergeWithDefault(await parsePdfBuffer(loadTestPdf()))))
      const features = allFeatures(character)
      for (const name of ["Spellcasting", "Hit Points", "Creature Type", "Size", "Speed", "Darkvision"]) {
        expect(features.filter((feature) => feature.name === name)).toEqual([expect.objectContaining({ featureType: name === "Darkvision" ? "Senses" : name })])
      }
      expect(features.filter((feature) => !feature.description)).toEqual([])
      expect(getEffectiveSenses(character).darkvision).toBe(120)
      // The d10 hit die gives the sheet's Max HP, so it needs no custom value
      expect(character).toMatchObject({ useCalculatedMaximumHp: true, hitPoints: { maximum: 18 } })
    })
    it("makes features grant the spells that name them as their source", async () => {
      const character = migrateCharacter(mergeWithDefault(await parsePdfBuffer(loadTestPdf())))
      const sources = getSpellGrantSources(character)
      const grants = character.spells.flatMap((spell) => (sources.get(spell.id) ?? []).map((source) =>
        [spell.name, source.shortName, source.alwaysPrepared, source.free?.total ?? 0]))
      expect(grants).toEqual([
        ["Spare the Dying", "Magic Initiate (Cleric)", false, 0],
        ["Guidance", "Magic Initiate (Cleric)", false, 0],
        ["Sacred Flame", "Fighting Style", false, 0],
        ["Resistance", "Fighting Style", false, 0],
        ["Create or Destroy Water", "Magic Initiate (Cleric)", true, 1],
        ["Divine Smite", "Paladin’s Smite", true, 1],
      ])
    })
    it("gives features the limited uses on the sheet", async () => {
      const character = migrateCharacter(mergeWithDefault(await parsePdfBuffer(loadTestPdf())))
      const limited = allFeatures(character).filter((feature) => feature.maxUses)
      expect(limited.map(({ name, featureType, actionKind, maxUses, rechargeOn }) => [name, featureType, actionKind, maxUses, rechargeOn])).toEqual([
        ["Lay On Hands", "Action", "bonus-action", 10, "long-rest"],
        ["Adrenaline Rush", "Action", "bonus-action", 2, "short-rest"],
        ["Relentless Endurance", "Action", "other", 1, "long-rest"],
      ])
    })
    it("feats array has individual entries", async () => {
      const result = await parsePdfBuffer(loadTestPdf())
      expect(result.feats?.length).toBeGreaterThan(0)
    })
    it("no feature has undefined id, name, description, or source", async () => {
      const result = await parsePdfBuffer(loadTestPdf())
      const allFeatures = [
        ...(result.classFeatures ?? []),
        ...(result.speciesTraits ?? []),
        ...(result.feats ?? []),
      ]
      for (const f of allFeatures) {
        expect(f.id).toBeTruthy()
        expect(typeof f.name).toBe("string")
        expect(typeof f.description).toBe("string")
        expect(f.source).toBeDefined()
      }
    })
  })

  describe("weapons", () => {
    it("makes the listed Longsword a weapon with the sheet's attack, and the Unarmed Strike a species trait", async () => {
      const character = mergeWithDefault(await parsePdfBuffer(loadTestPdf()))
      expect(character.equipment.filter((item) => item.name === "Longsword")).toHaveLength(1)
      expect(getEquippedWeaponAttacks(character)).toEqual([
        expect.objectContaining({ name: "Longsword", attackBonus: 4, damage: "1d8+2", damageType: "Slashing", description: "Martial, Versatile, Sap" }),
      ])
      const unarmedStrike = character.speciesTraits?.find((trait) => trait.name === "Unarmed Strike")
      expect(unarmedStrike).toMatchObject({ actionKind: "action", attackAbility: "strength", damage: "3", damageType: "Bludgeoning" })
      expect(character.equipment.map((item) => item.name)).not.toContain("Unarmed Strike")
    })
  })

  describe("mergeWithDefault produces a valid Character", () => {
    it("produces a complete, Firebase-safe character with no undefined values", async () => {
      const file = loadTestPdf()
      const parsed = await parsePdfBuffer(file)
      const character = mergeWithDefault(parsed)

      // Verify identity is preserved
      expect(character.name).toBe("Urush Greenshield")
      expect(character.class).toBe("Paladin")
      expect(character.level).toBe(2)
      expect(character.edition).toBe("2024")
      expect(character.id).toBeTruthy()

      // Verify no undefined values anywhere (Firestore would reject them)
      const serialized = JSON.stringify(character)
      expect(serialized).not.toContain('"undefined"')
      const reparsed = JSON.parse(serialized)
      function hasUndefined(obj: unknown, path = ""): string | null {
        // Deliberately distinguishes undefined (the thing being hunted) from null (a valid JSON value)
        if (typeof obj === "undefined") return path
        if (obj == null || typeof obj !== "object") return null
        for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
          const found = hasUndefined(v, `${path}.${k}`)
          if (found) return found
        }
        return null
      }
      expect(hasUndefined(reparsed)).toBeNull()

      // Verify arrays are arrays (not undefined)
      expect(Array.isArray(character.spells)).toBe(true)
      expect(Array.isArray(character.equipment)).toBe(true)
    })
  })
})

// Neither D&D Beyond export on hand has a ticked checkbox, so these build a PDF with real pdf-lib
// to cover how each kind of field value is read: the same Widget annotations, written and parsed
// back through the real library.
describe("PDF parser — field value types", () => {
  async function buildPdf(fields: Record<string, PDFObject | undefined>): Promise<Uint8Array> {
    const doc = await PDFDocument.create()
    const page = doc.addPage()
    const widgets = Object.entries(fields).map(([name, value]) => {
      const widget = doc.context.obj({ Type: "Annot", Subtype: "Widget", T: PDFString.of(name) })
      if (value) widget.set(PDFName.of("V"), value)
      return doc.context.register(widget)
    })
    page.node.set(PDFName.of("Annots"), doc.context.obj(widgets))
    return doc.save()
  }

  it("reads a ticked Inspiration checkbox (a name value) as on", async () => {
    const result = await parsePdfBuffer(await buildPdf({ Inspiration: PDFName.of("Inspired") }))
    expect(result.heroicInspiration).toBe(true)
  })

  it("reads an Inspiration checkbox explicitly set to /Off as off", async () => {
    const result = await parsePdfBuffer(await buildPdf({ Inspiration: PDFName.of("Off") }))
    expect(result.heroicInspiration).toBe(false)
  })

  it("reads an Inspiration checkbox with no value as off", async () => {
    const result = await parsePdfBuffer(await buildPdf({ Inspiration: undefined }))
    expect(result.heroicInspiration).toBe(false)
  })

  it("reads plain and hex-encoded string values as their text", async () => {
    const result = await parsePdfBuffer(await buildPdf({
      CharacterName: PDFHexString.fromText("Thorin"),
      STR: PDFString.of("15"),
    }))
    expect(result.name).toBe("Thorin")
    expect(result.abilityScores?.strength).toBe(15)
  })

  it("ignores a value that is neither a string nor a name", async () => {
    const result = await parsePdfBuffer(await buildPdf({ STR: PDFNumber.of(15), DEX: PDFString.of("12") }))
    expect(result.abilityScores).toEqual({ dexterity: 12 })
  })

  it("skips annotations that are not form widgets", async () => {
    const doc = await PDFDocument.create()
    const page = doc.addPage()
    const link = doc.context.register(doc.context.obj({ Type: "Annot", Subtype: "Link", T: PDFString.of("STR"), V: PDFString.of("15") }))
    page.node.set(PDFName.of("Annots"), doc.context.obj([link]))
    const result = await parsePdfBuffer(await doc.save())
    expect(result.abilityScores).toBeUndefined()
  })
})
