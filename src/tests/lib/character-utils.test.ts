import {
  getAbilityModifier,
  getProficiencyBonus,
  getEffectiveProficiencyBonus,
  getSkillModifier,
  getSavingThrowModifier,
  getSpellSaveDC,
  getSpellAttackBonus,
  getEffectiveSpellSaveDC,
  getEffectiveSpellAttackBonus,
  getEffectiveSpellSaveDCTooltip,
  getEffectiveSpellAttackTooltip,
  getEntryAttack,
  getEntrySave,
  spellSaveLabel,
  computeSpellModifier,
  formatModifier,
  formatLeadingTerm,
  SKILL_ABILITY_MAP,
  SKILL_DISPLAY_NAMES,
  normalizeDamageTypes,
  parseHitDiceSize,
  rollHitDice,
  getEquippedWeaponAttacks,
  calculateEquippedAC,
  calculateInitiative,
  calculateMaxHitPoints,
  getEffectiveMaxHp,
  applyLevelChange,
  isItemModifierActive,
  getEquipmentModifierTotals,
  getEffectiveAbilityScore,
  getEffectiveAbilityScores,
  getEffectiveSenses,
  getEffectiveMovementSpeeds,
  getMovementSpeedGrants,
  getEffectiveDamageResistances,
  getEffectiveDamageImmunities,
  getEffectiveDamageVulnerabilities,
  getEffectiveConditionImmunities,
  getEffectiveLanguages,
  getEffectiveProficiencies,
  getEffectiveCarryingCapacity,
  getCarryingCapacityBreakdown,
  getEffectiveSize,
  makeSizeTrait,
  getExhaustionEffects,
  displayedConditions,
  speciesGrantTooltip,
  getActiveLevelEffect,
  getActiveFeatureEffects,
  getEffectiveSpellcastingAbility,
  getEffectiveHitDiceSize,
  getEffectiveSavingThrowProficiency,
  getEffectiveSkillProficiency,
  getEffectiveSkillAdvantage,
  advantageParts,
  advantageKinds,
  advantageTargets,
  withAdvantageTargets,
  withAdvantageLabel,
  withAdvantageTooltip,
  attackModesAtRange,
  getEntryAttackAdvantage,
  getInitiativeAdvantage,
  getSavingThrowAdvantage,
  getSpellAttackAdvantage,
  getWeaponAttackAdvantage,
  isItemRollAdvantageActive,
  combatAdvantageLabel,
  combatAdvantageKey,
  combatAdvantagesOfKind,
  hasCombatAdvantage,
  withCombatAdvantageKeys,
  getEquipmentSkillEffectTotals,
  getAbilityScoreBaseMax,
  inferFeatureType,
  effectiveEquipmentMaxUses,
  effectiveMaxUses,
  effectiveEquipmentUses,
  reconcileEquipmentRest,
  lastingDurationLabel,
  splitConcentrationDuration,
  isSustained,
  activeSpells,
  withSpellActivated,
  withSpellEnded,
  activeFeatures,
  activeEffects,
  hasUseLeft,
  featuresWithLimitedUses,
  featureUsesSource,
  withFeatureUsed,
  withFeatureEnded,
  withSpells,
  withActiveEffectsReconciled,
  isSpellReady,
  getFeatureSpellGrants,
  getSpellGrantSources,
  isAlwaysPrepared,
  freeCastSources,
  canAffordFreeCast,
  canCastWithSlots,
  withFreeCastSpent,
  withSpellCastsRecharged,
  withSpellDeleted,
  inactiveGrantReason,
  durationEndsOnRest,
  spellsEndedByRest,
  featuresEndedByRest,
  withEffectsEndedByRest,
  getSpellSlots,
  getPreparedSpellsLimit,
  withSpentSpellSlots,
  findSpellcastingFeature,
  makeSpellcastingFeature,
  givesSpellSlots,
  featureListField,
  withFeatureSaved,
  ordinal,
  setsMaxHitPoints,
  clampCharacterLevel,
  isCalculated,
  getCustomValue,
  getEffectiveValue,
  getCalculatedPassiveScore,
  isSenseCalculated,
  getCustomSense,
  isAbilityScoreCalculated,
} from "@/lib/character-utils"
import { createDefaultCharacter, type Character, type Equipment, type Feature, type Spell } from "@/lib/character-types"

describe("Character Utils", () => {
  describe("getAbilityModifier", () => {
    it("calculates ability modifiers correctly", () => {
      expect(getAbilityModifier(1)).toBe(-5)
      expect(getAbilityModifier(8)).toBe(-1)
      expect(getAbilityModifier(9)).toBe(-1)
      expect(getAbilityModifier(10)).toBe(0)
      expect(getAbilityModifier(11)).toBe(0)
      expect(getAbilityModifier(12)).toBe(1)
      expect(getAbilityModifier(13)).toBe(1)
      expect(getAbilityModifier(14)).toBe(2)
      expect(getAbilityModifier(15)).toBe(2)
      expect(getAbilityModifier(16)).toBe(3)
      expect(getAbilityModifier(18)).toBe(4)
      expect(getAbilityModifier(20)).toBe(5)
      expect(getAbilityModifier(30)).toBe(10)
    })

    it("handles edge cases", () => {
      expect(getAbilityModifier(0)).toBe(-5)
      expect(getAbilityModifier(-1)).toBe(-5)
    })
  })

  describe("getProficiencyBonus", () => {
    it("calculates proficiency bonus by level", () => {
      expect(getProficiencyBonus(1)).toBe(2)
      expect(getProficiencyBonus(2)).toBe(2)
      expect(getProficiencyBonus(3)).toBe(2)
      expect(getProficiencyBonus(4)).toBe(2)
      expect(getProficiencyBonus(5)).toBe(3)
      expect(getProficiencyBonus(6)).toBe(3)
      expect(getProficiencyBonus(7)).toBe(3)
      expect(getProficiencyBonus(8)).toBe(3)
      expect(getProficiencyBonus(9)).toBe(4)
      expect(getProficiencyBonus(12)).toBe(4)
      expect(getProficiencyBonus(13)).toBe(5)
      expect(getProficiencyBonus(16)).toBe(5)
      expect(getProficiencyBonus(17)).toBe(6)
      expect(getProficiencyBonus(20)).toBe(6)
    })

    it("handles edge cases", () => {
      expect(getProficiencyBonus(0)).toBe(2)
      expect(getProficiencyBonus(-1)).toBe(2)
    })
  })

  describe("getEffectiveProficiencyBonus", () => {
    it("follows the character's level when calculated, whatever value is stored", () => {
      expect(getEffectiveProficiencyBonus({ level: 5, proficiencyBonus: 2, useCalculatedProficiencyBonus: true })).toBe(3)
      expect(getEffectiveProficiencyBonus({ level: 17, proficiencyBonus: 2, useCalculatedProficiencyBonus: true })).toBe(6)
    })

    it("defaults level to 1 when calculated with no level set", () => {
      expect(getEffectiveProficiencyBonus({ proficiencyBonus: 4, useCalculatedProficiencyBonus: true })).toBe(2)
    })

    it("uses the stored value as-is when custom, ignoring level", () => {
      expect(getEffectiveProficiencyBonus({ level: 5, proficiencyBonus: 2, useCalculatedProficiencyBonus: false })).toBe(2)
      expect(getEffectiveProficiencyBonus({ level: 1, proficiencyBonus: 0, useCalculatedProficiencyBonus: false })).toBe(0)
    })

    it("treats a character with no toggle stored (saved before calculated was the default) as custom", () => {
      expect(getEffectiveProficiencyBonus({ level: 9, proficiencyBonus: 2 })).toBe(2)
    })

    it("falls back to +2 when custom with no value stored", () => {
      expect(getEffectiveProficiencyBonus({ level: 9 })).toBe(2)
    })
  })

  describe("createDefaultCharacter", () => {
    it("starts a new character with calculated proficiency bonus and maximum HP", () => {
      const character = createDefaultCharacter()
      expect(character.useCalculatedProficiencyBonus).toBe(true)
      expect(character.useCalculatedMaximumHp).toBe(true)
    })

    it("stores the same proficiency bonus and maximum HP its calculations produce", () => {
      const character = createDefaultCharacter()
      expect(character.proficiencyBonus).toBe(getProficiencyBonus(character.level))
      expect(character.hitPoints.maximum).toBe(calculateMaxHitPoints(character).hp)
    })
  })

  describe("getSkillModifier", () => {
    it("calculates skill modifier without proficiency", () => {
      const result = getSkillModifier(14, 2, false, false)
      expect(result).toBe(2) // +2 from ability modifier only
    })

    it("calculates skill modifier with proficiency", () => {
      const result = getSkillModifier(14, 2, true, false)
      expect(result).toBe(4) // +2 ability + +2 proficiency
    })

    it("calculates skill modifier with expertise", () => {
      const result = getSkillModifier(14, 2, true, true)
      expect(result).toBe(6) // +2 ability + +2 proficiency + +2 expertise
    })

    it("handles expertise without proficiency", () => {
      const result = getSkillModifier(14, 2, false, true)
      expect(result).toBe(4) // +2 ability + +2 expertise (expertise implies proficiency)
    })

    it("handles negative ability modifiers", () => {
      const result = getSkillModifier(8, 2, true, false)
      expect(result).toBe(1) // -1 ability + +2 proficiency
    })
  })

  describe("getSavingThrowModifier", () => {
    it("calculates saving throw without proficiency", () => {
      const result = getSavingThrowModifier(14, 2, false)
      expect(result).toBe(2) // +2 from ability modifier only
    })

    it("calculates saving throw with proficiency", () => {
      const result = getSavingThrowModifier(14, 2, true)
      expect(result).toBe(4) // +2 ability + +2 proficiency
    })

    it("handles negative ability modifiers", () => {
      const result = getSavingThrowModifier(8, 2, false)
      expect(result).toBe(-1) // -1 from ability modifier
    })

    it("defaults itemBonus to 0 when omitted", () => {
      expect(getSavingThrowModifier(14, 2, true)).toBe(getSavingThrowModifier(14, 2, true, 0))
    })

    it("adds a nonzero itemBonus on top of a proficient save", () => {
      const result = getSavingThrowModifier(14, 2, true, 1)
      expect(result).toBe(5) // +2 ability + +2 proficiency + +1 item
    })

    it("applies itemBonus even when not proficient", () => {
      const result = getSavingThrowModifier(14, 2, false, 1)
      expect(result).toBe(3) // +2 ability + +1 item, no proficiency
    })
  })

  describe("getSpellSaveDC", () => {
    describe("with Character object", () => {
      it("calculates spell save DC for character with a Feature-granted spellcasting ability", () => {
        const character = createDefaultCharacter()
        character.classFeatures = [makeFeature({ name: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "intelligence" } }] })]
        character.abilityScores.intelligence = 16
        character.level = 5
        character.proficiencyBonus = 3

        const result = getSpellSaveDC(character)
        expect(result).toBe(14) // 8 + 3 proficiency + 3 ability modifier
      })

      it("returns 8 for character without a Feature-granted spellcasting ability", () => {
        const character = createDefaultCharacter()

        const result = getSpellSaveDC(character)
        expect(result).toBe(8)
      })

      it("handles character with undefined ability scores", () => {
        const character = createDefaultCharacter()
        character.classFeatures = [makeFeature({ name: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "wisdom" } }] })]
        // @ts-expect-error abilityScores is required on Character; this simulates a stored record that lost it
        character.abilityScores = undefined

        const result = getSpellSaveDC(character)
        expect(result).toBe(10) // 8 + 2 proficiency + 0 ability modifier (default 10)
      })

      it("cascades an equipped ability-score-boosting item into spell save DC", () => {
        const character = createDefaultCharacter()
        character.classFeatures = [makeFeature({ name: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "intelligence" } }] })]
        character.abilityScores.intelligence = 16
        character.level = 5
        character.proficiencyBonus = 3
        character.equipment = [makeMagicItem({ modifiers: { abilityScores: { intelligence: 2 } } })]

        const result = getSpellSaveDC(character)
        expect(result).toBe(15) // 8 + 3 proficiency + 4 ability modifier (18 INT)
      })
    })
  })

  describe("effective spell save DC and attack bonus", () => {
    function makeCaster(overrides: Partial<Character> = {}): Character {
      const character = { ...createDefaultCharacter(), level: 5, proficiencyBonus: 3, ...overrides }
      character.classFeatures = [makeFeature({ name: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "intelligence" } }] })]
      character.abilityScores = { ...character.abilityScores, intelligence: 16 }
      return character
    }

    it("uses the level's proficiency bonus when it is calculated, not the stored one", () => {
      const character = makeCaster({ level: 9, proficiencyBonus: 3, useCalculatedProficiencyBonus: true })
      expect(getEffectiveSpellSaveDC(character)).toBe(15)
      expect(getEffectiveSpellAttackBonus(character)).toBe(7)
      expect(getEffectiveSpellSaveDCTooltip(character)).toBe("8 + 4 (Prof) + 3 (Int)")
      expect(getEffectiveSpellAttackTooltip(character)).toBe("+3 (Int) + 4 (Prof)")
    })

    it("uses a custom proficiency bonus as it is", () => {
      const character = makeCaster({ level: 9, proficiencyBonus: 3, useCalculatedProficiencyBonus: false })
      expect(getEffectiveSpellSaveDC(character)).toBe(14)
      expect(getEffectiveSpellAttackBonus(character)).toBe(6)
    })

    it("calculates both, with their breakdowns, when the toggles are absent", () => {
      const character = makeCaster({ spellSaveDC: 99, spellAttackBonus: 99 })
      delete character.useCalculatedSpellSaveDC
      delete character.useCalculatedSpellAttackBonus
      expect(getEffectiveSpellSaveDC(character)).toBe(14)
      expect(getEffectiveSpellAttackBonus(character)).toBe(6)
      expect(getEffectiveSpellSaveDCTooltip(character)).toBe("8 + 3 (Prof) + 3 (Int)")
      expect(getEffectiveSpellAttackTooltip(character)).toBe("+3 (Int) + 3 (Prof)")
    })

    it("uses custom values as they are, with a Custom tooltip", () => {
      const character = makeCaster({ useCalculatedSpellSaveDC: false, spellSaveDC: 17, useCalculatedSpellAttackBonus: false, spellAttackBonus: 9 })
      expect(getEffectiveSpellSaveDC(character)).toBe(17)
      expect(getEffectiveSpellAttackBonus(character)).toBe(9)
      expect(getEffectiveSpellSaveDCTooltip(character)).toBe("Custom")
      expect(getEffectiveSpellAttackTooltip(character)).toBe("Custom")
    })
  })

  describe("getEntryAttack and getEntrySave", () => {
    function makeFighter(overrides: Partial<Character> = {}): Character {
      const character = { ...createDefaultCharacter(), level: 5, proficiencyBonus: 3, useCalculatedProficiencyBonus: false, ...overrides }
      character.abilityScores = { ...character.abilityScores, strength: 16, dexterity: 12, constitution: 14 }
      return character
    }

    it("makes no attack roll and calls for no save when neither is set", () => {
      expect(getEntryAttack(makeFighter(), {})).toBeNull()
      expect(getEntryAttack(makeFighter(), { attackAbility: "custom", attackBonus: 5 })).toBeNull()
      expect(getEntrySave(makeFighter(), {})).toBeNull()
      expect(getEntrySave(makeFighter(), { saveDCAbility: "custom", saveDC: 13 })).toBeNull()
    })

    it("adds an ability modifier and the proficiency bonus, Strength when no ability is stored", () => {
      expect(getEntryAttack(makeFighter(), { attackRoll: true })).toEqual({ bonus: 6, tooltip: "+3 (Str) + 3 (Prof)" })
      expect(getEntryAttack(makeFighter(), { attackRoll: true, attackAbility: "dexterity" })).toEqual({ bonus: 4, tooltip: "+1 (Dex) + 3 (Prof)" })
    })

    it("leaves the proficiency bonus out when not proficient, so +0 is possible", () => {
      const character = makeFighter()
      character.abilityScores.wisdom = 10
      expect(getEntryAttack(character, { attackRoll: true, attackAbility: "wisdom", attackProficient: false })).toEqual({ bonus: 0, tooltip: "+0 (Wis)" })
    })

    it("uses the character's spell attack bonus and save DC, custom ones included", () => {
      const caster = makeFighter({ classFeatures: [makeFeature({ name: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "constitution" } }] })] })
      expect(getEntryAttack(caster, { attackRoll: true, attackAbility: "spellcasting" })).toEqual({ bonus: 5, tooltip: "+2 (Con) + 3 (Prof)" })
      expect(getEntrySave(caster, { saveAbility: "wisdom", saveDCAbility: "spellcasting" })).toEqual({ label: "WIS Save", dc: 13, tooltip: "8 + 3 (Prof) + 2 (Con)" })
      const custom = { ...caster, useCalculatedSpellAttackBonus: false, spellAttackBonus: 9, useCalculatedSpellSaveDC: false, spellSaveDC: 17 }
      expect(getEntryAttack(custom, { attackRoll: true, attackAbility: "spellcasting" })).toEqual({ bonus: 9, tooltip: "Custom" })
      expect(getEntrySave(custom, { saveAbility: "wisdom", saveDCAbility: "spellcasting" })).toEqual({ label: "WIS Save", dc: 17, tooltip: "Custom" })
    })

    it("uses a custom attack bonus and DC as entered, with a Custom tooltip", () => {
      expect(getEntryAttack(makeFighter(), { attackRoll: true, attackAbility: "custom", attackBonus: 0 })).toEqual({ bonus: 0, tooltip: "Custom" })
      expect(getEntrySave(makeFighter(), { saveAbility: "dexterity", saveDCAbility: "custom", saveDC: 13 })).toEqual({ label: "DEX Save", dc: 13, tooltip: "Custom" })
    })

    it("calculates a save DC as 8 + Prof + an ability modifier, Constitution when no ability is stored", () => {
      expect(getEntrySave(makeFighter(), { saveAbility: "dexterity" })).toEqual({ label: "DEX Save", dc: 13, tooltip: "8 + 3 (Prof) + 2 (Con)" })
      expect(getEntrySave(makeFighter(), { saveAbility: "strength", saveDCAbility: "strength" })).toEqual({ label: "STR Save", dc: 14, tooltip: "8 + 3 (Prof) + 3 (Str)" })
    })

    it("has no DC or tooltip for a save whose DC is none, ignoring a stored custom DC", () => {
      expect(getEntrySave(makeFighter(), { saveAbility: "constitution", saveDCAbility: "none", saveDC: 13 })).toEqual({ label: "CON Save" })
    })
  })

  describe("spellSaveLabel", () => {
    it.each([
      ["DEX", "DEX Save"],
      [" wis ", "WIS Save"],
      ["STR/Athletics", "STR/Athletics"],
      ["Dex Save", "Dex Save"],
      ["Wisdom", "Wisdom"],
      ["CON save (half on success)", "CON save (half on success)"],
      // A typed DC gives way to the character's
      ["DEX save DC 13", "DEX save"],
      ["DEX save, DC 13", "DEX save"],
      ["dc 15 WIS", null],
    ])("labels %j as %j", (value, label) => {
      expect(spellSaveLabel(value)).toBe(label)
    })

    it.each([undefined, "", "   ", "+7", "Special", "Strong", "Melee attack"])("reads %j as text without a save", (value) => {
      expect(spellSaveLabel(value)).toBeNull()
    })
  })

  describe("getSpellAttackBonus", () => {
    describe("with Character object", () => {
      it("calculates spell attack bonus for character with a Feature-granted spellcasting ability", () => {
        const character = createDefaultCharacter()
        character.classFeatures = [makeFeature({ name: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "intelligence" } }] })]
        character.abilityScores.intelligence = 16
        character.level = 5
        character.proficiencyBonus = 3

        const result = getSpellAttackBonus(character)
        expect(result).toBe(6) // 3 proficiency + 3 ability modifier
      })

      it("returns 0 for character without a Feature-granted spellcasting ability", () => {
        const character = createDefaultCharacter()

        const result = getSpellAttackBonus(character)
        expect(result).toBe(0)
      })

      it("handles character with undefined ability scores", () => {
        const character = createDefaultCharacter()
        character.classFeatures = [makeFeature({ name: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "wisdom" } }] })]
        // @ts-expect-error abilityScores is required on Character; this simulates a stored record that lost it
        character.abilityScores = undefined

        const result = getSpellAttackBonus(character)
        expect(result).toBe(2) // 2 proficiency + 0 ability modifier (default 10)
      })

      it("cascades an equipped ability-score-boosting item into spell attack bonus", () => {
        const character = createDefaultCharacter()
        character.classFeatures = [makeFeature({ name: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "intelligence" } }] })]
        character.abilityScores.intelligence = 16
        character.level = 5
        character.proficiencyBonus = 3
        character.equipment = [makeMagicItem({ modifiers: { abilityScores: { intelligence: 2 } } })]

        const result = getSpellAttackBonus(character)
        expect(result).toBe(7) // 3 proficiency + 4 ability modifier (18 INT)
      })
    })
  })

  describe("computeSpellModifier", () => {
    it("returns 0 for a character without a Feature-granted spellcasting ability", () => {
      const character = createDefaultCharacter()
      expect(computeSpellModifier(character)).toBe(0)
    })

    it("returns the Feature-granted spellcasting ability's modifier", () => {
      const character = createDefaultCharacter()
      character.classFeatures = [makeFeature({ name: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "intelligence" } }] })]
      character.abilityScores.intelligence = 16
      expect(computeSpellModifier(character)).toBe(3)
    })

    it("resolves through getEffectiveAbilityScore, respecting an ability score override", () => {
      const character = createDefaultCharacter()
      character.classFeatures = [makeFeature({ name: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "intelligence" } }] })]
      character.abilityScores.intelligence = 10
      character.abilityScoreOverrides = { intelligence: 18 }
      character.useCalculatedAbilityScores = { intelligence: false }
      expect(computeSpellModifier(character)).toBe(4)
    })
  })

  describe("formatModifier", () => {
    it("formats positive modifiers with plus sign", () => {
      expect(formatModifier(0)).toBe("+0")
      expect(formatModifier(1)).toBe("+1")
      expect(formatModifier(5)).toBe("+5")
      expect(formatModifier(10)).toBe("+10")
    })

    it("formats negative modifiers without plus sign", () => {
      expect(formatModifier(-1)).toBe("-1")
      expect(formatModifier(-5)).toBe("-5")
      expect(formatModifier(-10)).toBe("-10")
    })
  })

  describe("formatLeadingTerm", () => {
    it("signs the amount itself, since no operator precedes the first term", () => {
      expect(formatLeadingTerm(3, "Str")).toBe("+3 (Str)")
      expect(formatLeadingTerm(0, "Dex")).toBe("+0 (Dex)")
      expect(formatLeadingTerm(-1, "Dex")).toBe("-1 (Dex)")
    })
  })

  describe("SKILL_ABILITY_MAP", () => {
    it("contains all expected skills", () => {
      const expectedSkills = [
        "acrobatics",
        "animalHandling",
        "arcana",
        "athletics",
        "deception",
        "history",
        "insight",
        "intimidation",
        "investigation",
        "medicine",
        "nature",
        "perception",
        "performance",
        "persuasion",
        "religion",
        "sleightOfHand",
        "stealth",
        "survival",
      ]

      expectedSkills.forEach((skill) => {
        expect(SKILL_ABILITY_MAP).toHaveProperty(skill)
      })
    })

    it("maps skills to correct abilities", () => {
      expect(SKILL_ABILITY_MAP.athletics).toBe("strength")
      expect(SKILL_ABILITY_MAP.acrobatics).toBe("dexterity")
      expect(SKILL_ABILITY_MAP.arcana).toBe("intelligence")
      expect(SKILL_ABILITY_MAP.perception).toBe("wisdom")
      expect(SKILL_ABILITY_MAP.persuasion).toBe("charisma")
    })
  })

  describe("SKILL_DISPLAY_NAMES", () => {
    it("contains display names for all skills", () => {
      Object.keys(SKILL_ABILITY_MAP).forEach((skill) => {
        expect(SKILL_DISPLAY_NAMES).toHaveProperty(skill)
      })
    })

    it("has proper display names", () => {
      expect(SKILL_DISPLAY_NAMES.animalHandling).toBe("Animal Handling")
      expect(SKILL_DISPLAY_NAMES.sleightOfHand).toBe("Sleight of Hand")
      expect(SKILL_DISPLAY_NAMES.athletics).toBe("Athletics")
    })
  })

  describe("parseHitDiceSize", () => {
    it("parses '1d8' → 8", () => {
      expect(parseHitDiceSize("1d8")).toBe(8)
    })

    it("parses '1d6' → 6", () => {
      expect(parseHitDiceSize("1d6")).toBe(6)
    })

    it("parses 'd12' → 12", () => {
      expect(parseHitDiceSize("d12")).toBe(12)
    })

    it("falls back to 8 for unrecognised strings", () => {
      expect(parseHitDiceSize("foo")).toBe(8)
      expect(parseHitDiceSize("")).toBe(8)
      expect(parseHitDiceSize("1d7")).toBe(8)
    })
  })

  describe("rollHitDice", () => {
    it("returns the correct number of adjusted rolls", () => {
      const { rolls } = rollHitDice(3, 8, 0)
      expect(rolls).toHaveLength(3)
    })

    it("applies conMod to each roll", () => {
      // With a +10 conMod, all results will be well above 1 and clearly modified
      const { rolls } = rollHitDice(10, 8, 10)
      for (const r of rolls) {
        expect(r).toBeGreaterThanOrEqual(11) // min die roll 1 + 10
        expect(r).toBeLessThanOrEqual(18)    // max die roll 8 + 10
      }
    })

    it("floors each adjusted roll at 1 (minimum 1 per die)", () => {
      // With a -100 conMod every raw roll + modifier would be negative
      const { rolls } = rollHitDice(20, 4, -100)
      for (const r of rolls) {
        expect(r).toBe(1)
      }
    })

    it("total equals sum of adjusted rolls", () => {
      for (let i = 0; i < 10; i++) {
        const { rolls, total } = rollHitDice(4, 6, 2)
        expect(total).toBe(rolls.reduce((a, b) => a + b, 0))
      }
    })
  })
})

function makeWeaponItem(overrides: Partial<Equipment> = {}): Equipment {
  return {
    id: "wpn-1",
    name: "Longsword",
    quantity: 1,
    weight: 3,
    description: "",
    equipped: true,
    type: "weapon",
    weaponStats: { damage: "1d8", damageType: "slashing", weaponRange: "5 ft", attackAbility: "str", proficient: true },
    ...overrides,
  }
}

function makeArmorItem(overrides: Partial<Equipment> = {}): Equipment {
  return {
    id: "arm-1",
    name: "Chain Mail",
    quantity: 1,
    weight: 55,
    description: "",
    equipped: true,
    type: "armor",
    armorStats: { baseAC: 16, armorType: "heavy" },
    ...overrides,
  }
}

function makeMagicItem(overrides: Partial<Equipment> = {}): Equipment {
  return {
    id: "item-1",
    name: "Test Item",
    quantity: 1,
    weight: 0,
    description: "",
    equipped: true,
    type: "other",
    magic: true,
    requiresAttunement: true,
    attuned: true,
    rarity: "rare",
    ...overrides,
  }
}

// The calculators take a character's complete savingThrows/skills records. These build one from
// the defaults (nothing proficient) with only the entries a test cares about changed.
function savingThrowsWith(overrides: Partial<Character["savingThrows"]>): Character["savingThrows"] {
  return { ...createDefaultCharacter().savingThrows, ...overrides }
}

function skillsWith(overrides: Partial<Character["skills"]>): Character["skills"] {
  return { ...createDefaultCharacter().skills, ...overrides }
}

function makeFeature(overrides: Partial<Feature> = {}): Feature {
  return {
    id: "feature-1",
    name: "Test Feature",
    description: "",
    source: "class-feature",
    ...overrides,
  }
}

const baseScores = { strength: 16, dexterity: 14, constitution: 14, intelligence: 10, wisdom: 10, charisma: 10 }

describe("isItemModifierActive", () => {
  it("is active when equipped, magic, and attunement not required", () => {
    expect(isItemModifierActive(makeMagicItem({ requiresAttunement: false, attuned: undefined }))).toBe(true)
  })

  it("is active when equipped, magic, requires attunement, and attuned", () => {
    expect(isItemModifierActive(makeMagicItem({ requiresAttunement: true, attuned: true }))).toBe(true)
  })

  it("is inactive when not equipped", () => {
    expect(isItemModifierActive(makeMagicItem({ equipped: false }))).toBe(false)
  })

  it("is inactive when not magic", () => {
    expect(isItemModifierActive(makeMagicItem({ magic: false }))).toBe(false)
  })

  it("is inactive when attunement is required but the item is not attuned", () => {
    expect(isItemModifierActive(makeMagicItem({ requiresAttunement: true, attuned: false }))).toBe(false)
  })
})

describe("getEquipmentModifierTotals", () => {
  it("returns all-zero totals for undefined or empty equipment", () => {
    const zero = { strength: 0, dexterity: 0, constitution: 0, intelligence: 0, wisdom: 0, charisma: 0 }
    const zeroGrants = { strength: [], dexterity: [], constitution: [], intelligence: [], wisdom: [], charisma: [] }
    const zeroTotals = {
      armorClass: 0,
      initiative: 0,
      savingThrows: zero,
      abilityScores: zero,
      abilityScoreGrants: zeroGrants,
      resistances: [],
      immunities: [],
      vulnerabilities: [],
      conditionImmunities: [],
      senses: { darkvision: 0, blindsight: 0, tremorsense: 0, truesight: 0 },
      senseGrants: { darkvision: [], blindsight: [], tremorsense: [], truesight: [] },
      speed: 0,
      flySpeed: 0,
      swimSpeed: 0,
      climbSpeed: 0,
      burrowSpeed: 0,
      carryingCapacityBonus: 0,
      carryingCapacityMultiplier: 1,
      abilityScoreFloors: {},
      abilityScoreFloorSources: {},
      abilityScoreMaxCaps: {},
      abilityScoreMaxCapSources: {},
      languages: [],
      proficiencies: [],
    }
    expect(getEquipmentModifierTotals(undefined)).toEqual(zeroTotals)
    expect(getEquipmentModifierTotals([])).toEqual(zeroTotals)
  })

  it("sums modifiers across multiple active items", () => {
    const equipment = [
      makeMagicItem({ id: "a", modifiers: { armorClass: 1, initiative: 2 } }),
      makeMagicItem({ id: "b", modifiers: { armorClass: 1, abilityScores: { strength: 2 } } }),
    ]
    const totals = getEquipmentModifierTotals(equipment)
    expect(totals.armorClass).toBe(2)
    expect(totals.initiative).toBe(2)
    expect(totals.abilityScores.strength).toBe(2)
  })

  // Regression: hand-edited or corrupted imported character JSON can carry stringified
  // numbers (e.g. modifiers.armorClass: "2"). `+=` on a string silently concatenates
  // instead of adding, so the accumulator must coerce with Number(...) first.
  it("adds numeric modifiers even when a value arrives as a string", () => {
    const equipment = [
      makeMagicItem({ id: "a", modifiers: { armorClass: "2" as unknown as number } }),
      makeMagicItem({ id: "b", modifiers: { armorClass: 1 } }),
    ]
    const totals = getEquipmentModifierTotals(equipment)
    expect(totals.armorClass).toBe(3)
    expect(totals.armorClass).not.toBe("21")
  })

  it("ignores items with no modifiers", () => {
    const equipment = [makeMagicItem({ modifiers: undefined })]
    expect(getEquipmentModifierTotals(equipment).armorClass).toBe(0)
  })

  it("ignores inactive items (unattuned, attunement required)", () => {
    const equipment = [makeMagicItem({ requiresAttunement: true, attuned: false, modifiers: { armorClass: 3 } })]
    expect(getEquipmentModifierTotals(equipment).armorClass).toBe(0)
  })

  it("ignores non-magic items even if they carry a modifiers block", () => {
    const equipment = [makeMagicItem({ magic: false, modifiers: { armorClass: 3 } })]
    expect(getEquipmentModifierTotals(equipment).armorClass).toBe(0)
  })

  it("sums per-ability saving throw bonuses", () => {
    const equipment = [makeMagicItem({ modifiers: { savingThrows: { wisdom: 1, charisma: 2 } } })]
    const totals = getEquipmentModifierTotals(equipment)
    expect(totals.savingThrows.wisdom).toBe(1)
    expect(totals.savingThrows.charisma).toBe(2)
    expect(totals.savingThrows.strength).toBe(0)
  })

  it("unions and dedupes resistances/immunities/vulnerabilities/conditionImmunities/languages/proficiencies across items", () => {
    const equipment = [
      makeMagicItem({ id: "a", modifiers: { resistances: ["Fire", "Cold"], immunities: ["Poison"], vulnerabilities: ["Radiant"], conditionImmunities: ["Poisoned"], languages: ["Elvish"], proficiencies: ["Longsword"] } }),
      makeMagicItem({ id: "b", modifiers: { resistances: ["Fire", "Acid"], conditionImmunities: ["Poisoned", "Charmed"], languages: ["Elvish", "Dwarvish"] } }),
    ]
    const totals = getEquipmentModifierTotals(equipment)
    expect(totals.resistances.sort()).toEqual(["Acid", "Cold", "Fire"])
    expect(totals.immunities).toEqual(["Poison"])
    expect(totals.vulnerabilities).toEqual(["Radiant"])
    expect(totals.conditionImmunities.sort()).toEqual(["Charmed", "Poisoned"])
    expect(totals.languages.sort()).toEqual(["Dwarvish", "Elvish"])
    expect(totals.proficiencies).toEqual(["Longsword"])
  })

  it("sums senses and movement speeds across items", () => {
    const equipment = [
      makeMagicItem({ id: "a", modifiers: { senses: { darkvision: 60 }, flySpeed: 30, speed: 10 } }),
      makeMagicItem({ id: "b", modifiers: { senses: { darkvision: 30, blindsight: 10 }, flySpeed: 10 } }),
    ]
    const totals = getEquipmentModifierTotals(equipment)
    expect(totals.senses.darkvision).toBe(90)
    expect(totals.senses.blindsight).toBe(10)
    expect(totals.flySpeed).toBe(40)
    expect(totals.speed).toBe(10)
  })

  it("sums carrying capacity bonus but takes the max multiplier", () => {
    const equipment = [
      makeMagicItem({ id: "a", modifiers: { carryingCapacityBonus: 20, carryingCapacityMultiplier: 2 } }),
      makeMagicItem({ id: "b", modifiers: { carryingCapacityBonus: 10, carryingCapacityMultiplier: 1.5 } }),
    ]
    const totals = getEquipmentModifierTotals(equipment)
    expect(totals.carryingCapacityBonus).toBe(30)
    expect(totals.carryingCapacityMultiplier).toBe(2)
  })

  it("takes the max ability score floor per ability across items", () => {
    const equipment = [
      makeMagicItem({ id: "a", modifiers: { abilityScoreFloors: { strength: 19 } } }),
      makeMagicItem({ id: "b", modifiers: { abilityScoreFloors: { strength: 21 } } }),
    ]
    const totals = getEquipmentModifierTotals(equipment)
    expect(totals.abilityScoreFloors.strength).toBe(21)
  })

  it("takes the min ability score max cap per ability across items (most restrictive wins)", () => {
    const equipment = [
      makeMagicItem({ id: "a", name: "Ring of Might", modifiers: { abilityScoreMaxCaps: { strength: 22 } } }),
      makeMagicItem({ id: "b", name: "Manacles of Restraint", modifiers: { abilityScoreMaxCaps: { strength: 17 } } }),
    ]
    const totals = getEquipmentModifierTotals(equipment)
    expect(totals.abilityScoreMaxCaps.strength).toBe(17)
    expect(totals.abilityScoreMaxCapSources.strength).toBe("Manacles of Restraint")
  })
})

describe("getEffectiveAbilityScore / getEffectiveAbilityScores", () => {
  it("returns the base score unchanged with no equipment", () => {
    const character = { abilityScores: baseScores, equipment: [] }
    expect(getEffectiveAbilityScore(character, "strength")).toBe(16)
  })

  it("adds an active item's ability bonus to the base score", () => {
    const character = { abilityScores: baseScores, equipment: [makeMagicItem({ modifiers: { abilityScores: { strength: 2 } } })] }
    expect(getEffectiveAbilityScore(character, "strength")).toBe(18)
  })

  // Regression: a hand-edited or corrupted imported character JSON can carry a
  // stringified ability score (e.g. "18" instead of 18). `base + itemBonus` used to
  // silently string-concatenate in that case ("18" + 2 -> "182") instead of adding.
  it("adds numerically even when the base ability score arrives as a string", () => {
    const character = {
      abilityScores: { ...baseScores, strength: "18" as unknown as number },
      equipment: [makeMagicItem({ modifiers: { abilityScores: { strength: 2 } } })],
    }
    expect(getEffectiveAbilityScore(character, "strength")).toBe(20)
  })

  it("ignores an inactive item's ability bonus", () => {
    const character = {
      abilityScores: baseScores,
      equipment: [makeMagicItem({ requiresAttunement: true, attuned: false, modifiers: { abilityScores: { strength: 2 } } })],
    }
    expect(getEffectiveAbilityScore(character, "strength")).toBe(16)
  })

  it("returns the manual override when useCalculatedAbilityScores is false", () => {
    const character = {
      abilityScores: baseScores,
      equipment: [makeMagicItem({ modifiers: { abilityScores: { strength: 2 } } })],
      abilityScoreOverrides: { strength: 25 },
      useCalculatedAbilityScores: { strength: false },
    }
    expect(getEffectiveAbilityScore(character, "strength")).toBe(25)
  })

  it("falls back to the calculated value when the toggle is false but no override is set", () => {
    const character = {
      abilityScores: baseScores,
      equipment: [makeMagicItem({ modifiers: { abilityScores: { strength: 2 } } })],
      useCalculatedAbilityScores: { strength: false },
    }
    expect(getEffectiveAbilityScore(character, "strength")).toBe(18)
  })

  it("getEffectiveAbilityScores resolves all six abilities at once", () => {
    const character = { abilityScores: baseScores, equipment: [makeMagicItem({ modifiers: { abilityScores: { strength: 2, wisdom: 1 } } })] }
    const scores = getEffectiveAbilityScores(character)
    expect(scores.strength).toBe(18)
    expect(scores.wisdom).toBe(11)
    expect(scores.dexterity).toBe(14)
  })

  it("raises the score to an active item's floor when base + bonus is lower", () => {
    const character = { abilityScores: baseScores, equipment: [makeMagicItem({ modifiers: { abilityScoreFloors: { strength: 19 } } })] }
    expect(getEffectiveAbilityScore(character, "strength")).toBe(19)
  })

  it("does not lower the score when it already exceeds the floor", () => {
    const character = { abilityScores: baseScores, equipment: [makeMagicItem({ modifiers: { abilityScoreFloors: { strength: 10 } } })] }
    expect(getEffectiveAbilityScore(character, "strength")).toBe(16)
  })

  it("lowers the score to an active item's cap when base + bonus exceeds it", () => {
    const character = { abilityScores: baseScores, equipment: [makeMagicItem({ modifiers: { abilityScoreMaxCaps: { strength: 15 } } })] }
    expect(getEffectiveAbilityScore(character, "strength")).toBe(15)
  })

  it("does not raise the score when it already is under the cap", () => {
    const character = { abilityScores: baseScores, equipment: [makeMagicItem({ modifiers: { abilityScoreMaxCaps: { strength: 20 } } })] }
    expect(getEffectiveAbilityScore(character, "strength")).toBe(16)
  })

  it("a cap lower than an active floor wins (most restrictive constraint applies)", () => {
    const character = {
      abilityScores: baseScores,
      equipment: [makeMagicItem({ modifiers: { abilityScoreFloors: { strength: 19 }, abilityScoreMaxCaps: { strength: 17 } } })],
    }
    expect(getEffectiveAbilityScore(character, "strength")).toBe(17)
  })

  it("never applies the cap to a custom override value", () => {
    const character = {
      abilityScores: baseScores,
      equipment: [makeMagicItem({ modifiers: { abilityScoreMaxCaps: { strength: 15 } } })],
      abilityScoreOverrides: { strength: 25 },
      useCalculatedAbilityScores: { strength: false },
    }
    expect(getEffectiveAbilityScore(character, "strength")).toBe(25)
  })

  it("adds a feature-granted ability score bonus to the base score", () => {
    const feature = makeFeature({ source: "species-trait", levelEffects: [{ level: 1, effects: { abilityScores: { strength: 2 } } }] })
    const character = { abilityScores: baseScores, equipment: [], classFeatures: [], speciesTraits: [feature], feats: [], level: 1 }
    expect(getEffectiveAbilityScore(character, "strength")).toBe(18)
  })

  it("combines a feature-granted bonus with an equipment-granted bonus on the same ability", () => {
    const feature = makeFeature({ source: "species-trait", levelEffects: [{ level: 1, effects: { abilityScores: { strength: 2 } } }] })
    const character = {
      abilityScores: baseScores,
      equipment: [makeMagicItem({ modifiers: { abilityScores: { strength: 1 } } })],
      classFeatures: [], speciesTraits: [feature], feats: [], level: 1,
    }
    expect(getEffectiveAbilityScore(character, "strength")).toBe(19)
  })

  it("raises the score to a feature-granted floor when base + bonuses is lower", () => {
    const feature = makeFeature({ source: "species-trait", levelEffects: [{ level: 1, effects: { abilityScoreFloors: { wisdom: 18 } } }] })
    const character = { abilityScores: baseScores, equipment: [], classFeatures: [], speciesTraits: [feature], feats: [], level: 1 }
    expect(getEffectiveAbilityScore(character, "wisdom")).toBe(18)
  })

  it("lowers the score to a feature-granted cap when base + bonuses exceeds it", () => {
    const feature = makeFeature({ source: "species-trait", levelEffects: [{ level: 1, effects: { abilityScoreMaxCaps: { wisdom: 8 } } }] })
    const character = { abilityScores: baseScores, equipment: [], classFeatures: [], speciesTraits: [feature], feats: [], level: 1 }
    expect(getEffectiveAbilityScore(character, "wisdom")).toBe(8)
  })

  it("getEffectiveAbilityScores folds a feature-granted bonus into the resolved set", () => {
    const feature = makeFeature({ source: "species-trait", levelEffects: [{ level: 1, effects: { abilityScores: { strength: 2, wisdom: 1 } } }] })
    const character = { abilityScores: baseScores, equipment: [], classFeatures: [], speciesTraits: [feature], feats: [], level: 1 }
    const scores = getEffectiveAbilityScores(character)
    expect(scores.strength).toBe(18)
    expect(scores.wisdom).toBe(11)
    expect(scores.dexterity).toBe(14)
  })
})

describe("getAbilityScoreBaseMax", () => {
  it("defaults to 20 with no exception grants", () => {
    const character = { classFeatures: [], speciesTraits: [], feats: [], level: 1 }
    expect(getAbilityScoreBaseMax(character, "strength")).toBe(20)
  })

  it("is raised by a feature-granted exception (e.g. an Epic Boon or capstone)", () => {
    const feature = makeFeature({ source: "feat", name: "Epic Boon of Fortitude", levelEffects: [{ level: 1, effects: { abilityScoreBaseMax: { constitution: 25 } } }] })
    const character = { classFeatures: [], speciesTraits: [], feats: [feature], level: 1 }
    expect(getAbilityScoreBaseMax(character, "constitution")).toBe(25)
    expect(getAbilityScoreBaseMax(character, "strength")).toBe(20)
  })

  it("never lowers the ceiling below 20, even if a grant specifies a smaller value", () => {
    const feature = makeFeature({ source: "feat", levelEffects: [{ level: 1, effects: { abilityScoreBaseMax: { strength: 15 } } }] })
    const character = { classFeatures: [], speciesTraits: [], feats: [feature], level: 1 }
    expect(getAbilityScoreBaseMax(character, "strength")).toBe(20)
  })
})

describe("getEffectiveSenses", () => {
  it("sums active item bonuses", () => {
    const character = { equipment: [makeMagicItem({ modifiers: { senses: { darkvision: 60 } } })] }
    expect(getEffectiveSenses(character).darkvision).toBe(60)
    expect(getEffectiveSenses(character).blindsight).toBe(0)
  })

  it("defaults to 0 with no equipment or features", () => {
    const character = { equipment: [] }
    expect(getEffectiveSenses(character)).toEqual({ darkvision: 0, blindsight: 0, tremorsense: 0, truesight: 0 })
  })

  it("ignores character.senses entirely, even when set", () => {
    // character.senses is never read here; it's purely the custom-override storage field,
    // analogous to character.speed in getEffectiveMovementSpeeds.
    const character = { senses: { darkvision: 30 }, equipment: [] }
    expect(getEffectiveSenses(character).darkvision).toBe(0)
  })

  it("adds feature-granted senses alongside item bonuses", () => {
    const feature = makeFeature({ source: "species-trait", levelEffects: [{ level: 1, effects: { senses: { darkvision: 60 } } }] })
    const character = {
      equipment: [makeMagicItem({ modifiers: { senses: { darkvision: 10 } } })],
      classFeatures: [], speciesTraits: [feature], feats: [], level: 1,
    }
    expect(getEffectiveSenses(character).darkvision).toBe(70)
  })
})

describe("getEffectiveMovementSpeeds", () => {
  it("is all zero with no features and no equipment — no hardcoded '30 ft' fallback", () => {
    // getEffectiveMovementSpeeds is the "calculated value" fed into the useCalculatedSpeed
    // toggle in combat-stats-module.tsx (mirroring calculateEquippedAC, which never reads
    // character.armorClass either) — character.speed/flySpeed/etc. are never read here at all,
    // they're purely the custom-override storage fields.
    const character = { classFeatures: [], speciesTraits: [], feats: [], level: 1, equipment: [] }
    expect(getEffectiveMovementSpeeds(character)).toEqual({ walk: 0, fly: 0, swim: 0, climb: 0, burrow: 0 })
  })

  it("ignores character.speed/flySpeed entirely, even when set", () => {
    const character = { speed: 30, flySpeed: 10, classFeatures: [], speciesTraits: [], feats: [], level: 1, equipment: [] }
    expect(getEffectiveMovementSpeeds(character)).toEqual({ walk: 0, fly: 0, swim: 0, climb: 0, burrow: 0 })
  })

  it("combines a feature-granted speed with active item grants", () => {
    const feature = makeFeature({ source: "species-trait", levelEffects: [{ level: 1, effects: { speed: 30 } }] })
    const character = { classFeatures: [], speciesTraits: [feature], feats: [], level: 1, equipment: [makeMagicItem({ modifiers: { flySpeed: 30, speed: 10 } })] }
    const speeds = getEffectiveMovementSpeeds(character)
    expect(speeds.walk).toBe(40)
    expect(speeds.fly).toBe(30)
    expect(speeds.swim).toBe(0)
  })

  it("adds an item bonus on top of a feature-granted movement speed", () => {
    const feature = makeFeature({ source: "species-trait", levelEffects: [{ level: 1, effects: { flySpeed: 30 } }] })
    const character = {
      equipment: [makeMagicItem({ modifiers: { flySpeed: 10 } })],
      classFeatures: [], speciesTraits: [feature], feats: [], level: 1,
    }
    expect(getEffectiveMovementSpeeds(character).fly).toBe(40)
  })

  it("does not double-count a feature-granted walk speed against a stale character.speed value", () => {
    // Regression test: a species's speed (e.g. Dwarf 25 ft) is an absolute characteristic, not a
    // "+X ft" bonus. Since character.speed is no longer read here at all, there's no way for a
    // leftover manual value to leak into the calculated total.
    const feature = makeFeature({ name: "Dwarf Speed", source: "species-trait", levelEffects: [{ level: 1, effects: { speed: 25 } }] })
    const character = {
      speed: 30, // stale value from a prior custom override, or the createDefaultCharacter seed
      classFeatures: [], speciesTraits: [feature], feats: [], level: 1,
      equipment: [],
    }
    expect(getEffectiveMovementSpeeds(character).walk).toBe(25)
  })
})

describe("getMovementSpeedGrants", () => {
  it("is all undefined with no granting feature", () => {
    const character = { classFeatures: [], speciesTraits: [], feats: [], level: 1 }
    expect(getMovementSpeedGrants(character)).toEqual({
      walk: undefined, fly: undefined, swim: undefined, climb: undefined, burrow: undefined,
    })
  })

  it("names the granting feature for each movement speed independently", () => {
    const walkFeature = makeFeature({ name: "Dwarf Speed", source: "species-trait", levelEffects: [{ level: 1, effects: { speed: 25 } }] })
    const flyFeature = makeFeature({ name: "Fly", source: "feat", levelEffects: [{ level: 1, effects: { flySpeed: 30 } }] })
    const character = {
      classFeatures: [], speciesTraits: [walkFeature], feats: [flyFeature], level: 1,
    }
    const grants = getMovementSpeedGrants(character)
    expect(grants.walk).toBe("Dwarf Speed Species Trait")
    expect(grants.fly).toBe("Fly Feat")
    expect(grants.swim).toBeUndefined()
  })
})

describe("getEffectiveDamageResistances / Immunities / Vulnerabilities", () => {
  it("splits into own vs item-granted, excluding overlaps from granted", () => {
    const character = {
      damageResistances: ["Fire"],
      damageImmunities: [],
      damageVulnerabilities: [],
      equipment: [makeMagicItem({ modifiers: { resistances: ["Fire", "Cold"], immunities: ["Poison"], vulnerabilities: ["Radiant"] } })],
    }
    const resistances = getEffectiveDamageResistances(character)
    expect(resistances.own).toEqual(["Fire"])
    expect(resistances.granted).toEqual(["Cold"])

    const immunities = getEffectiveDamageImmunities(character)
    expect(immunities.own).toEqual([])
    expect(immunities.granted).toEqual(["Poison"])

    const vulnerabilities = getEffectiveDamageVulnerabilities(character)
    expect(vulnerabilities.own).toEqual([])
    expect(vulnerabilities.granted).toEqual(["Radiant"])
  })

  it("merges feature-granted resistances/immunities/vulnerabilities and records grantedBy", () => {
    const feature = makeFeature({ name: "Dwarven Resilience", source: "species-trait", levelEffects: [{ level: 1, effects: { resistances: ["Poison"] } }] })
    const character = {
      damageResistances: [], damageImmunities: [], damageVulnerabilities: [],
      equipment: [makeMagicItem({ modifiers: { resistances: ["Cold"] } })],
      classFeatures: [], speciesTraits: [feature], feats: [], level: 1,
    }
    const resistances = getEffectiveDamageResistances(character)
    expect(resistances.granted.sort()).toEqual(["Cold", "Poison"])
    expect(resistances.grantedBy["Cold"]).toBe("equipment")
    expect(resistances.grantedBy["Poison"]).toBe("Dwarven Resilience Species Trait")
  })
})

describe("getEffectiveConditionImmunities", () => {
  it("merges the character's own list with active item grants, deduped", () => {
    const character = { conditionImmunities: ["Poisoned"], equipment: [makeMagicItem({ modifiers: { conditionImmunities: ["Poisoned", "Charmed"] } })] }
    const result = getEffectiveConditionImmunities(character)
    expect(result.own).toEqual(["Poisoned"])
    expect(result.granted).toEqual(["Charmed"])
  })

  it("merges feature-granted condition immunities and records grantedBy", () => {
    const feature = makeFeature({ name: "Fey Ancestry", source: "species-trait", levelEffects: [{ level: 1, effects: { conditionImmunities: ["Charmed"] } }] })
    const character = {
      conditionImmunities: [],
      equipment: [],
      classFeatures: [], speciesTraits: [feature], feats: [], level: 1,
    }
    const result = getEffectiveConditionImmunities(character)
    expect(result.granted).toEqual(["Charmed"])
    expect(result.grantedBy["Charmed"]).toBe("Fey Ancestry Species Trait")
  })
})

describe("getEffectiveLanguages / getEffectiveProficiencies", () => {
  it("splits into own vs item-granted, excluding overlaps from granted", () => {
    const character = {
      languages: ["Common", "Elvish"],
      otherProficiencies: ["Longsword"],
      equipment: [makeMagicItem({ modifiers: { languages: ["Elvish", "Dwarvish"], proficiencies: ["Longsword", "Herbalism Kit"] } })],
      level: 1,
    }
    const languages = getEffectiveLanguages(character)
    expect(languages.own).toEqual(["Common", "Elvish"])
    expect(languages.granted).toEqual(["Dwarvish"])

    const proficiencies = getEffectiveProficiencies(character)
    expect(proficiencies.own).toEqual(["Longsword"])
    expect(proficiencies.granted).toEqual(["Herbalism Kit"])
  })

  it("merges feature-granted languages alongside item-granted ones", () => {
    const feature = makeFeature({ name: "Draconic Ancestry", source: "species-trait", levelEffects: [{ level: 1, effects: { languages: ["Draconic"] } }] })
    const character = {
      languages: ["Common"],
      equipment: [makeMagicItem({ modifiers: { languages: ["Elvish"] } })],
      classFeatures: [], speciesTraits: [feature], feats: [], level: 1,
    }
    const languages = getEffectiveLanguages(character)
    expect(languages.granted.sort()).toEqual(["Draconic", "Elvish"])
    expect(languages.grantedBy["Elvish"]).toBe("equipment")
    expect(languages.grantedBy["Draconic"]).toBe("Draconic Ancestry Species Trait")
  })

  it("merges feature-granted proficiencies alongside item-granted ones", () => {
    const feature = makeFeature({ levelEffects: [{ level: 1, effects: { otherProficiencies: ["Light Armor", "Herbalism Kit"] } }] })
    const character = {
      otherProficiencies: ["Longsword"],
      equipment: [makeMagicItem({ modifiers: { proficiencies: ["Herbalism Kit"] } })],
      classFeatures: [feature],
      speciesTraits: [],
      feats: [],
      level: 1,
    }
    const proficiencies = getEffectiveProficiencies(character)
    expect(proficiencies.own).toEqual(["Longsword"])
    expect(proficiencies.granted.sort()).toEqual(["Herbalism Kit", "Light Armor"])
  })

  it("records grantedBy per proficiency, distinguishing equipment from a granting feature", () => {
    const feature = makeFeature({ name: "Martial Training", levelEffects: [{ level: 1, effects: { otherProficiencies: ["Light Armor"] } }] })
    const character = {
      otherProficiencies: [],
      equipment: [makeMagicItem({ modifiers: { proficiencies: ["Herbalism Kit"] } })],
      classFeatures: [feature],
      speciesTraits: [],
      feats: [],
      level: 1,
    }
    const proficiencies = getEffectiveProficiencies(character)
    expect(proficiencies.grantedBy["Herbalism Kit"]).toBe("equipment")
    expect(proficiencies.grantedBy["Light Armor"]).toBe("Martial Training Class Feature")
  })
})

describe("getEffectiveCarryingCapacity", () => {
  it("computes STR score x 15 with no equipment", () => {
    const character = { abilityScores: baseScores, equipment: [] }
    expect(getEffectiveCarryingCapacity(character)).toBe(16 * 15)
  })

  it("adds item bonus and applies the multiplier", () => {
    const character = {
      abilityScores: baseScores,
      equipment: [makeMagicItem({ modifiers: { carryingCapacityBonus: 20, carryingCapacityMultiplier: 2 } })],
    }
    expect(getEffectiveCarryingCapacity(character)).toBe((16 * 15 + 20) * 2)
  })

  it("adds a feature-granted bonus alongside the item bonus", () => {
    const feature = makeFeature({ source: "species-trait", levelEffects: [{ level: 1, effects: { carryingCapacityBonus: 10 } }] })
    const character = {
      abilityScores: baseScores,
      equipment: [makeMagicItem({ modifiers: { carryingCapacityBonus: 20 } })],
      classFeatures: [], speciesTraits: [feature], feats: [], level: 1,
    }
    expect(getEffectiveCarryingCapacity(character)).toBe(16 * 15 + 30)
  })

  it("takes the max multiplier between item- and feature-granted values rather than stacking them", () => {
    const feature = makeFeature({ name: "Powerful Build", source: "species-trait", levelEffects: [{ level: 1, effects: { carryingCapacityMultiplier: 2 } }] })
    const character = {
      abilityScores: baseScores,
      equipment: [makeMagicItem({ modifiers: { carryingCapacityMultiplier: 1.5 } })],
      classFeatures: [], speciesTraits: [feature], feats: [], level: 1,
    }
    expect(getEffectiveCarryingCapacity(character)).toBe(16 * 15 * 2)
  })
})

describe("getCarryingCapacityBreakdown", () => {
  it("shows the unwrapped Str x 15 formula with no bonus or multiplier", () => {
    const character = { abilityScores: baseScores, equipment: [] }
    expect(getCarryingCapacityBreakdown(character).breakdown).toBe("16 (Str) × 15")
  })

  it("appends a bonus term when an item or feature grants one", () => {
    const character = {
      abilityScores: baseScores,
      equipment: [makeMagicItem({ modifiers: { carryingCapacityBonus: 20 } })],
    }
    expect(getCarryingCapacityBreakdown(character).breakdown).toBe("16 (Str) × 15 + 20 (item/feature bonus)")
  })

  it("wraps the formula in parens and appends the multiplier when it is not 1", () => {
    const feature = makeFeature({ name: "Powerful Build", source: "species-trait", levelEffects: [{ level: 1, effects: { carryingCapacityMultiplier: 2 } }] })
    const character = {
      abilityScores: baseScores,
      equipment: [],
      classFeatures: [], speciesTraits: [feature], feats: [], level: 1,
    }
    expect(getCarryingCapacityBreakdown(character).breakdown).toBe("(16 (Str) × 15) × 2 (multiplier)")
  })

  it("wraps both the base formula and bonus term together when a bonus and a non-1 multiplier combine", () => {
    const character = {
      abilityScores: baseScores,
      equipment: [makeMagicItem({ modifiers: { carryingCapacityBonus: 20, carryingCapacityMultiplier: 2 } })],
    }
    expect(getCarryingCapacityBreakdown(character).breakdown).toBe("(16 (Str) × 15 + 20 (item/feature bonus)) × 2 (multiplier)")
  })
})

// Exhaustion has six levels in both editions; what each level does differs (2014 PHB Appendix A,
// 2024 PHB Rules Glossary)
describe("getExhaustionEffects", () => {
  it("lists the 2014 effects cumulatively, one table row per level", () => {
    expect(getExhaustionEffects("2014", 1)).toEqual(["Disadvantage on ability checks"])
    expect(getExhaustionEffects("2014", 3)).toEqual([
      "Disadvantage on ability checks", "Speed halved", "Disadvantage on attack rolls and saving throws",
    ])
    expect(getExhaustionEffects("2014", 5)).toEqual([
      "Disadvantage on ability checks", "Speed halved", "Disadvantage on attack rolls and saving throws",
      "Hit point maximum halved", "Speed reduced to 0",
    ])
    expect(getExhaustionEffects("2014", 6).at(-1)).toBe("Death")
  })

  it("scales the 2024 penalties with the level", () => {
    expect(getExhaustionEffects("2024", 1)).toEqual(["d20 Tests −2", "Speed −5 ft"])
    expect(getExhaustionEffects("2024", 4)).toEqual(["d20 Tests −8", "Speed −20 ft"])
    expect(getExhaustionEffects("2024", 6)).toEqual(["Death"])
  })

  it("has no effects without exhaustion, and treats anything past 6 as 6", () => {
    expect(getExhaustionEffects("2024", 0)).toEqual([])
    expect(getExhaustionEffects("2014", 9)).toEqual(getExhaustionEffects("2014", 6))
  })
})

describe("displayedConditions", () => {
  it("adds the exhaustion level after the other conditions", () => {
    expect(displayedConditions({ conditions: ["Poisoned"], exhaustionLevel: 2 })).toEqual(["Poisoned", "Exhaustion 2"])
  })

  it("shows no exhaustion at level 0 or when the level is absent", () => {
    expect(displayedConditions({ conditions: ["Prone"], exhaustionLevel: 0 })).toEqual(["Prone"])
    expect(displayedConditions({ conditions: [] })).toEqual([])
  })
})

// The tooltip of a value a Species Trait can grant (speed, size), shared by every module showing one.
describe("speciesGrantTooltip", () => {
  it("names the granting trait after the value, with feet for a speed", () => {
    expect(speciesGrantTooltip(25, "Dwarf Speed Species Trait")).toBe("25 ft (Dwarf Speed Species Trait)")
    expect(speciesGrantTooltip("Large", "Powerful Build Species Trait")).toBe("Large (Powerful Build Species Trait)")
  })

  it("says how to get a value when nothing grants one", () => {
    expect(speciesGrantTooltip("", undefined)).toBe("No species trait grants this — add one in Features, or switch to custom entry")
  })
})

describe("getEffectiveSize", () => {
  it("returns an empty size with no source when no feature grants one", () => {
    // No fallback to "Medium" (or any other guess): size is only granted by a Species Trait, so an
    // unset size honestly reflects that nothing has defined it yet.
    expect(getEffectiveSize({ classFeatures: [], speciesTraits: [], feats: [], level: 1 })).toEqual({ size: "", source: undefined })
  })

  it("uses the feature-granted size and records provenance", () => {
    const feature = makeFeature({ name: "Powerful Build", source: "species-trait", levelEffects: [{ level: 1, effects: { size: "Large" } }] })
    const character = { classFeatures: [], speciesTraits: [feature], feats: [], level: 1 }
    expect(getEffectiveSize(character)).toEqual({ size: "Large", source: "Powerful Build Species Trait" })
  })

  it("respects level-gating", () => {
    const feature = makeFeature({ name: "Large Form", source: "species-trait", levelEffects: [{ level: 5, effects: { size: "Large" } }] })
    const below = { classFeatures: [], speciesTraits: [feature], feats: [], level: 4 }
    expect(getEffectiveSize(below)).toEqual({ size: "", source: undefined })

    const at = { classFeatures: [], speciesTraits: [feature], feats: [], level: 5 }
    expect(getEffectiveSize(at)).toEqual({ size: "Large", source: "Large Form Species Trait" })
  })
})

describe("makeSizeTrait", () => {
  it("makes a Species Trait that grants the size", () => {
    const trait = makeSizeTrait("Small", "From the sheet.")
    expect(trait).toMatchObject({ name: "Size", description: "From the sheet.", source: "species-trait", featureType: "Size" })
    expect(getEffectiveSize({ classFeatures: [], speciesTraits: [trait], feats: [], level: 1 })).toEqual({ size: "Small", source: "Size Species Trait" })
  })
})

describe("getEquippedWeaponAttacks", () => {
  it("returns [] when no equipment", () => {
    const char = { ...createDefaultCharacter(), equipment: [] }
    expect(getEquippedWeaponAttacks(char)).toEqual([])
  })

  it("returns [] when weapon is not equipped", () => {
    const char = { ...createDefaultCharacter(), equipment: [makeWeaponItem({ equipped: false })] }
    expect(getEquippedWeaponAttacks(char)).toEqual([])
  })

  it("returns [] when equipped weapon has no weaponStats", () => {
    const char = { ...createDefaultCharacter(), equipment: [makeWeaponItem({ weaponStats: undefined })] }
    expect(getEquippedWeaponAttacks(char)).toEqual([])
  })

  it("derives STR attack: STR 16 (+3), proficient, profBonus 2 → attackBonus 5, damage '1d8+3'", () => {
    const char = { ...createDefaultCharacter(), abilityScores: baseScores, proficiencyBonus: 2, equipment: [makeWeaponItem()] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.attackBonus).toBe(5)
    expect(atk.damage).toBe("1d8+3")
    expect(atk.damageType).toBe("slashing")
    expect(atk.range).toBe("5 ft")
  })

  it("adds the level's proficiency bonus when it is calculated, not the stored one", () => {
    const char = { ...createDefaultCharacter(), abilityScores: baseScores, level: 5, proficiencyBonus: 2, useCalculatedProficiencyBonus: true, equipment: [makeWeaponItem()] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.attackBonus).toBe(6) // STR +3, prof +3 at level 5
  })

  it("carries the item's id, highlights and recurring damage flag for its action card", () => {
    const item = makeWeaponItem({
      id: "sword-1", highlights: "Bleeds",
      weaponStats: { damage: "1d8", damageType: "slashing", damageRecurring: true, weaponRange: "5 ft", attackAbility: "str", proficient: true },
    })
    const [atk] = getEquippedWeaponAttacks({ ...createDefaultCharacter(), equipment: [item] })
    expect(atk).toMatchObject({ id: "weapon-sword-1", itemId: "sword-1", highlights: "Bleeds", damageRecurring: true })
  })

  it("derives DEX attack for a ranged weapon", () => {
    const char = { ...createDefaultCharacter(), abilityScores: baseScores, proficiencyBonus: 2,
      equipment: [makeWeaponItem({ weaponStats: { damage: "1d6", damageType: "piercing", weaponRange: "80/320 ft", attackAbility: "dex", proficient: true } })] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.attackBonus).toBe(4) // DEX +2 + prof +2
    expect(atk.damage).toBe("1d6+2")
  })

  it("finesse uses the higher of STR/DEX (DEX wins here)", () => {
    const scores = { ...baseScores, strength: 12, dexterity: 16 } // STR +1, DEX +3
    const char = { ...createDefaultCharacter(), abilityScores: scores, proficiencyBonus: 2,
      equipment: [makeWeaponItem({ weaponStats: { damage: "1d6", damageType: "piercing", weaponRange: "5 ft", attackAbility: "finesse", proficient: true } })] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.attackBonus).toBe(5) // DEX +3 + prof +2
    expect(atk.damage).toBe("1d6+3")
  })

  it("omits proficiency bonus when proficient is false", () => {
    const char = { ...createDefaultCharacter(), abilityScores: baseScores, proficiencyBonus: 2,
      equipment: [makeWeaponItem({ weaponStats: { damage: "1d8", damageType: "slashing", weaponRange: "5 ft", attackAbility: "str", proficient: false } })] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.attackBonus).toBe(3) // STR +3 only
  })

  it("adds a weapon bonus to both the attack bonus and the damage modifier", () => {
    const char = { ...createDefaultCharacter(), abilityScores: baseScores, proficiencyBonus: 2,
      equipment: [makeWeaponItem({ magic: true, requiresAttunement: false, modifiers: { weaponBonus: 1 } })] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.attackBonus).toBe(6) // STR +3 + bonus +1 + prof +2
    expect(atk.damage).toBe("1d8+4") // STR +3 + bonus +1
  })

  it("combines a weapon bonus with a negative ability modifier into one damage term", () => {
    const scores = { ...baseScores, strength: 6 } // STR -2
    const char = { ...createDefaultCharacter(), abilityScores: scores, proficiencyBonus: 2,
      equipment: [makeWeaponItem({ magic: true, requiresAttunement: false, modifiers: { weaponBonus: 1 } })] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.attackBonus).toBe(1) // STR -2 + bonus +1 + prof +2
    expect(atk.damage).toBe("1d8-1")
  })

  it.each<[string, Partial<Equipment>]>([
    ["is not magic", { magic: false, modifiers: { weaponBonus: 1 } }],
    ["requires attunement but is not attuned", { magic: true, requiresAttunement: true, attuned: false, modifiers: { weaponBonus: 1 } }],
  ])("ignores the weapon bonus while the weapon %s", (_label, overrides) => {
    const char = { ...createDefaultCharacter(), abilityScores: baseScores, proficiencyBonus: 2,
      equipment: [makeWeaponItem(overrides)] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.attackBonus).toBe(5) // STR +3 + prof +2
    expect(atk.damage).toBe("1d8+3")
    expect(atk.attackBonusTooltip).toBe("+3 (Str) + 2 (Prof)")
  })

  it("breaks down the attack bonus and damage in tooltips, naming each source", () => {
    const char = { ...createDefaultCharacter(), abilityScores: baseScores, proficiencyBonus: 2,
      equipment: [makeWeaponItem({ magic: true, requiresAttunement: false, modifiers: { weaponBonus: 1 } })] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.attackBonusTooltip).toBe("+3 (Str) + 1 (Weapon Bonus) + 2 (Prof)")
    expect(atk.damageTooltip).toBe("1d8 + 3 (Str) + 1 (Weapon Bonus)")
  })

  it("leaves zero bonus and missing proficiency out of the tooltips, but keeps a +0 ability term", () => {
    const scores = { ...baseScores, strength: 10 } // STR +0
    const char = { ...createDefaultCharacter(), abilityScores: scores, proficiencyBonus: 2,
      equipment: [makeWeaponItem({ weaponStats: { damage: "1d8", damageType: "slashing", weaponRange: "5 ft", attackAbility: "str", proficient: false } })] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.attackBonusTooltip).toBe("+0 (Str)")
    expect(atk.damageTooltip).toBe("1d8 + 0 (Str)")
  })

  it("names the ability a finesse weapon actually used in its tooltips", () => {
    const scores = { ...baseScores, strength: 12, dexterity: 16 } // STR +1, DEX +3
    const char = { ...createDefaultCharacter(), abilityScores: scores, proficiencyBonus: 2,
      equipment: [makeWeaponItem({ weaponStats: { damage: "1d6", damageType: "piercing", weaponRange: "5 ft", attackAbility: "finesse", proficient: true } })] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.attackBonusTooltip).toBe("+3 (Dex) + 2 (Prof)")
    expect(atk.damageTooltip).toBe("1d6 + 3 (Dex)")
  })

  it("shows a negative ability modifier as subtraction in the damage tooltip", () => {
    const scores = { ...baseScores, strength: 8 } // STR -1
    const char = { ...createDefaultCharacter(), abilityScores: scores, proficiencyBonus: 2, equipment: [makeWeaponItem()] }
    expect(getEquippedWeaponAttacks(char)[0].damageTooltip).toBe("1d8 - 1 (Str)")
  })

  it("sets isDerived: true on all results", () => {
    const char = { ...createDefaultCharacter(), abilityScores: baseScores, proficiencyBonus: 2, equipment: [makeWeaponItem()] }
    expect(getEquippedWeaponAttacks(char)[0].isDerived).toBe(true)
  })

  it("uses 'weapon-' + equipment.id as the attack id", () => {
    const char = { ...createDefaultCharacter(), abilityScores: baseScores, proficiencyBonus: 2, equipment: [makeWeaponItem({ id: "wpn-abc" })] }
    expect(getEquippedWeaponAttacks(char)[0].id).toBe("weapon-wpn-abc")
  })

  it("formats negative ability modifier correctly in damage string", () => {
    const scores = { ...baseScores, strength: 8 } // STR -1
    const char = { ...createDefaultCharacter(), abilityScores: scores, proficiencyBonus: 2, equipment: [makeWeaponItem()] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.damage).toBe("1d8-1")
  })

  it("a magic weapon derives an attack identically to a non-magic one (no bonus applied)", () => {
    const char = { ...createDefaultCharacter(), abilityScores: baseScores, proficiencyBonus: 2,
      equipment: [makeWeaponItem({ magic: true, requiresAttunement: true, attuned: true, rarity: "rare" })] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.attackBonus).toBe(5) // STR +3 + prof +2, same as a mundane weapon
    expect(atk.damage).toBe("1d8+3")
  })

  it("uses the item-boosted (effective) ability score for attack bonus, not the raw base", () => {
    const char = { ...createDefaultCharacter(), abilityScores: baseScores, proficiencyBonus: 2,
      equipment: [makeWeaponItem(), makeMagicItem({ modifiers: { abilityScores: { strength: 4 } } })] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.attackBonus).toBe(7) // STR 16+4=20 -> +5, +prof 2
    expect(atk.damage).toBe("1d8+5")
  })

  it("respects a manual ability-score override when useCalculatedAbilityScores is false", () => {
    const char = { ...createDefaultCharacter(), abilityScores: baseScores, proficiencyBonus: 2,
      abilityScoreOverrides: { strength: 8 }, useCalculatedAbilityScores: { strength: false },
      equipment: [makeWeaponItem()] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.attackBonus).toBe(1) // override 8 -> -1, +prof 2
  })

  it("respects an ability-score floor from an equipped magic item", () => {
    const char = { ...createDefaultCharacter(), abilityScores: { ...baseScores, dexterity: 6 }, proficiencyBonus: 2,
      equipment: [
        makeWeaponItem({ weaponStats: { damage: "1d6", damageType: "piercing", weaponRange: "60/240 ft", attackAbility: "dex", proficient: true } }),
        makeMagicItem({ modifiers: { abilityScoreFloors: { dexterity: 18 } } }),
      ] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.attackBonus).toBe(6) // DEX floored to 18 -> +4, +prof 2
  })

  it("cascades a feature-granted ability score bonus into attack bonus", () => {
    const feature = makeFeature({ source: "species-trait", levelEffects: [{ level: 1, effects: { abilityScores: { strength: 4 } } }] })
    const char = { ...createDefaultCharacter(), abilityScores: baseScores, proficiencyBonus: 2,
      speciesTraits: [feature], equipment: [makeWeaponItem()] }
    const [atk] = getEquippedWeaponAttacks(char)
    expect(atk.attackBonus).toBe(7) // STR 16+4=20 -> +5, +prof 2
    expect(atk.damage).toBe("1d8+5")
  })
})

describe("calculateEquippedAC", () => {
  const defaultChar = { ...createDefaultCharacter(), armorClass: 12, abilityScores: baseScores, equipment: [] }

  it("computes unarmored AC as 10 + DEX modifier when no armor is equipped", () => {
    // DEX 14 -> +2, so unarmored AC = 10 + 2 = 12 (coincides with the fixture's stale armorClass: 12)
    expect(calculateEquippedAC(defaultChar).ac).toBe(12)
    expect(calculateEquippedAC(defaultChar).isEquippedArmor).toBe(false)
  })

  it("ignores the stored armorClass field entirely when unarmored (regression: used to silently return the raw field, freezing AC even as DEX changed)", () => {
    const char = { ...defaultChar, armorClass: 99, abilityScores: { ...baseScores, dexterity: 16 } }
    // DEX 16 -> +3, so unarmored AC = 13, NOT the stale armorClass: 99
    expect(calculateEquippedAC(char).ac).toBe(13)
  })

  it("calculates light armor: baseAC + full DEX mod", () => {
    const char = { ...defaultChar, equipment: [makeArmorItem({ armorStats: { baseAC: 11, armorType: "light" as const } })] }
    expect(calculateEquippedAC(char).ac).toBe(13) // 11 + DEX +2
    expect(calculateEquippedAC(char).isEquippedArmor).toBe(true)
  })

  it("calculates medium armor: baseAC + DEX capped at +2", () => {
    const highDex = { ...baseScores, dexterity: 18 } // DEX +4, capped to +2
    const char = { ...defaultChar, abilityScores: highDex, equipment: [makeArmorItem({ armorStats: { baseAC: 13, armorType: "medium" as const } })] }
    expect(calculateEquippedAC(char).ac).toBe(15) // 13 + 2 (not 4)
  })

  it("calculates heavy armor: just baseAC, ignores DEX", () => {
    const char = { ...defaultChar, equipment: [makeArmorItem({ armorStats: { baseAC: 16, armorType: "heavy" as const } })] }
    expect(calculateEquippedAC(char).ac).toBe(16)
  })

  it("adds +2 for an equipped shield item", () => {
    const shieldItem = makeArmorItem({ id: "shld-1", name: "Shield", armorStats: { baseAC: 2, armorType: "shield" as const } })
    const bodyArmor = makeArmorItem({ armorStats: { baseAC: 16, armorType: "heavy" as const } })
    const char = { ...defaultChar, equipment: [bodyArmor, shieldItem] }
    expect(calculateEquippedAC(char).ac).toBe(18)
  })

  it("ignores unequipped armor items", () => {
    const char = { ...defaultChar, equipment: [makeArmorItem({ equipped: false })] }
    expect(calculateEquippedAC(char).isEquippedArmor).toBe(false)
    expect(calculateEquippedAC(char).ac).toBe(12)
  })

  it("a magic armor piece without explicit modifiers contributes AC identically to a non-magic one", () => {
    const char = { ...defaultChar, equipment: [makeArmorItem({
      armorStats: { baseAC: 11, armorType: "light" as const },
      magic: true, requiresAttunement: false, rarity: "uncommon",
    })] }
    expect(calculateEquippedAC(char).ac).toBe(13) // 11 + DEX +2, same as a mundane light armor
  })

  it("applies an active magic item's AC bonus", () => {
    const char = { ...defaultChar, equipment: [makeMagicItem({ modifiers: { armorClass: 1 } })] }
    expect(calculateEquippedAC(char).ac).toBe(13) // 12 base + 1 item
    expect(calculateEquippedAC(char).breakdown).toContain("item bonus")
  })

  it("suppresses the AC bonus when attunement is required but the item is not attuned", () => {
    const char = { ...defaultChar, equipment: [makeMagicItem({ requiresAttunement: true, attuned: false, modifiers: { armorClass: 1 } })] }
    expect(calculateEquippedAC(char).ac).toBe(12)
  })

  it("combines armor, shield, and an item AC bonus", () => {
    const shieldItem = makeArmorItem({ id: "shld-1", name: "Shield", armorStats: { baseAC: 2, armorType: "shield" as const } })
    const bodyArmor = makeArmorItem({ armorStats: { baseAC: 16, armorType: "heavy" as const } })
    const ring = makeMagicItem({ id: "ring-1", modifiers: { armorClass: 1 } })
    const char = { ...defaultChar, equipment: [bodyArmor, shieldItem, ring] }
    expect(calculateEquippedAC(char).ac).toBe(19) // 16 heavy + 2 shield + 1 item
  })

  it("cascades an ability-score-boosting item's effective DEX into light armor AC", () => {
    const char = {
      ...defaultChar,
      equipment: [
        makeArmorItem({ armorStats: { baseAC: 11, armorType: "light" as const } }),
        makeMagicItem({ id: "belt-1", modifiers: { abilityScores: { dexterity: 2 } } }),
      ],
    }
    // DEX 14 -> +2 base, +2 item -> effective DEX 16 -> +3 mod
    expect(calculateEquippedAC(char).ac).toBe(14) // 11 + 3
  })

  it("cascades a feature-granted ability score bonus into AC", () => {
    const feature = makeFeature({ source: "species-trait", levelEffects: [{ level: 1, effects: { abilityScores: { dexterity: 2 } } }] })
    const char = { ...defaultChar, speciesTraits: [feature] }
    // DEX 14 -> +2 base, +2 feature -> effective DEX 16 -> +3 mod, unarmored AC = 13
    expect(calculateEquippedAC(char).ac).toBe(13)
  })
})

describe("calculateInitiative", () => {
  const defaultChar = { abilityScores: baseScores, equipment: [] }

  it("returns the base DEX modifier with no equipment", () => {
    expect(calculateInitiative(defaultChar).initiative).toBe(2) // DEX 14 -> +2
    expect(calculateInitiative(defaultChar).breakdown).toBe("+2 (Dex)")
  })

  it("adds an active item's initiative bonus", () => {
    const char = { ...defaultChar, equipment: [makeMagicItem({ modifiers: { initiative: 2 } })] }
    expect(calculateInitiative(char).initiative).toBe(4)
    expect(calculateInitiative(char).breakdown).toContain("item bonus")
  })

  it("ignores an inactive item's initiative bonus", () => {
    const char = { ...defaultChar, equipment: [makeMagicItem({ requiresAttunement: true, attuned: false, modifiers: { initiative: 2 } })] }
    expect(calculateInitiative(char).initiative).toBe(2)
  })

  it("cascades an ability-score-boosting item's effective DEX into initiative", () => {
    const char = { ...defaultChar, equipment: [makeMagicItem({ modifiers: { abilityScores: { dexterity: 2 } } })] }
    // DEX 14 + 2 item = 16 -> +3 mod
    expect(calculateInitiative(char).initiative).toBe(3)
  })

  it("cascades a feature-granted ability score bonus into initiative", () => {
    const feature = makeFeature({ source: "species-trait", levelEffects: [{ level: 1, effects: { abilityScores: { dexterity: 2 } } }] })
    const char = { ...defaultChar, speciesTraits: [feature] }
    // DEX 14 + 2 feature = 16 -> +3 mod
    expect(calculateInitiative(char).initiative).toBe(3)
  })
})

describe("getEffectiveMaxHp", () => {
  it("returns maximum when there is no temporaryMaximum", () => {
    expect(getEffectiveMaxHp({ hitPoints: { maximum: 24 } })).toBe(24)
  })

  it("adds a positive temporaryMaximum to maximum", () => {
    expect(getEffectiveMaxHp({ hitPoints: { maximum: 24, temporaryMaximum: 10 } })).toBe(34)
  })

  it("adds a negative temporaryMaximum (curse scenario)", () => {
    expect(getEffectiveMaxHp({ hitPoints: { maximum: 20, temporaryMaximum: -5 } })).toBe(15)
  })

  it("floors the result at 1 when temporaryMaximum drives it to zero or below", () => {
    expect(getEffectiveMaxHp({ hitPoints: { maximum: 5, temporaryMaximum: -5 } })).toBe(1)
    expect(getEffectiveMaxHp({ hitPoints: { maximum: 5, temporaryMaximum: -999 } })).toBe(1)
  })

  it("defaults maximum to 1 and temporaryMaximum to 0 when missing", () => {
    expect(getEffectiveMaxHp({ hitPoints: {} })).toBe(1)
    expect(getEffectiveMaxHp(undefined)).toBe(1)
  })

  it("does not apply a feature-granted hpBonusPerLevel when useCalculatedMaximumHp is false or unset", () => {
    // Regression test: a custom/overridden Maximum must never have calculations silently applied
    // on top of it, exactly like a custom Armor Class ignores equipment bonuses.
    const bonusFeature = makeFeature({ name: "Dwarven Toughness", source: "species-trait", levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 1 } }] })
    const hitDieFeature = makeFeature({ name: "Fighter", levelEffects: [{ level: 1, effects: { hitDiceSize: 10 } }] })
    const character = { hitPoints: { maximum: 24 }, classFeatures: [hitDieFeature], speciesTraits: [bonusFeature], feats: [], level: 5 }
    expect(getEffectiveMaxHp(character)).toBe(24)
    expect(getEffectiveMaxHp({ ...character, useCalculatedMaximumHp: false })).toBe(24)
  })

  it("applies the calculated total (Hit Die + CON + named bonuses) when useCalculatedMaximumHp is true", () => {
    const bonusFeature = makeFeature({ name: "Dwarven Toughness", source: "species-trait", levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 1 } }] })
    const hitDieFeature = makeFeature({ name: "Fighter", levelEffects: [{ level: 1, effects: { hitDiceSize: 8 } }] })
    const character = { hitPoints: { maximum: 24 }, useCalculatedMaximumHp: true, classFeatures: [hitDieFeature], speciesTraits: [bonusFeature], feats: [], level: 5 }
    // d8 Hit Die, CON mod 0 (no abilityScores given): level 1 = 8, +4 more levels * avg(5) = 20, base = 28; + 1/level bonus * 5 = 5
    expect(getEffectiveMaxHp(character)).toBe(33)
  })

  it("still adds temporaryMaximum on top when calculated", () => {
    const hitDieFeature = makeFeature({ name: "Fighter", levelEffects: [{ level: 1, effects: { hitDiceSize: 8 } }] })
    const character = { hitPoints: { maximum: 24, temporaryMaximum: 10 }, useCalculatedMaximumHp: true, classFeatures: [hitDieFeature], speciesTraits: [], feats: [], level: 1 }
    expect(getEffectiveMaxHp(character)).toBe(8 + 10)
  })

  it("defaults level to 1 when calculating with no level set", () => {
    const hitDieFeature = makeFeature({ levelEffects: [{ level: 1, effects: { hitDiceSize: 4 } }] })
    const bonusFeature = makeFeature({ levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 4 } }] })
    const character = { hitPoints: { maximum: 8 }, useCalculatedMaximumHp: true, classFeatures: [hitDieFeature], speciesTraits: [bonusFeature], feats: [] }
    expect(getEffectiveMaxHp(character)).toBe(4 + 4)
  })

  it("respects level-gating on the bonus-granting feature when calculated", () => {
    const hitDieFeature = makeFeature({ name: "Fighter", levelEffects: [{ level: 1, effects: { hitDiceSize: 10 } }] })
    const bonusFeature = makeFeature({ name: "Dwarven Toughness", source: "species-trait", levelEffects: [{ level: 5, effects: { hpBonusPerLevel: 1 } }] })
    const below = { hitPoints: { maximum: 20 }, useCalculatedMaximumHp: true, classFeatures: [hitDieFeature], speciesTraits: [bonusFeature], feats: [], level: 4 }
    // d10 Hit Die, CON mod 0: level 1 = 10, +3 more levels * avg(6) = 18, base = 28; bonus not active yet
    expect(getEffectiveMaxHp(below)).toBe(28)

    const at = { hitPoints: { maximum: 20 }, useCalculatedMaximumHp: true, classFeatures: [hitDieFeature], speciesTraits: [bonusFeature], feats: [], level: 5 }
    // base at level 5 = 10 + 4*6 = 34; bonus = 1 * 5 = 5
    expect(getEffectiveMaxHp(at)).toBe(39)
  })

  it("ignores hitPointsMode 'flat' entirely when useCalculatedMaximumHp is false (custom means custom)", () => {
    const feature = makeFeature({ levelEffects: [{ level: 1, effects: { hitPointsMode: "flat", hitPointsFlatValue: 999 } }] })
    const character = { hitPoints: { maximum: 24 }, useCalculatedMaximumHp: false, classFeatures: [feature], speciesTraits: [], feats: [], level: 5 }
    expect(getEffectiveMaxHp(character)).toBe(24)
  })
})

describe("applyLevelChange", () => {
  // d10 Hit Die, CON 14 (+2): 12 HP at level 1 and 8 more (avg 6 + 2) for each level after
  function makeFighter(overrides: Partial<Character> = {}): Character {
    const base = createDefaultCharacter()
    return {
      ...base,
      abilityScores: { ...base.abilityScores, constitution: 14 },
      classFeatures: [makeFeature({ name: "Fighter", levelEffects: [{ level: 1, effects: { hitDiceSize: 10 } }] })],
      useCalculatedMaximumHp: true,
      level: 3,
      hitPoints: { current: 28, maximum: 28, temporary: 0 },
      ...overrides,
    }
  }
  const withHp = (character: Character, current: number): Character => ({ ...character, hitPoints: { ...character.hitPoints, current } })

  it("adds the maximum HP a level up gains to current HP", () => {
    const previous = makeFighter()
    expect(applyLevelChange(previous, { ...previous, level: 4 }).hitPoints.current).toBe(36)
  })

  it("adds it to a wounded character's current HP as well", () => {
    const previous = withHp(makeFighter(), 10)
    expect(applyLevelChange(previous, { ...previous, level: 5 }).hitPoints.current).toBe(26)
  })

  it("takes the maximum HP a level down loses off current HP", () => {
    const previous = makeFighter()
    expect(applyLevelChange(previous, { ...previous, level: 2 }).hitPoints.current).toBe(20)
  })

  it("never drops current HP to 0 for losing a level", () => {
    const previous = withHp(makeFighter(), 5)
    expect(applyLevelChange(previous, { ...previous, level: 2 }).hitPoints.current).toBe(1)
  })

  it("leaves a character at 0 HP at 0 when they lose a level", () => {
    const previous = withHp(makeFighter(), 0)
    expect(applyLevelChange(previous, { ...previous, level: 2 }).hitPoints.current).toBe(0)
  })

  it("leaves current HP alone when maximum HP is custom", () => {
    const previous = makeFighter({ useCalculatedMaximumHp: false })
    const next = applyLevelChange(previous, { ...previous, level: 4 })
    expect(next.hitPoints.current).toBe(28)
    expect(getEffectiveMaxHp(next)).toBe(28)
  })

  it("adds nothing for a level with no roll entered in rolled mode", () => {
    const rolled = makeFeature({ name: "Fighter", levelEffects: [{ level: 1, effects: { hitDiceSize: 10, hitPointsMode: "rolled", hitPointsRolledLevels: [10, 6, 6] } }] })
    const previous = makeFighter({ classFeatures: [rolled] })
    expect(applyLevelChange(previous, { ...previous, level: 4 }).hitPoints.current).toBe(28)
  })

  it("returns the next character unchanged when the level is the same", () => {
    const previous = makeFighter()
    const next = { ...previous, name: "Renamed" }
    expect(applyLevelChange(previous, next)).toBe(next)
  })

  it("keeps the rest of the next character's hit points", () => {
    const previous = makeFighter({ hitPoints: { current: 28, maximum: 28, temporary: 5, temporaryMaximum: 0 } })
    expect(applyLevelChange(previous, { ...previous, level: 4 }).hitPoints).toEqual({ current: 36, maximum: 28, temporary: 5, temporaryMaximum: 0 })
  })
})

describe("calculateMaxHitPoints", () => {
  it("returns hp: 0 and an explanatory breakdown when no feature grants a Hit Die", () => {
    const result = calculateMaxHitPoints({ classFeatures: [], speciesTraits: [], feats: [] })
    expect(result.hp).toBe(0)
    expect(result.breakdown).toMatch(/no class feature grants a hit die/i)
  })

  it("computes level-1 HP as Hit Die size + CON modifier", () => {
    const hitDieFeature = makeFeature({ levelEffects: [{ level: 1, effects: { hitDiceSize: 8 } }] })
    const character = { classFeatures: [hitDieFeature], speciesTraits: [], feats: [], level: 1, abilityScores: { strength: 10, dexterity: 10, constitution: 14, intelligence: 10, wisdom: 10, charisma: 10 } }
    // d8 + CON mod (14 -> +2)
    expect(calculateMaxHitPoints(character).hp).toBe(10)
  })

  it("adds average Hit Die + CON modifier for each level after the first", () => {
    const hitDieFeature = makeFeature({ levelEffects: [{ level: 1, effects: { hitDiceSize: 10 } }] })
    const character = { classFeatures: [hitDieFeature], speciesTraits: [], feats: [], level: 3, abilityScores: { strength: 10, dexterity: 10, constitution: 14, intelligence: 10, wisdom: 10, charisma: 10 } }
    // level 1: 10 + 2 = 12; levels 2-3: 2 * (avg(6) + 2) = 16; total 28
    expect(calculateMaxHitPoints(character).hp).toBe(28)
  })

  it("handles a negative Constitution modifier", () => {
    const hitDieFeature = makeFeature({ levelEffects: [{ level: 1, effects: { hitDiceSize: 6 } }] })
    const character = { classFeatures: [hitDieFeature], speciesTraits: [], feats: [], level: 1, abilityScores: { strength: 10, dexterity: 10, constitution: 6, intelligence: 10, wisdom: 10, charisma: 10 } }
    // d6 + CON mod (6 -> -2)
    expect(calculateMaxHitPoints(character).hp).toBe(4)
  })

  it("names each hpBonusPerLevel-granting feature individually in the breakdown", () => {
    const hitDieFeature = makeFeature({ name: "Fighter", levelEffects: [{ level: 1, effects: { hitDiceSize: 8 } }] })
    const featureA = makeFeature({ name: "Dwarven Toughness", source: "species-trait", levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 1 } }] })
    const featureB = makeFeature({ name: "Tough", source: "feat", levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 2 } }] })
    const character = { classFeatures: [hitDieFeature], speciesTraits: [featureA], feats: [featureB], level: 3 }
    const result = calculateMaxHitPoints(character)
    // base (d8, CON 0): 8 + 2*5 = 18; bonuses: (1+2) * 3 levels = 9; total 27
    expect(result.hp).toBe(27)
    expect(result.breakdown).toContain("Dwarven Toughness")
    expect(result.breakdown).toContain("Tough")
  })

  it("'per-level' mode uses an explicit hitPointsPerLevelAmount override instead of the average", () => {
    const hitDieFeature = makeFeature({ levelEffects: [{ level: 1, effects: { hitDiceSize: 10, hitPointsMode: "per-level", hitPointsPerLevelAmount: 8 } }] })
    const character = { classFeatures: [hitDieFeature], speciesTraits: [], feats: [], level: 3, abilityScores: { strength: 10, dexterity: 10, constitution: 14, intelligence: 10, wisdom: 10, charisma: 10 } }
    // level 1: 10 + 2 = 12; levels 2-3: 2 * (8 + 2) = 20; total 32 (vs. the default average of 6/level, which would give 28)
    expect(calculateMaxHitPoints(character).hp).toBe(32)
  })

  it("'flat' mode uses the fixed value exactly once, regardless of level or CON", () => {
    const feature = makeFeature({ levelEffects: [{ level: 1, effects: { hitPointsMode: "flat", hitPointsFlatValue: 30 } }] })
    const character = { classFeatures: [feature], speciesTraits: [], feats: [], level: 5, abilityScores: { strength: 10, dexterity: 10, constitution: 18, intelligence: 10, wisdom: 10, charisma: 10 } }
    expect(calculateMaxHitPoints(character).hp).toBe(30)
  })

  it("'flat' mode still stacks hpBonusPerLevel bonuses on top", () => {
    const feature = makeFeature({ levelEffects: [{ level: 1, effects: { hitPointsMode: "flat", hitPointsFlatValue: 30 } }] })
    const bonusFeature = makeFeature({ name: "Dwarven Toughness", source: "species-trait", levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 1 } }] })
    const character = { classFeatures: [feature], speciesTraits: [bonusFeature], feats: [], level: 5 }
    expect(calculateMaxHitPoints(character).hp).toBe(35)
  })

  it("'rolled' mode sums recorded entries, with CON added per entry, up to the current level", () => {
    const feature = makeFeature({ levelEffects: [{ level: 1, effects: { hitPointsMode: "rolled", hitPointsRolledLevels: [8, 5] } }] })
    const character = { classFeatures: [feature], speciesTraits: [], feats: [], level: 2, abilityScores: { strength: 10, dexterity: 10, constitution: 14, intelligence: 10, wisdom: 10, charisma: 10 } }
    // (8+2) + (5+2) = 17
    expect(calculateMaxHitPoints(character).hp).toBe(17)
  })

  it("'rolled' mode ignores entries beyond the character's current level", () => {
    const feature = makeFeature({ levelEffects: [{ level: 1, effects: { hitPointsMode: "rolled", hitPointsRolledLevels: [8, 5, 99] } }] })
    const character = { classFeatures: [feature], speciesTraits: [], feats: [], level: 2 }
    expect(calculateMaxHitPoints(character).hp).toBe(13)
  })

  it("'rolled' mode treats a missing middle level as 0 and flags it in the breakdown", () => {
    const feature = makeFeature({ levelEffects: [{ level: 1, effects: { hitPointsMode: "rolled", hitPointsRolledLevels: [8, 0, 7] } }] })
    const character = { classFeatures: [feature], speciesTraits: [], feats: [], level: 3 }
    const result = calculateMaxHitPoints(character)
    expect(result.hp).toBe(15)
    expect(result.breakdown).toMatch(/missing/i)
    expect(result.breakdown).toContain("2")
  })

  it("'rolled' mode requires an explicit level-1 entry — no automatic Hit-Die-max assumption", () => {
    const feature = makeFeature({ levelEffects: [{ level: 1, effects: { hitPointsMode: "rolled", hitPointsRolledLevels: [] } }] })
    const character = { classFeatures: [feature], speciesTraits: [], feats: [], level: 1 }
    const result = calculateMaxHitPoints(character)
    expect(result.hp).toBe(0)
    expect(result.breakdown).toMatch(/missing/i)
  })

  it("'rolled' mode still stacks hpBonusPerLevel bonuses on top", () => {
    const feature = makeFeature({ levelEffects: [{ level: 1, effects: { hitPointsMode: "rolled", hitPointsRolledLevels: [8] } }] })
    const bonusFeature = makeFeature({ name: "Dwarven Toughness", source: "species-trait", levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 1 } }] })
    const character = { classFeatures: [feature], speciesTraits: [bonusFeature], feats: [], level: 1 }
    // 8 (roll) + 0 (con) + 1 (bonus * level 1) = 9
    expect(calculateMaxHitPoints(character).hp).toBe(9)
  })
})

describe("getActiveLevelEffect", () => {
  it("returns undefined when the feature has no levelEffects", () => {
    expect(getActiveLevelEffect(makeFeature(), 5)).toBeUndefined()
  })

  it("returns undefined when the character level is below every tier", () => {
    const feature = makeFeature({ levelEffects: [{ level: 3, effects: { spellcastingAbility: "wisdom" } }] })
    expect(getActiveLevelEffect(feature, 1)).toBeUndefined()
  })

  it("resolves a single tier as granted-at-level, active at and above that level", () => {
    const feature = makeFeature({ levelEffects: [{ level: 1, effects: { spellcastingAbility: "wisdom" } }] })
    expect(getActiveLevelEffect(feature, 1)?.spellcastingAbility).toBe("wisdom")
    expect(getActiveLevelEffect(feature, 20)?.spellcastingAbility).toBe("wisdom")
  })

  it("resolves the highest qualifying tier when a feature changes at multiple levels", () => {
    const feature = makeFeature({
      levelEffects: [
        { level: 1, effects: { hitDiceSize: 8 } },
        { level: 9, effects: { hitDiceSize: 10 } },
        { level: 16, effects: { hitDiceSize: 12 } },
      ],
    })
    expect(getActiveLevelEffect(feature, 1)?.hitDiceSize).toBe(8)
    expect(getActiveLevelEffect(feature, 8)?.hitDiceSize).toBe(8)
    expect(getActiveLevelEffect(feature, 9)?.hitDiceSize).toBe(10)
    expect(getActiveLevelEffect(feature, 15)?.hitDiceSize).toBe(10)
    expect(getActiveLevelEffect(feature, 16)?.hitDiceSize).toBe(12)
    expect(getActiveLevelEffect(feature, 20)?.hitDiceSize).toBe(12)
  })
})

describe("getActiveFeatureEffects", () => {
  it("returns empty totals when there are no features", () => {
    const totals = getActiveFeatureEffects({ classFeatures: [], speciesTraits: [], feats: [], level: 5 })
    expect(totals.spellcastingAbility).toBeUndefined()
    expect(totals.hitDiceSize).toBeUndefined()
    expect(totals.savingThrowProficiencies).toEqual({})
    expect(totals.skillProficiencies).toEqual({})
    expect(totals.otherProficiencies).toEqual({})
  })

  it("aggregates backgroundFeatures the same way as classFeatures/speciesTraits/feats", () => {
    const feature = makeFeature({ name: "Acolyte", source: "background", levelEffects: [{ level: 1, effects: { skillProficiencies: [{ skill: "insight" }], otherProficiencies: ["Calligrapher's Supplies"] } }] })
    const totals = getActiveFeatureEffects({ classFeatures: [], speciesTraits: [], feats: [], backgroundFeatures: [feature], level: 1 })
    expect(totals.skillProficiencies.insight?.source).toBe("Acolyte Background")
    expect(totals.otherProficiencies).toEqual({ "Calligrapher's Supplies": "Acolyte Background" })
  })

  it("ignores null scalar effects from external JSON instead of recording them as a grant", () => {
    const effects = { speed: null, flySpeed: null, carryingCapacityMultiplier: null }
    // @ts-expect-error null is outside FeatureEffects, but external JSON can hold it where the type says "absent" (CONSTITUTION §6.7)
    const feature = makeFeature({ name: "Imported", levelEffects: [{ level: 1, effects }] })
    const totals = getActiveFeatureEffects({ classFeatures: [feature], speciesTraits: [], feats: [], level: 1 })
    expect(totals.speed).toBeUndefined()
    expect(totals.speedSource).toBeUndefined()
    expect(totals.flySpeedSource).toBeUndefined()
  })

  it("only applies effects from features whose level threshold has been reached", () => {
    const feature = makeFeature({ levelEffects: [{ level: 4, effects: { skillProficiencies: [{ skill: "perception" }] } }] })
    const below = getActiveFeatureEffects({ classFeatures: [feature], speciesTraits: [], feats: [], level: 3 })
    expect(below.skillProficiencies.perception).toBeUndefined()

    const at = getActiveFeatureEffects({ classFeatures: [feature], speciesTraits: [], feats: [], level: 4 })
    expect(at.skillProficiencies.perception?.source).toBe("Test Feature Class Feature")
  })

  it("last-source-wins for scalar fields in class -> species -> feat order, recording provenance", () => {
    const classFeature = makeFeature({ name: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "intelligence" } }] })
    const feat = makeFeature({ name: "Homebrew Feat", source: "feat", levelEffects: [{ level: 1, effects: { spellcastingAbility: "charisma" } }] })
    const totals = getActiveFeatureEffects({ classFeatures: [classFeature], speciesTraits: [], feats: [feat], level: 1 })
    expect(totals.spellcastingAbility).toBe("charisma")
    expect(totals.spellcastingAbilitySource).toBe("Homebrew Feat Feat")
  })

  it("additively unions saving throw and other-proficiency grants across features, recording the first-source feature", () => {
    const featureA = makeFeature({ name: "A", levelEffects: [{ level: 1, effects: { savingThrowProficiencies: ["strength"], otherProficiencies: ["Light Armor"] } }] })
    const featureB = makeFeature({ name: "B", levelEffects: [{ level: 1, effects: { savingThrowProficiencies: ["strength", "constitution"], otherProficiencies: ["Light Armor", "Simple Weapons"] } }] })
    const totals = getActiveFeatureEffects({ classFeatures: [featureA, featureB], speciesTraits: [], feats: [], level: 1 })
    expect(totals.savingThrowProficiencies.strength).toBe("A Class Feature")
    expect(totals.savingThrowProficiencies.constitution).toBe("B Class Feature")
    expect(totals.otherProficiencies).toEqual({ "Light Armor": "A Class Feature", "Simple Weapons": "B Class Feature" })
  })

  it("ORs the expertise flag together when two features grant the same skill", () => {
    const featureA = makeFeature({ name: "A", levelEffects: [{ level: 1, effects: { skillProficiencies: [{ skill: "stealth", expertise: false }] } }] })
    const featureB = makeFeature({ name: "B", levelEffects: [{ level: 1, effects: { skillProficiencies: [{ skill: "stealth", expertise: true }] } }] })
    const totals = getActiveFeatureEffects({ classFeatures: [featureA, featureB], speciesTraits: [], feats: [], level: 1 })
    expect(totals.skillProficiencies.stealth).toEqual({ expertise: true, source: "A Class Feature" })
  })

  it("sums senses and carrying capacity bonus across features", () => {
    const featureA = makeFeature({ name: "A", levelEffects: [{ level: 1, effects: { senses: { darkvision: 60 }, carryingCapacityBonus: 20 } }] })
    const featureB = makeFeature({ name: "B", levelEffects: [{ level: 1, effects: { senses: { darkvision: 30 }, carryingCapacityBonus: 10 } }] })
    const totals = getActiveFeatureEffects({ classFeatures: [featureA, featureB], speciesTraits: [], feats: [], level: 1 })
    expect(totals.senses.darkvision).toBe(90)
    expect(totals.carryingCapacityBonus).toBe(30)
  })

  it("sums hpBonusPerLevel across features", () => {
    const featureA = makeFeature({ name: "A", levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 1 } }] })
    const featureB = makeFeature({ name: "B", levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 2 } }] })
    const totals = getActiveFeatureEffects({ classFeatures: [featureA, featureB], speciesTraits: [], feats: [], level: 1 })
    expect(totals.hpBonusPerLevel).toBe(3)
  })

  it("only applies hpBonusPerLevel from features whose level threshold has been reached", () => {
    const feature = makeFeature({ levelEffects: [{ level: 4, effects: { hpBonusPerLevel: 1 } }] })
    const below = getActiveFeatureEffects({ classFeatures: [feature], speciesTraits: [], feats: [], level: 3 })
    expect(below.hpBonusPerLevel).toBe(0)

    const at = getActiveFeatureEffects({ classFeatures: [feature], speciesTraits: [], feats: [], level: 4 })
    expect(at.hpBonusPerLevel).toBe(1)
  })

  it("last-source-wins for Hit Points mode fields, mirroring hitDiceSize", () => {
    const featureA = makeFeature({ name: "A", levelEffects: [{ level: 1, effects: { hitDiceSize: 8, hitPointsMode: "per-level" } }] })
    const featureB = makeFeature({ name: "B", levelEffects: [{ level: 1, effects: { hitPointsMode: "flat", hitPointsFlatValue: 40 } }] })
    const totals = getActiveFeatureEffects({ classFeatures: [featureA, featureB], speciesTraits: [], feats: [], level: 1 })
    expect(totals.hitPointsMode).toBe("flat")
    expect(totals.hitPointsFlatValue).toBe(40)
  })

  it("last-source-wins for movement speeds (an absolute characteristic, not a stacking bonus), recording provenance", () => {
    const featureA = makeFeature({ name: "A", levelEffects: [{ level: 1, effects: { speed: 25, flySpeed: 10 } }] })
    const featureB = makeFeature({ name: "B", levelEffects: [{ level: 1, effects: { flySpeed: 20 } }] })
    const totals = getActiveFeatureEffects({ classFeatures: [featureA, featureB], speciesTraits: [], feats: [], level: 1 })
    expect(totals.speed).toBe(25)
    expect(totals.speedSource).toBe("A Class Feature")
    expect(totals.flySpeed).toBe(20)
    expect(totals.flySpeedSource).toBe("B Class Feature")
  })

  it("takes the max carrying capacity multiplier across features", () => {
    const featureA = makeFeature({ name: "A", levelEffects: [{ level: 1, effects: { carryingCapacityMultiplier: 2 } }] })
    const featureB = makeFeature({ name: "B", levelEffects: [{ level: 1, effects: { carryingCapacityMultiplier: 1.5 } }] })
    const totals = getActiveFeatureEffects({ classFeatures: [featureA, featureB], speciesTraits: [], feats: [], level: 1 })
    expect(totals.carryingCapacityMultiplier).toBe(2)
  })

  it("last-source-wins for size, recording provenance", () => {
    const species = makeFeature({ name: "Goliath", source: "species-trait", levelEffects: [{ level: 1, effects: { size: "Medium" } }] })
    const feat = makeFeature({ name: "Giant Ancestry", source: "feat", levelEffects: [{ level: 1, effects: { size: "Large" } }] })
    const totals = getActiveFeatureEffects({ classFeatures: [], speciesTraits: [species], feats: [feat], level: 1 })
    expect(totals.size).toBe("Large")
    expect(totals.sizeSource).toBe("Giant Ancestry Feat")
  })

  it("first-source-wins for resistances/immunities/vulnerabilities/conditionImmunities/languages", () => {
    const featureA = makeFeature({ name: "A", levelEffects: [{ level: 1, effects: { resistances: ["Poison"], immunities: ["Disease"], vulnerabilities: ["Radiant"], conditionImmunities: ["Poisoned"], languages: ["Dwarvish"] } }] })
    const featureB = makeFeature({ name: "B", levelEffects: [{ level: 1, effects: { resistances: ["Poison", "Cold"], immunities: ["Disease"], vulnerabilities: ["Radiant", "Fire"], conditionImmunities: ["Poisoned", "Charmed"], languages: ["Dwarvish", "Giant"] } }] })
    const totals = getActiveFeatureEffects({ classFeatures: [featureA, featureB], speciesTraits: [], feats: [], level: 1 })
    expect(totals.resistances).toEqual({ Poison: "A Class Feature", Cold: "B Class Feature" })
    expect(totals.immunities).toEqual({ Disease: "A Class Feature" })
    expect(totals.vulnerabilities).toEqual({ Radiant: "A Class Feature", Fire: "B Class Feature" })
    expect(totals.conditionImmunities).toEqual({ Poisoned: "A Class Feature", Charmed: "B Class Feature" })
    expect(totals.languages).toEqual({ Dwarvish: "A Class Feature", Giant: "B Class Feature" })
  })

  it("only applies newly-added numeric/list effects from features whose level threshold has been reached", () => {
    const feature = makeFeature({ levelEffects: [{ level: 4, effects: { flySpeed: 30, languages: ["Draconic"] } }] })
    const below = getActiveFeatureEffects({ classFeatures: [feature], speciesTraits: [], feats: [], level: 3 })
    expect(below.flySpeed).toBeUndefined()
    expect(below.languages).toEqual({})

    const at = getActiveFeatureEffects({ classFeatures: [feature], speciesTraits: [], feats: [], level: 4 })
    expect(at.flySpeed).toBe(30)
    expect(at.languages).toEqual({ Draconic: "Test Feature Class Feature" })
  })

  it("accumulates a single feature's own tiers instead of only applying the highest one", () => {
    const feature = makeFeature({
      name: "Growing Resilience",
      levelEffects: [
        { level: 1, effects: { abilityScores: { constitution: 1 } } },
        { level: 4, effects: { abilityScores: { constitution: 1 } } },
      ],
    })
    const below = getActiveFeatureEffects({ classFeatures: [feature], speciesTraits: [], feats: [], level: 3 })
    expect(below.abilityScores.constitution).toBe(1)

    const at = getActiveFeatureEffects({ classFeatures: [feature], speciesTraits: [], feats: [], level: 4 })
    expect(at.abilityScores.constitution).toBe(2)
  })

  it("unions a single feature's proficiency/resistance-style grants across tiers instead of losing earlier ones", () => {
    const feature = makeFeature({
      name: "Attuned Senses",
      levelEffects: [
        { level: 1, effects: { skillProficiencies: [{ skill: "survival" }] } },
        { level: 6, effects: { skillProficiencies: [{ skill: "nature" }] } },
      ],
    })
    const totals = getActiveFeatureEffects({ classFeatures: [feature], speciesTraits: [], feats: [], level: 6 })
    expect(totals.skillProficiencies.survival?.source).toBe("Attuned Senses Class Feature")
    expect(totals.skillProficiencies.nature?.source).toBe("Attuned Senses Class Feature")
  })

  it("resolves a single feature's own floor/cap tiers to the strongest constraint, not a sum", () => {
    const feature = makeFeature({
      name: "Rising Fortitude",
      levelEffects: [
        { level: 1, effects: { abilityScoreFloors: { constitution: 13 } } },
        { level: 8, effects: { abilityScoreFloors: { constitution: 15 } } },
      ],
    })
    const totals = getActiveFeatureEffects({ classFeatures: [feature], speciesTraits: [], feats: [], level: 8 })
    expect(totals.abilityScoreFloors.constitution).toBe(15)
  })

  it("sums ability score bonuses across features and records each as a separate named grant", () => {
    const featureA = makeFeature({ name: "Hill Dwarf Toughness", source: "species-trait", levelEffects: [{ level: 1, effects: { abilityScores: { strength: 2 } } }] })
    const featureB = makeFeature({ name: "Ability Score Improvement", levelEffects: [{ level: 4, effects: { abilityScores: { strength: 1 } } }] })
    const totals = getActiveFeatureEffects({ classFeatures: [featureB], speciesTraits: [featureA], feats: [], level: 4 })
    expect(totals.abilityScores.strength).toBe(3)
    expect(totals.abilityScoreGrants.strength).toEqual([
      { source: "Ability Score Improvement Class Feature", amount: 1 },
      { source: "Hill Dwarf Toughness Species Trait", amount: 2 },
    ])
  })

  it("takes the max ability score floor across features and records the winning source", () => {
    const featureA = makeFeature({ name: "A", levelEffects: [{ level: 1, effects: { abilityScoreFloors: { wisdom: 18 } } }] })
    const featureB = makeFeature({ name: "B", levelEffects: [{ level: 1, effects: { abilityScoreFloors: { wisdom: 21 } } }] })
    const totals = getActiveFeatureEffects({ classFeatures: [featureA, featureB], speciesTraits: [], feats: [], level: 1 })
    expect(totals.abilityScoreFloors.wisdom).toBe(21)
    expect(totals.abilityScoreFloorSources.wisdom).toBe("B Class Feature")
  })

  it("takes the min ability score max cap across features and records the winning source (most restrictive wins)", () => {
    const featureA = makeFeature({ name: "A", levelEffects: [{ level: 1, effects: { abilityScoreMaxCaps: { wisdom: 18 } } }] })
    const featureB = makeFeature({ name: "B", levelEffects: [{ level: 1, effects: { abilityScoreMaxCaps: { wisdom: 12 } } }] })
    const totals = getActiveFeatureEffects({ classFeatures: [featureA, featureB], speciesTraits: [], feats: [], level: 1 })
    expect(totals.abilityScoreMaxCaps.wisdom).toBe(12)
    expect(totals.abilityScoreMaxCapSources.wisdom).toBe("B Class Feature")
  })

  it("takes the max ability score base max across features and records the winning source (most generous exception wins)", () => {
    const featureA = makeFeature({ name: "Epic Boon of Fortitude", levelEffects: [{ level: 1, effects: { abilityScoreBaseMax: { constitution: 25 } } }] })
    const featureB = makeFeature({ name: "Primal Champion", levelEffects: [{ level: 1, effects: { abilityScoreBaseMax: { constitution: 23 } } }] })
    const totals = getActiveFeatureEffects({ classFeatures: [featureA, featureB], speciesTraits: [], feats: [], level: 1 })
    expect(totals.abilityScoreBaseMax.constitution).toBe(25)
    expect(totals.abilityScoreBaseMaxSources.constitution).toBe("Epic Boon of Fortitude Class Feature")
  })

  it("aggregates a backgroundFeatures-sourced ability score bonus (2024 Background ASI path)", () => {
    const backgroundFeature = makeFeature({ name: "Acolyte", source: "background", levelEffects: [{ level: 1, effects: { abilityScores: { wisdom: 2, intelligence: 1 } } }] })
    const totals = getActiveFeatureEffects({ classFeatures: [], speciesTraits: [], feats: [], backgroundFeatures: [backgroundFeature], level: 1 })
    expect(totals.abilityScores.wisdom).toBe(2)
    expect(totals.abilityScores.intelligence).toBe(1)
    expect(totals.abilityScoreGrants.wisdom).toEqual([{ source: "Acolyte Background", amount: 2 }])
  })
})

describe("getEffectiveSpellcastingAbility", () => {
  it("ignores the raw field when no feature grants an ability", () => {
    // spellcastingAbility can only ever be set via a Class Feature/Trait/Feat grant — the raw
    // field is legacy/import metadata only (see pdf-parser's synthetic "Spellcasting" feature).
    const character = { classFeatures: [], speciesTraits: [], feats: [], level: 1 }
    expect(getEffectiveSpellcastingAbility(character)).toBe("")
  })

  it("returns the feature-granted ability", () => {
    const feature = makeFeature({ name: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "intelligence" } }] })
    const character = { classFeatures: [feature], speciesTraits: [], feats: [], level: 1 }
    expect(getEffectiveSpellcastingAbility(character)).toBe("intelligence")
  })

  it("returns empty string once the granting feature is removed, even if a stale raw field remains", () => {
    const character = { classFeatures: [], speciesTraits: [], feats: [], level: 1, spellcastingAbility: "wisdom" as const }
    expect(getEffectiveSpellcastingAbility(character)).toBe("")
  })
})

describe("getEffectiveHitDiceSize", () => {
  it("returns undefined when no feature grants a hit die size", () => {
    expect(getEffectiveHitDiceSize({ classFeatures: [], speciesTraits: [], feats: [], level: 1 })).toBeUndefined()
  })

  it("returns the feature-granted hit die size", () => {
    const feature = makeFeature({ levelEffects: [{ level: 1, effects: { hitDiceSize: 12 } }] })
    const character = { classFeatures: [feature], speciesTraits: [], feats: [], level: 1 }
    expect(getEffectiveHitDiceSize(character)).toBe(12)
  })

  it("ignores stale raw hitDiceSize/hitDice fields once no feature grants one, even if they're still present", () => {
    const character = { classFeatures: [], speciesTraits: [], feats: [], level: 1, hitDiceSize: 10, hitDice: "1d8" }
    expect(getEffectiveHitDiceSize(character)).toBeUndefined()
  })
})

describe("inferFeatureType", () => {
  it("returns 'Action' whenever actionKind is set, regardless of levelEffects", () => {
    expect(inferFeatureType("action", undefined)).toBe("Action")
  })

  it("returns Custom when there is no actionKind and no levelEffects", () => {
    expect(inferFeatureType(undefined, undefined)).toBe("Custom")
  })

  it("infers 'Hit Points' from an explicit hitDiceSize of 0", () => {
    // 0 is falsy, so the check for hitDiceSize can't be a bare truthiness test on its own —
    // hitPointsMode being present at all is what actually catches this case.
    expect(inferFeatureType(undefined, [{ level: 1, effects: { hitDiceSize: 0, hitPointsMode: "flat" } }])).toBe("Hit Points")
  })

  it.each([
    ["advantage", { skillAdvantage: ["perception" as const] }],
    ["disadvantage", { skillDisadvantage: ["stealth" as const] }],
    ["roll advantage", { rollAdvantage: ["initiative" as const] }],
  ])("infers 'Advantage/Disadvantage' from a %s alone", (_, effects) => {
    expect(inferFeatureType(undefined, [{ level: 1, effects }])).toBe("Advantage/Disadvantage")
  })

  it("infers 'Senses' from an explicit sense value of 0", () => {
    expect(inferFeatureType(undefined, [{ level: 1, effects: { senses: { darkvision: 0 } } }])).toBe("Senses")
  })

  it("infers 'Max HP Bonus' from an explicit hpBonusPerLevel of 0", () => {
    expect(inferFeatureType(undefined, [{ level: 1, effects: { hpBonusPerLevel: 0 } }])).toBe("Max HP Bonus")
  })

  it("infers 'Ability Scores' from an explicit floor of 0", () => {
    expect(inferFeatureType(undefined, [{ level: 1, effects: { abilityScoreFloors: { strength: 0 } } }])).toBe("Ability Scores")
  })

  it("treats null effect values from external JSON as unset rather than as a grant", () => {
    const effects = { speed: null, hpBonusPerLevel: null, carryingCapacityBonus: null, senses: { darkvision: null }, abilityScoreFloors: { strength: null } }
    // @ts-expect-error null is outside FeatureEffects, but external JSON can hold it where the type says "absent" (CONSTITUTION §6.7)
    expect(inferFeatureType(undefined, [{ level: 1, effects }])).toBe("Custom")
  })

  it("checks spellcastingAbility before hitDiceSize when both are somehow present", () => {
    expect(inferFeatureType(undefined, [{ level: 1, effects: { spellcastingAbility: "wisdom", hitDiceSize: 8 } }])).toBe("Spellcasting")
  })
})

describe("getEffectiveSavingThrowProficiency / getEffectiveSkillProficiency", () => {
  it("is proficient via the character's own flag when no feature grants it", () => {
    const character = { savingThrows: savingThrowsWith({ strength: true }), classFeatures: [], speciesTraits: [], feats: [], level: 1 }
    expect(getEffectiveSavingThrowProficiency(character, "strength")).toEqual({ proficient: true, granted: false, grantedBy: undefined })
  })

  it("is proficient and marked granted when a feature grants the save, independent of the own flag", () => {
    const feature = makeFeature({ name: "Divine Protection", levelEffects: [{ level: 1, effects: { savingThrowProficiencies: ["wisdom"] } }] })
    const character = { savingThrows: savingThrowsWith({ wisdom: false }), classFeatures: [feature], speciesTraits: [], feats: [], level: 1 }
    expect(getEffectiveSavingThrowProficiency(character, "wisdom")).toEqual({ proficient: true, granted: true, grantedBy: "Divine Protection Class Feature" })
  })

  it("preserves the character's own flag once a granting feature's level requirement is no longer met", () => {
    const feature = makeFeature({ name: "Late Bonus", levelEffects: [{ level: 10, effects: { savingThrowProficiencies: ["dexterity"] } }] })
    const character = { savingThrows: savingThrowsWith({ dexterity: false }), classFeatures: [feature], speciesTraits: [], feats: [], level: 5 }
    expect(getEffectiveSavingThrowProficiency(character, "dexterity")).toEqual({ proficient: false, granted: false, grantedBy: undefined })
  })

  it("merges skill proficiency and expertise from own and granted sources", () => {
    const feature = makeFeature({ name: "Skilled", levelEffects: [{ level: 1, effects: { skillProficiencies: [{ skill: "perception", expertise: true }] } }] })
    const character = {
      skills: skillsWith({ perception: { proficient: false, expertise: false } }),
      classFeatures: [feature], speciesTraits: [], feats: [], level: 1,
    }
    expect(getEffectiveSkillProficiency(character, "perception")).toEqual({ proficient: true, expertise: true, granted: true, expertiseGranted: true, grantedBy: "Skilled Class Feature" })
  })
})

describe("getEquipmentSkillEffectTotals", () => {
  it("applies to a mundane (non-magic) equipped item, unlike every other modifier field", () => {
    const chainmail = makeMagicItem({ magic: false, name: "Chainmail", modifiers: { skillDisadvantage: ["stealth"] } })
    expect(getEquipmentSkillEffectTotals([chainmail])).toEqual({ advantage: {}, disadvantage: { stealth: ["Chainmail"] } })
  })

  it("does not apply when the item is not equipped", () => {
    const chainmail = makeMagicItem({ magic: false, equipped: false, name: "Chainmail", modifiers: { skillDisadvantage: ["stealth"] } })
    expect(getEquipmentSkillEffectTotals([chainmail])).toEqual({ advantage: {}, disadvantage: {} })
  })

  it("collects multiple items granting the same skill", () => {
    const a = makeMagicItem({ magic: false, id: "a", name: "Item A", modifiers: { skillAdvantage: ["perception"] } })
    const b = makeMagicItem({ magic: false, id: "b", name: "Item B", modifiers: { skillAdvantage: ["perception"] } })
    expect(getEquipmentSkillEffectTotals([a, b]).advantage).toEqual({ perception: ["Item A", "Item B"] })
  })
})

describe("getEffectiveSkillAdvantage", () => {
  it("is none when nothing grants advantage or disadvantage", () => {
    const character = { skills: skillsWith({ stealth: { proficient: false, expertise: false } }), equipment: [], classFeatures: [], speciesTraits: [], feats: [], level: 1 }
    expect(getEffectiveSkillAdvantage(character, "stealth")).toEqual({ state: "none", isManualOverride: false, advantageSources: [], disadvantageSources: [] })
  })

  it("reflects a manually-set disadvantage", () => {
    const character = { skills: skillsWith({ stealth: { proficient: false, expertise: false, disadvantage: true } }), equipment: [], classFeatures: [], speciesTraits: [], feats: [], level: 1 }
    expect(getEffectiveSkillAdvantage(character, "stealth")).toEqual({ state: "disadvantage", isManualOverride: true, advantageSources: [], disadvantageSources: [] })
  })

  it("grants disadvantage from a mundane equipped item", () => {
    const chainmail = makeMagicItem({ magic: false, name: "Chainmail", modifiers: { skillDisadvantage: ["stealth"] } })
    const character = { skills: skillsWith({ stealth: { proficient: false, expertise: false } }), equipment: [chainmail], classFeatures: [], speciesTraits: [], feats: [], level: 1 }
    expect(getEffectiveSkillAdvantage(character, "stealth")).toEqual({ state: "disadvantage", isManualOverride: false, advantageSources: [], disadvantageSources: ["Chainmail"] })
  })

  it("grants advantage from a feature", () => {
    const feature = makeFeature({ name: "Keen Senses", levelEffects: [{ level: 1, effects: { skillAdvantage: ["perception"] } }] })
    const character = { skills: skillsWith({ perception: { proficient: false, expertise: false } }), equipment: [], classFeatures: [feature], speciesTraits: [], feats: [], level: 1 }
    expect(getEffectiveSkillAdvantage(character, "perception")).toEqual({ state: "advantage", isManualOverride: false, advantageSources: ["Keen Senses Class Feature"], disadvantageSources: [] })
  })

  it("names a source once when it grants the same skill at several levels", () => {
    const levelEffects = [1, 5].map((level) => ({ level, effects: { skillAdvantage: ["stealth" as const], skillDisadvantage: ["perception" as const] } }))
    const feature = makeFeature({ name: "Shadow Step", levelEffects })
    const character = { skills: skillsWith({}), equipment: [], classFeatures: [feature], speciesTraits: [], feats: [], level: 5 }
    expect(getEffectiveSkillAdvantage(character, "stealth").advantageSources).toEqual(["Shadow Step Class Feature"])
    expect(getEffectiveSkillAdvantage(character, "perception").disadvantageSources).toEqual(["Shadow Step Class Feature"])
  })

  it("cancels an equipment-granted advantage and a feature-granted disadvantage on the same skill to none", () => {
    const boots = makeMagicItem({ id: "boots", name: "Boots of Quiet", modifiers: { skillAdvantage: ["stealth"] } })
    const feature = makeFeature({ name: "Clumsy Curse", levelEffects: [{ level: 1, effects: { skillDisadvantage: ["stealth"] } }] })
    const character = { skills: skillsWith({ stealth: { proficient: false, expertise: false } }), equipment: [boots], classFeatures: [feature], speciesTraits: [], feats: [], level: 1 }
    expect(getEffectiveSkillAdvantage(character, "stealth")).toEqual({
      state: "none", isManualOverride: false,
      advantageSources: ["Boots of Quiet"], disadvantageSources: ["Clumsy Curse Class Feature"],
    })
  })

  it("a manual advantage override wins even when an equipped item grants disadvantage on the same skill", () => {
    const chainmail = makeMagicItem({ magic: false, name: "Chainmail", modifiers: { skillDisadvantage: ["stealth"] } })
    const character = { skills: skillsWith({ stealth: { proficient: false, expertise: false, advantage: true } }), equipment: [chainmail], classFeatures: [], speciesTraits: [], feats: [], level: 1 }
    expect(getEffectiveSkillAdvantage(character, "stealth")).toEqual({ state: "advantage", isManualOverride: true, advantageSources: [], disadvantageSources: ["Chainmail"] })
  })

  describe("from spells", () => {
    const catsGrace = makeEffectSpell({
      id: "cats-grace", name: "Cat's Grace", concentration: true, duration: "Concentration, up to 1 hour",
      skillAdvantage: ["acrobatics", "stealth"],
    })
    const character = (overrides: Partial<Character> = {}) => ({
      skills: skillsWith({}), equipment: [], classFeatures: [], speciesTraits: [], feats: [], level: 1,
      spells: [catsGrace], activeSpellIds: ["cats-grace"], ...overrides,
    })

    it("grants advantage from a spell in effect, named as a spell", () => {
      expect(getEffectiveSkillAdvantage(character(), "stealth")).toEqual({ state: "advantage", isManualOverride: false, advantageSources: ["Cat's Grace Spell"], disadvantageSources: [] })
    })

    it("grants nothing from a spell that isn't in effect", () => {
      expect(getEffectiveSkillAdvantage(character({ activeSpellIds: [] }), "stealth").state).toBe("none")
    })

    it("grants disadvantage from a spell in effect", () => {
      const curse = makeEffectSpell({ id: "curse", name: "Curse", duration: "1 minute", skillDisadvantage: ["perception"] })
      expect(getEffectiveSkillAdvantage(character({ spells: [curse], activeSpellIds: ["curse"] }), "perception"))
        .toEqual({ state: "disadvantage", isManualOverride: false, advantageSources: [], disadvantageSources: ["Curse Spell"] })
    })

    it("cancels a spell's advantage against an item's disadvantage on the same skill", () => {
      const chainmail = makeMagicItem({ magic: false, name: "Chainmail", modifiers: { skillDisadvantage: ["stealth"] } })
      expect(getEffectiveSkillAdvantage(character({ equipment: [chainmail] }), "stealth")).toEqual({
        state: "none", isManualOverride: false, advantageSources: ["Cat's Grace Spell"], disadvantageSources: ["Chainmail"],
      })
    })
  })

  describe("from combat advantages", () => {
    const character = (overrides: Partial<Character> = {}) => ({
      skills: skillsWith({}), equipment: [], classFeatures: [], speciesTraits: [], feats: [], level: 1,
      combatAdvantages: [{ name: "Help", kind: "advantage" as const, appliesTo: "stealth" as const }], ...overrides,
    })

    it("grants advantage on its own skill, named as entered", () => {
      expect(getEffectiveSkillAdvantage(character(), "stealth")).toEqual({ state: "advantage", isManualOverride: false, advantageSources: ["Help"], disadvantageSources: [] })
    })

    it("grants nothing on other skills", () => {
      expect(getEffectiveSkillAdvantage(character(), "arcana").state).toBe("none")
    })

    it("grants nothing on any skill when it has none", () => {
      const reminder = character({ combatAdvantages: [{ name: "Help", kind: "advantage", appliesTo: null }] })
      for (const skill of ["stealth", "arcana"] as const) {
        expect(getEffectiveSkillAdvantage(reminder, skill)).toEqual({ state: "none", isManualOverride: false, advantageSources: [], disadvantageSources: [] })
      }
    })

    it("grants disadvantage on its own skill", () => {
      expect(getEffectiveSkillAdvantage(character({ combatAdvantages: [{ name: "Distracted", kind: "disadvantage", appliesTo: "insight" }] }), "insight"))
        .toEqual({ state: "disadvantage", isManualOverride: false, advantageSources: [], disadvantageSources: ["Distracted"] })
    })

    it("cancels against an item's disadvantage on the same skill", () => {
      const chainmail = makeMagicItem({ magic: false, name: "Chainmail", modifiers: { skillDisadvantage: ["stealth"] } })
      expect(getEffectiveSkillAdvantage(character({ equipment: [chainmail] }), "stealth")).toEqual({
        state: "none", isManualOverride: false, advantageSources: ["Help"], disadvantageSources: ["Chainmail"],
      })
    })

    it("loses to a disadvantage set by hand on the skill", () => {
      const skills = skillsWith({ stealth: { proficient: false, expertise: false, disadvantage: true } })
      expect(getEffectiveSkillAdvantage(character({ skills }), "stealth")).toEqual({ state: "disadvantage", isManualOverride: true, advantageSources: ["Help"], disadvantageSources: [] })
    })
  })
})

describe("isItemRollAdvantageActive", () => {
  it("needs a mundane item only equipped, whatever its attunement fields hold", () => {
    expect(isItemRollAdvantageActive({ equipped: true, magic: false, requiresAttunement: true })).toBe(true)
    expect(isItemRollAdvantageActive({ equipped: false })).toBe(false)
  })

  it("needs a magic item attuned as well, if it requires attunement", () => {
    expect(isItemRollAdvantageActive({ equipped: true, magic: true, requiresAttunement: false })).toBe(true)
    expect(isItemRollAdvantageActive({ equipped: true, magic: true, requiresAttunement: true, attuned: false })).toBe(false)
    expect(isItemRollAdvantageActive({ equipped: true, magic: true, requiresAttunement: true, attuned: true })).toBe(true)
  })
})

describe("advantage on initiative and saving throws", () => {
  const character = (overrides: Partial<Character> = {}): Character => ({ ...createDefaultCharacter(), ...overrides })
  const none = { kinds: [], tooltip: "", sources: { advantage: [], disadvantage: [] } }

  it("is nothing when nothing gives it", () => {
    expect(getInitiativeAdvantage(character())).toEqual(none)
    expect(getSavingThrowAdvantage(character(), "dexterity")).toEqual(none)
    expect(getSpellAttackAdvantage(character())).toEqual(none)
  })

  it("names every source: items, features, spells in effect and combat advantages", () => {
    const haste = makeEffectSpell({ id: "haste", name: "Haste", duration: "1 minute", rollAdvantage: ["dexterity-save"] })
    const given = character({
      equipment: [makeMagicItem({ name: "Cloak", modifiers: { rollAdvantage: ["saving-throws"] } })],
      classFeatures: [makeFeature({ name: "Danger Sense", levelEffects: [{ level: 1, effects: { rollAdvantage: ["dexterity-save"] } }] })],
      spells: [haste], activeSpellIds: ["haste"],
      combatAdvantages: [{ name: "Cover", kind: "advantage", appliesTo: "dexterity-save" }],
    })
    expect(getSavingThrowAdvantage(given, "dexterity"))
      .toMatchObject({ kinds: ["advantage"], tooltip: "Advantage — granted by Cloak, Danger Sense Class Feature, Haste Spell, Cover" })
    expect(getSavingThrowAdvantage(given, "wisdom")).toMatchObject({ kinds: ["advantage"], tooltip: "Advantage — granted by Cloak" })
    expect(getInitiativeAdvantage(given)).toEqual(none)
  })

  it("ignores a feature tier not reached, a spell not in effect and an item not attuned", () => {
    const given = character({
      level: 1,
      equipment: [makeMagicItem({ attuned: false, modifiers: { rollAdvantage: ["initiative"] } })],
      classFeatures: [makeFeature({ levelEffects: [{ level: 7, effects: { rollAdvantage: ["initiative"] } }] })],
      spells: [makeEffectSpell({ duration: "1 hour", rollAdvantage: ["initiative"] })],
    })
    expect(getInitiativeAdvantage(given)).toEqual(none)
  })

  it("gives disadvantage", () => {
    const given = character({ combatAdvantages: [{ name: "Surprised", kind: "disadvantage", appliesTo: "initiative" }] })
    expect(getInitiativeAdvantage(given)).toMatchObject({ kinds: ["disadvantage"], tooltip: "Disadvantage — granted by Surprised" })
  })

  it("cancels advantage against disadvantage, still naming both", () => {
    const given = character({
      classFeatures: [makeFeature({ name: "Feral Instinct", levelEffects: [{ level: 1, effects: { rollAdvantage: ["initiative"] } }] })],
      combatAdvantages: [{ name: "Surprised", kind: "disadvantage", appliesTo: "initiative" }],
    })
    expect(getInitiativeAdvantage(given))
      .toMatchObject({ kinds: [], tooltip: "Advantage (Feral Instinct Class Feature) and disadvantage (Surprised) cancel out", sources: { advantage: ["Feral Instinct Class Feature"], disadvantage: ["Surprised"] } })
  })

  it("names a source that covers the roll twice once", () => {
    const given = character({ classFeatures: [makeFeature({ name: "Blessed", levelEffects: [{ level: 1, effects: { rollAdvantage: ["saving-throws", "wisdom-save"] } }] })] })
    expect(getSavingThrowAdvantage(given, "wisdom").tooltip).toBe("Advantage — granted by Blessed Class Feature")
  })
})

describe("attackModesAtRange", () => {
  it.each([
    ["5 ft", ["melee"]],
    ["5 feet", ["melee"]],
    ["5ft.", ["melee"]],
    ["10 ft", ["melee"]],
    ["Reach", ["melee"]],
    ["150/600 ft", ["ranged"]],
    ["150 ft. / 600 ft.", ["ranged"]],
    ["5/15 ft", ["ranged"]],
    ["120 feet", ["ranged"]],
    ["5 ft, thrown 20/60 ft", ["melee", "ranged"]],
    ["5 ft (20/60)", ["melee", "ranged"]],
    ["1,000 ft", ["ranged"]],
    ["1,000/2,500 ft", ["ranged"]],
    ["1 mile", ["ranged"]],
    ["1/2 mile", ["ranged"]],
    ["half a mile", ["ranged"]],
    ["5 ft or 2 miles", ["melee", "ranged"]],
    ["Ranged, 15 ft", ["ranged"]],
    ["Melee or ranged, 15 ft", ["melee", "ranged"]],
    ["5 ft, ranged 20/60 ft", ["melee", "ranged"]],
    ["", []],
    [undefined, []],
    ["Special", []],
  ])("reads %j as %j", (range, modes) => {
    expect(attackModesAtRange(range, false)).toEqual(modes)
  })

  it("also reads a weapon that can be thrown as melee when it gives only its thrown range", () => {
    expect(attackModesAtRange("20/60 ft", true)).toEqual(["melee", "ranged"])
    expect(attackModesAtRange("5 ft", true)).toEqual(["melee"])
  })

  it("takes a range that says it's ranged at its word, even for a weapon that can be thrown", () => {
    expect(attackModesAtRange("Ranged, 15 ft", true)).toEqual(["ranged"])
    expect(attackModesAtRange("Ranged 20/60 ft", true)).toEqual(["ranged"])
  })
})

describe("advantage on attacks", () => {
  const character = (appliesTo: NonNullable<Character["combatAdvantages"]>[number]["appliesTo"], overrides: Partial<Character> = {}): Character =>
    ({ ...createDefaultCharacter(), combatAdvantages: [{ name: "Help", kind: "advantage", appliesTo }], ...overrides })
  const weapon = (weaponRange: string, attackAbility: "str" | "dex" | "finesse") =>
    makeWeaponItem({ weaponStats: { damage: "1d8", damageType: "slashing", weaponRange, attackAbility, proficient: true } })
  const longsword = weapon("5 ft", "str")
  const longbow = weapon("150/600 ft", "dex")
  const dagger = weapon("20/60 ft", "finesse")

  it.each([
    ["attacks", true, true, true],
    ["weapon-attacks", true, true, false],
    ["melee-weapon-attacks", true, false, false],
    ["ranged-weapon-attacks", false, true, false],
    ["spell-attacks", false, false, true],
    ["initiative", false, false, false],
  ] as const)("%s covers the right attacks", (target, melee, ranged, spell) => {
    const given = character(target)
    expect(getWeaponAttackAdvantage(given, longsword).kinds).toEqual(melee ? ["advantage"] : [])
    expect(getWeaponAttackAdvantage(given, longbow).kinds).toEqual(ranged ? ["advantage"] : [])
    expect(getSpellAttackAdvantage(given).kinds).toEqual(spell ? ["advantage"] : [])
  })

  it("says which way of using a thrown weapon has advantage", () => {
    expect(getWeaponAttackAdvantage(character("melee-weapon-attacks"), dagger))
      .toMatchObject({ kinds: ["advantage"], tooltip: "Melee: Advantage — granted by Help" })
    expect(getWeaponAttackAdvantage(character("ranged-weapon-attacks"), dagger))
      .toMatchObject({ kinds: ["advantage"], tooltip: "Ranged: Advantage — granted by Help" })
    expect(getWeaponAttackAdvantage(character("attacks"), dagger))
      .toMatchObject({ kinds: ["advantage"], tooltip: "Advantage — granted by Help" })
  })

  it("doesn't cancel a thrown weapon's melee advantage against its ranged disadvantage", () => {
    const given = character("melee-weapon-attacks", {
      combatAdvantages: [
        { name: "Reckless", kind: "advantage", appliesTo: "melee-weapon-attacks" },
        { name: "Enemy Adjacent", kind: "disadvantage", appliesTo: "ranged-weapon-attacks" },
      ],
    })
    expect(getWeaponAttackAdvantage(given, dagger)).toMatchObject({
      kinds: ["advantage", "disadvantage"],
      tooltip: "Melee: Advantage — granted by Reckless · Ranged: Disadvantage — granted by Enemy Adjacent",
      sources: { advantage: ["Reckless (melee)"], disadvantage: ["Enemy Adjacent (ranged)"] },
    })
  })

  it("marks only the sources that apply to one way of using a thrown weapon", () => {
    const given = character("attacks", {
      combatAdvantages: [
        { name: "Help", kind: "advantage", appliesTo: "attacks" },
        { name: "Reckless", kind: "advantage", appliesTo: "melee-weapon-attacks" },
      ],
    })
    expect(getWeaponAttackAdvantage(given, dagger).sources).toEqual({ advantage: ["Help", "Reckless (melee)"], disadvantage: [] })
  })

  it("goes by the ability of a weapon whose range doesn't say", () => {
    expect(getWeaponAttackAdvantage(character("melee-weapon-attacks"), weapon("", "str")).kinds).toEqual(["advantage"])
    expect(getWeaponAttackAdvantage(character("ranged-weapon-attacks"), weapon("", "dex")).kinds).toEqual(["advantage"])
    expect(getWeaponAttackAdvantage(character("melee-weapon-attacks"), weapon("", "dex")).kinds).toEqual([])
  })

  it("gives this-weapon only to the weapon that has it", () => {
    const keen: Equipment = { ...longsword, id: "keen", name: "Keen Blade", modifiers: { rollAdvantage: ["this-weapon"] } }
    const given = { ...createDefaultCharacter(), equipment: [keen, longsword] }
    expect(getWeaponAttackAdvantage(given, keen)).toMatchObject({ kinds: ["advantage"], tooltip: "Advantage — granted by Keen Blade" })
    expect(getWeaponAttackAdvantage(given, longsword).kinds).toEqual([])
    expect(getSpellAttackAdvantage(given).kinds).toEqual([])
  })

  it("treats a feature's or custom action's attack as a spell's with the spell attack bonus, else as a weapon's", () => {
    const spellAttack = { attackRoll: true, attackAbility: "spellcasting" as const, range: "5 ft" }
    expect(getEntryAttackAdvantage(character("spell-attacks"), spellAttack)?.kinds).toEqual(["advantage"])
    expect(getEntryAttackAdvantage(character("melee-weapon-attacks"), spellAttack)?.kinds).toEqual([])
    const customAttack = { attackRoll: true, attackAbility: "custom" as const, attackBonus: 5, range: "5 ft" }
    expect(getEntryAttackAdvantage(character("melee-weapon-attacks"), customAttack)?.kinds).toEqual(["advantage"])
    expect(getEntryAttackAdvantage(character("spell-attacks"), customAttack)?.kinds).toEqual([])
  })

  it("takes a Strength attack without a range as melee, and any other as neither", () => {
    expect(getEntryAttackAdvantage(character("melee-weapon-attacks"), { attackRoll: true })?.kinds).toEqual(["advantage"])
    const custom = { attackRoll: true, attackAbility: "custom" as const }
    expect(getEntryAttackAdvantage(character("melee-weapon-attacks"), custom)?.kinds).toEqual([])
    expect(getEntryAttackAdvantage(character("weapon-attacks"), custom)?.kinds).toEqual(["advantage"])
  })

  it("is undefined for a feature or action that makes no attack", () => {
    expect(getEntryAttackAdvantage(character("attacks"), { saveAbility: "dexterity" })).toBeUndefined()
  })
})

describe("withAdvantageTargets / advantageTargets", () => {
  it("splits what's chosen into rolls and skills, each in the order offered", () => {
    const grants = withAdvantageTargets("advantage", ["stealth", "initiative", "acrobatics", "attacks"])
    expect(grants).toEqual({ rollAdvantage: ["attacks", "initiative"], skillAdvantage: ["acrobatics", "stealth"] })
    expect(advantageTargets(grants, "advantage")).toEqual(["attacks", "initiative", "acrobatics", "stealth"])
    expect(advantageTargets(grants, "disadvantage")).toEqual([])
  })

  it("leaves an empty list undefined, and the other kind's fields out", () => {
    expect(withAdvantageTargets("disadvantage", [])).toStrictEqual({ rollDisadvantage: undefined, skillDisadvantage: undefined })
  })
})

describe("withAdvantageTooltip / withAdvantageLabel", () => {
  it("adds to the value's own tooltip, or stands alone without one", () => {
    const advantage = { kinds: ["advantage" as const], tooltip: "Advantage — granted by Help" }
    expect(withAdvantageTooltip("+2 (Dex)", advantage)).toBe("+2 (Dex) · Advantage — granted by Help")
    expect(withAdvantageTooltip(undefined, advantage)).toBe("Advantage — granted by Help")
    expect(withAdvantageTooltip("+2 (Dex)", { kinds: [], tooltip: "" })).toBe("+2 (Dex)")
    expect(withAdvantageTooltip("+2 (Dex)", undefined)).toBe("+2 (Dex)")
  })

  it("names the badges after the value", () => {
    expect(withAdvantageLabel("Attack +5", ["advantage", "disadvantage"])).toBe("Attack +5, advantage, disadvantage")
    expect(withAdvantageLabel("Attack +5", undefined)).toBe("Attack +5")
  })
})

describe("combatAdvantageLabel", () => {
  it("is the name, then what it applies to, if anything", () => {
    expect(combatAdvantageLabel({ name: "Help", appliesTo: "sleightOfHand" })).toBe("Help (Sleight of Hand)")
    expect(combatAdvantageLabel({ name: "Help", appliesTo: "attacks" })).toBe("Help (Attack Rolls)")
    expect(combatAdvantageLabel({ name: "Help", appliesTo: null })).toBe("Help")
  })
})

describe("combatAdvantageKey", () => {
  it("tells apart entries that are shown the same", () => {
    const onStealth = { name: "Help", appliesTo: "stealth" as const }
    const reminder = { name: "Help (Stealth)", appliesTo: null }
    expect(combatAdvantageLabel(onStealth)).toBe(combatAdvantageLabel(reminder))
    expect(combatAdvantageKey(onStealth)).not.toBe(combatAdvantageKey(reminder))
  })
})

describe("combatAdvantagesOfKind", () => {
  it("lists the entries of one kind in the order added", () => {
    const combatAdvantages = [
      { name: "Help", kind: "advantage" as const, appliesTo: "stealth" as const },
      { name: "Distracted", kind: "disadvantage" as const, appliesTo: null },
      { name: "Bardic Cheer", kind: "advantage" as const, appliesTo: null },
    ]
    expect(combatAdvantagesOfKind({ combatAdvantages }, "advantage")).toEqual([combatAdvantages[0], combatAdvantages[2]])
    expect(combatAdvantagesOfKind({ combatAdvantages }, "disadvantage")).toEqual([combatAdvantages[1]])
  })

  it("is empty when there are none", () => {
    expect(combatAdvantagesOfKind({}, "advantage")).toEqual([])
  })
})

describe("hasCombatAdvantage", () => {
  const combatAdvantages = [{ name: "Help", kind: "advantage" as const, appliesTo: "stealth" as const }]

  it("finds an entry of the same kind and skill, ignoring the name's case", () => {
    expect(hasCombatAdvantage({ combatAdvantages }, { name: "help", kind: "advantage", appliesTo: "stealth" })).toBe(true)
  })

  it("tells entries apart by skill and by kind", () => {
    expect(hasCombatAdvantage({ combatAdvantages }, { name: "Help", kind: "advantage", appliesTo: "athletics" })).toBe(false)
    expect(hasCombatAdvantage({ combatAdvantages }, { name: "Help", kind: "advantage", appliesTo: null })).toBe(false)
    expect(hasCombatAdvantage({ combatAdvantages }, { name: "Help", kind: "disadvantage", appliesTo: "stealth" })).toBe(false)
  })

  it("finds nothing when there are none", () => {
    expect(hasCombatAdvantage({}, { name: "Help", kind: "advantage", appliesTo: null })).toBe(false)
  })
})

describe("withCombatAdvantageKeys", () => {
  const combatAdvantages = [
    { name: "Help", kind: "advantage" as const, appliesTo: "stealth" as const },
    { name: "Help", kind: "advantage" as const, appliesTo: null },
    { name: "Help", kind: "disadvantage" as const, appliesTo: "stealth" as const },
  ]

  it("keeps only the entries of the kind whose keys are given, leaving the other kind as it is", () => {
    expect(withCombatAdvantageKeys({ combatAdvantages }, "advantage", [combatAdvantageKey(combatAdvantages[1])])).toEqual([
      { name: "Help", kind: "advantage", appliesTo: null },
      { name: "Help", kind: "disadvantage", appliesTo: "stealth" },
    ])
  })

  it("is empty when there are none", () => {
    expect(withCombatAdvantageKeys({}, "advantage", [])).toEqual([])
  })
})

describe("advantageKinds", () => {
  it("counts rolls as well as skills", () => {
    expect(advantageKinds({ rollAdvantage: ["initiative"], skillDisadvantage: ["stealth"] })).toEqual(["advantage", "disadvantage"])
  })

  it("names advantage, disadvantage or both, advantage first", () => {
    expect(advantageKinds({ skillAdvantage: ["stealth"] })).toEqual(["advantage"])
    expect(advantageKinds({ skillDisadvantage: ["stealth"] })).toEqual(["disadvantage"])
    expect(advantageKinds({ skillDisadvantage: ["arcana"], skillAdvantage: ["stealth"] })).toEqual(["advantage", "disadvantage"])
  })

  it("is empty for empty or absent lists", () => {
    expect(advantageKinds({ skillAdvantage: [], skillDisadvantage: [] })).toEqual([])
    expect(advantageKinds({})).toEqual([])
  })
})

describe("advantageParts", () => {
  it("names rolls before skills", () => {
    expect(advantageParts({ skillAdvantage: ["perception"], rollAdvantage: ["this-weapon", "initiative"], rollDisadvantage: ["saving-throws"] }))
      .toEqual(["Advantage: This Weapon's Attacks, Initiative, Perception", "Disadvantage: Saving Throws"])
  })

  it("names the skills of each non-empty list, advantage first", () => {
    expect(advantageParts({ skillAdvantage: ["perception", "sleightOfHand"], skillDisadvantage: ["stealth"] }))
      .toEqual(["Advantage: Perception, Sleight of Hand", "Disadvantage: Stealth"])
  })

  it("leaves out an empty or absent list", () => {
    expect(advantageParts({ skillAdvantage: [], skillDisadvantage: ["stealth"] })).toEqual(["Disadvantage: Stealth"])
    expect(advantageParts({})).toEqual([])
  })
})

describe("spell calculations with a feature-granted spellcasting ability", () => {
  it("uses the feature-granted ability instead of a stale raw spellcastingAbility field", () => {
    const feature = makeFeature({ name: "Spellcasting", levelEffects: [{ level: 1, effects: { spellcastingAbility: "wisdom" } }] })
    const character = createDefaultCharacter()
    character.classFeatures = [feature]
    character.spellcastingAbility = "charisma"
    character.abilityScores.wisdom = 16
    character.abilityScores.charisma = 10
    character.level = 5
    character.proficiencyBonus = 3

    expect(getSpellSaveDC(character)).toBe(14) // 8 + 3 prof + 3 WIS mod
    expect(getSpellAttackBonus(character)).toBe(6) // 3 prof + 3 WIS mod
    expect(computeSpellModifier(character)).toBe(3)
  })
})

describe("effectiveMaxUses", () => {
  it("uses the flat maxUses when no scaling is set", () => {
    expect(effectiveMaxUses(makeFeature({ maxUses: 3 }), { level: 9 })).toBe(3)
  })

  it("multiplies maxUsesPerLevel by the character level in 'per-level' mode", () => {
    expect(effectiveMaxUses(makeFeature({ maxUses: 3, maxUsesMode: "per-level", maxUsesPerLevel: 5 }), { level: 4 })).toBe(20)
  })

  it("uses the calculated proficiency bonus in 'proficiency-bonus' mode, ignoring maxUses", () => {
    const feature = makeFeature({ maxUses: 7, maxUsesMode: "proficiency-bonus" })
    expect(effectiveMaxUses(feature, { level: 1, useCalculatedProficiencyBonus: true })).toBe(2)
    expect(effectiveMaxUses(feature, { level: 9, useCalculatedProficiencyBonus: true })).toBe(4)
  })

  it("uses a custom proficiency bonus as-is in 'proficiency-bonus' mode", () => {
    const feature = makeFeature({ maxUsesMode: "proficiency-bonus" })
    expect(effectiveMaxUses(feature, { level: 1, useCalculatedProficiencyBonus: false, proficiencyBonus: 5 })).toBe(5)
  })
})

describe("effectiveEquipmentMaxUses", () => {
  it("uses quantity as the effective max for a non-magic consumable item, ignoring any stored maxUses", () => {
    const item = makeMagicItem({ type: "consumable", magic: false, quantity: 5, maxUses: 99 })
    expect(effectiveEquipmentMaxUses(item)).toBe(5)
  })

  it("uses the configured maxUses as the effective max for a magic consumable with charges tracking", () => {
    const item = makeMagicItem({ type: "consumable", magic: true, quantity: 5, maxUses: 99 })
    expect(effectiveEquipmentMaxUses(item)).toBe(99)
  })

  it("falls back to the stored maxUses for a non-consumable item", () => {
    const item = makeMagicItem({ type: "other", quantity: 1, maxUses: 3 })
    expect(effectiveEquipmentMaxUses(item)).toBe(3)
  })

  it("returns 0 for a non-consumable item with no maxUses set", () => {
    const item = makeMagicItem({ type: "other", quantity: 1, maxUses: undefined })
    expect(effectiveEquipmentMaxUses(item)).toBe(0)
  })
})

describe("effectiveEquipmentUses", () => {
  it("returns charges for an item with charges tracking configured", () => {
    const item = makeMagicItem({ magic: true, maxUses: 5, spentCharges: 2, consumedUses: 9 })
    expect(effectiveEquipmentUses(item)).toBe(2)
  })

  it("returns consumedUses for an item without charges tracking", () => {
    const item = makeMagicItem({ type: "consumable", magic: false, consumedUses: 1 })
    expect(effectiveEquipmentUses(item)).toBe(1)
  })
})

describe("reconcileEquipmentRest", () => {
  it("decrements quantity by spent consumedUses and zeroes it for a matching consumable", () => {
    const item = makeMagicItem({ type: "consumable", magic: false, quantity: 5, consumedUses: 2, rechargeOn: "short-rest" })
    const result = reconcileEquipmentRest(item, ["short-rest"])
    expect(result.quantity).toBe(3)
    expect(result.consumedUses).toBe(0)
  })

  it("clamps quantity at 0 rather than going negative when spent consumedUses exceed quantity", () => {
    const item = makeMagicItem({ type: "consumable", magic: false, quantity: 1, consumedUses: 3, rechargeOn: "short-rest" })
    const result = reconcileEquipmentRest(item, ["short-rest"])
    expect(result.quantity).toBe(0)
    expect(result.consumedUses).toBe(0)
  })

  it("decrements a consumable on any rest, regardless of rechargeOn", () => {
    const item = makeMagicItem({ type: "consumable", magic: false, quantity: 5, consumedUses: 2, rechargeOn: undefined })
    const result = reconcileEquipmentRest(item, ["short-rest"])
    expect(result.quantity).toBe(3)
    expect(result.consumedUses).toBe(0)
  })

  it("hard-resets charges to 0 without touching quantity for a matching non-consumable item", () => {
    const item = makeMagicItem({ type: "other", quantity: 1, spentCharges: 2, maxUses: 3, rechargeOn: "short-rest" })
    const result = reconcileEquipmentRest(item, ["short-rest"])
    expect(result.spentCharges).toBe(0)
    expect(result.quantity).toBe(1)
  })

  it("leaves a non-consumable item untouched when restTypes does not include its rechargeOn", () => {
    const item = makeMagicItem({ type: "other", quantity: 1, spentCharges: 2, maxUses: 3, rechargeOn: "long-rest" })
    const result = reconcileEquipmentRest(item, ["short-rest"])
    expect(result).toEqual(item)
  })

  it("decrements a consumable with spent consumedUses even when restTypes is empty, since consumption ignores rechargeOn entirely", () => {
    const item = makeMagicItem({ type: "consumable", magic: false, quantity: 5, consumedUses: 2, rechargeOn: undefined })
    const result = reconcileEquipmentRest(item, [])
    expect(result.quantity).toBe(3)
    expect(result.consumedUses).toBe(0)
  })

  it("returns a consumable unchanged when it has no spent consumedUses", () => {
    const item = makeMagicItem({ type: "consumable", magic: false, quantity: 5, consumedUses: 0 })
    const result = reconcileEquipmentRest(item, ["short-rest"])
    expect(result).toEqual(item)
  })

  it("reconciles charges and consumedUses independently on the same magic consumable in one call", () => {
    const item = makeMagicItem({
      type: "consumable", magic: true, maxUses: 7, rechargeOn: "long-rest",
      quantity: 1, spentCharges: 3, consumedUses: 1,
    })

    const shortRest = reconcileEquipmentRest(item, ["short-rest"])
    expect(shortRest.quantity).toBe(0) // consumedUses always decrements quantity, regardless of rest type
    expect(shortRest.consumedUses).toBe(0)
    expect(shortRest.spentCharges).toBe(3) // rechargeOn is long-rest only, so a short rest leaves charges untouched

    const longRest = reconcileEquipmentRest(item, ["long-rest"])
    expect(longRest.quantity).toBe(0)
    expect(longRest.consumedUses).toBe(0)
    expect(longRest.spentCharges).toBe(0) // matching rest type resets charges too, independent of the quantity effect above
  })
})

describe("normalizeDamageTypes", () => {
  it("re-cases a standard damage type typed in any case", () => {
    expect(normalizeDamageTypes(["fire", "COLD", "nEcRoTiC"])).toEqual(["Fire", "Cold", "Necrotic"])
  })

  it("keeps a value that is not a standard damage type exactly as typed", () => {
    expect(normalizeDamageTypes(["Nonmagical Bludgeoning", "silvered"])).toEqual(["Nonmagical Bludgeoning", "silvered"])
  })

  it("drops duplicates that differ only by case or surrounding space, keeping the first", () => {
    expect(normalizeDamageTypes(["fire", "Fire", " fire ", "Homebrew", "homebrew"])).toEqual(["Fire", "Homebrew"])
  })

  it("drops blank values", () => {
    expect(normalizeDamageTypes(["", "  ", "Fire"])).toEqual(["Fire"])
  })

  it("returns the same array when nothing needs to change, so callers can tell", () => {
    const values = ["Fire", "Nonmagical Bludgeoning"]
    expect(normalizeDamageTypes(values)).toBe(values)
  })
})

// ── Spells in effect ──────────────────────────────────────────────────────────────────────────

function makeEffectSpell(overrides: Partial<Spell> = {}): Spell {
  return {
    id: "spell", name: "Spell", description: "", level: 1, school: "Enchantment", castingTime: "1 action",
    range: "30 ft", components: "V", duration: "Instantaneous", prepared: true, known: true,
    ...overrides,
  }
}

const bless = makeEffectSpell({ id: "bless", name: "Bless", concentration: true, duration: "Concentration, up to 1 minute" })
const hex = makeEffectSpell({ id: "hex", name: "Hex", concentration: true, duration: "Concentration, up to 1 hour" })
const mageArmor = makeEffectSpell({ id: "mage-armor", name: "Mage Armor", duration: "8 hours" })
const longstrider = makeEffectSpell({ id: "longstrider", name: "Longstrider", duration: "1 hour" })
const alarm = makeEffectSpell({ id: "alarm", name: "Alarm", duration: "Until dispelled" })
const magicMissile = makeEffectSpell({ id: "magic-missile", name: "Magic Missile" })
const allSpells = [bless, hex, mageArmor, longstrider, alarm, magicMissile]

describe("splitConcentrationDuration", () => {
  it.each([
    ["Concentration, up to 1 minute", "up to 1 minute"],
    ["Concentration up to 10 minutes", "up to 10 minutes"],
    ["concentration,up to 1 hour", "up to 1 hour"],
    ["  Concentration: 1 minute ", "1 minute"],
    ["Concentration", ""],
  ])("reads %j as concentration lasting %j", (text, duration) => {
    expect(splitConcentrationDuration(text)).toEqual({ concentration: true, duration })
  })

  it.each(["1 hour", "Until dispelled", "Concentrationless", ""])("reads %j as no concentration, kept as written", (text) => {
    expect(splitConcentrationDuration(text)).toEqual({ concentration: false, duration: text })
  })
})

describe("lastingDurationLabel", () => {
  // Shown as stored: a lead-in that disagrees with the concentration setting stays visible
  it("keeps a Concentration lead-in", () => {
    expect(lastingDurationLabel("Concentration, up to 1 minute")).toBe("Concentration, up to 1 minute")
    expect(lastingDurationLabel("  Concentration up to 10 minutes ")).toBe("Concentration up to 10 minutes")
  })

  it("is null for an instantaneous spell or none at all", () => {
    expect(lastingDurationLabel("Instantaneous")).toBeNull()
    expect(lastingDurationLabel("instantaneous")).toBeNull()
    expect(lastingDurationLabel("")).toBeNull()
    expect(lastingDurationLabel(undefined)).toBeNull()
  })

  it("keeps any other duration as written", () => {
    expect(lastingDurationLabel("Until dispelled")).toBe("Until dispelled")
  })
})

describe("isSustained", () => {
  it("is true for a concentration spell or one that lasts", () => {
    expect(isSustained(bless)).toBe(true)
    expect(isSustained(mageArmor)).toBe(true)
    expect(isSustained({ concentration: true, duration: "" })).toBe(true)
  })

  it("is false for an instantaneous spell", () => {
    expect(isSustained(magicMissile)).toBe(false)
  })
})

describe("activeSpells", () => {
  it("lists concentration first, then the others in cast order", () => {
    expect(activeSpells({ spells: allSpells, activeSpellIds: ["mage-armor", "alarm", "bless"] }).map((s) => s.id))
      .toEqual(["bless", "mage-armor", "alarm"])
  })

  it("leaves out ids of deleted spells and of spells that no longer last", () => {
    expect(activeSpells({ spells: allSpells, activeSpellIds: ["gone", "magic-missile", "alarm"] }).map((s) => s.id)).toEqual(["alarm"])
  })

  it("is empty without activeSpellIds", () => {
    expect(activeSpells({ spells: allSpells })).toEqual([])
  })
})

describe("withSpellActivated", () => {
  it("adds a lasting spell", () => {
    expect(withSpellActivated({ spells: allSpells }, mageArmor)).toEqual({ spells: allSpells, activeSpellIds: ["mage-armor"] })
  })

  it("ends the previous concentration spell, keeping the others", () => {
    expect(withSpellActivated({ spells: allSpells, activeSpellIds: ["bless", "mage-armor"] }, hex).activeSpellIds).toEqual(["mage-armor", "hex"])
  })

  it("keeps a concentration spell when a spell without concentration is cast", () => {
    expect(withSpellActivated({ spells: allSpells, activeSpellIds: ["bless"] }, alarm).activeSpellIds).toEqual(["bless", "alarm"])
  })

  it("doesn't list a spell twice when it's cast again", () => {
    expect(withSpellActivated({ spells: allSpells, activeSpellIds: ["mage-armor", "alarm"] }, mageArmor).activeSpellIds).toEqual(["alarm", "mage-armor"])
  })

  it("returns the same character for an instantaneous spell", () => {
    const character = { spells: allSpells, activeSpellIds: ["bless"] }
    expect(withSpellActivated(character, magicMissile)).toBe(character)
  })
})

describe("withSpellEnded", () => {
  it("removes the spell", () => {
    expect(withSpellEnded({ activeSpellIds: ["bless", "alarm"] }, "bless")).toEqual({ activeSpellIds: ["alarm"] })
    expect(withSpellEnded({}, "bless")).toEqual({ activeSpellIds: [] })
  })
})

describe("isSpellReady", () => {
  it("is true for a known cantrip and a prepared spell", () => {
    expect(isSpellReady({ level: 0, known: true, prepared: false })).toBe(true)
    expect(isSpellReady({ level: 1, known: true, prepared: true })).toBe(true)
  })

  it("is false for a cantrip no longer known and an unprepared spell", () => {
    expect(isSpellReady({ level: 0, known: false, prepared: false })).toBe(false)
    expect(isSpellReady({ level: 1, known: true, prepared: false })).toBe(false)
  })
})

describe("spells granted by features and items", () => {
  const character = (overrides: Partial<Character> = {}): Character => ({ ...createDefaultCharacter(), level: 5, ...overrides })
  const spellsFeature = (levelEffects: Feature["levelEffects"], overrides: Partial<Feature> = {}): Feature => ({
    id: "life", name: "Life Domain", description: "", source: "class-feature", featureType: "Spells", levelEffects, ...overrides,
  })
  const wand = (overrides: Partial<Equipment> = {}): Equipment => ({
    id: "wand", name: "Wand of Healing", quantity: 1, weight: 1, description: "", equipped: true, type: "other", magic: true,
    maxUses: 7, spentCharges: 2, rechargeOn: "long-rest", modifiers: { grantedSpells: [{ spellId: "cure", chargesPerCast: 2 }] },
    ...overrides,
  })

  describe("getFeatureSpellGrants", () => {
    it("adds up every tier reached, and lists a later tier's spells as not active yet", () => {
      const feature = spellsFeature([
        { level: 5, effects: { grantedSpellIds: ["revivify"], grantedSpellsUseSlots: true } },
        { level: 1, effects: { grantedSpellIds: ["bless", "cure"], grantedSpellsUseSlots: true } },
        { level: 7, effects: { grantedSpellIds: ["guardian"], grantedSpellsUseSlots: true } },
      ])
      expect(getFeatureSpellGrants(feature, 5)).toEqual([
        { spellId: "bless", level: 1, active: true, castableWithSlots: true, freeCasts: 0 },
        { spellId: "cure", level: 1, active: true, castableWithSlots: true, freeCasts: 0 },
        { spellId: "revivify", level: 5, active: true, castableWithSlots: true, freeCasts: 0 },
        { spellId: "guardian", level: 7, active: false, castableWithSlots: true, freeCasts: 0 },
      ])
    })

    it("gives a spell named again in a later tier reached that tier's settings", () => {
      const feature = spellsFeature([
        { level: 1, effects: { grantedSpellIds: ["mark"], grantedSpellsUseSlots: true, grantedSpellsFreeCasts: 2 } },
        { level: 5, effects: { grantedSpellIds: ["mark"], grantedSpellsUseSlots: true, grantedSpellsFreeCasts: 3 } },
        { level: 9, effects: { grantedSpellIds: ["mark"], grantedSpellsUseSlots: true, grantedSpellsFreeCasts: 4 } },
      ])
      expect(getFeatureSpellGrants(feature, 6)).toEqual([{ spellId: "mark", level: 5, active: true, castableWithSlots: true, freeCasts: 3 }])
    })

    it("has none for a feature without spells", () => {
      expect(getFeatureSpellGrants(spellsFeature(undefined), 5)).toEqual([])
    })
  })

  describe("getSpellGrantSources", () => {
    it("names each feature and magic item giving a spell, features first", () => {
      const sources = getSpellGrantSources(character({
        classFeatures: [spellsFeature([{ level: 1, effects: { grantedSpellIds: ["cure"], grantedSpellsUseSlots: true } }])],
        equipment: [wand()],
      }))
      expect(sources.get("cure")).toEqual([
        { key: "feature:life", kind: "feature", sourceId: "life", name: "Life Domain Class Feature", shortName: "Life Domain", active: true, alwaysPrepared: true },
        { key: "item:wand", kind: "item", sourceId: "wand", name: "Wand of Healing", shortName: "Wand of Healing", active: true, alwaysPrepared: false, free: { cost: 2, total: 7, remaining: 5 } },
      ])
    })

    it("counts a feature's free casts per spell", () => {
      const sources = getSpellGrantSources(character({
        feats: [spellsFeature([{ level: 1, effects: { grantedSpellIds: ["misty", "bless"], grantedSpellsFreeCasts: 1 } }], { id: "fey", name: "Fey Touched", source: "feat", spentFreeCastsBySpellId: { misty: 1 } })],
      }))
      expect(sources.get("misty")![0].free).toEqual({ cost: 1, total: 1, remaining: 0 })
      expect(sources.get("bless")![0].free).toEqual({ cost: 1, total: 1, remaining: 1 })
      expect(sources.get("misty")![0].alwaysPrepared).toBe(false)
    })

    it("marks a feature tier not reached as inactive, with its level", () => {
      const sources = getSpellGrantSources(character({ level: 2, classFeatures: [spellsFeature([{ level: 3, effects: { grantedSpellIds: ["aid"], grantedSpellsUseSlots: true } }])] }))
      expect(sources.get("aid")).toEqual([expect.objectContaining({ active: false, fromLevel: 3, alwaysPrepared: true })])
      expect(isAlwaysPrepared(sources.get("aid"))).toBe(false)
    })

    it("marks an item whose modifiers don't apply as inactive", () => {
      expect(getSpellGrantSources(character({ equipment: [wand({ equipped: false })] })).get("cure")![0].active).toBe(false)
      expect(getSpellGrantSources(character({ equipment: [wand({ requiresAttunement: true, attuned: false })] })).get("cure")![0].active).toBe(false)
    })

    it("ignores the grants of an item no longer magic", () => {
      expect(getSpellGrantSources(character({ equipment: [wand({ magic: false })] })).get("cure")).toBeUndefined()
    })

    it("doesn't count the casts of an item spell that spends no charges, or of an item without charges", () => {
      expect(getSpellGrantSources(character({ equipment: [wand({ modifiers: { grantedSpells: [{ spellId: "cure", chargesPerCast: 0 }] } })] })).get("cure")![0].free).toEqual({ cost: 0 })
      expect(getSpellGrantSources(character({ equipment: [wand({ maxUses: undefined, spentCharges: undefined })] })).get("cure")![0].free).toEqual({ cost: 0 })
    })
  })

  describe("readiness", () => {
    const spell = { level: 1, known: true, prepared: false }
    const active = { key: "feature:x", kind: "feature" as const, sourceId: "x", name: "X Feat", shortName: "X", active: true, alwaysPrepared: false }

    it("readies a spell an active feature keeps prepared, and one with an active free cast, spent or not", () => {
      expect(isSpellReady(spell, [{ ...active, alwaysPrepared: true }])).toBe(true)
      expect(isSpellReady(spell, [{ ...active, free: { cost: 1, remaining: 0, total: 1 } }])).toBe(true)
    })

    it("doesn't ready a spell whose only sources are inactive, or name it with no way to cast it", () => {
      expect(isSpellReady(spell, [{ ...active, active: false, alwaysPrepared: true }])).toBe(false)
      expect(isSpellReady(spell, [{ ...active, kind: "item" }])).toBe(false)
    })

    it("offers slots only to a spell that's prepared, by its own box or a feature", () => {
      expect(canCastWithSlots({ level: 1, prepared: true })).toBe(true)
      expect(canCastWithSlots({ level: 1, prepared: false }, [{ ...active, alwaysPrepared: true }])).toBe(true)
      expect(canCastWithSlots({ level: 1, prepared: false }, [{ ...active, free: { cost: 1 } }])).toBe(false)
      expect(canCastWithSlots({ level: 0, prepared: true })).toBe(false)
    })

    it("lists only active free casts, and affords one with enough left or none counted", () => {
      const free = { cost: 3, remaining: 2, total: 10 }
      expect(freeCastSources([{ ...active, free }, { ...active, active: false, free }])).toHaveLength(1)
      expect(canAffordFreeCast(free)).toBe(false)
      expect(canAffordFreeCast({ ...free, remaining: 3 })).toBe(true)
      expect(canAffordFreeCast({ cost: 0 })).toBe(true)
    })

    it("explains an inactive source", () => {
      expect(inactiveGrantReason({ ...active, kind: "item", active: false })).toBe("Item not currently equipped/attuned")
      expect(inactiveGrantReason({ ...active, active: false, fromLevel: 7 })).toBe("From level 7")
    })
  })

  describe("withFreeCastSpent", () => {
    it("spends one of a feature's casts of that spell", () => {
      const fey = spellsFeature([{ level: 1, effects: { grantedSpellIds: ["misty"], grantedSpellsFreeCasts: 2 } }], { id: "fey", source: "feat", spentFreeCastsBySpellId: { misty: 1 } })
      const after = withFreeCastSpent(character({ feats: [fey] }), { kind: "feature", sourceId: "fey" }, "misty")
      expect(after.feats![0].spentFreeCastsBySpellId).toEqual({ misty: 2 })
    })

    it("spends an item's charges for the cost, never past its maximum", () => {
      expect(withFreeCastSpent(character({ equipment: [wand()] }), { kind: "item", sourceId: "wand", free: { cost: 2 } }, "cure").equipment[0].spentCharges).toBe(4)
      expect(withFreeCastSpent(character({ equipment: [wand({ spentCharges: 6 })] }), { kind: "item", sourceId: "wand", free: { cost: 2 } }, "cure").equipment[0].spentCharges).toBe(7)
    })

    it("changes nothing for a cast that spends no charges", () => {
      const before = character({ equipment: [wand()] })
      expect(withFreeCastSpent(before, { kind: "item", sourceId: "wand", free: { cost: 0 } }, "cure")).toBe(before)
    })
  })

  it("restores a feature's free casts with withSpellCastsRecharged", () => {
    const fey = spellsFeature([], { spentFreeCastsBySpellId: { misty: 1 } })
    expect(withSpellCastsRecharged(fey)).not.toHaveProperty("spentFreeCastsBySpellId")
    const fresh = spellsFeature([])
    expect(withSpellCastsRecharged(fresh)).toBe(fresh)
  })

  describe("withSpellDeleted", () => {
    const cure = { id: "cure", name: "Cure Wounds", level: 1, school: "Abjuration", castingTime: "1 action", range: "Touch", components: "V, S", duration: "Instantaneous", description: "", prepared: true, known: true }

    it("removes the spell from the list, the features' tiers and spent casts, and the items, keeping them", () => {
      const life = spellsFeature([{ level: 1, effects: { grantedSpellIds: ["bless", "cure"], grantedSpellsFreeCasts: 1 } }], { spentFreeCastsBySpellId: { cure: 1, bless: 1 } })
      const after = withSpellDeleted(character({ spells: [cure], classFeatures: [life], equipment: [wand()], activeSpellIds: ["cure"] }), "cure")
      expect(after.spells).toEqual([])
      expect(after.activeSpellIds).toEqual([])
      expect(after.classFeatures![0].levelEffects![0].effects.grantedSpellIds).toEqual(["bless"])
      expect(after.classFeatures![0].spentFreeCastsBySpellId).toEqual({ bless: 1 })
      expect(after.equipment[0].modifiers).toEqual({})
      expect(after.equipment[0].id).toBe("wand")
    })

    it("leaves features and items that never named the spell as they were", () => {
      const other = spellsFeature([{ level: 1, effects: { grantedSpellIds: ["bless"] } }])
      const before = character({ spells: [cure], classFeatures: [other] })
      expect(withSpellDeleted(before, "cure").classFeatures![0]).toBe(other)
    })
  })
})

describe("withSpells", () => {
  const character = (overrides: Partial<Character> = {}): Character => ({ ...createDefaultCharacter(), ...overrides })
  const prepared = (spell: Spell): Spell => ({ ...spell, prepared: true })

  it("replaces the spells", () => {
    expect(withSpells(character(), [mageArmor]).spells).toEqual([mageArmor])
  })

  it("ends a spell that is deleted or unprepared, keeping the rest", () => {
    const before = character({ spells: [prepared(bless), prepared(mageArmor), prepared(alarm)], activeSpellIds: ["bless", "mage-armor", "alarm"] })
    const after = withSpells(before, [prepared(bless), { ...mageArmor, prepared: false }])
    expect(after.activeSpellIds).toEqual(["bless"])
  })

  it("adds no activeSpellIds to a character without them", () => {
    expect(withSpells(character(), [mageArmor])).not.toHaveProperty("activeSpellIds")
  })

  it("keeps in effect an unprepared spell a feature keeps prepared", () => {
    const life: Feature = { id: "life", name: "Life Domain", description: "", source: "class-feature", featureType: "Spells", levelEffects: [{ level: 1, effects: { grantedSpellIds: ["bless"], grantedSpellsUseSlots: true } }] }
    const before = character({ spells: [prepared(bless)], classFeatures: [life], activeSpellIds: ["bless"] })
    expect(withSpells(before, [{ ...bless, prepared: false }]).activeSpellIds).toEqual(["bless"])
  })
})

describe("withActiveEffectsReconciled", () => {
  const character = (overrides: Partial<Character> = {}): Character => ({ ...createDefaultCharacter(), level: 3, ...overrides })
  // Bless unprepared, castable only from the ring, which spends no charges
  const ring = (overrides: Partial<Equipment> = {}): Equipment => ({
    id: "ring", name: "Ring of Blessing", quantity: 1, weight: 0, description: "", equipped: true, type: "other", magic: true,
    modifiers: { grantedSpells: [{ spellId: "bless", chargesPerCast: 0 }] }, ...overrides,
  })
  const life = (level: number): Feature => ({
    id: "life", name: "Life Domain", description: "", source: "class-feature", featureType: "Spells",
    levelEffects: [{ level, effects: { grantedSpellIds: ["bless"], grantedSpellsUseSlots: true } }],
  })
  const unpreparedBless: Spell = { ...bless, prepared: false }

  it("keeps a spell in effect while its item still lets it be cast, returning the same character", () => {
    const before = character({ spells: [unpreparedBless], equipment: [ring()], activeSpellIds: ["bless"] })
    expect(withActiveEffectsReconciled(before)).toBe(before)
  })

  it.each([
    ["unequipped", { equipped: false }],
    ["no longer attuned", { requiresAttunement: true, attuned: false }],
    ["no longer magic", { magic: false }],
  ])("ends a spell only castable from an item that is %s", (_label, overrides) => {
    const before = character({ spells: [unpreparedBless, { ...mageArmor, prepared: true }], equipment: [ring(overrides)], activeSpellIds: ["bless", "mage-armor"] })
    expect(withActiveEffectsReconciled(before).activeSpellIds).toEqual(["mage-armor"])
  })

  it("ends a spell only castable from an item that was deleted", () => {
    const before = character({ spells: [unpreparedBless], equipment: [], activeSpellIds: ["bless"] })
    expect(withActiveEffectsReconciled(before).activeSpellIds).toEqual([])
  })

  it("ends a spell a feature kept prepared once the feature is removed or its tier is no longer reached", () => {
    const withFeature = character({ spells: [unpreparedBless], classFeatures: [life(3)], activeSpellIds: ["bless"] })
    expect(withActiveEffectsReconciled(withFeature)).toBe(withFeature)
    expect(withActiveEffectsReconciled({ ...withFeature, classFeatures: [] }).activeSpellIds).toEqual([])
    expect(withActiveEffectsReconciled({ ...withFeature, level: 2 }).activeSpellIds).toEqual([])
  })

  it("keeps a prepared spell in effect after its item is unequipped", () => {
    const before = character({ spells: [{ ...bless, prepared: true }], equipment: [ring({ equipped: false })], activeSpellIds: ["bless"] })
    expect(withActiveEffectsReconciled(before)).toBe(before)
  })

  it("drops the id of a deleted spell", () => {
    const before = character({ spells: [], activeSpellIds: ["bless"] })
    expect(withActiveEffectsReconciled(before).activeSpellIds).toEqual([])
  })

  it("leaves a character with nothing in effect untouched", () => {
    const before = character({ spells: [unpreparedBless] })
    expect(withActiveEffectsReconciled(before)).toBe(before)
  })
})

describe("durationEndsOnRest", () => {
  it.each(["1 round", "10 rounds", "10 minutes", "1 minute", "up to 1 minute", "Concentration, up to 10 minutes", "Concentration up to 10 minutes", "1 hour", "Up To 1 Hour", "60 MINUTES"])(
    "ends %s on any rest",
    (duration) => expect(durationEndsOnRest(duration)).toBe("any-rest"),
  )

  it.each(["2 hours", "up to 2 hours", "Concentration, up to 8 hours", "8 hours", "8 hour"])(
    "ends %s on a long rest",
    (duration) => expect(durationEndsOnRest(duration)).toBe("long-rest"),
  )

  it.each(["9 hours", "24 hours", "10 days", "Until dispelled", "Special", "Instantaneous", "1 min", "1 hour or until dispelled", "", undefined])(
    "never ends %s",
    (duration) => expect(durationEndsOnRest(duration)).toBeNull(),
  )
})

describe("spells ended by a rest", () => {
  const character = { spells: allSpells, activeSpellIds: ["bless", "mage-armor", "longstrider", "alarm"] }

  const afterRest = (rest: "short" | "long") => withEffectsEndedByRest({ ...createDefaultCharacter(), ...character }, rest).activeSpellIds

  it("ends minute and one-hour spells on a short rest", () => {
    expect(spellsEndedByRest(character, "short").map((s) => s.id)).toEqual(["bless", "longstrider"])
    expect(afterRest("short")).toEqual(["mage-armor", "alarm"])
  })

  it("also ends spells of up to 8 hours on a long rest", () => {
    expect(spellsEndedByRest(character, "long").map((s) => s.id)).toEqual(["bless", "mage-armor", "longstrider"])
    expect(afterRest("long")).toEqual(["alarm"])
  })
})

// ── Features in effect ────────────────────────────────────────────────────────────────────────

describe("features in effect", () => {
  const rage = makeFeature({
    id: "rage", name: "Rage", featureType: "Action", actionKind: "bonus-action", duration: "10 minutes", maxUses: 2, spentUses: 0,
    rollAdvantage: ["strength-save"], skillAdvantage: ["athletics"],
  })
  const duplicity = makeFeature({ id: "duplicity", name: "Invoke Duplicity", featureType: "Action", actionKind: "action", duration: "1 minute", concentration: true })
  const sacredWeapon = makeFeature({ id: "sacred", name: "Sacred Weapon", source: "feat", featureType: "Action", actionKind: "other", duration: "8 hours", level: 3 })
  const secondWind = makeFeature({ id: "wind", name: "Second Wind", featureType: "Action", actionKind: "bonus-action" })
  const character = (overrides: Partial<Character> = {}): Character => ({
    ...createDefaultCharacter(), level: 3, skills: skillsWith({}),
    classFeatures: [rage, duplicity, secondWind], feats: [sacredWeapon],
    spells: allSpells.map((spell) => ({ ...spell, prepared: true })), ...overrides,
  })
  const ids = (entries: { id: string }[]) => entries.map((entry) => entry.id)

  describe("activeFeatures", () => {
    it("lists concentration first, then the others in the order used, from every feature list", () => {
      expect(ids(activeFeatures(character({ activeFeatureIds: ["sacred", "rage", "duplicity"] })))).toEqual(["duplicity", "sacred", "rage"])
    })

    it("is empty without activeFeatureIds", () => {
      expect(activeFeatures(character())).toEqual([])
    })

    it.each([
      ["deleted", []],
      ["that no longer lasts", [{ ...rage, duration: undefined }]],
      ["that is now instantaneous", [{ ...rage, duration: "Instantaneous" }]],
      ["that is no longer an action", [{ ...rage, actionKind: undefined }]],
      ["gained at a level not reached", [{ ...rage, level: 4 }]],
    ])("leaves out a feature %s, which reconciling then ends", (_label, classFeatures) => {
      const before = character({ classFeatures, activeFeatureIds: ["rage", "sacred"] })
      expect(ids(activeFeatures(before))).toEqual(["sacred"])
      expect(withActiveEffectsReconciled(before).activeFeatureIds).toEqual(["sacred"])
    })
  })

  it("reconciles nothing while every feature in effect can still be used", () => {
    const before = character({ activeFeatureIds: ["rage"] })
    expect(withActiveEffectsReconciled(before)).toBe(before)
  })

  // Only one thing can be concentrated on, also when an edit makes one already in effect need it
  describe("when an edit leaves two things in effect that need concentration", () => {
    const concentratingRage = { ...rage, concentration: true }

    it("ends the spell concentrated on when a feature in effect starts to need concentration", () => {
      const before = character({ activeSpellIds: ["bless", "alarm"], activeFeatureIds: ["rage"] })
      const edited = { ...before, classFeatures: [concentratingRage, duplicity, secondWind] }
      expect(withActiveEffectsReconciled(edited, before)).toMatchObject({ activeSpellIds: ["alarm"], activeFeatureIds: ["rage"] })
    })

    it("ends the feature concentrated on when a spell in effect starts to need concentration", () => {
      const before = character({ activeSpellIds: ["alarm"], activeFeatureIds: ["rage", "duplicity"] })
      const spells = (before.spells ?? []).map((spell) => (spell.id === "alarm" ? { ...spell, concentration: true } : spell))
      expect(withSpells(before, spells)).toMatchObject({ activeSpellIds: ["alarm"], activeFeatureIds: ["rage"] })
    })

    it("keeps the last started of one kind when nothing says which is new", () => {
      const saved = character({ classFeatures: [concentratingRage, duplicity], activeFeatureIds: ["duplicity", "rage"] })
      expect(withActiveEffectsReconciled(saved).activeFeatureIds).toEqual(["rage"])
    })
  })

  it("lists every effect with concentration first, then spells before features", () => {
    expect(ids(activeEffects(character({ activeSpellIds: ["alarm"], activeFeatureIds: ["rage", "duplicity"] })))).toEqual(["duplicity", "alarm", "rage"])
  })

  describe("withFeatureUsed", () => {
    it("spends a use and puts the feature in effect", () => {
      const after = withFeatureUsed(character(), rage)
      expect(after.activeFeatureIds).toEqual(["rage"])
      expect(after.classFeatures?.find((feature) => feature.id === "rage")?.spentUses).toBe(1)
    })

    it("puts a feature that doesn't track uses in effect, spending none", () => {
      const before = character()
      const after = withFeatureUsed(before, duplicity)
      expect(after.activeFeatureIds).toEqual(["duplicity"])
      expect(after.classFeatures).toBe(before.classFeatures)
    })

    it("changes nothing with no use left, or for a feature that doesn't last", () => {
      const spent = { ...rage, spentUses: 2 }
      const before = character({ classFeatures: [spent, secondWind] })
      expect(withFeatureUsed(before, spent)).toBe(before)
      expect(withFeatureUsed(before, secondWind)).toBe(before)
    })

    it("counts uses scaled by proficiency bonus", () => {
      const scaled: Feature = { ...rage, maxUses: undefined, maxUsesMode: "proficiency-bonus", spentUses: 1 }
      expect(hasUseLeft(scaled, character())).toBe(true)
      expect(hasUseLeft({ ...scaled, spentUses: 2 }, character())).toBe(false)
    })

    it("ends what was being concentrated on, spell or feature, only when it needs concentration itself", () => {
      const other = { ...duplicity, id: "other" }
      const before = character({ classFeatures: [rage, duplicity, other], activeSpellIds: ["bless", "alarm"], activeFeatureIds: ["rage"] })
      expect(withFeatureUsed(before, rage).activeSpellIds).toEqual(["bless", "alarm"])
      const concentrating = withFeatureUsed(before, duplicity)
      expect(concentrating).toMatchObject({ activeSpellIds: ["alarm"], activeFeatureIds: ["rage", "duplicity"] })
      expect(withFeatureUsed(concentrating, other).activeFeatureIds).toEqual(["rage", "other"])
    })

    it("is ended by casting a concentration spell, and not by any other", () => {
      const before = character({ activeFeatureIds: ["rage", "duplicity"] })
      expect(withSpellActivated(before, bless)).toMatchObject({ activeSpellIds: ["bless"], activeFeatureIds: ["rage"] })
      expect(withSpellActivated(before, alarm)).toMatchObject({ activeSpellIds: ["alarm"], activeFeatureIds: ["rage", "duplicity"] })
    })
  })

  describe("a feature that spends another's uses", () => {
    const channelDivinity = makeFeature({ id: "cd", name: "Channel Divinity", featureType: "Action", actionKind: "other", maxUses: 2, spentUses: 1 })
    const conjureUndead = makeFeature({ id: "undead", name: "Conjure Undead", source: "feat", featureType: "Action", actionKind: "action", duration: "1 hour", usesFromFeatureId: "cd" })
    const turnUndead = { ...conjureUndead, id: "turn", name: "Turn Undead", duration: undefined }
    const paladin = (source: Feature[] = [channelDivinity]) => character({ classFeatures: source, feats: [conjureUndead, turnUndead] })
    const spentOf = (c: Character, id: string) => [...(c.classFeatures ?? []), ...(c.feats ?? [])].find((feature) => feature.id === id)?.spentUses

    it("lists the features with limited uses, whatever they scale by", () => {
      const scaled = makeFeature({ id: "scaled", maxUsesMode: "proficiency-bonus" })
      expect(ids(featuresWithLimitedUses(paladin([channelDivinity, scaled, secondWind])))).toEqual(["cd", "scaled"])
    })

    it("spends the other feature's use, from whichever list it is in, and puts this one in effect", () => {
      const after = withFeatureUsed(paladin(), conjureUndead)
      expect(spentOf(after, "cd")).toBe(2)
      expect(spentOf(after, "undead")).toBeUndefined()
      expect(after.activeFeatureIds).toEqual(["undead"])
    })

    it("spends the other feature's use without putting one that doesn't last in effect", () => {
      const before = paladin()
      const after = withFeatureUsed(before, turnUndead)
      expect(spentOf(after, "cd")).toBe(2)
      expect(after.activeFeatureIds).toEqual(before.activeFeatureIds)
    })

    it("can't be used once the other feature has no use left", () => {
      const before = paladin([{ ...channelDivinity, spentUses: 2 }])
      expect(hasUseLeft(conjureUndead, before)).toBe(false)
      expect(withFeatureUsed(before, conjureUndead)).toBe(before)
      expect(withFeatureUsed(before, turnUndead)).toBe(before)
    })

    it.each([
      ["was deleted", conjureUndead, []],
      ["no longer has limited uses", conjureUndead, [{ ...channelDivinity, maxUses: undefined }]],
      ["is this one", { ...conjureUndead, usesFromFeatureId: "undead" }, [channelDivinity]],
    ])("goes by its own uses when the other feature %s", (_label, feature, classFeatures) => {
      const before = character({ classFeatures, feats: [feature] })
      expect(featureUsesSource(feature, before)).toBeUndefined()
      const after = withFeatureUsed(before, feature)
      expect(after.activeFeatureIds).toEqual(["undead"])
      expect(after.classFeatures).toBe(before.classFeatures)
    })

    it("spends its own uses when it has any", () => {
      const feature = { ...conjureUndead, maxUses: 1 }
      const after = withFeatureUsed(character({ classFeatures: [channelDivinity], feats: [feature] }), feature)
      expect(spentOf(after, "undead")).toBe(1)
      expect(spentOf(after, "cd")).toBe(1)
    })
  })

  it("ends a feature, giving back no use", () => {
    const used = withFeatureUsed(character(), rage)
    const ended = withFeatureEnded(used, "rage")
    expect(ended.activeFeatureIds).toEqual([])
    expect(ended.classFeatures).toBe(used.classFeatures)
  })

  it("ends on a rest that outlasts it", () => {
    const before = character({ activeFeatureIds: ["rage", "sacred"] })
    expect(ids(featuresEndedByRest(before, "short"))).toEqual(["rage"])
    expect(withEffectsEndedByRest(before, "short").activeFeatureIds).toEqual(["sacred"])
    expect(withEffectsEndedByRest(before, "long").activeFeatureIds).toEqual([])
  })

  it("gives its advantage only while in effect, named as a feature", () => {
    const raging = character({ activeFeatureIds: ["rage"] })
    expect(getSavingThrowAdvantage(raging, "strength")).toMatchObject({ kinds: ["advantage"], tooltip: "Advantage — granted by Rage Class Feature" })
    expect(getSavingThrowAdvantage(raging, "wisdom").kinds).toEqual([])
    expect(getEffectiveSkillAdvantage(raging, "athletics")).toMatchObject({ state: "advantage", advantageSources: ["Rage Class Feature"] })
    expect(getSavingThrowAdvantage(character(), "strength").kinds).toEqual([])
    expect(getEffectiveSkillAdvantage(character(), "athletics").state).toBe("none")
  })
})

describe("spell slots from Spellcasting features", () => {
  // A Ranger-style table: each row is all the slots from its level on
  const ranger = makeFeature({
    id: "slots",
    name: "Spellcasting & Spell Slots",
    featureType: "Spellcasting",
    levelEffects: [
      { level: 2, effects: { spellcastingAbility: "wisdom", spellSlots: { 1: 2 } } },
      { level: 3, effects: { spellcastingAbility: "wisdom", spellSlots: { 1: 3 } } },
      { level: 5, effects: { spellcastingAbility: "wisdom", spellSlots: { 1: 4, 2: 2 } } },
    ],
  })
  const atLevel = (level: number, overrides: Partial<Character> = {}): Character => ({ ...createDefaultCharacter(), level, classFeatures: [ranger], ...overrides })
  const totals = (character: Character) => Object.fromEntries(Object.entries(getSpellSlots(character)).filter(([, slot]) => slot.total > 0).map(([level, slot]) => [level, slot.total]))

  it.each([
    [1, {}],
    [2, { 1: 2 }],
    [4, { 1: 3 }],
    [5, { 1: 4, 2: 2 }],
    [20, { 1: 4, 2: 2 }],
  ])("at level %i, gives the highest row reached, not the rows added up", (level, expected) => {
    expect(totals(atLevel(level))).toEqual(expected)
  })

  it("gives the spellcasting ability from the first row's level on", () => {
    expect(getEffectiveSpellcastingAbility(atLevel(1))).toBe("")
    expect(getEffectiveSpellcastingAbility(atLevel(2))).toBe("wisdom")
  })

  it("orders the rows by level, whatever order they were entered in", () => {
    const shuffled = { ...ranger, levelEffects: [...ranger.levelEffects!].reverse() }
    expect(totals(atLevel(4, { classFeatures: [shuffled] }))).toEqual({ 1: 3 })
  })

  it.each([
    ["emptied of slots", { spellSlots: {} }],
    ["with only the ability", { spellcastingAbility: "wisdom" as const }],
  ])("takes a row %s as having none, rather than falling back to the row below", (_label, effects) => {
    const later = { ...ranger, levelEffects: [...ranger.levelEffects!, { level: 6, effects }] }
    expect(totals(atLevel(6, { classFeatures: [later] }))).toEqual({})
  })

  it("adds up the slots of separate Spellcasting features", () => {
    const pact = makeFeature({ id: "pact", name: "Pact Magic", featureType: "Spellcasting", levelEffects: [{ level: 1, effects: { spellSlots: { 2: 2 } } }] })
    expect(totals(atLevel(5, { classFeatures: [ranger], feats: [pact] }))).toEqual({ 1: 4, 2: 4 })
  })

  it("ignores negative or non-numeric slot counts from external JSON", () => {
    // @ts-expect-error a string is outside FeatureEffects, but a hand-edited import file can hold one
    const odd = makeFeature({ id: "odd", featureType: "Spellcasting", levelEffects: [{ level: 1, effects: { spellSlots: { 1: -2, 2: "x" } } }] })
    expect(totals(atLevel(1, { classFeatures: [odd] }))).toEqual({})
  })

  it("counts spent slots up to the total, so a lowered total never shows more spent than there are", () => {
    const slots = getSpellSlots(atLevel(5, { spentSpellSlots: { 1: 1, 2: 5, 3: 2 } }))
    expect(slots[1]).toEqual({ total: 4, used: 1 })
    expect(slots[2]).toEqual({ total: 2, used: 2 })
    expect(slots[3]).toEqual({ total: 0, used: 0 })
  })

  it("has no slots and none spent for a character with no Spellcasting feature", () => {
    const slots = getSpellSlots(createDefaultCharacter())
    expect(Object.values(slots).every((slot) => slot.total === 0 && slot.used === 0)).toBe(true)
  })

  it("withSpentSpellSlots records one level's spent count, keeping the others", () => {
    const character = atLevel(5, { spentSpellSlots: { 2: 1 } })
    expect(withSpentSpellSlots(character, 1, 3).spentSpellSlots).toEqual({ 1: 3, 2: 1 })
    expect(withSpentSpellSlots(character, 1, -1).spentSpellSlots).toEqual({ 1: 0, 2: 1 })
  })
})

describe("getPreparedSpellsLimit", () => {
  // A Cleric-style table: each row is how many spells can be prepared from its level on
  const cleric = makeFeature({
    id: "prepared",
    name: "Prepared Spells",
    featureType: "Prepared Spells",
    levelEffects: [
      { level: 1, effects: { preparedSpells: 4 } },
      { level: 2, effects: { preparedSpells: 5 } },
      { level: 4, effects: { preparedSpells: 7 } },
    ],
  })
  const atLevel = (level: number, overrides: Partial<Character> = {}): Character => ({ ...createDefaultCharacter(), level, classFeatures: [cleric], ...overrides })

  it.each([
    [1, 4],
    [3, 5],
    [4, 7],
    [20, 7],
  ])("at level %i, gives the highest row reached, not the rows added up", (level, expected) => {
    expect(getPreparedSpellsLimit(atLevel(level))?.total).toBe(expected)
  })

  it("names the feature in the breakdown", () => {
    expect(getPreparedSpellsLimit(atLevel(1))?.breakdown).toBe("4 (Prepared Spells Class Feature)")
  })

  it("adds up separate Prepared Spells features, naming each", () => {
    const initiate = makeFeature({ id: "mi", name: "Magic Initiate", source: "feat", featureType: "Prepared Spells", levelEffects: [{ level: 1, effects: { preparedSpells: 1 } }] })
    expect(getPreparedSpellsLimit(atLevel(4, { feats: [initiate] }))).toEqual({
      total: 8,
      breakdown: "7 (Prepared Spells Class Feature) + 1 (Magic Initiate Feat)",
    })
  })

  it("is undefined with no Prepared Spells feature, or before its first row's level", () => {
    expect(getPreparedSpellsLimit(createDefaultCharacter())).toBeUndefined()
    const later = makeFeature({ ...cleric, levelEffects: [{ level: 3, effects: { preparedSpells: 2 } }] })
    expect(getPreparedSpellsLimit(atLevel(2, { classFeatures: [later] }))).toBeUndefined()
  })

  it("ignores negative or non-numeric counts from external JSON", () => {
    // @ts-expect-error a string is outside FeatureEffects, but a hand-edited import file can hold one
    const odd = makeFeature({ id: "odd", featureType: "Prepared Spells", levelEffects: [{ level: 1, effects: { preparedSpells: "x" } }, { level: 2, effects: { preparedSpells: -3 } }] })
    expect(getPreparedSpellsLimit(atLevel(2, { classFeatures: [odd] }))).toBeUndefined()
  })
})

describe("findSpellcastingFeature / givesSpellSlots", () => {
  const spellcasting = (id: string, source: Feature["source"], slots: boolean) => makeFeature({
    id, source, featureType: "Spellcasting",
    levelEffects: [{ level: 1, effects: { spellcastingAbility: "charisma", ...(slots ? { spellSlots: { 1: 2 } } : {}) } }],
  })

  it("tells a feature giving slots from one giving only an ability", () => {
    expect(givesSpellSlots(spellcasting("a", "class-feature", true))).toBe(true)
    expect(givesSpellSlots(spellcasting("b", "class-feature", false))).toBe(false)
    expect(givesSpellSlots(makeFeature({ levelEffects: [{ level: 1, effects: { spellSlots: { 1: 0 } } }] }))).toBe(false)
  })

  it("finds the first Spellcasting feature giving slots, in the Features tab's order", () => {
    const character = { ...createDefaultCharacter(), feats: [spellcasting("feat", "feat", true)], classFeatures: [makeFeature({ id: "other" }), spellcasting("class", "class-feature", true)] }
    expect(findSpellcastingFeature(character)?.id).toBe("class")
    expect(findSpellcastingFeature({ ...character, classFeatures: [] })?.id).toBe("feat")
  })

  // An innate-spellcasting species trait isn't where a class's slots go
  it("otherwise finds the first Spellcasting class feature, passing over others with no slots", () => {
    const character = { ...createDefaultCharacter(), speciesTraits: [spellcasting("drow-magic", "species-trait", false)], classFeatures: [spellcasting("class", "class-feature", false)] }
    expect(findSpellcastingFeature(character)?.id).toBe("class")
    expect(findSpellcastingFeature({ ...character, classFeatures: [] })).toBeUndefined()
  })

  it("finds none for a character without one", () => {
    expect(findSpellcastingFeature(createDefaultCharacter())).toBeUndefined()
  })
})

describe("makeSpellcastingFeature", () => {
  it("makes a Spellcasting class feature giving the ability and slots from the level on", () => {
    expect(makeSpellcastingFeature({ spellcastingAbility: "intelligence", spellSlots: { 1: 4 } }, 7, "From an import.")).toEqual({
      id: expect.any(String), name: "Spellcasting & Spell Slots", description: "From an import.", source: "class-feature", featureType: "Spellcasting",
      levelEffects: [{ level: 7, effects: { spellcastingAbility: "intelligence", spellSlots: { 1: 4 } } }],
    })
  })

  it("leaves out what it isn't given", () => {
    expect(makeSpellcastingFeature({ spellSlots: { 1: 2 } }, 1, "").levelEffects?.[0].effects).toStrictEqual({ spellSlots: { 1: 2 } })
    expect(makeSpellcastingFeature({ spellcastingAbility: "wisdom", spellSlots: undefined }, 1, "").levelEffects?.[0].effects).toStrictEqual({ spellcastingAbility: "wisdom" })
  })

  it.each([[0, 1], [25, 20], [Number.NaN, 1], [3.7, 3]])("keeps the level %s within 1–20 (%s)", (level, expected) => {
    expect(makeSpellcastingFeature({ spellSlots: { 1: 1 } }, level, "").levelEffects?.[0].level).toBe(expected)
  })
})

describe("withFeatureSaved / featureListField", () => {
  it.each([
    ["class-feature", "classFeatures"],
    ["species-trait", "speciesTraits"],
    ["feat", "feats"],
    ["background", "backgroundFeatures"],
  ] as const)("keeps a %s in %s", (kind, field) => {
    expect(featureListField(kind)).toBe(field)
  })

  it("replaces the feature with the same id, in place", () => {
    const character = { ...createDefaultCharacter(), feats: [makeFeature({ id: "a", source: "feat" }), makeFeature({ id: "b", source: "feat" })] }
    const saved = withFeatureSaved(character, makeFeature({ id: "a", source: "feat", name: "Renamed" }))
    expect(saved.feats?.map((f) => [f.id, f.name])).toEqual([["a", "Renamed"], ["b", "Test Feature"]])
  })

  it("adds a new feature at the end of its list", () => {
    const character = createDefaultCharacter()
    const saved = withFeatureSaved(character, makeFeature({ id: "new", source: "class-feature" }))
    expect(saved.classFeatures?.map((f) => f.id)).toEqual([...character.classFeatures!.map((f) => f.id), "new"])
    expect(saved.speciesTraits).toBe(character.speciesTraits)
  })
  it("replaces the feature in the list holding it, even when its source names another list", () => {
    const character = { ...createDefaultCharacter(), feats: [makeFeature({ id: "a", source: "class-feature" })] }
    const saved = withFeatureSaved(character, makeFeature({ id: "a", source: "class-feature", name: "Renamed" }))
    expect(saved.feats?.map((f) => f.name)).toEqual(["Renamed"])
    expect(saved.classFeatures).toEqual(character.classFeatures)
  })
})

describe("clampCharacterLevel", () => {
  it.each([[0, 1], [1, 1], [7.6, 7], [20, 20], [25, 20], [Number.NaN, 1]])("keeps %d within 1–20 as %d", (level, expected) => {
    expect(clampCharacterLevel(level)).toBe(expected)
  })
})

describe("CUSTOMIZABLE_VALUES", () => {
  // No toggles or custom values stored: what an old record, or one from an import, can look like
  const bare = (overrides: Partial<Character> = {}): Character => {
    const character: Character = { ...createDefaultCharacter(), ...overrides }
    for (const key of [
      "useCalculatedMaximumHp", "useCalculatedProficiencyBonus", "useCalculatedArmorClass", "useCalculatedInitiative",
      "useCalculatedSpeed", "useCalculatedFlySpeed", "useCalculatedCarryingCapacity", "useCalculatedSpellSaveDC",
      "speed", "flySpeed", "carryingCapacity", "passivePerception",
    ] as const) {
      if (!(key in overrides)) delete character[key]
    }
    return character
  }

  it("treats a missing toggle as each value's default", () => {
    const character = bare()
    expect(isCalculated(character, "maximumHp")).toBe(false)
    expect(isCalculated(character, "proficiencyBonus")).toBe(false)
    expect(isCalculated(character, "initiative")).toBe(false)
    expect(isCalculated(character, "armorClass")).toBe(true)
    expect(isCalculated(character, "speed")).toBe(true)
    expect(isCalculated(character, "carryingCapacity")).toBe(true)
    expect(isCalculated(character, "spellSaveDC")).toBe(true)
  })

  it("uses a stored toggle over the default", () => {
    expect(isCalculated(bare({ useCalculatedArmorClass: false }), "armorClass")).toBe(false)
    expect(isCalculated(bare({ useCalculatedProficiencyBonus: true }), "proficiencyBonus")).toBe(true)
  })

  it("keeps a stored custom value of 0 as 0", () => {
    const character = bare({ proficiencyBonus: 0, armorClass: 0, initiative: 0 })
    expect(getCustomValue(character, "proficiencyBonus")).toBe(0)
    expect(getCustomValue(character, "armorClass")).toBe(0)
    expect(getEffectiveValue(character, "proficiencyBonus")).toBe(0)
  })

  it("falls back to what the sheet shows when no custom value is stored", () => {
    const character = bare()
    expect(getCustomValue(character, "speed")).toBe(30)
    expect(getCustomValue(character, "flySpeed")).toBe(0)
    expect(getCustomValue(character, "carryingCapacity")).toBe(getEffectiveValue(character, "carryingCapacity"))
    expect(getCustomValue(character, "passivePerception")).toBe(getCalculatedPassiveScore(character, "perception"))
  })

  it("shows the calculated or the custom value, as the toggle says", () => {
    const character = bare({ level: 5, proficiencyBonus: 7 })
    expect(getEffectiveValue(character, "proficiencyBonus")).toBe(7)
    expect(getEffectiveValue({ ...character, useCalculatedProficiencyBonus: true }, "proficiencyBonus")).toBe(3)
  })

  it("calculates a passive score with a feature-granted proficiency", () => {
    const character = bare({
      level: 1,
      abilityScores: { strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 14, charisma: 10 },
      useCalculatedProficiencyBonus: true,
      feats: [makeFeature({ source: "feat", featureType: "Skill Proficiency", levelEffects: [{ level: 1, effects: { skillProficiencies: [{ skill: "perception" }] } }] })],
    })
    // 10 + 2 (Wisdom) + 2 (proficiency)
    expect(getCalculatedPassiveScore(character, "perception")).toBe(14)
  })

  it("treats a missing per-sense and per-ability toggle as calculated, and a missing custom sense as 0", () => {
    const character = bare({ useCalculatedSenses: undefined, useCalculatedAbilityScores: undefined, senses: undefined })
    expect(isSenseCalculated(character, "darkvision")).toBe(true)
    expect(getCustomSense(character, "darkvision")).toBe(0)
    expect(isAbilityScoreCalculated(character, "strength")).toBe(true)
    expect(isAbilityScoreCalculated({ useCalculatedAbilityScores: { strength: false } }, "strength")).toBe(false)
  })
})

describe("ordinal", () => {
  it.each([[1, "1st"], [2, "2nd"], [3, "3rd"], [4, "4th"], [9, "9th"], [11, "11th"], [12, "12th"], [13, "13th"], [21, "21st"]])("reads %i as %s", (n, expected) => {
    expect(ordinal(n)).toBe(expected)
  })
})

describe("setsMaxHitPoints", () => {
  it("is false for a tier giving only a hit die, and true once it sets a mode or a value", () => {
    expect(setsMaxHitPoints({ hitDiceSize: 8 })).toBe(false)
    expect(setsMaxHitPoints({ hitDiceSize: 8, hitPointsMode: "per-level" })).toBe(true)
    expect(setsMaxHitPoints({ hitPointsFlatValue: 0 })).toBe(true)
    expect(setsMaxHitPoints({ hitPointsPerLevelAmount: 5 })).toBe(true)
    expect(setsMaxHitPoints({ hitPointsRolledLevels: [] })).toBe(false)
    expect(setsMaxHitPoints({ hitPointsRolledLevels: [8] })).toBe(true)
  })
})

describe("getActiveFeatureEffects abilityScoreImprovementLevels", () => {
  const asiFeature = (id: string, levels: number[], tierLevel = 1): Feature => ({
    id, name: "Ability Score Improvement", description: "", source: "class-feature", featureType: "Ability Score Improvement",
    levelEffects: [{ level: tierLevel, effects: { abilityScoreImprovementLevels: levels } }],
  })

  it("lists the levels of every active Ability Score Improvement feature once, in order", () => {
    const character = { ...createDefaultCharacter(), classFeatures: [asiFeature("a", [8, 4]), asiFeature("b", [4, 6])] }
    expect(getActiveFeatureEffects(character).abilityScoreImprovementLevels).toEqual([4, 6, 8])
  })

  it("leaves out a feature whose tier the character hasn't reached", () => {
    const character = { ...createDefaultCharacter(), level: 2, classFeatures: [asiFeature("a", [10], 3)] }
    expect(getActiveFeatureEffects(character).abilityScoreImprovementLevels).toEqual([])
  })
})
