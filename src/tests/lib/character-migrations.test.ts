import { migrateCharacter, migrateCharacters } from "@/lib/character-migrations"
import { createDefaultCharacter } from "@/lib/character-types"
import type { Character, Feature } from "@/lib/character-types"
import { getEffectiveHitDiceSize, getEffectiveSize, getEffectiveSpellcastingAbility, getPreparedSpellsLimit, getSpellSlots } from "@/lib/character-utils"

describe("migrateCharacter", () => {
  it("is a no-op for an already-current character", () => {
    const character = createDefaultCharacter()
    expect(migrateCharacter(character)).toEqual(character)
  })

  it("keeps the Actions module's card layout, and adds none to a character without one", () => {
    const actionLayout = { action: { main: ["weapon:w1"], more: ["spell:s1"] }, reaction: { more: ["feature:f1"] } }
    const stored = JSON.parse(JSON.stringify({ ...createDefaultCharacter(), actionLayout })) as unknown
    expect(migrateCharacter(stored).actionLayout).toEqual(actionLayout)
    expect(migrateCharacter(createDefaultCharacter())).not.toHaveProperty("actionLayout")
  })

  it("backfills useCalculatedArmorClass to true when the stored AC already matches the calculated AC", () => {
    // Default character: no equipment, ability scores all 10 -> calculated AC is 10, same as the
    // stored default. Nothing changes on screen by switching to calculated, so it's safe to do so.
    const raw = { ...createDefaultCharacter() }
    delete raw.useCalculatedArmorClass
    expect(migrateCharacter(raw).useCalculatedArmorClass).toBe(true)
  })

  it("backfills useCalculatedArmorClass to false when the stored AC differs from the calculated AC", () => {
    const raw = { ...createDefaultCharacter(), armorClass: 17 }
    delete raw.useCalculatedArmorClass
    const migrated = migrateCharacter(raw)
    expect(migrated.useCalculatedArmorClass).toBe(false)
    expect(migrated.armorClass).toBe(17)
  })

  it("leaves an explicit true value untouched", () => {
    const raw = { ...createDefaultCharacter(), useCalculatedArmorClass: true }
    expect(migrateCharacter(raw).useCalculatedArmorClass).toBe(true)
  })

  it("leaves an explicit false value untouched", () => {
    const raw = { ...createDefaultCharacter(), useCalculatedArmorClass: false }
    expect(migrateCharacter(raw).useCalculatedArmorClass).toBe(false)
  })

  it("backfills the speed calculated-value flags to true when the stored values already match the calculated ones", () => {
    // A default character has no Species Trait effects, so calculated walk speed is 0 — which does
    // not match the stored default (30), so this case instead uses a character with no baked-in
    // speeds at all to exercise the "matches" path.
    const raw = { ...createDefaultCharacter(), speed: undefined, flySpeed: undefined, swimSpeed: undefined, climbSpeed: undefined, burrowSpeed: undefined }
    delete raw.useCalculatedSpeed
    delete raw.useCalculatedFlySpeed
    delete raw.useCalculatedSwimSpeed
    delete raw.useCalculatedClimbSpeed
    delete raw.useCalculatedBurrowSpeed
    const migrated = migrateCharacter(raw)
    expect(migrated.useCalculatedSpeed).toBe(true)
    expect(migrated.useCalculatedFlySpeed).toBe(true)
    expect(migrated.useCalculatedSwimSpeed).toBe(true)
    expect(migrated.useCalculatedClimbSpeed).toBe(true)
    expect(migrated.useCalculatedBurrowSpeed).toBe(true)
  })

  it("treats null speed/size values from external JSON the same as absent ones", () => {
    // Imported JSON can carry `null` where the model expects an absent key; a strict
    // `=== undefined` check would treat null as a stored custom value and backfill `false`.
    // `any`: null is deliberately outside the Character type, simulating external JSON
    const raw = { ...createDefaultCharacter(), speed: null, flySpeed: null, swimSpeed: null, climbSpeed: null, burrowSpeed: null, size: null }
    delete raw.useCalculatedSpeed
    delete raw.useCalculatedFlySpeed
    delete raw.useCalculatedSwimSpeed
    delete raw.useCalculatedClimbSpeed
    delete raw.useCalculatedBurrowSpeed
    const migrated = migrateCharacter(raw)
    expect(migrated.useCalculatedSpeed).toBe(true)
    expect(migrated.useCalculatedFlySpeed).toBe(true)
    expect(migrated.useCalculatedSwimSpeed).toBe(true)
    expect(migrated.useCalculatedClimbSpeed).toBe(true)
    expect(migrated.useCalculatedBurrowSpeed).toBe(true)
    // A null size is no size: nothing to keep, and the field is not part of a character any more
    expect(migrated).not.toHaveProperty("size")
  })

  it("defaults the speed calculated-value flags to false when the stored values differ from the calculated ones, preserving them (and the size, as a Species Trait)", () => {
    // A pre-existing character has no concept of a species-trait-derived speed/size — it just has
    // whatever number/string the player typed in, which (with no Species Trait effects configured)
    // won't match the feature-derived calculation (0 / ""). Backfilling `true` here would silently
    // replace the player's value with that calculated one — exactly the bug this migration exists
    // to prevent.
    // No species traits: saved before Size, Speed and the rest were required Species Traits
    const raw = { ...createDefaultCharacter(), speciesTraits: [], speed: 25, flySpeed: 10, swimSpeed: 5, climbSpeed: 5, burrowSpeed: 5, size: "Small" }
    delete raw.useCalculatedSpeed
    delete raw.useCalculatedFlySpeed
    delete raw.useCalculatedSwimSpeed
    delete raw.useCalculatedClimbSpeed
    delete raw.useCalculatedBurrowSpeed
    const migrated = migrateCharacter(raw)
    expect(migrated.useCalculatedSpeed).toBe(false)
    expect(migrated.useCalculatedFlySpeed).toBe(false)
    expect(migrated.useCalculatedSwimSpeed).toBe(false)
    expect(migrated.useCalculatedClimbSpeed).toBe(false)
    expect(migrated.useCalculatedBurrowSpeed).toBe(false)
    expect(migrated.speed).toBe(25)
    // Size is a Species Trait now: the typed-in size is kept as one, and is the required Size trait
    expect(migrated.speciesTraits?.filter((trait) => trait.featureType === "Size").map((trait) => trait.levelEffects?.[0].effects)).toEqual([{ size: "Small" }])
    expect(migrated).not.toHaveProperty("size")
  })

  it("only backfills the specific flags that are missing, leaving others untouched", () => {
    const raw = { ...createDefaultCharacter(), useCalculatedSpeed: false }
    delete raw.useCalculatedFlySpeed
    const migrated = migrateCharacter(raw)
    expect(migrated.useCalculatedSpeed).toBe(false)
    // flySpeed 0 (stored) matches the calculated 0 (no species trait), so it backfills to true
    expect(migrated.useCalculatedFlySpeed).toBe(true)
  })

  // Size is a Species Trait: a character no longer has a size of its own, or a flag for one
  it("gives a new character no size fields, and leaves it as it is", () => {
    const fresh = createDefaultCharacter()
    expect(fresh).not.toHaveProperty("size")
    expect(fresh).not.toHaveProperty("useCalculatedSize")
    expect(migrateCharacter(fresh)).toBe(fresh)
  })

  it("drops the old size fields from a stored character", () => {
    const migrated = migrateCharacter({ ...createDefaultCharacter(), size: "Medium", useCalculatedSize: false })
    expect(migrated).not.toHaveProperty("size")
    expect(migrated).not.toHaveProperty("useCalculatedSize")
  })

  it("rejects input that is not a character record", () => {
    expect(() => migrateCharacter(null)).toThrow(TypeError)
    expect(() => migrateCharacter(undefined)).toThrow(TypeError)
    expect(() => migrateCharacter("Thorin")).toThrow(TypeError)
    expect(() => migrateCharacter([createDefaultCharacter()])).toThrow(TypeError)
  })

  describe("legacy spellcasting/hit-die Feature import", () => {
    // These fixtures explicitly clear classFeatures to simulate a genuinely pre-existing (legacy)
    // character — one saved before createDefaultCharacter started granting a starter "Hit Points"
    // Feature, so it never got one. A real legacy character can't carry a Feature that didn't exist
    // yet; only brand-new characters created under the current code do.
    it("synthesizes a Feature granting the legacy spellcasting ability when nothing else grants one", () => {
      const raw = { ...createDefaultCharacter(), classFeatures: [], spellcastingAbility: "intelligence", hitDice: "" }
      delete raw.useCalculatedArmorClass // saved before the calculated-value flags: a legacy character
      const migrated = migrateCharacter(raw)
      expect(getEffectiveSpellcastingAbility(migrated)).toBe("intelligence")
      // Named plainly, not "Legacy Spellcasting" — it's meant to be a normal, permanent Feature,
      // not a disposable placeholder a player might delete and lose spellcasting functionality.
      // Alongside it, the required class features every character gets.
      expect(migrated.classFeatures!.map((f) => f.name)).toEqual(["Hit Points", "Ability Score Improvement", "Spellcasting"])
    })

    it("does not synthesize a Spellcasting Feature from a legacy value that is not an ability", () => {
      const raw = { ...createDefaultCharacter(), classFeatures: [], spellcastingAbility: "Intelligence (INT)", hitDice: "" }
      delete raw.useCalculatedArmorClass // saved before the calculated-value flags: a legacy character
      expect(migrateCharacter(raw).classFeatures!.map((f) => f.featureType)).toEqual(["Hit Points", "Ability Score Improvement"])
    })

    it("synthesizes a Feature granting the legacy hit die size when nothing else grants one", () => {
      const raw = { ...createDefaultCharacter(), classFeatures: [], hitDice: "1d10" }
      delete raw.useCalculatedArmorClass // saved before the calculated-value flags: a legacy character
      const migrated = migrateCharacter(raw)
      expect(getEffectiveHitDiceSize(migrated)).toBe(10)
      // spellcastingAbility defaults to "" on a fresh character, so no spellcasting Feature is added:
      // just Hit Points and the required Ability Score Improvement
      expect(migrated.classFeatures).toHaveLength(2)
      // Named plainly, not "Legacy Hit Points" — see note on the spellcasting case above.
      expect(migrated.classFeatures!.find((f) => f.featureType === "Hit Points")?.name).toBe("Hit Points")
    })

    it("prefers an explicit legacy hitDiceSize over parsing hitDice", () => {
      const raw = { ...createDefaultCharacter(), classFeatures: [], hitDice: "1d8", hitDiceSize: 12 }
      delete raw.useCalculatedArmorClass // saved before the calculated-value flags: a legacy character
      const migrated = migrateCharacter(raw)
      expect(getEffectiveHitDiceSize(migrated)).toBe(12)
    })

    it("synthesizes separate Features for spellcasting and hit die, so editing one in the Features tab can't drop the other", () => {
      const raw = { ...createDefaultCharacter(), classFeatures: [], spellcastingAbility: "wisdom", hitDice: "1d8" }
      delete raw.useCalculatedArmorClass // saved before the calculated-value flags: a legacy character
      const migrated = migrateCharacter(raw)
      expect(migrated.classFeatures).toHaveLength(3)
      expect(getEffectiveSpellcastingAbility(migrated)).toBe("wisdom")
      expect(getEffectiveHitDiceSize(migrated)).toBe(8)
    })

    it("does not synthesize a duplicate Feature when one already grants the legacy value", () => {
      const raw = {
        ...createDefaultCharacter(),
        spellcastingAbility: "wisdom",
        hitDice: "",
        classFeatures: [
          { id: "f1", name: "Spellcasting", description: "", source: "class-feature", levelEffects: [{ level: 1, effects: { spellcastingAbility: "wisdom" } }] },
        ],
      }
      delete raw.useCalculatedArmorClass // saved before the calculated-value flags: a legacy character
      const migrated = migrateCharacter(raw)
      expect(migrated.classFeatures!.filter((f) => f.levelEffects?.some((tier) => tier.effects.spellcastingAbility))).toHaveLength(1)
    })

    it("also covers PDF-imported characters, whose plain Features have no levelEffects", () => {
      const raw = {
        ...createDefaultCharacter(),
        spellcastingAbility: "charisma",
        hitDice: "1d8",
        classFeatures: [{ id: "f1", name: "Bardic Inspiration", description: "Imported from PDF", source: "class-feature" }],
      }
      delete raw.useCalculatedArmorClass // saved before the calculated-value flags: a legacy character
      const migrated = migrateCharacter(raw)
      expect(getEffectiveSpellcastingAbility(migrated)).toBe("charisma")
      expect(getEffectiveHitDiceSize(migrated)).toBe(8)
      expect(migrated.classFeatures).toHaveLength(4)
    })

    it("normalizes a legacy string-shaped classFeatures instead of spreading it character-by-character", () => {
      const raw = {
        ...createDefaultCharacter(),
        classFeatures: "Rage, Reckless Attack, Danger Sense",
        spellcastingAbility: "wisdom",
        hitDice: "",
      }
      delete raw.useCalculatedArmorClass // saved before the calculated-value flags: a legacy character
      expect(() => migrateCharacter(raw)).not.toThrow()
      const migrated = migrateCharacter(raw)
      // Only the synthesized "Spellcasting" Feature and the required ones — the legacy string was
      // discarded via safeFeatures(), not spread into ~35 one-character entries.
      expect(migrated.classFeatures!.map((f) => f.name)).toEqual(["Hit Points", "Ability Score Improvement", "Spellcasting"])
    })
  })

  describe("featureType backfill", () => {
    it("backfills featureType onto a Feature that predates the field", () => {
      const raw = {
        ...createDefaultCharacter(),
        classFeatures: [
          { id: "f1", name: "Rage", description: "", source: "class-feature", levelEffects: [{ level: 1, effects: { savingThrowProficiencies: ["strength"] } }] },
        ],
      }
      delete raw.useCalculatedArmorClass // also exercises the CALCULATED_VALUE_FLAGS-gated path
      const migrated = migrateCharacter(raw)
      expect(migrated.classFeatures!.find((f) => f.id === "f1")?.featureType).toBe("Saving Throw Proficiency")
    })

    it("backfills featureType even when every CALCULATED_VALUE_FLAGS key is already present (the PDF-import merge path)", () => {
      // createDefaultCharacter() already has every CALCULATED_VALUE_FLAGS key set, same as the
      // { ...createDefaultCharacter(), ...parsed } merge PDF import produces (see mergeWithDefault
      // in pdf-parser.ts) — deliberately NOT deleting any flag here, so migrateCharacter's
      // CALCULATED_VALUE_FLAGS gate is skipped entirely. The featureType backfill must still run.
      const raw = {
        ...createDefaultCharacter(),
        classFeatures: [
          { id: "f1", name: "Bardic Inspiration", description: "", source: "class-feature", actionKind: "bonus-action" },
        ],
      }
      const migrated = migrateCharacter(raw)
      expect(migrated.classFeatures!.find((f) => f.name === "Bardic Inspiration")?.featureType).toBe("Action")
    })

    it("does not re-infer the type of a Feature that already has one", () => {
      // An Action feature whose action kind was cleared would infer as Custom
      const raw = {
        ...createDefaultCharacter(),
        classFeatures: [
          { id: "f1", name: "Second Wind", description: "", source: "class-feature", featureType: "Action" },
        ],
      }
      const migrated = migrateCharacter(raw)
      expect(migrated.classFeatures!.find((f) => f.id === "f1")?.featureType).toBe("Action")
    })

    // '' was the type of a feature with no mechanical effect, before Custom
    it("retypes a Feature stored with featureType '' as Custom, keeping the rest of it", () => {
      const untyped = { id: "f1", name: "Font of Magic", description: "Sorcery points.", highlights: "**2** points", source: "class-feature", featureType: "" }
      const raw = { ...createDefaultCharacter(), feats: [untyped] }
      const migrated = migrateCharacter(raw)
      expect(migrated.feats).toEqual([{ ...untyped, featureType: "Custom" }])
      // Run again on its own result, nothing changes
      expect(migrateCharacter(migrated)).toBe(migrated)
    })

    it.each([
      ["Prepared Spells", "Spellcasting", { preparedSpells: 4 }],
      ["Spells", "Granted Spells", { grantedSpellIds: ["bless"], grantedSpellsUseSlots: true, grantedSpellsFreeCasts: 1 }],
    ])("retypes a %s Feature as %s in every list, keeping the rest of it", (oldType, newType, effects) => {
      const stored = (id: string, source: string) => ({
        id, name: oldType, description: "From the book.", source, featureType: oldType, rechargeOn: "long-rest",
        spentFreeCastsBySpellId: { bless: 1 }, levelEffects: [{ level: 1, effects }],
      })
      const base = createDefaultCharacter()
      const migrated = migrateCharacter({
        ...base,
        classFeatures: [...base.classFeatures!, stored("c", "class-feature")],
        speciesTraits: [...base.speciesTraits!, stored("s", "species-trait")],
        backgroundFeatures: [stored("b", "background")],
        feats: [stored("f", "feat")],
      })
      expect(migrated.classFeatures!.at(-1)).toEqual({ ...stored("c", "class-feature"), featureType: newType })
      expect(migrated.speciesTraits!.at(-1)).toEqual({ ...stored("s", "species-trait"), featureType: newType })
      expect(migrated.backgroundFeatures).toEqual([{ ...stored("b", "background"), featureType: newType }])
      expect(migrated.feats).toEqual([{ ...stored("f", "feat"), featureType: newType }])
      expect(migrateCharacter(migrated)).toBe(migrated)
    })

    it("keeps the spell slots and prepared spell limit of a character with a feature for each", () => {
      const base = createDefaultCharacter()
      const migrated = migrateCharacter({
        ...base,
        level: 2,
        classFeatures: [
          ...base.classFeatures!,
          { id: "slots", name: "Spellcasting", description: "", source: "class-feature", featureType: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "wisdom", spellSlots: { 1: 2 } } }] },
          { id: "prepared", name: "Prepared Spells", description: "", source: "class-feature", featureType: "Prepared Spells", levelEffects: [{ level: 1, effects: { preparedSpells: 4 } }, { level: 2, effects: { preparedSpells: 5 } }] },
        ],
      })
      expect(getPreparedSpellsLimit(migrated)).toEqual({ total: 5, breakdown: "5 (Prepared Spells Class Feature)" })
      expect(getSpellSlots(migrated)[1].total).toBe(2)
      expect(getEffectiveSpellcastingAbility(migrated)).toBe("wisdom")
    })

    it("gives a legacy-synthesized Spellcasting Feature the correct featureType", () => {
      const raw = { ...createDefaultCharacter(), classFeatures: [], spellcastingAbility: "intelligence", hitDice: "" }
      delete raw.useCalculatedArmorClass // saved before the calculated-value flags: a legacy character
      const migrated = migrateCharacter(raw)
      expect(migrated.classFeatures!.find((f) => f.name === "Spellcasting")?.featureType).toBe("Spellcasting")
    })

    it("backfills featureType on every feature list, not just classFeatures", () => {
      const raw = {
        ...createDefaultCharacter(),
        speciesTraits: [{ id: "f1", name: "Darkvision", description: "", source: "species-trait", levelEffects: [{ level: 1, effects: { senses: { darkvision: 60 } } }] }],
        feats: [{ id: "f2", name: "Tough", description: "", source: "feat", levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 2 } }] }],
        backgroundFeatures: [{ id: "f3", name: "Acolyte", description: "", source: "background" }],
      }
      const migrated = migrateCharacter(raw)
      expect(migrated.speciesTraits!.find((f) => f.id === "f1")?.featureType).toBe("Senses")
      expect(migrated.feats![0].featureType).toBe("Max HP Bonus")
      expect(migrated.backgroundFeatures![0].featureType).toBe("Custom")
    })
  })

  // Size is a Species Trait. A size the user entered by hand becomes one; a value nothing proves
  // they chose (the old "Medium" default) is not turned into a trait. Either way the character ends
  // up with the required Size trait: the one carried over, or the default.
  describe("custom size", () => {
    const sizeTraits = (character: ReturnType<typeof migrateCharacter>) =>
      (character.speciesTraits ?? []).filter((trait) => trait.levelEffects?.some((tier) => tier.effects?.size))
    // The required Size trait's starting value, not one carried over from the stored size
    const defaultSizeTrait = expect.objectContaining({
      featureType: "Size", description: expect.stringContaining("Update it to match your species"),
      levelEffects: [{ level: 1, effects: { size: "Medium" } }],
    })

    it("turns a size the user switched to custom into a Species Trait granting it", () => {
      const migrated = migrateCharacter({ ...createDefaultCharacter(), speciesTraits: [], size: "Small", useCalculatedSize: false })
      expect(sizeTraits(migrated)).toEqual([expect.objectContaining({
        name: "Size", source: "species-trait", featureType: "Size", levelEffects: [{ level: 1, effects: { size: "Small" } }],
      })])
      expect(migrated).not.toHaveProperty("useCalculatedSize")
    })

    // The flag is no evidence for Medium: the migration that added it stored `false` for every
    // older character whose size didn't match the calculated one, the old default included
    it("does not turn a stored Medium into a trait, even with the custom flag set", () => {
      const migrated = migrateCharacter({ ...createDefaultCharacter(), speciesTraits: [], size: "Medium", useCalculatedSize: false })
      expect(sizeTraits(migrated)).toEqual([defaultSizeTrait])
    })

    it("turns an older character's non-default size into a trait, since only the user could have set it", () => {
      const raw: Record<string, unknown> = { ...createDefaultCharacter(), speciesTraits: [], size: "Large" }
      expect(sizeTraits(migrateCharacter(raw))[0].levelEffects?.[0].effects).toEqual({ size: "Large" })
    })

    it("does not turn an older character's Medium into a trait: it was the default, not necessarily a choice", () => {
      const raw: Record<string, unknown> = { ...createDefaultCharacter(), speciesTraits: [], size: "Medium" }
      expect(sizeTraits(migrateCharacter(raw))).toEqual([defaultSizeTrait])
    })

    it("adds nothing when the size is calculated, or a trait already grants one", () => {
      const calculated = migrateCharacter({ ...createDefaultCharacter(), speciesTraits: [], size: "Small", useCalculatedSize: true })
      expect(sizeTraits(calculated)).toEqual([defaultSizeTrait])
      const granted = {
        id: "t1", name: "Small", description: "", source: "species-trait" as const, featureType: "Size" as const,
        levelEffects: [{ level: 1, effects: { size: "Small" } }],
      }
      const withTrait = migrateCharacter({ ...createDefaultCharacter(), speciesTraits: [granted], size: "Tiny", useCalculatedSize: false })
      expect(sizeTraits(withTrait)).toEqual([granted])
    })

    // Regression: only traits active at the current level were checked, so a level-3 character with
    // a trait granting Large at level 5 gained a second, conflicting Size trait
    it("adds nothing when a Feature grants a size only at a higher level", () => {
      const later = {
        id: "t1", name: "Large Form", description: "", source: "species-trait" as const, featureType: "Size" as const,
        levelEffects: [{ level: 5, effects: { size: "Large" } }],
      }
      const migrated = migrateCharacter({ ...createDefaultCharacter(), level: 3, speciesTraits: [later], size: "Small", useCalculatedSize: false })
      expect(sizeTraits(migrated)).toEqual([later])
    })
  })

  // The Spellcasting Ability type became Spellcasting, which gives the spell slots as well
  describe("Spellcasting Ability features", () => {
    const old = (overrides: Record<string, unknown> = {}) => ({
      id: "sa", name: "Spellcasting Ability", description: "", source: "class-feature", featureType: "Spellcasting Ability",
      levelEffects: [{ level: 1, effects: { spellcastingAbility: "charisma" } }], ...overrides,
    })

    it("become Spellcasting features keeping their ability, in whichever list they are", () => {
      const raw = { ...createDefaultCharacter(), feats: [old({ id: "ft", source: "feat" })] }
      const migrated = migrateCharacter({ ...raw, classFeatures: [...raw.classFeatures!, old()] })
      const retyped = [...migrated.classFeatures!, ...migrated.feats!].filter((f) => f.featureType === "Spellcasting")
      expect(retyped.map((f) => [f.id, f.levelEffects])).toEqual([
        ["sa", [{ level: 1, effects: { spellcastingAbility: "charisma" } }]],
        ["ft", [{ level: 1, effects: { spellcastingAbility: "charisma" } }]],
      ])
      expect(getEffectiveSpellcastingAbility(migrated)).toBe("charisma")
    })

    // Its Name field was hidden, so a feature named after the old type was named by the app
    it("take the new default name when named after the old type, and keep any other name", () => {
      const raw = createDefaultCharacter()
      const migrated = migrateCharacter({ ...raw, classFeatures: [...raw.classFeatures!, old(), old({ id: "w", name: "Wizard Spellcasting" })] })
      expect(migrated.classFeatures!.filter((f) => f.featureType === "Spellcasting").map((f) => f.name)).toEqual(["Spellcasting", "Wizard Spellcasting"])
    })
  })

  // Spell slots were entered on the character as `{ 1: { total, used }, ..., 9: { total, used } }`
  // before the Spellcasting class feature gave them
  describe("spell slots", () => {
    const legacySlots = (slots: Record<number, { total: number; used: number }>) => {
      const all: Record<number, { total: number; used: number }> = {}
      for (let level = 1; level <= 9; level++) all[level] = slots[level] ?? { total: 0, used: 0 }
      return all
    }
    const spellcastingFeatures = (character: Character) => (character.classFeatures ?? []).filter((f) => f.featureType === "Spellcasting")
    // A character saved before spentSpellSlots existed
    const legacyCharacter = (overrides: Record<string, unknown>): Record<string, unknown> => {
      const raw: Record<string, unknown> = { ...createDefaultCharacter(), ...overrides }
      delete raw.spentSpellSlots
      return raw
    }
    const withClassFeature = (feature: Record<string, unknown>) => [...createDefaultCharacter().classFeatures!, feature]

    it("turns entered slots into a Spellcasting class feature from the character's level on, keeping the spent ones", () => {
      const raw = legacyCharacter({ level: 5, spellSlots: legacySlots({ 1: { total: 4, used: 1 }, 2: { total: 3, used: 0 }, 3: { total: 2, used: 2 } }) })
      const migrated = migrateCharacter(raw)
      expect(spellcastingFeatures(migrated)).toEqual([expect.objectContaining({
        name: "Spellcasting", source: "class-feature", featureType: "Spellcasting",
        levelEffects: [{ level: 5, effects: { spellSlots: { 1: 4, 2: 3, 3: 2 } } }],
      })])
      expect(migrated.spentSpellSlots).toEqual({ 1: 1, 3: 2 })
      expect(migrated).not.toHaveProperty("spellSlots")
      // Nothing on screen changes
      expect(getSpellSlots(migrated)[1]).toEqual({ total: 4, used: 1 })
      expect(getSpellSlots(migrated)[3]).toEqual({ total: 2, used: 2 })
    })

    it("adds the feature after the character's own class features", () => {
      const migrated = migrateCharacter(legacyCharacter({ spellSlots: legacySlots({ 1: { total: 2, used: 0 } }) }))
      expect(migrated.classFeatures?.map((f) => f.featureType)).toEqual(["Hit Points", "Ability Score Improvement", "Spellcasting"])
    })

    it("adds the slots to the character's Spellcasting class feature as a row with its ability", () => {
      const ability = { id: "sa", name: "Spellcasting", description: "", source: "class-feature", featureType: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "wisdom" } }] }
      const migrated = migrateCharacter(legacyCharacter({ level: 3, classFeatures: withClassFeature(ability), spellSlots: legacySlots({ 1: { total: 4, used: 0 } }) }))
      expect(spellcastingFeatures(migrated).map((f) => [f.id, f.levelEffects])).toEqual([["sa", [
        { level: 1, effects: { spellcastingAbility: "wisdom" } },
        { level: 3, effects: { spellcastingAbility: "wisdom", spellSlots: { 1: 4 } } },
      ]]])
      expect(getEffectiveSpellcastingAbility(migrated)).toBe("wisdom")
      expect(getSpellSlots(migrated)[1].total).toBe(4)
    })

    it("puts the slots on the row at the character's level when there is one", () => {
      const ability = { id: "sa", name: "Spellcasting", description: "", source: "class-feature", featureType: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "wisdom" } }] }
      const migrated = migrateCharacter(legacyCharacter({ level: 1, classFeatures: withClassFeature(ability), spellSlots: legacySlots({ 1: { total: 2, used: 0 } }) }))
      expect(spellcastingFeatures(migrated)[0].levelEffects).toEqual([{ level: 1, effects: { spellcastingAbility: "wisdom", spellSlots: { 1: 2 } } }])
    })

    // The old type's features are retyped first, so they take the slots too
    it("adds the slots to a feature of the old Spellcasting Ability type", () => {
      const ability = { id: "sa", name: "Spellcasting Ability", description: "", source: "class-feature", featureType: "Spellcasting Ability", levelEffects: [{ level: 1, effects: { spellcastingAbility: "intelligence" } }] }
      const migrated = migrateCharacter(legacyCharacter({ level: 2, classFeatures: withClassFeature(ability), spellSlots: legacySlots({ 1: { total: 3, used: 0 } }) }))
      expect(spellcastingFeatures(migrated)).toEqual([expect.objectContaining({ id: "sa", name: "Spellcasting" })])
      expect(spellcastingFeatures(migrated)[0].levelEffects?.at(-1)).toEqual({ level: 2, effects: { spellcastingAbility: "intelligence", spellSlots: { 1: 3 } } })
    })

    // Innate spellcasting from a species isn't where a class's slots go
    it("gives the slots a class feature of their own when only a species trait grants an ability", () => {
      const drowMagic = { id: "dm", name: "Drow Magic", description: "", source: "species-trait", featureType: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "charisma" } }] }
      const base = createDefaultCharacter()
      const migrated = migrateCharacter(legacyCharacter({ speciesTraits: [...base.speciesTraits!, drowMagic], spellSlots: legacySlots({ 1: { total: 2, used: 0 } }) }))
      expect(migrated.speciesTraits?.find((f) => f.id === "dm")).toEqual(drowMagic)
      expect(spellcastingFeatures(migrated)).toEqual([expect.objectContaining({ levelEffects: [{ level: 1, effects: { spellSlots: { 1: 2 } } }] })])
    })

    // Every character used to be saved with nine empty levels: that is no evidence of a spellcaster
    it("adds nothing for a character with no slots, and drops the empty field", () => {
      const migrated = migrateCharacter(legacyCharacter({ spellSlots: legacySlots({}) }))
      expect(spellcastingFeatures(migrated)).toEqual([])
      expect(migrated).not.toHaveProperty("spellSlots")
      expect(migrated).not.toHaveProperty("spentSpellSlots")
    })

    it("counts no more spent than there were, and ignores malformed entries", () => {
      const migrated = migrateCharacter(legacyCharacter({ spellSlots: { 1: { total: 2, used: 9 }, 2: { total: "3", used: 1 }, 3: null, 4: { total: 1.9 } } }))
      expect(spellcastingFeatures(migrated)[0].levelEffects?.[0].effects).toEqual({ spellSlots: { 1: 2, 4: 1 } })
      expect(migrated.spentSpellSlots).toEqual({ 1: 2 })
    })

    // Not from any real save; an import file can be hand-edited into it
    it("keeps spent slots already recorded the current way", () => {
      const migrated = migrateCharacter({ ...createDefaultCharacter(), spentSpellSlots: { 2: 1 }, spellSlots: legacySlots({ 1: { total: 2, used: 1 } }) })
      expect(migrated.spentSpellSlots).toEqual({ 2: 1 })
    })

    it("adds no slots when a feature already gives some, but still drops the old field", () => {
      const feature = { id: "slots", name: "Spellcasting", description: "", source: "class-feature" as const, featureType: "Spellcasting" as const, levelEffects: [{ level: 1, effects: { spellSlots: { 1: 2 } } }] }
      const migrated = migrateCharacter({ ...createDefaultCharacter(), level: 3, classFeatures: withClassFeature(feature), spellSlots: legacySlots({ 1: { total: 4, used: 1 } }) })
      expect(spellcastingFeatures(migrated)).toEqual([feature])
      expect(migrated).not.toHaveProperty("spellSlots")
    })

    it("is a no-op the second time", () => {
      const once = migrateCharacter(legacyCharacter({ spellSlots: legacySlots({ 1: { total: 2, used: 1 } }) }))
      expect(migrateCharacter(once)).toBe(once)
    })
  })

  // Every character has exactly one Hit Points class feature, and one Creature Type and Size species
  // trait. See ensureRequiredFeatures for the rules; these cover the wiring.
  describe("required features", () => {
    const types = (features: Feature[] | undefined) => (features ?? []).map((f) => f.featureType)

    it("gives a character saved before they existed every required feature, with the starting values", () => {
      const migrated = migrateCharacter({ ...createDefaultCharacter(), classFeatures: [], speciesTraits: [] })
      expect(types(migrated.classFeatures)).toEqual(["Hit Points", "Ability Score Improvement"])
      expect(migrated.classFeatures![1].levelEffects).toEqual([{ level: 1, effects: { abilityScoreImprovementLevels: [4, 8, 12, 16, 19] } }])
      // Speed and Languages are not required: a new character starts with them, an older one doesn't
      expect(types(migrated.speciesTraits)).toEqual(["Creature Type", "Size"])
      expect(getEffectiveHitDiceSize(migrated)).toBe(8)
      expect(getEffectiveSize(migrated).size).toBe("Medium")
      expect(migrated.speciesTraits![0].levelEffects).toEqual([{ level: 1, effects: { creatureType: "Humanoid" } }])
    })

    it("adopts the character's own feature of a required type instead of adding one", () => {
      const size: Feature = { id: "s1", name: "Small", description: "", source: "species-trait", featureType: "Size", levelEffects: [{ level: 1, effects: { size: "Small" } }] }
      const migrated = migrateCharacter({ ...createDefaultCharacter(), speciesTraits: [size] })
      expect(migrated.speciesTraits!.filter((f) => f.featureType === "Size")).toEqual([size])
      expect(getEffectiveSize(migrated).size).toBe("Small")
    })

    it("relabels every other feature of a required type as legacy, without changing what it grants", () => {
      const size = (id: string, source: Feature["source"], value: string): Feature => ({
        id, name: id, description: "", source, featureType: "Size", levelEffects: [{ level: 1, effects: { size: value } }],
      })
      const raw = { ...createDefaultCharacter(), speciesTraits: [size("base", "species-trait", "Small"), size("growth", "species-trait", "Medium")], feats: [size("feat", "feat", "Large")] }
      const migrated = migrateCharacter(raw)
      expect(types(migrated.speciesTraits)).toEqual(["Creature Type", "Size", "Size (legacy)"])
      expect(types(migrated.feats)).toEqual(["Size (legacy)"])
      expect(getEffectiveSize(migrated).size).toBe(getEffectiveSize(raw).size)
    })

    it("leaves Speed and Language features as they are, however many there are", () => {
      const grant = (id: string, source: Feature["source"], featureType: "Speed" | "Language"): Feature => ({ id, name: id, description: "", source, featureType })
      const speciesTraits = [grant("walk", "species-trait", "Speed"), grant("tongues", "species-trait", "Language")]
      const feats = [grant("mobile", "feat", "Speed"), grant("linguist", "feat", "Language")]
      const migrated = migrateCharacter({ ...createDefaultCharacter(), speciesTraits, feats })
      expect(types(migrated.speciesTraits)).toEqual(["Creature Type", "Size", "Speed", "Language"])
      expect(migrated.feats).toEqual(feats)
    })

    it("treats a Creature Type feature from an older record as the required one", () => {
      const trait = { id: "c1", name: "Fey", description: "", source: "species-trait", levelEffects: [{ level: 1, effects: { creatureType: "Fey" } }] }
      const migrated = migrateCharacter({ ...createDefaultCharacter(), speciesTraits: [trait] })
      expect(migrated.speciesTraits!.filter((f) => f.featureType === "Creature Type").map((f) => f.id)).toEqual(["c1"])
    })

    it("changes nothing the second time", () => {
      const once = migrateCharacter({ ...createDefaultCharacter(), classFeatures: [], speciesTraits: [] })
      expect(migrateCharacter(once)).toBe(once)
    })
  })

  // Exhaustion was an on/off condition before it had levels. A stored "Exhaustion" proves level 1
  // and no more, so that is what it becomes.
  describe("exhaustion level", () => {
    it("turns a stored Exhaustion condition into level 1, keeping the other conditions", () => {
      const migrated = migrateCharacter({ ...createDefaultCharacter(), conditions: ["Poisoned", "Exhaustion"] })
      expect(migrated.exhaustionLevel).toBe(1)
      expect(migrated.conditions).toEqual(["Poisoned"])
    })

    it("leaves a character that already has a level alone", () => {
      const raw = { ...createDefaultCharacter(), conditions: ["Exhaustion"], exhaustionLevel: 3 }
      expect(migrateCharacter(raw).exhaustionLevel).toBe(3)
    })

    it("adds no level to a character without the condition", () => {
      const migrated = migrateCharacter({ ...createDefaultCharacter(), conditions: ["Prone"] })
      expect(migrated).not.toHaveProperty("exhaustionLevel")
      expect(migrated.conditions).toEqual(["Prone"])
    })
  })

  describe("retired Gold sheet colour", () => {
    it.each(["#eab308", "#EAB308"])("moves %s to Logo gold", (sheetColor) => {
      expect(migrateCharacter({ ...createDefaultCharacter(), sheetColor }).sheetColor).toBe("#d2aa32")
    })

    it("leaves other colours alone", () => {
      for (const sheetColor of ["#d2aa32", "#8b5cf6", "#eab309"]) {
        expect(migrateCharacter({ ...createDefaultCharacter(), sheetColor }).sheetColor).toBe(sheetColor)
      }
    })

    it("adds no colour to a character without one", () => {
      const raw = { ...createDefaultCharacter() }
      delete raw.sheetColor
      expect(migrateCharacter(raw)).not.toHaveProperty("sheetColor")
    })
  })

  describe("equipment uses backfill", () => {
    it("relocates a legacy consumedUses-style uses to charges for a magic item with charges configured", () => {
      const raw = {
        ...createDefaultCharacter(),
        equipment: [{ id: "e1", name: "Wand", quantity: 1, weight: 1, description: "", equipped: true, type: "other", magic: true, maxUses: 3, uses: 2 }],
      }
      const migrated = migrateCharacter(raw)
      expect(migrated.equipment![0].spentCharges).toBe(2)
      expect(migrated.equipment![0].consumedUses).toBeUndefined()
      expect("uses" in migrated.equipment![0]).toBe(false)
    })

    it("relocates a legacy uses to consumedUses for a plain consumable item", () => {
      const raw = {
        ...createDefaultCharacter(),
        equipment: [{ id: "e1", name: "Potion", quantity: 5, weight: 1, description: "", equipped: true, type: "consumable", uses: 2 }],
      }
      const migrated = migrateCharacter(raw)
      expect(migrated.equipment![0].consumedUses).toBe(2)
      expect(migrated.equipment![0].spentCharges).toBeUndefined()
      expect("uses" in migrated.equipment![0]).toBe(false)
    })

    it("does not touch an item that already has no legacy uses field", () => {
      const raw = {
        ...createDefaultCharacter(),
        equipment: [{ id: "e1", name: "Rope", quantity: 1, weight: 1, description: "", equipped: false, type: "other", spentCharges: 0 }],
      }
      const migrated = migrateCharacter(raw)
      expect(migrated.equipment![0]).toEqual(raw.equipment[0])
    })
  })

  describe("typed attack bonuses and Attack/Save text", () => {
    const feat = (fields: Record<string, unknown>) => ({ id: "f1", name: "Breath Weapon", description: "", source: "feat", featureType: "Action", actionKind: "action", ...fields })
    const migrateFeat = (fields: Record<string, unknown>) =>
      migrateCharacter({ ...createDefaultCharacter(), feats: [feat(fields)] }).feats![0] as Feature & Record<string, unknown>

    it("makes a typed attack bonus a custom one of the same value", () => {
      expect(migrateFeat({ attackBonus: 5 })).toMatchObject({ attackRoll: true, attackAbility: "custom", attackBonus: 5 })
    })

    it("drops a typed attack bonus of 0, which made no attack roll", () => {
      const migrated = migrateFeat({ attackBonus: 0 })
      expect(migrated).not.toHaveProperty("attackBonus")
      expect(migrated).not.toHaveProperty("attackRoll")
    })

    it.each([
      ["DEX save DC 13", "dexterity", 13],
      ["dex DC13", "dexterity", 13],
      ["Constitution saving throw, DC 15", "constitution", 15],
      ["DC 12 WIS save", "wisdom", 12],
      ["DC 14 Strength", "strength", 14],
    ])("makes %j a save with a custom DC", (text, saveAbility, saveDC) => {
      const migrated = migrateFeat({ attackSave: text })
      expect(migrated).toMatchObject({ saveAbility, saveDCAbility: "custom", saveDC })
      expect(migrated).not.toHaveProperty("attackSave")
      expect(migrated).not.toHaveProperty("highlights")
    })

    it.each(["DEX save", "DEX save DC 13, half on success", "see description"])("moves %j to the Highlights", (text) => {
      const migrated = migrateFeat({ attackSave: text })
      expect(migrated.highlights).toBe(text)
      expect(migrated).not.toHaveProperty("attackSave")
      expect(migrated).not.toHaveProperty("saveAbility")
    })

    it("adds the moved text after any Highlights already there", () => {
      expect(migrateFeat({ attackSave: "Special", highlights: "Exhale fire.\n" }).highlights).toBe("Exhale fire.\n\nSpecial")
    })

    it("drops a blank Attack/Save", () => {
      const migrated = migrateFeat({ attackSave: "  " })
      expect(migrated).not.toHaveProperty("attackSave")
      expect(migrated).not.toHaveProperty("highlights")
    })

    it("leaves entries already in the new shape untouched", () => {
      const current = feat({ attackRoll: true, attackAbility: "custom", attackBonus: 3, saveAbility: "dexterity", saveDCAbility: "constitution" })
      const character = { ...createDefaultCharacter(), feats: [current] }
      const migrated = migrateCharacter(character)
      expect(migrated.feats![0]).toEqual(current)
      expect(migrateCharacter(migrated)).toEqual(migrated)
    })
  })

  describe("item spell links", () => {
    const ring = { id: "ring", name: "Ring of Spell Storing", quantity: 1, weight: 0, description: "", equipped: true, type: "other", magic: true }
    const spell = (overrides: Record<string, unknown>) => ({
      id: "shield", name: "Shield", level: 1, school: "Abjuration", castingTime: "1 reaction", range: "Self", components: "V, S",
      duration: "1 round", description: "", prepared: true, known: true, ...overrides,
    })

    it("moves a free cast link onto the item as a cast that spends no charges", () => {
      const raw = { ...createDefaultCharacter(), equipment: [ring], spells: [spell({ grantedBy: "ring", freeCast: true })] }
      const migrated = migrateCharacter(raw)
      expect(migrated.equipment[0].modifiers).toEqual({ grantedSpells: [{ spellId: "shield", chargesPerCast: 0 }] })
      expect(migrated.spells[0]).not.toHaveProperty("grantedBy")
      expect(migrated.spells[0]).not.toHaveProperty("freeCast")
    })

    // It was never castable from the item, which now names only the spells that are. The spell itself
    // is untouched: casting it with slots still follows its own Prepared box
    it("drops any other link, leaving the spell as it was", () => {
      const raw = { ...createDefaultCharacter(), equipment: [ring], spells: [spell({ grantedBy: "ring" }), spell({ id: "aid", grantedBy: "ring", freeCast: false })] }
      const migrated = migrateCharacter(raw)
      expect(migrated.equipment[0]).toEqual(ring)
      expect(migrated.spells).toEqual([spell({}), spell({ id: "aid" })])
    })

    it("keeps the item's other modifiers and grants, adding no second grant of a spell it already names", () => {
      const withGrants = { ...ring, modifiers: { armorClass: 1, grantedSpells: [{ spellId: "shield", chargesPerCast: 1 }] } }
      const raw = { ...createDefaultCharacter(), equipment: [withGrants], spells: [spell({ grantedBy: "ring", freeCast: true }), spell({ id: "aid", grantedBy: "ring", freeCast: true })] }
      expect(migrateCharacter(raw).equipment[0].modifiers).toEqual({ armorClass: 1, grantedSpells: [{ spellId: "shield", chargesPerCast: 1 }, { spellId: "aid", chargesPerCast: 0 }] })
    })

    // The old sheet showed nothing for a link to a deleted item, so there's nothing to keep
    it("drops a link to an item that no longer exists, and an empty one", () => {
      const raw = { ...createDefaultCharacter(), equipment: [ring], spells: [spell({ grantedBy: "gone", freeCast: true }), spell({ id: "aid", grantedBy: "", freeCast: false })] }
      const migrated = migrateCharacter(raw)
      expect(migrated.equipment[0]).toEqual(ring)
      expect(migrated.spells.every((s) => !("grantedBy" in s) && !("freeCast" in s))).toBe(true)
    })

    it("leaves a character without links as it is", () => {
      const character = { ...createDefaultCharacter(), equipment: [ring] as Character["equipment"], spells: [spell({}) as Character["spells"][number]] }
      expect(migrateCharacter(character)).toBe(character)
    })
  })

  describe("upcast fields", () => {
    const spell = (overrides: Record<string, unknown>) => ({
      id: "fireball", name: "Fireball", level: 3, school: "Evocation", castingTime: "1 action", range: "150 feet", components: "V, S, M",
      duration: "Instantaneous", description: "", prepared: true, known: true, ...overrides,
    })
    const migrateSpells = (...spells: unknown[]) => migrateCharacter({ ...createDefaultCharacter(), spells }).spells

    it("moves the amounts to their new names and removes the old ones", () => {
      expect(migrateSpells(spell({ damagePerLevel: "1d6", gainPerLevel: "1d8" }))).toEqual([spell({ damagePerSlotLevel: "1d6", gainPerSlotLevel: "1d8" })])
    })

    it("adds no amount a spell didn't have", () => {
      const [damageOnly, blank, neither] = migrateSpells(spell({ damagePerLevel: "1d6" }), spell({ damagePerLevel: "" }), spell({}))
      expect(damageOnly).not.toHaveProperty("gainPerSlotLevel")
      expect(blank).not.toHaveProperty("damagePerSlotLevel")
      expect(blank).not.toHaveProperty("damagePerLevel")
      expect(neither).toEqual(spell({}))
    })

    it("keeps the amount already under the new name when a spell has both", () => {
      expect(migrateSpells(spell({ damagePerLevel: "1d6", damagePerSlotLevel: "2d6" }))).toEqual([spell({ damagePerSlotLevel: "2d6" })])
    })

    it("renames them on a spell that also has an old item link", () => {
      expect(migrateSpells(spell({ damagePerLevel: "1d6", grantedBy: "gone", freeCast: true }))).toEqual([spell({ damagePerSlotLevel: "1d6" })])
    })

    it("leaves a character already using the new names as it is", () => {
      const character = { ...createDefaultCharacter(), spells: [spell({ damagePerSlotLevel: "1d6" })] }
      expect(migrateCharacter(character)).toBe(character)
    })
  })

  describe("spent counts and granted spells under their old names", () => {
    const feature = (overrides: Record<string, unknown>) =>
      ({ id: "f1", name: "Fey Touched", description: "", source: "feat", featureType: "Custom", ...overrides })
    const wand = (overrides: Record<string, unknown>) =>
      ({ id: "wand", name: "Wand", quantity: 1, weight: 1, description: "", equipped: true, type: "other", magic: true, maxUses: 7, ...overrides })
    const migrate = (fields: Record<string, unknown>) => migrateCharacter({ ...createDefaultCharacter(), ...fields })

    it.each(["classFeatures", "speciesTraits", "backgroundFeatures", "feats"] as const)("renames a feature's fields in %s", (field) => {
      const migrated = migrate({ [field]: [feature({
        maxUses: 3, uses: 2, spellCastsSpent: { bless: 1 },
        levelEffects: [
          { level: 1, effects: { grantedSpells: ["bless"], grantedSpellsSlots: true, grantedSpellsFreeCasts: 1 } },
          { level: 5, effects: { languages: ["Sylvan"] } },
        ],
      })] })
      expect(migrated[field]!.find((f) => f.id === "f1")).toEqual(feature({
        maxUses: 3, spentUses: 2, spentFreeCastsBySpellId: { bless: 1 },
        levelEffects: [
          { level: 1, effects: { grantedSpellIds: ["bless"], grantedSpellsUseSlots: true, grantedSpellsFreeCasts: 1 } },
          { level: 5, effects: { languages: ["Sylvan"] } },
        ],
      }))
    })

    it("renames an item's spent charges and the charges each of its spells costs", () => {
      const migrated = migrate({ equipment: [wand({ charges: 4, modifiers: { armorClass: 1, grantedSpells: [{ spellId: "bless", charges: 2 }] } })] })
      expect(migrated.equipment).toEqual([wand({ spentCharges: 4, modifiers: { armorClass: 1, grantedSpells: [{ spellId: "bless", chargesPerCast: 2 }] } })])
    })

    it("keeps a count of 0", () => {
      const migrated = migrate({ feats: [feature({ uses: 0 })], equipment: [wand({ charges: 0, modifiers: { grantedSpells: [{ spellId: "bless", charges: 0 }] } })] })
      expect(migrated.feats).toEqual([feature({ spentUses: 0 })])
      expect(migrated.equipment).toEqual([wand({ spentCharges: 0, modifiers: { grantedSpells: [{ spellId: "bless", chargesPerCast: 0 }] } })])
    })

    it("keeps the value already under the new name when an entry has both", () => {
      expect(migrate({ feats: [feature({ uses: 1, spentUses: 2 })] }).feats).toEqual([feature({ spentUses: 2 })])
    })

    it("adds an old free cast to an item whose other grants have the old name", () => {
      const migrated = migrate({
        equipment: [wand({ modifiers: { grantedSpells: [{ spellId: "bless", charges: 2 }] } })],
        spells: [{ id: "aid", name: "Aid", level: 2, grantedBy: "wand", freeCast: true }],
      })
      expect(migrated.equipment[0].modifiers).toEqual({ grantedSpells: [{ spellId: "bless", chargesPerCast: 2 }, { spellId: "aid", chargesPerCast: 0 }] })
    })

    it("leaves a character already using the new names as it is", () => {
      const character = {
        ...createDefaultCharacter(),
        feats: [feature({ spentUses: 1, spentFreeCastsBySpellId: { bless: 1 }, levelEffects: [{ level: 1, effects: { grantedSpellIds: ["bless"], grantedSpellsUseSlots: true } }] })],
        equipment: [wand({ spentCharges: 1, modifiers: { grantedSpells: [{ spellId: "bless", chargesPerCast: 1 }] } })],
      }
      expect(migrateCharacter(character)).toBe(character)
    })
  })

  describe("custom actions", () => {
    const LISTS = [
      { field: "attacks", actionKind: "action" },
      { field: "bonusActions", actionKind: "bonus-action" },
      { field: "reactions", actionKind: "reaction" },
      { field: "otherActions", actionKind: "other" },
    ] as const
    const action = (overrides: Record<string, unknown> = {}) => ({ id: "a1", name: "Second Wind", type: "ability", description: "Heal.", ...overrides })
    const migrate = (fields: Record<string, unknown>) => migrateCharacter({ ...createDefaultCharacter(), ...fields })
    const converted = (character: Character, id = "a1") => character.classFeatures!.find((f) => f.id === id)

    it.each(LISTS)("makes each of $field a Class Feature used as $actionKind, with everything it had", ({ field, actionKind }) => {
      const fields = { range: "60 ft", damage: "1d8", damageType: "Fire", gain: "1d10", gainType: "Healing", highlights: "*Quick*", maxUses: 2, spentUses: 1, rechargeOn: "short-rest", attackRoll: true, attackAbility: "strength" }
      const migrated = migrate({ [field]: [action(fields)] })
      expect(converted(migrated)).toEqual({
        ...fields, id: "a1", name: "Second Wind", description: "Heal.", source: "class-feature", featureType: "Action", actionKind, type: "Ability",
      })
    })

    it("adds them after the class features already there, in order, and removes the lists", () => {
      const raw = {
        classFeatures: [{ id: "cf", name: "Rage", description: "", source: "class-feature", featureType: "Custom" }],
        attacks: [action({ id: "a1" }), action({ id: "a2" })], bonusActions: [action({ id: "b1" })], reactions: [], otherActions: [action({ id: "o1" })],
      }
      const migrated = migrate(raw)
      expect(migrated.classFeatures!.map((f) => f.id).filter((id) => /^(cf|a1|a2|b1|o1)$/.test(id))).toEqual(["cf", "a1", "a2", "b1", "o1"])
      for (const { field } of LISTS) expect(migrated).not.toHaveProperty(field)
      expect(migrateCharacter(migrated)).toBe(migrated)
    })

    it("removes lists that are empty or not lists", () => {
      const migrated = migrate({ attacks: [], bonusActions: "none", reactions: null, otherActions: [null, "Shove"] })
      for (const { field } of LISTS) expect(migrated).not.toHaveProperty(field)
      expect(migrated.classFeatures!.map((f) => f.name)).toEqual(createDefaultCharacter().classFeatures!.map((f) => f.name))
    })

    it("keeps a reaction's trigger, and drops one that was never shown or is blank", () => {
      const migrated = migrate({ reactions: [action({ trigger: "When hit" }), action({ id: "r2", trigger: "" })], attacks: [action({ id: "a2", trigger: "When hit" })] })
      expect(converted(migrated)).toMatchObject({ trigger: "When hit" })
      expect(converted(migrated, "r2")).not.toHaveProperty("trigger")
      expect(converted(migrated, "a2")).not.toHaveProperty("trigger")
    })

    it.each([["attack", "Attack"], ["class-feature", "Class Feature"], ["Bardic Resource", "Bardic Resource"]])("shows the type %j as %j, as its card did", (type, label) => {
      expect(converted(migrate({ attacks: [action({ type })] }))?.type).toBe(label)
    })

    it("brings older field names and typed attacks up to date on the way", () => {
      expect(converted(migrate({ attacks: [action({ uses: 1, maxUses: 2, attackBonus: 5, attackSave: "DEX save DC 13" })] }))).toMatchObject({
        spentUses: 1, attackRoll: true, attackAbility: "custom", attackBonus: 5, saveAbility: "dexterity", saveDCAbility: "custom", saveDC: 13,
      })
      expect(converted(migrate({ attacks: [action({ uses: 1, attackSave: "Special" })] }))).not.toHaveProperty("uses")
    })

    it("keeps each one's place in the card layout", () => {
      const migrated = migrate({
        attacks: [action({ id: "a1" }), action({ id: "a2" })], reactions: [action({ id: "r1" })],
        actionLayout: { action: { main: ["custom:a2", "spell:sp1"], more: ["custom:a1"] }, reaction: { more: ["custom:r1"] } },
      })
      expect(migrated.actionLayout).toEqual({ action: { main: ["feature:a2", "spell:sp1"], more: ["feature:a1"] }, reaction: { more: ["feature:r1"] } })
    })

    it("leaves a layout without any as it is", () => {
      const character = { ...createDefaultCharacter(), actionLayout: { action: { main: ["spell:sp1"], more: [] } } }
      expect(migrateCharacter(character)).toBe(character)
    })
  })

  describe("useCalculatedSenses backfill", () => {
    it("backfills to true when the stored sense already matches the calculated total", () => {
      const raw = { ...createDefaultCharacter(), classFeatures: [], senses: { darkvision: 0 } }
      delete raw.useCalculatedSenses
      const migrated = migrateCharacter(raw)
      expect(migrated.useCalculatedSenses).toEqual({ darkvision: true, blindsight: true, tremorsense: true, truesight: true })
    })

    it("backfills to false and preserves the stored value when it differs from the calculated total", () => {
      const raw = { ...createDefaultCharacter(), classFeatures: [], senses: { darkvision: 60 } }
      delete raw.useCalculatedSenses
      const migrated = migrateCharacter(raw)
      expect(migrated.useCalculatedSenses?.darkvision).toBe(false)
      expect(migrated.senses?.darkvision).toBe(60)
    })

    it("treats a null sense value from external JSON the same as an absent one", () => {
      // `any`: null is deliberately outside the Character type, simulating external JSON
      const raw = { ...createDefaultCharacter(), classFeatures: [], senses: { darkvision: null } }
      delete raw.useCalculatedSenses
      const migrated = migrateCharacter(raw)
      expect(migrated.useCalculatedSenses?.darkvision).toBe(true)
    })

    it("leaves an already-present useCalculatedSenses untouched", () => {
      const raw = {
        ...createDefaultCharacter(),
        classFeatures: [],
        senses: { darkvision: 60 },
        useCalculatedSenses: { darkvision: true, blindsight: true, tremorsense: true, truesight: true },
      }
      const migrated = migrateCharacter(raw)
      expect(migrated.useCalculatedSenses).toEqual({ darkvision: true, blindsight: true, tremorsense: true, truesight: true })
    })
  })
})

describe("migrateCharacter damage type normalisation", () => {
  const FIELDS = ["damageResistances", "damageImmunities", "damageVulnerabilities"] as const

  // These three lists were free text before they became a menu of the standard damage types, so
  // saved characters can hold "fire" where the menu (and feature/equipment grants) say "Fire".
  it.each(FIELDS)("re-cases standard types and drops the resulting duplicates in %s", (field) => {
    const raw = { ...createDefaultCharacter(), [field]: ["fire", "Fire", "Nonmagical Bludgeoning"] }
    expect(migrateCharacter(raw)[field]).toEqual(["Fire", "Nonmagical Bludgeoning"])
  })

  it.each(FIELDS)("does not create %s on a character that never had it", (field) => {
    const raw: Partial<Character> = { ...createDefaultCharacter() }
    delete raw[field]
    expect(field in migrateCharacter(raw)).toBe(false)
  })

  it("returns the same object when every list is already in its standard form", () => {
    const raw = { ...createDefaultCharacter(), damageResistances: ["Fire", "Homebrew"], damageImmunities: [] }
    expect(migrateCharacter(raw)).toBe(raw)
  })

  it("leaves a list alone when it holds something other than strings", () => {
    const raw = { ...createDefaultCharacter(), damageResistances: ["fire", 3] }
    expect(migrateCharacter(raw).damageResistances).toEqual(["fire", 3])
  })
})

describe("migrateCharacters", () => {
  it("maps an array of raw records", () => {
    const raw = { ...createDefaultCharacter() }
    delete raw.useCalculatedArmorClass
    const [migrated] = migrateCharacters([raw])
    expect(migrated.useCalculatedArmorClass).toBe(true)
  })

  it("drops entries that are not character records", () => {
    const record = createDefaultCharacter()
    expect(migrateCharacters([null, record, "Thorin", 3, [record]])).toEqual([record])
  })

  it("returns [] for non-array input", () => {
    expect(migrateCharacters(null)).toEqual([])
    expect(migrateCharacters(undefined)).toEqual([])
    expect(migrateCharacters("not an array")).toEqual([])
  })
})
