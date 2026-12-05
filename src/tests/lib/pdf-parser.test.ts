import { describe, it, expect, vi, beforeEach } from "vitest"

import {
  parseIntField,
  parseWeaponAttackField,
  parseCheckbox,
  parseClassLevel,
  parseSpeedField,
  parseDamageTypeField,
  parseProficienciesLang,
  parseSpellcastingAbility,
  countCheckedDeathSaves,
  decodeDndbeyondHexString,
  splitIntoSections,
  parseFeaturesTraitsText,
  parseActionsText,
  mapFieldsToCharacter,
  mergeWithDefault,
  normalizeCastingTime,
  parseSpellSaveHit,
  parseSpellDuration,
} from "@/lib/pdf-parser"
import { migrateCharacter } from "@/lib/character-migrations"
import type { Feature, Spell } from "@/lib/character-types"
import { getEffectiveAbilityScore, getEffectiveHitDiceSize, getEffectiveMovementSpeeds, getEffectiveSenses, getEffectiveSpellcastingAbility, getEntryAttack, getEquippedWeaponAttacks } from "@/lib/character-utils"

vi.mock("pdf-lib", () => ({
  PDFDocument: { load: vi.fn() },
  PDFName: { of: vi.fn((s: string) => s) },
  PDFArray: class {},
}))

describe("pdf-parser", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe("parseIntField", () => {
    it("parses plain numbers", () => expect(parseIntField("15")).toBe(15))
    it("strips + prefix", () => expect(parseIntField("+4")).toBe(4))
    it("handles negative numbers", () => expect(parseIntField("-2")).toBe(-2))
    it("returns 0 for blank string", () => expect(parseIntField("")).toBe(0))
    it("returns 0 for undefined", () => expect(parseIntField(undefined)).toBe(0))
    it("returns 0 for non-numeric", () => expect(parseIntField("abc")).toBe(0))
    it("strips ft. suffix", () => expect(parseIntField("30 ft.")).toBe(30))
  })

  describe("parseWeaponAttackField", () => {
    it("reads a modifier as the attack bonus", () => {
      expect(parseWeaponAttackField("+5")).toEqual({ bonus: 5 })
      expect(parseWeaponAttackField("7")).toEqual({ bonus: 7 })
      expect(parseWeaponAttackField("-1")).toEqual({ bonus: -1 })
      expect(parseWeaponAttackField("\u22122")).toEqual({ bonus: -2 })
      expect(parseWeaponAttackField(" +0 ")).toEqual({ bonus: 0 })
    })
    it("reads an ability and a DC as a save", () => {
      expect(parseWeaponAttackField("DC 13 DEX")).toEqual({ save: { saveAbility: "dexterity", saveDC: 13 } })
      expect(parseWeaponAttackField("CON save DC 15")).toEqual({ save: { saveAbility: "constitution", saveDC: 15 } })
    })
    // Regression: every digit was kept, so "DC 13" became +13 and "1d20+5" +1205
    it("keeps any other text as written", () => {
      expect(parseWeaponAttackField("DC 13")).toEqual({ note: "DC 13" })
      expect(parseWeaponAttackField("1d20+5")).toEqual({ note: "1d20+5" })
    })
    it("reads nothing from a blank field", () => {
      expect(parseWeaponAttackField("")).toEqual({})
      expect(parseWeaponAttackField(undefined)).toEqual({})
    })
  })

  describe("parseCheckbox", () => {
    it("returns true for 'Yes'", () => expect(parseCheckbox("Yes")).toBe(true))
    it("returns true for 'yes'", () => expect(parseCheckbox("yes")).toBe(true))
    it("returns true for boolean true", () => expect(parseCheckbox(true)).toBe(true))
    it("returns true for 'on'", () => expect(parseCheckbox("on")).toBe(true))
    it("returns false for 'Off'", () => expect(parseCheckbox("Off")).toBe(false))
    it("returns false for boolean false", () => expect(parseCheckbox(false)).toBe(false))
    it("returns false for undefined", () => expect(parseCheckbox(undefined)).toBe(false))
    it("returns false for empty string", () => expect(parseCheckbox("")).toBe(false))
  })

  describe("parseClassLevel", () => {
    it("splits 'Paladin 2' into class and level", () => {
      expect(parseClassLevel("Paladin 2")).toEqual({ class: "Paladin", level: 2 })
    })
    it("handles multi-word class names", () => {
      expect(parseClassLevel("Eldritch Knight Fighter 10")).toEqual({ class: "Eldritch Knight Fighter", level: 10 })
    })
    it("returns level 1 when no number is present", () => {
      expect(parseClassLevel("Fighter")).toEqual({ class: "Fighter", level: 1 })
    })
    it("handles empty string", () => {
      expect(parseClassLevel("")).toEqual({ class: "", level: 1 })
    })
    it("handles level 20", () => {
      expect(parseClassLevel("Wizard 20")).toEqual({ class: "Wizard", level: 20 })
    })
    // Regression: the level was the last class's, and the class lost that number
    it("adds up the levels of several classes", () => {
      expect(parseClassLevel("Fighter 5 / Wizard 2")).toEqual({ class: "Fighter 5 / Wizard 2", level: 7 })
    })
  })

  describe("parseSpeedField", () => {
    it("parses plain number", () => expect(parseSpeedField("30")).toBe(30))
    it("strips ft. suffix", () => expect(parseSpeedField("30 ft.")).toBe(30))
    it("strips walking annotation", () => expect(parseSpeedField("30 ft. (Walking)")).toBe(30))
    it("returns 30 for undefined", () => expect(parseSpeedField(undefined)).toBe(30))
    it("returns 30 for blank string", () => expect(parseSpeedField("")).toBe(30))
    it("parses non-standard speed", () => expect(parseSpeedField("35 ft.")).toBe(35))
  })

  describe("parseDamageTypeField", () => {
    it("splits damage and type", () => {
      expect(parseDamageTypeField("1d8+2 Slashing")).toEqual({ damage: "1d8+2", damageType: "Slashing" })
    })
    it("handles fire damage", () => {
      expect(parseDamageTypeField("2d6 fire")).toEqual({ damage: "2d6", damageType: "fire" })
    })
    it("handles no damage type", () => {
      expect(parseDamageTypeField("1d6")).toEqual({ damage: "1d6", damageType: "" })
    })
    it("returns empty strings for undefined", () => {
      expect(parseDamageTypeField(undefined)).toEqual({ damage: "", damageType: "" })
    })
    it("returns empty strings for blank string", () => {
      expect(parseDamageTypeField("")).toEqual({ damage: "", damageType: "" })
    })
  })

  describe("parseProficienciesLang", () => {
    it("classifies known languages", () => {
      const result = parseProficienciesLang("Common, Elvish, Orc")
      expect(result.languages).toEqual(["Common", "Elvish", "Orc"])
      expect(result.otherProficiencies).toEqual([])
    })
    it("classifies unknown tokens as proficiencies", () => {
      const result = parseProficienciesLang("Longswords, Shields")
      expect(result.languages).toEqual([])
      expect(result.otherProficiencies).toEqual(["Longswords", "Shields"])
    })
    it("handles mixed separators", () => {
      const result = parseProficienciesLang("Common\nDwarvish, Smith's Tools")
      expect(result.languages).toContain("Common")
      expect(result.languages).toContain("Dwarvish")
      expect(result.otherProficiencies).toContain("Smith's Tools")
    })
    it("returns empty arrays for undefined", () => {
      expect(parseProficienciesLang(undefined)).toEqual({ languages: [], otherProficiencies: [] })
    })
    it("returns empty arrays for blank string", () => {
      expect(parseProficienciesLang("")).toEqual({ languages: [], otherProficiencies: [] })
    })
    it("is case-insensitive for language matching", () => {
      const result = parseProficienciesLang("COMMON, elvish")
      expect(result.languages).toEqual(["COMMON", "elvish"])
    })
    it("parses D&D Beyond sectioned format", () => {
      const raw = "=== ARMOR ===\nHeavy Armor\n=== LANGUAGES ===\nCommon, Orc"
      const result = parseProficienciesLang(raw)
      expect(result.languages).toContain("Common")
      expect(result.languages).toContain("Orc")
      expect(result.otherProficiencies).toContain("Heavy Armor")
    })
  })

  describe("parseSpellcastingAbility", () => {
    it("normalizes full name", () => expect(parseSpellcastingAbility("Intelligence")).toBe("intelligence"))
    it("normalizes abbreviation INT", () => expect(parseSpellcastingAbility("INT")).toBe("intelligence"))
    it("normalizes abbreviation WIS", () => expect(parseSpellcastingAbility("WIS")).toBe("wisdom"))
    it("normalizes abbreviation CHA", () => expect(parseSpellcastingAbility("CHA")).toBe("charisma"))
    it("returns empty string for unrecognized", () => expect(parseSpellcastingAbility("FOO")).toBe(""))
    it("returns empty string for undefined", () => expect(parseSpellcastingAbility(undefined)).toBe(""))
  })

  describe("parseSpellDuration", () => {
    it("reads a Concentration lead-in as the concentration setting", () =>
      expect(parseSpellDuration("Concentration up to 10 minutes")).toEqual({ concentration: true, duration: "up to 10 minutes" }))
    it("reads it with a comma too", () =>
      expect(parseSpellDuration("Concentration, up to 1 minute")).toEqual({ concentration: true, duration: "up to 1 minute" }))
    it("keeps any other duration, without a concentration setting", () => expect(parseSpellDuration("8 hours")).toEqual({ duration: "8 hours" }))
    it("keeps a blank duration blank", () => expect(parseSpellDuration("")).toEqual({ duration: "" }))
  })

  describe("parseSpellSaveHit", () => {
    it("keeps a save's ability and drops its DC, which the sheet calculates", () => expect(parseSpellSaveHit("DEX 15")).toEqual({ attackSave: "DEX" }))
    it("upper-cases a save ability", () => expect(parseSpellSaveHit("wis 13")).toEqual({ attackSave: "WIS" }))
    it("reads a hit bonus as a spell attack roll", () => expect(parseSpellSaveHit("+7")).toEqual({ attackRoll: true }))
    it("returns nothing for '--'", () => expect(parseSpellSaveHit("--")).toEqual({}))
    it("returns nothing for a blank value", () => expect(parseSpellSaveHit("  ")).toEqual({}))
    it("keeps any other text as written", () => expect(parseSpellSaveHit("Special")).toEqual({ attackSave: "Special" }))
  })

  describe("normalizeCastingTime", () => {
    it("normalizes 'A' to '1 action'", () => expect(normalizeCastingTime("A")).toBe("1 action"))
    it("normalizes 'Action' to '1 action'", () => expect(normalizeCastingTime("Action")).toBe("1 action"))
    it("normalizes '1 A' to '1 action'", () => expect(normalizeCastingTime("1 A")).toBe("1 action"))
    it("normalizes '1A' to '1 action'", () => expect(normalizeCastingTime("1A")).toBe("1 action"))
    it("normalizes '1 Action' to '1 action'", () => expect(normalizeCastingTime("1 Action")).toBe("1 action"))
    it("normalizes 'BA' to '1 bonus action'", () => expect(normalizeCastingTime("BA")).toBe("1 bonus action"))
    it("normalizes 'Bonus Action' to '1 bonus action'", () => expect(normalizeCastingTime("Bonus Action")).toBe("1 bonus action"))
    it("normalizes '1 BA' to '1 bonus action'", () => expect(normalizeCastingTime("1 BA")).toBe("1 bonus action"))
    it("normalizes '1BA' to '1 bonus action'", () => expect(normalizeCastingTime("1BA")).toBe("1 bonus action"))
    it("normalizes '1 Bonus Action' to '1 bonus action'", () => expect(normalizeCastingTime("1 Bonus Action")).toBe("1 bonus action"))
    it("normalizes 'R' to '1 reaction'", () => expect(normalizeCastingTime("R")).toBe("1 reaction"))
    it("normalizes 'Reaction' to '1 reaction'", () => expect(normalizeCastingTime("Reaction")).toBe("1 reaction"))
    it("normalizes '1 R' to '1 reaction'", () => expect(normalizeCastingTime("1 R")).toBe("1 reaction"))
    it("normalizes '1R' to '1 reaction'", () => expect(normalizeCastingTime("1R")).toBe("1 reaction"))
    it("passes through already-normalized values", () => expect(normalizeCastingTime("1 action")).toBe("1 action"))
    it("passes through unrecognized values unchanged", () => expect(normalizeCastingTime("1 minute")).toBe("1 minute"))
    it("passes through empty string unchanged", () => expect(normalizeCastingTime("")).toBe(""))
  })

  describe("countCheckedDeathSaves", () => {
    it("counts 3 checked boxes", () => {
      const fields = { "Death Save Success 1": true, "Death Save Success 2": true, "Death Save Success 3": true }
      expect(countCheckedDeathSaves(fields, "Death Save Success")).toBe(3)
    })
    it("counts 1 checked box", () => {
      const fields = { "Death Save Failure 1": "Yes", "Death Save Failure 2": "Off", "Death Save Failure 3": "Off" }
      expect(countCheckedDeathSaves(fields, "Death Save Failure")).toBe(1)
    })
    it("counts 0 when none checked", () => {
      const fields = { "Death Save Success 1": false, "Death Save Success 2": false, "Death Save Success 3": false }
      expect(countCheckedDeathSaves(fields, "Death Save Success")).toBe(0)
    })
    it("handles missing fields", () => {
      expect(countCheckedDeathSaves({}, "Death Save Success")).toBe(0)
    })
  })

  describe("decodeDndbeyondHexString", () => {
    it("decodes FEFF UTF-16 BE hex string to 'P'", () => {
      // FEFF (BOM) + 0050 = U+0050 = "P"
      expect(decodeDndbeyondHexString("FEFF0050")).toBe("P")
    })
    it("decodes FEFF2022 to bullet character", () => {
      // U+2022 = •
      expect(decodeDndbeyondHexString("FEFF2022")).toBe("•")
    })
    it("returns raw string if no FEFF prefix", () => {
      expect(decodeDndbeyondHexString("Hello")).toBe("Hello")
    })
    it("returns raw string if not valid hex", () => {
      expect(decodeDndbeyondHexString("NotHex!")).toBe("NotHex!")
    })
    it("handles multi-character decoded string", () => {
      // FEFF + 0050 (P) + 0061 (a) + 006C (l) + 0061 (a) + 0064 (d) + 0069 (i) + 006E (n)
      const result = decodeDndbeyondHexString("FEFF00500061006C006100640069006E")
      expect(result).toBe("Paladin")
    })
  })

  describe("mapFieldsToCharacter", () => {
    describe("identity fields", () => {
      it("maps CharacterName", () => {
        const result = mapFieldsToCharacter({ CharacterName: "Urush Greenshield" })
        expect(result.name).toBe("Urush Greenshield")
      })
      it("strips [player:...] suffix from CharacterName", () => {
        const result = mapFieldsToCharacter({ CharacterName: "Urush Greenshield [player: Michael]" })
        expect(result.name).toBe("Urush Greenshield")
      })
      it("maps CLASS  LEVEL (double space) splitting class and level", () => {
        // D&D Beyond uses double space between CLASS and LEVEL
        const result = mapFieldsToCharacter({ "CLASS  LEVEL": "Paladin 2" })
        expect(result.class).toBe("Paladin")
        expect(result.level).toBe(2)
      })
      it("maps BACKGROUND, RACE, ALIGNMENT (all caps)", () => {
        const result = mapFieldsToCharacter({ BACKGROUND: "Acolyte", RACE: "Orc", ALIGNMENT: "Chaotic Good" })
        expect(result.background).toBe("Acolyte")
        expect(result.race).toBe("Orc")
        expect(result.alignment).toBe("Chaotic Good")
      })
      it("maps EXPERIENCE POINTS", () => {
        const result = mapFieldsToCharacter({ "EXPERIENCE POINTS": "360" })
        expect(result.experiencePoints).toBe(360)
      })
    })

    describe("ability scores", () => {
      it("maps all 6 ability scores", () => {
        const result = mapFieldsToCharacter({
          STR: "15", DEX: "10", CON: "13", INT: "12", WIS: "10", CHA: "15",
        })
        expect(result.abilityScores).toEqual({
          strength: 15, dexterity: 10, constitution: 13,
          intelligence: 12, wisdom: 10, charisma: 15,
        })
      })
    })

    describe("saving throws", () => {
      // D&D Beyond uses StrProf, ChaProf, etc. — non-empty = proficient, empty = not
      it("marks proficient when field is non-empty ('P')", () => {
        const result = mapFieldsToCharacter({ ChaProf: "P", StrProf: "" })
        expect(result.savingThrows?.charisma).toBe(true)
        expect(result.savingThrows?.strength).toBe(false)
      })
      it("marks proficient when field is bullet-encoded (FEFF2022)", () => {
        const result = mapFieldsToCharacter({ WisProf: "FEFF2022" })
        expect(result.savingThrows?.wisdom).toBe(true)
      })
    })

    describe("skills", () => {
      // D&D Beyond uses AthleticsProf, AcrobaticsProf, etc. — "P" = proficient, "E" = expertise
      it("marks proficient skills", () => {
        const result = mapFieldsToCharacter({ AthleticsProf: "P", AcrobaticsProf: "" })
        expect(result.skills?.athletics).toEqual({ proficient: true, expertise: false })
        expect(result.skills?.acrobatics).toEqual({ proficient: false, expertise: false })
      })
      it("marks expertise when field is 'E'", () => {
        const result = mapFieldsToCharacter({ ArcanaProf: "E" })
        expect(result.skills?.arcana).toEqual({ proficient: true, expertise: true })
      })
      it("does not include skills when no skill fields present", () => {
        const result = mapFieldsToCharacter({ CharacterName: "Test" })
        expect(result.skills).toBeUndefined()
      })
    })

    describe("combat stats", () => {
      it("maps AC and Speed", () => {
        const result = mapFieldsToCharacter({ AC: "18", Speed: "30 ft. (Walking)" })
        expect(result.armorClass).toBe(18)
        expect(result.speed).toBe(30)
      })
      it("maps initiative from 'Init' field", () => {
        // D&D Beyond uses "Init" not "Initiative"
        const result = mapFieldsToCharacter({ Init: "+0" })
        expect(result.initiative).toBe(0)
      })
      it("maps HP fields (MaxHP, CurrentHP, TempHP)", () => {
        // D&D Beyond uses MaxHP/CurrentHP/TempHP, not HPMax/HPCurrent/HPTemp
        const result = mapFieldsToCharacter({ MaxHP: "18", CurrentHP: "14", TempHP: "5" })
        expect(result.hitPoints?.maximum).toBe(18)
        expect(result.hitPoints?.current).toBe(14)
        expect(result.hitPoints?.temporary).toBe(5)
      })
      it("defaults current HP to max HP when CurrentHP is blank", () => {
        const result = mapFieldsToCharacter({ MaxHP: "18", CurrentHP: "" })
        expect(result.hitPoints?.maximum).toBe(18)
        expect(result.hitPoints?.current).toBe(18)
      })
      it("skips TempHP when blank or '--'", () => {
        const blank = mapFieldsToCharacter({ TempHP: "" })
        expect(blank.hitPoints?.temporary).toBeUndefined()
        const dash = mapFieldsToCharacter({ TempHP: "--" })
        expect(dash.hitPoints?.temporary).toBeUndefined()
      })
      it("maps proficiency bonus", () => {
        const result = mapFieldsToCharacter({ ProfBonus: "+2" })
        expect(result.proficiencyBonus).toBe(2)
      })
    })

    describe("hit dice", () => {
      it("maps 'Total' field as hitDice string", () => {
        // D&D Beyond uses "Total" not "HDTotal"
        const result = mapFieldsToCharacter({ Total: "2d10" })
        expect(result.hitDice).toBe("2d10")
      })
      it("adds up several classes' dice of the same size", () => {
        const result = mapFieldsToCharacter({ Total: "5d10+2d10" })
        expect(result.hitDice).toBe("7d10")
        expect(getEffectiveHitDiceSize(migrateCharacter(mergeWithDefault(result)))).toBe(10)
      })
      it("keeps dice of different sizes as written", () => {
        expect(mapFieldsToCharacter({ Total: "5d10+2d6" }).hitDice).toBe("5d10+2d6")
      })
    })

    // Regression: each was imported as a custom action, beside an untyped item of the same name
    describe("weapons", () => {
      // STR +3, DEX +2, proficiency +2
      const scores = { STR: "16", DEX: "14", ProfBonus: "+2" }
      const weaponsOf = (fields: Record<string, string>) => {
        const result = mapFieldsToCharacter({ ...scores, ...fields })
        return (result.equipment ?? []).filter((item) => item.type === "weapon")
      }
      /** The attack the app then shows for the imported weapon, which must match the sheet. */
      const shownAttack = (fields: Record<string, string>) =>
        getEquippedWeaponAttacks(migrateCharacter(mergeWithDefault(mapFieldsToCharacter({ ...scores, ...fields }))))[0]

      it("makes each row an equipped weapon, from 'Wpn Name' (no number) on", () => {
        const weapons = weaponsOf({
          "Wpn Name": "Longsword", "Wpn1 AtkBonus": "+5", "Wpn1 Damage": "1d8+3 Slashing", "Wpn Notes 1": "Martial, Versatile, Sap",
          "Wpn Name 2": "Handaxe", "Wpn2 AtkBonus": "+5", "Wpn2 Damage": "1d6+3 Slashing", "Wpn Notes 2": "Simple, Light, Thrown, Range (20/60)",
          "Wpn Name 3": "",
        })
        expect(weapons).toEqual([
          {
            id: expect.any(String), name: "Longsword", type: "weapon", quantity: 1, weight: 0, equipped: true, description: "Martial, Versatile, Sap",
            weaponStats: { damage: "1d8", damageType: "Slashing", weaponRange: "5 ft", attackAbility: "str", proficient: true },
          },
          expect.objectContaining({ name: "Handaxe", weaponStats: expect.objectContaining({ damage: "1d6", weaponRange: "5 ft, thrown 20/60 ft" }) }),
        ])
      })

      it("fills in the item the equipment list already has, rather than adding another", () => {
        const { equipment } = mapFieldsToCharacter({
          ...scores,
          "Eq Name0": "Shield", "Eq Name1": "Longsword", "Eq Qty1": "1", "Eq Weight1": "3 lb.",
          "Wpn Name": "longsword", "Wpn1 AtkBonus": "+5", "Wpn1 Damage": "1d8+3 Slashing",
        })
        expect(equipment).toHaveLength(2)
        expect(equipment![0]).toMatchObject({ name: "Shield", type: "other", equipped: false })
        expect(equipment![1]).toMatchObject({ name: "Longsword", type: "weapon", equipped: true, quantity: 1, weight: 3, weaponStats: { damage: "1d8" } })
      })

      it.each([
        { name: "Longsword", attack: "+5", damage: "1d8+3 Slashing", notes: "Martial, Versatile", attackBonus: 5, shown: "1d8+3" },
        { name: "Longbow", attack: "+4", damage: "1d8+2 Piercing", notes: "Martial, Ammunition, Range (150/600), Two-Handed", attackBonus: 4, shown: "1d8+2" },
        { name: "Rapier", attack: "+5", damage: "1d8+3 Piercing", notes: "Martial, Finesse", attackBonus: 5, shown: "1d8+3" },
        { name: "Longsword, +1", attack: "+6", damage: "1d8+4 Slashing", notes: "Martial, Versatile", attackBonus: 6, shown: "1d8+4" },
        { name: "Blowgun", attack: "+4", damage: "3 Piercing", notes: "Martial, Ammunition, Range (25/100), Loading", attackBonus: 4, shown: "1+2" },
        { name: "Pike", attack: "+3", damage: "1d10+3 Piercing", notes: "Martial, Reach", attackBonus: 3, shown: "1d10+3" },
      ])("shows the sheet's own numbers for $name", ({ name, attack, damage, notes, attackBonus, shown }) => {
        expect(shownAttack({ "Wpn Name": name, "Wpn1 AtkBonus": attack, "Wpn1 Damage": damage, "Wpn Notes 1": notes }))
          .toMatchObject({ name, attackBonus, damage: shown })
      })

      // Regression: an ability the notes don't name was always taken as Strength
      it.each([
        { case: "a Monk's weapon", STR: "10", DEX: "16", name: "Club", attack: "+5", damage: "1d6+3 Bludgeoning", notes: "", attackAbility: "finesse", attackBonus: 5, shown: "1d6+3" },
        { case: "flat damage", STR: "10", DEX: "16", name: "Blowgun", attack: "+5", damage: "4 Piercing", notes: "", attackAbility: "finesse", attackBonus: 5, shown: "1+3" },
        { case: "a bow with no notes and the lower Dexterity", STR: "16", DEX: "12", name: "Shortbow", attack: "+3", damage: "1d6+1 Piercing", notes: "", attackAbility: "dex", attackBonus: 3, shown: "1d6+1" },
        { case: "a magic weapon", STR: "8", DEX: "16", name: "Quarterstaff, +1", attack: "+6", damage: "1d8+4 Bludgeoning", notes: "Simple, Versatile", attackAbility: "finesse", attackBonus: 6, shown: "1d8+4" },
        { case: "a negative modifier", STR: "8", DEX: "6", name: "Club", attack: "+1", damage: "1d4\u22121 Bludgeoning", notes: "Simple, Light", attackAbility: "str", attackBonus: 1, shown: "1d4-1" },
      ])("takes the attack ability from the sheet's numbers: $case", ({ STR, DEX, name, attack, damage, notes, attackAbility, attackBonus, shown }) => {
        const fields = { STR, DEX, "Wpn Name": name, "Wpn1 AtkBonus": attack, "Wpn1 Damage": damage, "Wpn Notes 1": notes }
        expect(weaponsOf(fields)[0].weaponStats).toMatchObject({ attackAbility, proficient: true })
        expect(shownAttack(fields)).toMatchObject({ attackBonus, damage: shown })
        expect(shownAttack(fields).highlights).toBeUndefined()
      })

      it.each([
        { case: "another ability", name: "Shillelagh", attack: "+6", damage: "1d8+4 Force", notes: "Simple", highlights: "Imported sheet: attack +6, damage 1d8+4 Force" },
        { case: "an attack bonus of its own", name: "Longbow", attack: "+6", damage: "1d8+2 Piercing", notes: "Martial, Ammunition, Range (150/600)", highlights: "Imported sheet: attack +6, damage 1d8+2 Piercing" },
        { case: "a damage bonus of its own", name: "Longsword", attack: "+5", damage: "1d8+5 Slashing", notes: "Martial", highlights: "Imported sheet: attack +5, damage 1d8+5 Slashing" },
        { case: "attack text that isn't a bonus", name: "Net", attack: "DC 13", damage: "1d8+5 Slashing", notes: "", highlights: "Imported sheet: attack DC 13, damage 1d8+5 Slashing" },
        { case: "no attack", name: "Longsword", attack: "", damage: "1d8+5 Slashing", notes: "", highlights: "Imported sheet: damage 1d8+5 Slashing" },
      ])("keeps numbers that Strength and Dexterity don't give in the highlights: $case", ({ name, attack, damage, notes, highlights }) => {
        expect(shownAttack({ "Wpn Name": name, "Wpn1 AtkBonus": attack, "Wpn1 Damage": damage, "Wpn Notes 1": notes }).highlights).toBe(highlights)
      })

      it("reads the range and the attack ability from the notes", () => {
        const [bow, pike] = weaponsOf({
          "Wpn Name": "Longbow", "Wpn Notes 1": "Martial, Ammunition, Range (150/600)",
          "Wpn Name 2": "Pike", "Wpn Notes 2": "Martial, Reach",
        })
        expect(bow.weaponStats).toMatchObject({ weaponRange: "150/600 ft", attackAbility: "dex" })
        expect(pike.weaponStats).toMatchObject({ weaponRange: "10 ft", attackAbility: "str" })
      })

      it("takes a bonus too low to include proficiency as not proficient, and a blank one as proficient", () => {
        const [pike, net] = weaponsOf({ "Wpn Name": "Pike", "Wpn1 AtkBonus": "+3", "Wpn Name 2": "Net", "Wpn2 AtkBonus": "" })
        expect(pike.weaponStats?.proficient).toBe(false)
        expect(net.weaponStats?.proficient).toBe(true)
      })

      it("keeps attack text that isn't a bonus in the highlights", () => {
        expect(weaponsOf({ "Wpn Name": "Net", "Wpn1 AtkBonus": "DC 13" })[0].highlights).toBe("DC 13")
      })

      it("adds an attack cantrip's damage to its spell, rather than making it a weapon", () => {
        const result = mapFieldsToCharacter({
          spellHeader0: "=== CANTRIPS ===", spellName0: "Fire Bolt", spellSaveHit0: "+5",
          "Wpn Name": "Fire Bolt", "Wpn1 AtkBonus": "+5", "Wpn1 Damage": "1d10 Fire",
        })
        expect(result.spells).toEqual([expect.objectContaining({ name: "Fire Bolt", attackRoll: true, damage: "1d10", damageType: "Fire" })])
        expect(result.equipment).toBeUndefined()
      })

      it("makes a row with a save, which no weapon has, a feature with that custom DC", () => {
        const result = mapFieldsToCharacter({ "Wpn Name": "Breath Weapon", "Wpn1 AtkBonus": "DC 13 DEX", "Wpn1 Damage": "2d6 Fire" })
        expect(result.equipment).toBeUndefined()
        expect(result.classFeatures).toEqual([expect.objectContaining({
          name: "Breath Weapon", source: "class-feature", actionKind: "action", saveAbility: "dexterity", saveDCAbility: "custom", saveDC: 13, damage: "2d6", damageType: "Fire",
        })])
      })

      // Regression: it was imported as a weapon item
      it.each([
        { case: "Strength", STR: "18", DEX: "14", attack: "+6", damage: "5 Bludgeoning", attackAbility: "strength", bonus: 6, shown: "5" },
        { case: "a Monk's Dexterity", STR: "10", DEX: "16", attack: "+5", damage: "1d6+3 Bludgeoning", attackAbility: "dexterity", bonus: 5, shown: "1d6+3" },
        { case: "a bonus neither ability gives", STR: "10", DEX: "16", attack: "+7", damage: "1d6+5 Bludgeoning", attackAbility: "custom", bonus: 7, shown: "1d6+5" },
        { case: "no bonus", STR: "16", DEX: "10", attack: "", damage: "4 Bludgeoning", attackAbility: "strength", bonus: 5, shown: "4" },
        { case: "no bonus, and a Monk's damage", STR: "10", DEX: "16", attack: "", damage: "1d8+3 Bludgeoning", attackAbility: "dexterity", bonus: 5, shown: "1d8+3" },
        { case: "no bonus, and flat damage from Dexterity", STR: "10", DEX: "16", attack: "", damage: "4 Bludgeoning", attackAbility: "dexterity", bonus: 5, shown: "4" },
      ])("makes an Unarmed Strike a species trait with the sheet's numbers: $case", ({ STR, DEX, attack, damage, attackAbility, bonus, shown }) => {
        const result = mapFieldsToCharacter({ STR, DEX, ProfBonus: "+2", "Wpn Name": "Unarmed Strike", "Wpn1 AtkBonus": attack, "Wpn1 Damage": damage })
        expect(result.equipment).toBeUndefined()
        expect(result.speciesTraits).toEqual([expect.objectContaining({
          name: "Unarmed Strike", source: "species-trait", actionKind: "action", range: "5 ft", attackAbility, damage: shown, damageType: "Bludgeoning",
        })])
        expect(getEntryAttack(mergeWithDefault(result), result.speciesTraits![0])?.bonus).toBe(bonus)
      })

      it("adds no equipment when all rows are blank", () => {
        expect(mapFieldsToCharacter({ "Wpn Name": "", "Wpn Name 2": "", "Wpn Name 3": "" }).equipment).toBeUndefined()
      })
    })

    describe("coins", () => {
      it("maps all coin types", () => {
        const result = mapFieldsToCharacter({ CP: "5", SP: "10", EP: "0", GP: "42", PP: "1" })
        expect(result.coins).toEqual({ cp: 5, sp: 10, ep: 0, gp: 42, pp: 1 })
      })
    })

    describe("biography fields", () => {
      it("maps physical characteristics (all caps field names)", () => {
        // D&D Beyond uses AGE, HEIGHT, WEIGHT, EYES, SKIN, HAIR (all caps)
        const result = mapFieldsToCharacter({
          AGE: "31", HEIGHT: "6ft 1in", WEIGHT: "250",
          EYES: "Green", SKIN: "Green", HAIR: "Brown",
        })
        expect(result.age).toBe("31")
        expect(result.height).toBe("6ft 1in")
        expect(result.weight).toBe("250")
        expect(result.eyes).toBe("Green")
        expect(result.skin).toBe("Green")
        expect(result.hair).toBe("Brown")
      })
      it("maps personality fields", () => {
        const result = mapFieldsToCharacter({
          PersonalityTraits: "Brave", Ideals: "Justice", Bonds: "My homeland", Flaws: "Stubborn",
        })
        expect(result.personalityTraits).toBe("Brave")
        expect(result.ideals).toBe("Justice")
        expect(result.bonds).toBe("My homeland")
        expect(result.flaws).toBe("Stubborn")
      })
      it("maps backstory and appearance ('Appearance' not 'CharacterAppearance')", () => {
        const result = mapFieldsToCharacter({ Backstory: "Born in war", Appearance: "Tall and green" })
        expect(result.backstory).toBe("Born in war")
        expect(result.appearance).toBe("Tall and green")
      })
      // Size is a Species Trait, not a field of the character: the sheet's size becomes one
      it("turns SIZE into a Species Trait granting that size", () => {
        const result = mapFieldsToCharacter({ SIZE: "Medium" })
        expect(result).not.toHaveProperty("size")
        expect(result.speciesTraits).toEqual([expect.objectContaining({
          name: "Size", source: "species-trait", featureType: "Size", levelEffects: [{ level: 1, effects: { size: "Medium" } }],
        })])
      })
      it("turns Speed into a Species Trait granting that speed, which the sheet then shows", () => {
        const result = mapFieldsToCharacter({ Speed: "25 ft. (Walking)" })
        expect(result.speciesTraits).toEqual([expect.objectContaining({
          name: "Speed", source: "species-trait", featureType: "Speed", levelEffects: [{ level: 1, effects: { speed: 25 } }],
        })])
        const character = migrateCharacter(mergeWithDefault(result))
        expect(character.useCalculatedSpeed).toBe(true)
        expect(getEffectiveMovementSpeeds(character).walk).toBe(25)
      })
      it.each(["", "--"])("adds no speed trait when the sheet's Speed is %j, so the default one is kept", (speed) => {
        const result = mapFieldsToCharacter({ Speed: speed })
        expect(result).not.toHaveProperty("speciesTraits")
        expect(getEffectiveMovementSpeeds(migrateCharacter(mergeWithDefault(result))).walk).toBe(30)
      })
      it("adds no size trait when the sheet has no SIZE", () => {
        expect(mapFieldsToCharacter({ AGE: "31" }).speciesTraits ?? []).toEqual([])
      })
      it("maps allies ('AlliesOrganizations' not 'AlliesOrgs')", () => {
        const result = mapFieldsToCharacter({ AlliesOrganizations: "The Shining Hand" })
        expect(result.alliesAndOrganizations).toBe("The Shining Hand")
      })
    })

    describe("features", () => {
      it("parses star items from FeaturesTraits1 into individual classFeatures", () => {
        const result = mapFieldsToCharacter({
          FeaturesTraits1: "=== CLASS FEATURES ===\n* Lay On Hands • PHB-2024 109\nYou have a healing pool.",
        })
        expect(result.classFeatures).toHaveLength(1)
        expect(result.classFeatures![0].name).toBe("Lay On Hands")
        expect(result.classFeatures![0].description).toContain("healing pool")
        expect(result.classFeatures![0].source).toBe("class-feature")
      })
      it("parses star items from FeaturesTraits2 into individual speciesTraits", () => {
        const result = mapFieldsToCharacter({
          FeaturesTraits2: "=== SPECIES TRAITS ===\n* Darkvision • PHB-2024 195\nYou can see in dim light.",
        })
        expect(result.speciesTraits).toHaveLength(1)
        expect(result.speciesTraits![0].name).toBe("Darkvision")
        expect(result.speciesTraits![0].source).toBe("species-trait")
      })
      it("detects actionKind from pipe sub-item inline patterns", () => {
        const result = mapFieldsToCharacter({
          FeaturesTraits1: "=== CLASS FEATURES ===\n* Divine Smite • PHB-2024 109\nDesc.\n   | Divine Smite: Hit • 1 Bonus Action",
        })
        expect(result.classFeatures?.some(f => f.name === "Divine Smite" && f.actionKind === "bonus-action")).toBe(true)
      })
      it("omits classFeatures when all fields have no parseable items", () => {
        const result = mapFieldsToCharacter({ FeaturesTraits1: "", Actions1: "", Actions2: "" })
        expect(result.classFeatures).toBeUndefined()
      })
    })

    // Regression: each was a Custom feature, beside a second one that had the effect or with no effect at all
    describe("features the app can calculate from", () => {
      const summary = (features: Feature[] | undefined) => (features ?? []).map(({ name, description, featureType, levelEffects }) =>
        ({ name, description, featureType, effects: levelEffects?.[0].effects }))

      it.each([
        {
          type: "Spellcasting", list: "classFeatures", text: "=== WIZARD FEATURES ===\n* Spellcasting • PHB 114\nFrom the sheet.",
          field: "spellCastingAbility0", value: "INT", effects: { spellcastingAbility: "intelligence" },
        },
        {
          type: "Hit Points", list: "classFeatures", text: "=== WIZARD FEATURES ===\n* Hit Points • PHB 113\nFrom the sheet.",
          field: "Total", value: "9d6", effects: { hitDiceSize: 6 },
        },
        {
          type: "Size", list: "speciesTraits", text: "=== ORC SPECIES TRAITS ===\n* Size • PHB 195\nFrom the sheet.",
          field: "SIZE", value: "Medium", effects: { size: "Medium" },
        },
        {
          type: "Speed", list: "speciesTraits", text: "=== ORC SPECIES TRAITS ===\n* Speed • PHB 195\nFrom the sheet.",
          field: "Speed", value: "30 ft. (Walking)", effects: { speed: 30 },
        },
      ] as const)("gives the sheet's own $type feature the effect, rather than adding a second one", ({ type, list, text, field, value, effects }) => {
        const result = mapFieldsToCharacter({ FeaturesTraits1: text, [field]: value })
        expect(summary(result[list])).toEqual([{ name: type, description: "From the sheet.", featureType: type, effects }])
      })

      it("gives a Warlock's Pact Magic the spellcasting", () => {
        const result = mapFieldsToCharacter({ FeaturesTraits1: "=== WARLOCK FEATURES ===\n* Pact Magic • PHB 107\nFrom the sheet.", spellCastingAbility0: "CHA" })
        expect(summary(result.classFeatures)).toEqual([
          { name: "Pact Magic", description: "From the sheet.", featureType: "Spellcasting", effects: { spellcastingAbility: "charisma" } },
        ])
      })

      it("describes the sheet's own feature when the sheet doesn't", () => {
        const result = mapFieldsToCharacter({ FeaturesTraits1: "=== WIZARD FEATURES ===\n* Hit Points • PHB 113", Total: "9d6" })
        expect(summary(result.classFeatures)).toEqual([expect.objectContaining({ featureType: "Hit Points", description: expect.stringContaining("hit die") })])
      })

      it("takes no hit die from a multiclass character's mixed hit dice", () => {
        expect(mapFieldsToCharacter({ Total: "3d6+2d10" }).classFeatures).toBeUndefined()
      })

      it("gives a trait named after a sense that sense's range, and adds a trait for a sense with none", () => {
        const result = mapFieldsToCharacter({
          FeaturesTraits1: "=== DROW SPECIES TRAITS ===\n* Superior Darkvision • PHB 24\nYou can see in darkness.",
          AdditionalSenses: "Darkvision 120 ft.\nBlindsight 10 ft.",
        })
        expect(summary(result.speciesTraits)).toEqual([
          { name: "Superior Darkvision", description: "You can see in darkness.", featureType: "Senses", effects: { senses: { darkvision: 120 } } },
          expect.objectContaining({ name: "Blindsight", featureType: "Senses", effects: { senses: { blindsight: 10 } } }),
        ])
        expect(getEffectiveSenses(migrateCharacter(mergeWithDefault(result)))).toMatchObject({ darkvision: 120, blindsight: 10 })
      })

      it("takes a species' ability score increases out of the sheet's scores, which include them", () => {
        const result = mapFieldsToCharacter({
          INT: "20", DEX: "15", CHA: "10",
          FeaturesTraits1: "=== GNOME SPECIES TRAITS ===\n* Ability Score Increase • BR 36\nYour Intelligence score increases by 2.\n\n* Ability Score Increase • PHB 37\nYour Dexterity score increases by 1.",
        })
        expect(summary(result.speciesTraits)).toMatchObject([
          { featureType: "Ability Scores", effects: { abilityScores: { intelligence: 2 } } },
          { featureType: "Ability Scores", effects: { abilityScores: { dexterity: 1 } } },
        ])
        expect(result.abilityScores).toMatchObject({ intelligence: 18, dexterity: 14, charisma: 10 })
        const character = migrateCharacter(mergeWithDefault(result))
        expect(getEffectiveAbilityScore(character, "intelligence")).toBe(20)
        expect(getEffectiveAbilityScore(character, "dexterity")).toBe(15)
      })

      it("takes an increase to each ability score out of all six", () => {
        const result = mapFieldsToCharacter({
          STR: "18", DEX: "14", CON: "16", INT: "10", WIS: "13", CHA: "12",
          FeaturesTraits1: "=== HUMAN SPECIES TRAITS ===\n* Ability Score Increase • BR 31\nYour ability scores each increase by 1.",
        })
        expect(summary(result.speciesTraits)).toMatchObject([{
          featureType: "Ability Scores",
          effects: { abilityScores: { strength: 1, dexterity: 1, constitution: 1, intelligence: 1, wisdom: 1, charisma: 1 } },
        }])
        expect(result.abilityScores).toEqual({ strength: 17, dexterity: 13, constitution: 15, intelligence: 9, wisdom: 12, charisma: 11 })
        expect(getEffectiveAbilityScore(migrateCharacter(mergeWithDefault(result)), "strength")).toBe(18)
      })

      it.each([
        { case: "one class", classLevel: "Fighter 9", hitDice: "9d10", total: 18 },
        { case: "several classes", classLevel: "Fighter 5 / Wizard 2", hitDice: "5d10+2d6", total: 14 },
        { case: "no hit dice", classLevel: "Fighter 9", hitDice: "", total: 18 },
      ])("turns a total increase to the HP maximum into a bonus per level: $case", ({ classLevel, hitDice, total }) => {
        const { feats } = mapFieldsToCharacter({
          "CLASS  LEVEL": classLevel, Total: hitDice,
          FeaturesTraits1: `=== FEATS ===\n* Tough • PHB 170\nYour HP maximum increases by ${total}.`,
        })
        expect(summary(feats)).toMatchObject([{ name: "Tough", featureType: "Max HP Bonus", effects: { hpBonusPerLevel: 2 } }])
      })

      it.each([
        { case: "an amount that isn't a whole number per level", name: "Tough", text: "Your HP maximum increases by 5." },
        { case: "a sentence that goes on", name: "Tough", text: "Your HP maximum increases by 9 while you are raging." },
        { case: "a sentence that goes on after a line break", name: "Tough", text: "Your HP maximum increases by 9\nwhile you are raging." },
        { case: "a feature not known to grow with each level", name: "Homebrew", text: "Your HP maximum increases by 9." },
      ])("keeps an increase to the HP maximum as text: $case", ({ name, text }) => {
        const { feats } = mapFieldsToCharacter({ "CLASS  LEVEL": "Fighter 9", FeaturesTraits1: `=== FEATS ===\n* ${name} • HB\n${text}` })
        expect(feats?.[0]).not.toHaveProperty("featureType")
      })

      it("turns Dwarven Toughness, with no full stop, into a bonus per level", () => {
        const { speciesTraits } = mapFieldsToCharacter({
          "CLASS  LEVEL": "Fighter 9", FeaturesTraits1: "=== DWARF SPECIES TRAITS ===\n* Dwarven Toughness • PHB 188\nYour HP maximum increases by 9",
        })
        expect(summary(speciesTraits)).toMatchObject([{ featureType: "Max HP Bonus", effects: { hpBonusPerLevel: 1 } }])
      })

      it("keeps the limited uses of a feature that also increases the HP maximum", () => {
        const { feats } = mapFieldsToCharacter({
          "CLASS  LEVEL": "Fighter 9", FeaturesTraits1: "=== FEATS ===\n* Tough • HB\nYour HP maximum increases by 18.\n   | 1 / Long Rest • Special",
        })
        expect(feats).toEqual([expect.objectContaining({ actionKind: "other", maxUses: 1, rechargeOn: "long-rest" })])
        expect(feats?.[0]).not.toHaveProperty("featureType")
      })

      it("works out a weapon's numbers from the sheet's full ability scores", () => {
        const result = mapFieldsToCharacter({
          STR: "16", ProfBonus: "+2", "Wpn Name": "Longsword", "Wpn1 AtkBonus": "+5", "Wpn1 Damage": "1d8+3 Slashing",
          FeaturesTraits1: "=== ORC SPECIES TRAITS ===\n* Ability Score Increase • PHB 1\nYour Strength score increases by 2.",
        })
        expect(getEquippedWeaponAttacks(migrateCharacter(mergeWithDefault(result)))[0]).toMatchObject({ attackBonus: 5, damage: "1d8+3" })
      })

      it.each([
        "Two scores of your choice increase by 1.",
        "Two different ability scores each increase by 1.",
      ])("keeps an ability score increase that names no ability as text: %s", (text) => {
        const scores = { STR: "16", DEX: "14", CON: "14", INT: "10", WIS: "10", CHA: "10" }
        const result = mapFieldsToCharacter({ ...scores, FeaturesTraits1: `=== SPECIES TRAITS ===\n* Ability Score Increase • PHB 1\n${text}` })
        expect(result.speciesTraits?.[0].featureType).toBeUndefined()
        expect(result.abilityScores?.strength).toBe(16)
      })

      it("takes a named ability's own increase over the one to each score", () => {
        const result = mapFieldsToCharacter({
          STR: "18", DEX: "14", CON: "16", INT: "10", WIS: "13", CHA: "12",
          FeaturesTraits1: "=== SPECIES TRAITS ===\n* Ability Score Increase • HB\nYour ability scores each increase by 1. Your Strength score increases by 2.",
        })
        expect(result.abilityScores).toMatchObject({ strength: 16, dexterity: 13 })
      })

      it.each([
        { text: "You're a Fey.", creatureType: "Fey" },
        { text: "Your creature type is undead, rather than humanoid.", creatureType: "Undead" },
        { text: "You are a Humanoid. You also count as a Dragon.", creatureType: "Humanoid" },
      ])("reads the creature type its trait names first: $text", ({ text, creatureType }) => {
        const result = mapFieldsToCharacter({ FeaturesTraits1: `=== SPECIES TRAITS ===\n* Creature Type • PHB 1\n${text}` })
        expect(summary(result.speciesTraits)).toEqual([{ name: "Creature Type", description: text, featureType: "Creature Type", effects: { creatureType } }])
      })

      describe("spells from a feature", () => {
        const magicInitiate = "=== FEATS ===\n* Magic Initiate (Cleric) • PHB 201\nYou always have that spell prepared."
        const grantsOf = (feature: Feature | undefined, spells: Spell[] | undefined) =>
          (feature?.levelEffects ?? []).map(({ effects }) => ({ ...effects, grantedSpellIds: effects.grantedSpellIds?.map((id) => spells?.find((spell) => spell.id === id)?.name) }))

        it("makes the feature a spell's source names grant it, with the free casts in the notes", () => {
          const { feats, spells } = mapFieldsToCharacter({
            FeaturesTraits1: magicInitiate,
            spellHeader0: "=== CANTRIPS ===",
            spellName0: "Guidance", spellSource0: "Magic Initiate \\(Cleric\\)", spellNotes0: "D: 1m, V/S",
            spellHeader1: "=== 1st LEVEL ===",
            spellName1: "Bless", spellSource1: "Magic Initiate \\(Cleric\\)", spellNotes1: "1/LR, V/S/M",
            spellName2: "Heroism", spellSource2: "Paladin", spellNotes2: "V/S",
          })
          expect(feats).toEqual([expect.objectContaining({ featureType: "Granted Spells", rechargeOn: "long-rest" })])
          expect(grantsOf(feats?.[0], spells)).toEqual([
            { grantedSpellIds: ["Guidance"] },
            { grantedSpellIds: ["Bless"], grantedSpellsUseSlots: true, grantedSpellsFreeCasts: 1 },
          ])
        })

        it("imports a spell once when the sheet lists its free cast and its slot cast separately", () => {
          const { classFeatures, spells } = mapFieldsToCharacter({
            FeaturesTraits1: "=== PALADIN FEATURES ===\n* Paladin’s Smite • PHB 110\nCast it once for free.",
            spellHeader1: "=== 1st LEVEL ===",
            spellName0: "Divine Smite", spellSource0: "Paladin’s Smite (Always Prepared)", spellNotes0: "1/LR, V", spellPrepared0: "P",
            spellName1: "Divine Smite", spellSource1: "Paladin’s Smite (Always Prepared)", spellNotes1: "V", spellPrepared1: "P",
          })
          expect(spells).toHaveLength(1)
          expect(grantsOf(classFeatures?.[0], spells)).toEqual([{ grantedSpellIds: ["Divine Smite"], grantedSpellsUseSlots: true, grantedSpellsFreeCasts: 1 }])
        })

        it("lets a spell with a row for its slot cast be cast with slots, whatever the feature's text", () => {
          const { feats, spells } = mapFieldsToCharacter({
            FeaturesTraits1: "=== FEATS ===\n* Fey Touched • TCoE 79\nYou learn the Misty Step spell.",
            spellHeader2: "=== 2nd LEVEL ===",
            spellName0: "Misty Step", spellSource0: "Fey Touched", spellNotes0: "1/LR, V", spellPrepared0: "O",
            spellName1: "Misty Step", spellSource1: "Fey Touched", spellNotes1: "V", spellPrepared1: "O",
          })
          expect(grantsOf(feats?.[0], spells)).toEqual([{ grantedSpellIds: ["Misty Step"], grantedSpellsUseSlots: true, grantedSpellsFreeCasts: 1 }])
        })

        it("gives a spell with only a free cast no casts with slots", () => {
          const { feats, spells } = mapFieldsToCharacter({
            FeaturesTraits1: "=== FEATS ===\n* Homebrew • HB\nYou learn the Misty Step spell.",
            spellHeader2: "=== 2nd LEVEL ===", spellName0: "Misty Step", spellSource0: "Homebrew", spellNotes0: "1/LR, V",
          })
          expect(grantsOf(feats?.[0], spells)).toEqual([{ grantedSpellIds: ["Misty Step"], grantedSpellsFreeCasts: 1 }])
        })

        it("leaves a feature used as an action as one", () => {
          const { classFeatures } = mapFieldsToCharacter({
            FeaturesTraits1: "=== FEATURES ===\n* Moon Magic • PHB 1\nDesc.\n   | 1 / Long Rest • 1 Bonus Action",
            spellName0: "Light", spellSource0: "Moon Magic",
          })
          expect(classFeatures).toEqual([expect.objectContaining({ actionKind: "bonus-action", maxUses: 1 })])
          expect(classFeatures?.[0].levelEffects).toBeUndefined()
        })
      })

      it.each([
        { line: "1 / Long Rest • Special", expected: { actionKind: "other", maxUses: 1, rechargeOn: "long-rest" } },
        { line: "2 / Short Rest • 1 Bonus Action", expected: { actionKind: "bonus-action", maxUses: 2, rechargeOn: "short-rest" } },
        { line: "Healing Pool: 10 / Long Rest • 1 Action", expected: { actionKind: "action", maxUses: 10, rechargeOn: "long-rest" } },
      ])("reads limited uses from $line", ({ line, expected }) => {
        const result = mapFieldsToCharacter({ FeaturesTraits1: `=== FEATURES ===\n* Arcane Recovery • PHB 115\nOnce per day.\n   | ${line}` })
        expect(result.classFeatures).toEqual([expect.objectContaining(expected)])
      })

      it("gives no uses to a feature whose sheet entry has no limit", () => {
        const [feature] = mapFieldsToCharacter({ FeaturesTraits1: "=== FEATURES ===\n* Sculpt Spells • PHB 117\nOnce per Long Rest you rest.\n   | Special" }).classFeatures ?? []
        expect(feature).not.toHaveProperty("maxUses")
        expect(feature).not.toHaveProperty("actionKind")
      })

      // Regression: they were left out, like the class rule headings
      it("keeps a feat or species trait that is only a name", () => {
        const result = mapFieldsToCharacter({ FeaturesTraits1: "=== ORC SPECIES TRAITS ===\n* Homebrew Trait • HB\n\n=== FEATS ===\n* Homebrew Feat • HB" })
        expect(result.speciesTraits?.map((trait) => trait.name)).toEqual(["Homebrew Trait"])
        expect(result.feats?.map((feat) => feat.name)).toEqual(["Homebrew Feat"])
      })

      it("leaves out a class feature that is only a name", () => {
        const result = mapFieldsToCharacter({ FeaturesTraits1: "=== WIZARD FEATURES ===\n* Proficiencies • PHB 113\n\n* Evocation Savant • PHB 117\nHalf the cost." })
        expect(result.classFeatures?.map((feature) => feature.name)).toEqual(["Evocation Savant"])
      })
    })

    describe("splitIntoSections", () => {
      it("returns one entry with null heading for text with no headings", () => {
        const sections = splitIntoSections("just some text")
        expect(sections).toHaveLength(1)
        expect(sections[0].heading).toBeNull()
        expect(sections[0].content).toBe("just some text")
      })
      it("splits on === HEADING === lines", () => {
        const sections = splitIntoSections("=== FIRST ===\ncontent1\n=== SECOND ===\ncontent2")
        expect(sections).toHaveLength(3) // preamble (empty), FIRST, SECOND
        expect(sections[1].heading).toBe("FIRST")
        expect(sections[1].content).toBe("content1")
        expect(sections[2].heading).toBe("SECOND")
        expect(sections[2].content).toBe("content2")
      })
      it("trims whitespace from heading labels", () => {
        const sections = splitIntoSections("===  PALADIN FEATURES  ===\ntext")
        expect(sections[1].heading).toBe("PALADIN FEATURES")
      })
      it("produces empty content for a heading with no body", () => {
        const sections = splitIntoSections("=== A ===\n=== B ===\ntext")
        expect(sections[1].content).toBe("")
        expect(sections[2].content).toBe("text")
      })
      it("returns single entry with empty content for empty string", () => {
        const sections = splitIntoSections("")
        expect(sections).toHaveLength(1)
        expect(sections[0].content).toBe("")
      })
    })

    describe("parseFeaturesTraitsText", () => {
      it("parses a star item into classFeatures under a FEATURES heading", () => {
        const { classFeatures } = parseFeaturesTraitsText("=== CLASS FEATURES ===\n* Lay On Hands • PHB-2024 109\nHealing pool.")
        expect(classFeatures).toHaveLength(1)
        expect(classFeatures[0].name).toBe("Lay On Hands")
        expect(classFeatures[0].source).toBe("class-feature")
        expect(classFeatures[0].description).toBe("Healing pool.")
      })
      it("routes items under a TRAITS/SPECIES heading to speciesTraits", () => {
        const { speciesTraits } = parseFeaturesTraitsText("=== ORC SPECIES TRAITS ===\n* Darkvision • PHB-2024 195\nSee in dark.")
        expect(speciesTraits).toHaveLength(1)
        expect(speciesTraits[0].name).toBe("Darkvision")
        expect(speciesTraits[0].source).toBe("species-trait")
      })
      it("routes items under a FEATS heading to feats", () => {
        const { feats } = parseFeaturesTraitsText("=== FEATS ===\n* Magic Initiate • PHB-2024 201\nLearn spells.")
        expect(feats).toHaveLength(1)
        expect(feats[0].name).toBe("Magic Initiate")
        expect(feats[0].source).toBe("feat")
      })
      it("strips source citation from name", () => {
        const { classFeatures } = parseFeaturesTraitsText("=== FEATURES ===\n* Smite • PHB-2024 110")
        expect(classFeatures[0].name).toBe("Smite")
      })
      it("includes pipe sub-items as text in the description", () => {
        const text = "=== FEATURES ===\n* Lay On Hands • PHB-2024 109\nDesc.\n   | Lay On Hands: Heal • 1 Bonus Action"
        const { classFeatures } = parseFeaturesTraitsText(text)
        expect(classFeatures[0].description).toContain("Lay On Hands: Heal")
        expect(classFeatures).toHaveLength(1) // no extra feature created from |
      })
      it("detects actionKind from bullet pipe sub-item (• Bonus Action)", () => {
        const text = "=== FEATURES ===\n* Lay On Hands • PHB-2024 109\nDesc.\n   | Lay On Hands: Heal • 1 Bonus Action"
        const { classFeatures } = parseFeaturesTraitsText(text)
        expect(classFeatures[0].actionKind).toBe("bonus-action")
      })
      it("detects actionKind from colon pipe sub-item (: 1 Action)", () => {
        const text = "=== FEATURES ===\n* Divine Smite • PHB-2024 110\nDesc.\n   | Divine Smite: Hit: 1 Action"
        const { classFeatures } = parseFeaturesTraitsText(text)
        expect(classFeatures[0].actionKind).toBe("action")
      })
      it("uses actionKind from first matching pipe sub-item", () => {
        const text = "=== FEATURES ===\n* Weapon Mastery • PHB-2024 200\nDesc.\n   | Slow: 1 Action\n   | Push: 1 Bonus Action"
        const { classFeatures } = parseFeaturesTraitsText(text)
        expect(classFeatures[0].actionKind).toBe("action")
      })
      it("leaves actionKind undefined when no pipe sub-items have action patterns", () => {
        const { speciesTraits } = parseFeaturesTraitsText("=== SPECIES TRAITS ===\n* Darkvision • PHB-2024 195\nPassive trait.")
        expect(speciesTraits[0].actionKind).toBeUndefined()
      })
      it("handles multi-section combined text (FEATURES then FEATS)", () => {
        const text = "=== PALADIN FEATURES ===\n* Smite • src\n\n=== FEATS ===\n* Alert • src"
        const { classFeatures, feats } = parseFeaturesTraitsText(text)
        expect(classFeatures[0].name).toBe("Smite")
        expect(feats[0].name).toBe("Alert")
      })
      it("discards preamble text before the first heading", () => {
        const text = "You're a Humanoid.\n=== FEATURES ===\n* Smite • src"
        const { classFeatures } = parseFeaturesTraitsText(text)
        expect(classFeatures).toHaveLength(1)
        expect(classFeatures[0].name).toBe("Smite")
      })
      it("returns empty arrays for blank input", () => {
        const result = parseFeaturesTraitsText("")
        expect(result.classFeatures).toHaveLength(0)
        expect(result.speciesTraits).toHaveLength(0)
        expect(result.feats).toHaveLength(0)
      })
      it("produces empty description for a star item with no body lines", () => {
        const { classFeatures } = parseFeaturesTraitsText("=== FEATURES ===\n* Spellcasting • PHB-2024 110")
        expect(classFeatures[0].description).toBe("")
      })
    })

    describe("parseActionsText", () => {
      it("parses bonus action items with actionKind bonus-action", () => {
        const features = parseActionsText("=== BONUS ACTIONS ===\n\nAdrenaline Rush • 2 / Short Rest\nAs a Bonus Action, dash.")
        expect(features).toHaveLength(1)
        expect(features[0].name).toBe("Adrenaline Rush")
        expect(features[0].actionKind).toBe("bonus-action")
        expect(features[0].source).toBe("class-feature")
        expect(features[0].description).toBe("As a Bonus Action, dash.")
      })
      it("parses reaction items with actionKind reaction", () => {
        const features = parseActionsText("=== REACTIONS ===\n\nShield of Faith\nReact to attacks.")
        expect(features[0].actionKind).toBe("reaction")
        expect(features[0].name).toBe("Shield of Faith")
      })
      it("skips ACTIONS section (standard game actions list)", () => {
        const features = parseActionsText("=== ACTIONS ===\nStandard Actions\n     Attack, Dodge, Dash")
        expect(features).toHaveLength(0)
      })
      it("skips SPECIAL section", () => {
        const features = parseActionsText("=== SPECIAL ===\nSome special thing")
        expect(features).toHaveLength(0)
      })
      it("extracts name before bullet from action line", () => {
        const features = parseActionsText("=== BONUS ACTIONS ===\n\nLay On Hands: Heal • Long Rest\nDescription.")
        expect(features[0].name).toBe("Lay On Hands: Heal")
      })
      it("handles items with no bullet suffix in the name line", () => {
        const features = parseActionsText("=== BONUS ACTIONS ===\n\nLay On Hands: Heal\nDescription.")
        expect(features[0].name).toBe("Lay On Hands: Heal")
      })
      it("separates multiple items by blank lines", () => {
        const text = "=== BONUS ACTIONS ===\n\nItem One\nDesc one.\n\nItem Two\nDesc two."
        const features = parseActionsText(text)
        expect(features).toHaveLength(2)
        expect(features[0].name).toBe("Item One")
        expect(features[1].name).toBe("Item Two")
      })
      it("returns empty array for blank input", () => {
        expect(parseActionsText("")).toHaveLength(0)
      })
    })

    describe("spell slots", () => {
      // D&D Beyond stores "N Slots OO..." strings in spellSlotHeader1..9
      // "O" = open slot, missing O = used slot
      const spellSlotsFeatures = (result: ReturnType<typeof mapFieldsToCharacter>) =>
        (result.classFeatures ?? []).filter((feature) => feature.featureType === "Spellcasting")

      it("becomes a Spellcasting class feature giving the ability and slots from the sheet's level on", () => {
        const result = mapFieldsToCharacter({ "CLASS  LEVEL": "Wizard 3", spellCastingAbility0: "INT", spellSlotHeader1: "4 Slots OO", spellSlotHeader2: "2 Slots OO" })
        const features = spellSlotsFeatures(result)
        expect(features).toHaveLength(1)
        expect(features[0]).toMatchObject({ name: "Spellcasting", source: "class-feature" })
        expect(features[0].levelEffects).toEqual([{ level: 3, effects: { spellcastingAbility: "intelligence", spellSlots: { 1: 4, 2: 2 } } }])
      })

      // Regression: the sheet's ability only reached the legacy spellcastingAbility field, which no
      // calculation reads, so an imported caster had no spellcasting ability
      it("gives the sheet's spellcasting ability even with no slots, and it takes effect once imported", () => {
        const result = mapFieldsToCharacter({ "CLASS  LEVEL": "Cleric 1", spellCastingAbility0: "WIS" })
        expect(spellSlotsFeatures(result)[0].levelEffects).toEqual([{ level: 1, effects: { spellcastingAbility: "wisdom" } }])
        expect(getEffectiveSpellcastingAbility(migrateCharacter(mergeWithDefault(result)))).toBe("wisdom")
      })
      it("calculates spent = total - open count from spellSlotHeader", () => {
        // "4 Slots OO" = 4 total, 2 open, 2 used
        const result = mapFieldsToCharacter({ spellSlotHeader1: "4 Slots OO" })
        expect(result.spentSpellSlots).toEqual({ 1: 2 })
      })
      it("all slots open = none spent", () => {
        const result = mapFieldsToCharacter({ spellSlotHeader1: "2 Slots OO" })
        expect(result.spentSpellSlots).toBeUndefined()
      })
      it("handles multiple slot levels", () => {
        const result = mapFieldsToCharacter({
          spellSlotHeader1: "4 Slots OOO",
          spellSlotHeader2: "3 Slots O",
        })
        expect(spellSlotsFeatures(result)[0].levelEffects?.[0].effects).toEqual({ spellSlots: { 1: 4, 2: 3 } })
        expect(result.spentSpellSlots).toEqual({ 1: 1, 2: 2 })
      })
      it("adds no feature for a sheet with no slots and no ability", () => {
        const result = mapFieldsToCharacter({ spellSlotHeader1: "0 Slots" })
        expect(spellSlotsFeatures(result)).toHaveLength(0)
        expect(result.spentSpellSlots).toBeUndefined()
      })
    })

    describe("spellcasting", () => {
      // Regression: the brackets kept the backslashes that PDF text escapes them with
      it("reads escaped brackets as plain ones", () => {
        const result = mapFieldsToCharacter({ spellName0: "Dispel Magic", spellNotes0: "Special: \\(See Description\\)*, V/S" })
        expect(result.spells?.[0].description).toBe("Special: (See Description)*, V/S")
      })

      it("gives each spell the level of the header above it, whatever their field numbers", () => {
        const result = mapFieldsToCharacter({
          spellHeader0: "=== CANTRIPS ===", spellName0: "Light", spellName1: "Ray of Frost", spellName2: "Minor Illusion",
          spellHeader1: "=== 1st LEVEL ===", spellName3: "Shield",
          spellHeader2: "=== 2nd LEVEL ===", spellName4: "Web", spellName5: "Misty Step",
        })
        expect(result.spells?.map((spell) => [spell.name, spell.level])).toEqual([
          ["Light", 0], ["Ray of Frost", 0], ["Minor Illusion", 0], ["Shield", 1], ["Web", 2], ["Misty Step", 2],
        ])
      })

      it("imports a spell whose duration leads with Concentration as a concentration spell", () => {
        const result = mapFieldsToCharacter({ spellName0: "Shield of Faith", spellDuration0: "Concentration up to 10 minutes", spellName1: "Mage Armor", spellDuration1: "8 hours" })
        expect(result.spells?.[0]).toMatchObject({ name: "Shield of Faith", concentration: true, duration: "up to 10 minutes" })
        expect(result.spells?.[1]).toMatchObject({ name: "Mage Armor", duration: "8 hours" })
        expect(result.spells?.[1]).not.toHaveProperty("concentration")
      })

      it("maps spellCastingClass0 and spellCastingAbility0", () => {
        const result = mapFieldsToCharacter({ spellCastingClass0: "Paladin", spellCastingAbility0: "CHA" })
        expect(result.spellcastingClass).toBe("Paladin")
        expect(result.spellcastingAbility).toBe("charisma")
      })
    })

    describe("heroicInspiration", () => {
      // D&D Beyond's Inspiration field is a checkbox: its value is the name of its "on" state
      // (Inspired) when ticked, and Off or nothing at all when not.
      it("is true when the Inspiration checkbox holds its on state", () => {
        expect(mapFieldsToCharacter({ Inspiration: "Inspired" }).heroicInspiration).toBe(true)
        expect(mapFieldsToCharacter({ Inspiration: "Yes" }).heroicInspiration).toBe(true)
      })
      it("is false when the Inspiration checkbox is explicitly Off", () => {
        expect(mapFieldsToCharacter({ Inspiration: "Off" }).heroicInspiration).toBe(false)
        expect(mapFieldsToCharacter({ Inspiration: "off" }).heroicInspiration).toBe(false)
      })
      it("is false when Inspiration field is empty", () => {
        expect(mapFieldsToCharacter({ Inspiration: "" }).heroicInspiration).toBe(false)
      })
    })

    describe("unknown fields", () => {
      it("ignores unrecognized field names gracefully", () => {
        expect(() => mapFieldsToCharacter({ SomeFutureField: "value" })).not.toThrow()
      })
      it("returns partial result when many fields are missing", () => {
        const result = mapFieldsToCharacter({ CharacterName: "Test" })
        expect(result.name).toBe("Test")
        expect(result.abilityScores).toBeUndefined()
      })
    })

    describe("full character mapping", () => {
      it("maps a complete D&D Beyond field record", () => {
        const fields: Record<string, string | boolean> = {
          CharacterName: "Urush Greenshield",
          "CLASS  LEVEL": "Paladin 2",
          BACKGROUND: "Acolyte",
          RACE: "Orc",
          ALIGNMENT: "Chaotic Good",
          "EXPERIENCE POINTS": "360",
          STR: "15", DEX: "10", CON: "13", INT: "12", WIS: "10", CHA: "15",
          StrProf: "", DexProf: "", ConProf: "",
          IntProf: "", WisProf: "P", ChaProf: "P",
          AthleticsProf: "P", IntimidationProf: "P", ReligionProf: "P", InsightProf: "P",
          AC: "18", Init: "+0", Speed: "30 ft. (Walking)",
          MaxHP: "18", CurrentHP: "18", TempHP: "--",
          Total: "2d10",
          ProfBonus: "+2",
          "Wpn Name": "Longsword", "Wpn1 AtkBonus": "+4", "Wpn1 Damage": "1d8+2 Slashing",
          "Wpn Name 2": "Unarmed Strike", "Wpn2 AtkBonus": "+4", "Wpn2 Damage": "3 Bludgeoning",
          GP: "42",
          AGE: "31", HEIGHT: "6ft 1in", WEIGHT: "250",
          spellCastingClass0: "Paladin", spellCastingAbility0: "CHA",
          spellSlotHeader1: "2 Slots OO",
        }
        const result = mapFieldsToCharacter(fields)
        expect(result.name).toBe("Urush Greenshield")
        expect(result.class).toBe("Paladin")
        expect(result.level).toBe(2)
        expect(result.race).toBe("Orc")
        expect(result.background).toBe("Acolyte")
        expect(result.abilityScores?.strength).toBe(15)
        expect(result.abilityScores?.charisma).toBe(15)
        expect(result.savingThrows?.wisdom).toBe(true)
        expect(result.savingThrows?.strength).toBe(false)
        expect(result.skills?.athletics?.proficient).toBe(true)
        expect(result.skills?.acrobatics?.proficient).toBe(false)
        expect(result.armorClass).toBe(18)
        expect(result.initiative).toBe(0)
        expect(result.speed).toBe(30)
        expect(result.hitPoints?.maximum).toBe(18)
        expect(result.hitDice).toBe("2d10")
        expect(result.proficiencyBonus).toBe(2)
        expect(result.equipment?.map((item) => [item.name, item.type])).toEqual([["Longsword", "weapon"]])
        expect(result.speciesTraits?.map((trait) => trait.name)).toContain("Unarmed Strike")
        expect(result.coins?.gp).toBe(42)
        expect(result.spellcastingAbility).toBe("charisma")
        expect(result.spellcastingClass).toBe("Paladin")
        expect(result.classFeatures?.find((feature) => feature.featureType === "Spellcasting")?.levelEffects).toEqual([
          { level: 2, effects: { spellcastingAbility: "charisma", spellSlots: { 1: 2 } } },
        ])
      })
    })
  })

  describe("mergeWithDefault", () => {
    it("assigns a fresh id", () => {
      const result = mergeWithDefault({ name: "Test" })
      expect(result.id).toBeTruthy()
      expect(typeof result.id).toBe("string")
    })
    it("preserves parsed fields over defaults", () => {
      const result = mergeWithDefault({ name: "Urush", level: 2 })
      expect(result.name).toBe("Urush")
      expect(result.level).toBe(2)
    })
    it("fills missing fields from createDefaultCharacter", () => {
      const result = mergeWithDefault({ name: "Urush" })
      expect(result.equipment).toEqual([])
      expect(result.spells).toEqual([])
      expect(result.proficiencyBonus).toBe(2)
    })
    it("sets edition to '2024'", () => {
      const result = mergeWithDefault({})
      expect(result.edition).toBe("2024")
    })
    it("deep-merges abilityScores", () => {
      const result = mergeWithDefault({ abilityScores: { strength: 15 } })
      expect(result.abilityScores.strength).toBe(15)
      expect(result.abilityScores.dexterity).toBe(10)
    })
    it("deep-merges individual skills without wiping others", () => {
      const result = mergeWithDefault({
        skills: { athletics: { proficient: true, expertise: false } },
      })
      expect(result.skills.athletics.proficient).toBe(true)
      expect(result.skills.acrobatics.proficient).toBe(false)
    })
    it("keeps the spent spell slots", () => {
      const result = mergeWithDefault({ spentSpellSlots: { 1: 2 } })
      expect(result.spentSpellSlots).toEqual({ 1: 2 })
    })
    it("merges coins", () => {
      const result = mergeWithDefault({ coins: { cp: 5, sp: 0, ep: 0, gp: 42, pp: 0 } })
      expect(result.coins?.gp).toBe(42)
      expect(result.coins?.cp).toBe(5)
    })
  })
})
