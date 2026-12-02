import { axe } from "vitest-axe"

import { AbilityScoresModule } from "@/components/ability-scores-module"
import { createDefaultCharacter } from "@/lib/character-types"
import type { Character, Equipment } from "@/lib/character-types"

import { render, screen, fireEvent, waitFor, cleanupPortals } from "../test-utils"

function makeCharacter(overrides: Partial<Character> = {}) {
  return {
    ...createDefaultCharacter(),
    abilityScores: {
      strength: 16,
      dexterity: 14,
      constitution: 12,
      intelligence: 10,
      wisdom: 8,
      charisma: 13,
    },
    level: 5,
    proficiencyBonus: 3,
    savingThrows: {
      strength: true,
      dexterity: false,
      constitution: false,
      intelligence: false,
      wisdom: false,
      charisma: false,
    },
    ...overrides,
  }
}

function makeMagicItem(overrides: Partial<Equipment> = {}) {
  return {
    id: "item-1",
    name: "Test Item",
    description: "",
    quantity: 1,
    weight: 0,
    equipped: true,
    type: "other" as const,
    magic: true,
    requiresAttunement: true,
    attuned: true,
    rarity: "rare" as const,
    ...overrides,
  }
}

function clickEditButton() {
  fireEvent.click(screen.getByRole("button", { name: /edit/i }))
}

// Ability order in the component: strength, dexterity, constitution, intelligence, wisdom, charisma
describe("AbilityScoresModule", () => {
  describe("view mode", () => {
    it("renders all 6 ability abbreviations", () => {
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("STR")).toBeInTheDocument()
      expect(screen.getByText("DEX")).toBeInTheDocument()
      expect(screen.getByText("CON")).toBeInTheDocument()
      expect(screen.getByText("INT")).toBeInTheDocument()
      expect(screen.getByText("WIS")).toBeInTheDocument()
      expect(screen.getByText("CHA")).toBeInTheDocument()
    })

    it("renders score values", () => {
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("16")).toBeInTheDocument()
      expect(screen.getByText("14")).toBeInTheDocument()
    })

    it("renders ability modifiers", () => {
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={vi.fn()} />)
      // STR 16 → +3
      expect(screen.getAllByText("+3").length).toBeGreaterThan(0)
      // WIS 8 → -1
      expect(screen.getByText("-1")).toBeInTheDocument()
    })

    it("shows saving throw section for proficient abilities", () => {
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("Saving Throw")).toBeInTheDocument()
      expect(screen.getByText("Prof")).toBeInTheDocument()
    })

    it("shows the advantage on a saving throw beside it and in its name", () => {
      const combatAdvantages = [{ name: "Rage", kind: "advantage" as const, appliesTo: "strength-save" as const }]
      render(() => <AbilityScoresModule character={makeCharacter({ combatAdvantages })} onUpdate={vi.fn()} />)
      expect(screen.getByTestId("strength-saving-throw-advantage-badge")).toHaveTextContent("A")
      expect(screen.getByRole("group", { name: /^Strength saving throw \+\d+, proficient, advantage$/ })).toBeInTheDocument()
    })

    it("does not show saving throw section for non-proficient abilities", () => {
      render(() => <AbilityScoresModule character={makeCharacter({ savingThrows: { strength: false, dexterity: false, constitution: false, intelligence: false, wisdom: false, charisma: false } })} onUpdate={vi.fn()} />)
      expect(screen.queryByText("Prof")).not.toBeInTheDocument()
    })

    it("shows the saving throw section when only a Feature grants proficiency, not the raw checkbox", () => {
      const feature = {
        id: "feature-1", name: "Divine Sense", description: "", source: "class-feature" as const,
        levelEffects: [{ level: 1, effects: { savingThrowProficiencies: ["wisdom" as const] } }],
      }
      render(() => (
        <AbilityScoresModule
          character={makeCharacter({
            savingThrows: { strength: false, dexterity: false, constitution: false, intelligence: false, wisdom: false, charisma: false },
            classFeatures: [feature],
          })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText("Saving Throw")).toBeInTheDocument()
      expect(screen.getByText("Prof")).toBeInTheDocument()
    })
  })

  describe("edit mode", () => {
    it("shows 6 number inputs when edit button is clicked", () => {
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={vi.fn()} />)
      clickEditButton()
      expect(screen.getAllByRole("spinbutton")).toHaveLength(6)
    })

    it("shows save and cancel buttons in the header when editing", () => {
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={vi.fn()} />)
      clickEditButton()
      expect(screen.getByRole("button", { name: /save changes/i })).toBeInTheDocument()
      expect(screen.getByRole("button", { name: /cancel/i })).toBeInTheDocument()
    })

    it("shows a save prof checkbox for each ability", () => {
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={vi.fn()} />)
      clickEditButton()
      expect(screen.getAllByRole("checkbox")).toHaveLength(6)
    })

    it("calls onUpdate with updated strength score on save", () => {
      const onUpdate = vi.fn()
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()
      // spinbuttons ordered: strength(0), dexterity(1), constitution(2), intelligence(3), wisdom(4), charisma(5)
      const strInput = screen.getAllByRole("spinbutton")[0]
      fireEvent.input(strInput, { target: { value: "18" } })
      fireEvent.blur(strInput)
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          abilityScores: expect.objectContaining({ strength: 18 }),
        })
      )
    })

    it("persists edits on Ctrl+S without leaving edit mode", () => {
      const onUpdate = vi.fn()
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()
      const strInput = screen.getAllByRole("spinbutton")[0]
      fireEvent.input(strInput, { target: { value: "18" } })
      fireEvent.blur(strInput)
      fireEvent.keyDown(strInput, { key: "s", ctrlKey: true })
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          abilityScores: expect.objectContaining({ strength: 18 }),
        })
      )
      expect(screen.getAllByRole("spinbutton")).toHaveLength(6)
      expect(screen.getByRole("button", { name: /save changes/i })).toBeInTheDocument()
    })

    it("enables dexterity saving throw proficiency on save", () => {
      const onUpdate = vi.fn()
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()
      fireEvent.click(screen.getByRole("checkbox", { name: /dexterity saving throw/i }))
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          savingThrows: expect.objectContaining({ dexterity: true }),
        })
      )
    })

    it("disables strength saving throw proficiency on save", () => {
      const onUpdate = vi.fn()
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()
      // strength is already proficient — uncheck it
      fireEvent.click(screen.getByRole("checkbox", { name: /strength saving throw/i }))
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          savingThrows: expect.objectContaining({ strength: false }),
        })
      )
    })

    it("shows a disabled, checked save-prof checkbox with a Granted-by tooltip when a Feature grants the save", async () => {
      cleanupPortals()
      const feature = {
        id: "feature-1", name: "Divine Sense", description: "", source: "class-feature" as const,
        levelEffects: [{ level: 1, effects: { savingThrowProficiencies: ["wisdom" as const] } }],
      }
      render(() => (
        <AbilityScoresModule
          character={makeCharacter({
            savingThrows: { strength: false, dexterity: false, constitution: false, intelligence: false, wisdom: false, charisma: false },
            classFeatures: [feature],
          })}
          onUpdate={vi.fn()}
        />
      ))
      clickEditButton()
      const wisCheckbox = screen.getByRole("checkbox", { name: /wisdom saving throw/i })
      expect(wisCheckbox).toBeDisabled()
      expect(wisCheckbox).toBeChecked()
      fireEvent.focus(wisCheckbox.closest('[data-sem="tooltip-trigger"]') ?? wisCheckbox)
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("Granted by Divine Sense Class Feature")
      expect(wisCheckbox.closest('[data-sem="tooltip-trigger"]')).toHaveAccessibleName("Wisdom saving throw proficient")
    })

    it("does not call onUpdate when cancel is clicked", () => {
      const onUpdate = vi.fn()
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()
      const strInput = screen.getAllByRole("spinbutton")[0]
      fireEvent.input(strInput, { target: { value: "8" } })
      fireEvent.click(screen.getByRole("button", { name: /cancel/i }))
      expect(onUpdate).not.toHaveBeenCalled()
    })

    it("reverts to original scores after cancel", () => {
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={vi.fn()} />)
      clickEditButton()
      const strInput = screen.getAllByRole("spinbutton")[0]
      fireEvent.input(strInput, { target: { value: "8" } })
      fireEvent.click(screen.getByRole("button", { name: /cancel/i }))
      expect(screen.getByText("16")).toBeInTheDocument()
    })

    it("returns to view mode after save", () => {
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={vi.fn()} />)
      clickEditButton()
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument()
    })

    it("returns to view mode after cancel", () => {
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={vi.fn()} />)
      clickEditButton()
      fireEvent.click(screen.getByRole("button", { name: /cancel/i }))
      expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument()
    })
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={vi.fn()} />)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  describe("calculation tooltips", () => {
    beforeEach(() => cleanupPortals())

    it("renders a focusable trigger for each ability card and each proficient saving throw in view mode", () => {
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={vi.fn()} />)
      // 6 ability cards + 1 STR saving throw (only STR is proficient in makeCharacter)
      expect(screen.getAllByRole("group")).toHaveLength(7)
    })

    it("names the score and saving throw triggers with the ability, which sits outside them", () => {
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByTestId("strength-score-value").closest('[data-sem="tooltip-trigger"]')).toHaveAccessibleName("Strength 16, modifier +3")
      expect(screen.getByTestId("strength-saving-throw-value").closest('[data-sem="tooltip-trigger"]')).toHaveAccessibleName("Strength saving throw +6, proficient")
    })

    it("shows ability modifier formula in tooltip when card is focused", async () => {
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={vi.fn()} />)
      // STR card's score tooltip trigger wraps the strength-score-value content node
      const trigger = screen.getByTestId("strength-score-value").closest('[data-sem="tooltip-trigger"]')!
      fireEvent.focus(trigger)
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("(16 − 10) / 2 = +3")
    })

    it("shows saving throw formula in tooltip when the saving throw section is focused", async () => {
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={vi.fn()} />)
      // STR is the only proficient saving throw in makeCharacter
      const trigger = screen.getByTestId("strength-saving-throw-value").closest('[data-sem="tooltip-trigger"]')!
      fireEvent.focus(trigger)
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      // STR 16 → +3, Prof +3 → total +6
      expect(screen.getByRole("tooltip")).toHaveTextContent("+3 (Str) + 3 (Prof)")
    })

    it("adds the level's proficiency bonus to a saving throw when it is calculated, not the stored one", async () => {
      render(() => <AbilityScoresModule character={makeCharacter({ level: 9, proficiencyBonus: 3, useCalculatedProficiencyBonus: true })} onUpdate={vi.fn()} />)
      const trigger = screen.getByTestId("strength-saving-throw-value").closest('[data-sem="tooltip-trigger"]')!
      expect(trigger).toHaveAccessibleName("Strength saving throw +7, proficient")
      fireEvent.focus(trigger)
      await waitFor(() => expect(screen.getByRole("tooltip")).toHaveTextContent("+3 (Str) + 4 (Prof)"))
    })

    it("renders one focusable effective-score tooltip trigger per ability in edit mode", () => {
      render(() => <AbilityScoresModule character={makeCharacter()} onUpdate={vi.fn()} />)
      clickEditButton()
      // Each ability's "Effective" CalculatedValue control renders its own focusable tooltip trigger.
      // getAllByRole("group") would also match CalculatedValue's internal edit-mode grouping element,
      // doubling the count — scope to the tooltip-trigger wrapper specifically instead.
      const triggers = document.querySelectorAll('[data-sem="tooltip-trigger"][tabindex="0"]')
      expect(triggers).toHaveLength(6)
    })
  })

  describe("item modifiers", () => {
    beforeEach(() => cleanupPortals())

    it("raises the displayed effective score and modifier when an active item boosts an ability", () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { abilityScores: { strength: 2 } } })],
      })
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      // base STR 16 + item +2 = 18 -> modifier +4
      expect(screen.getByText("18")).toBeInTheDocument()
      expect(screen.getByText("+4")).toBeInTheDocument()
    })

    it("names the granting item in the effective-score tooltip instead of a generic 'item' label", async () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ name: "Belt of Giant Strength", modifiers: { abilityScores: { strength: 2 } } })],
      })
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      const trigger = screen.getByTestId("strength-score-value").closest('[data-sem="tooltip-trigger"]')!
      fireEvent.focus(trigger)
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("16 base + 2 (Belt of Giant Strength) = 18")
    })

    it("does not show always-visible item/feature bonus text next to the score", () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ name: "Belt of Giant Strength", modifiers: { abilityScores: { strength: 2 } } })],
      })
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      expect(screen.queryByText(/item|feature/i)).not.toBeInTheDocument()
    })

    it("names each item separately when two items each contribute to the same ability", async () => {
      const character = makeCharacter({
        equipment: [
          makeMagicItem({ id: "item-1", name: "Belt of Giant Strength", modifiers: { abilityScores: { strength: 2 } } }),
          makeMagicItem({ id: "item-2", name: "Gauntlets of Ogre Power", modifiers: { abilityScores: { strength: 1 } } }),
        ],
      })
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      const trigger = screen.getByTestId("strength-score-value").closest('[data-sem="tooltip-trigger"]')!
      fireEvent.focus(trigger)
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("16 base + 2 (Belt of Giant Strength) + 1 (Gauntlets of Ogre Power) = 19")
    })

    it("names the granting feature in the effective-score tooltip", async () => {
      const character = makeCharacter({
        speciesTraits: [{ id: "f1", name: "Hill Dwarf Toughness", description: "", source: "species-trait", levelEffects: [{ level: 1, effects: { abilityScores: { strength: 2 } } }] }],
      })
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      const trigger = screen.getByTestId("strength-score-value").closest('[data-sem="tooltip-trigger"]')!
      fireEvent.focus(trigger)
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("16 base + 2 (Hill Dwarf Toughness Species Trait) = 18")
    })

    it("names both features when two different features each contribute to the same ability", async () => {
      const character = makeCharacter({
        speciesTraits: [{ id: "f1", name: "Hill Dwarf Toughness", description: "", source: "species-trait", levelEffects: [{ level: 1, effects: { abilityScores: { strength: 2 } } }] }],
        classFeatures: [{ id: "f2", name: "Ability Score Improvement", description: "", source: "class-feature", levelEffects: [{ level: 1, effects: { abilityScores: { strength: 1 } } }] }],
      })
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      const trigger = screen.getByTestId("strength-score-value").closest('[data-sem="tooltip-trigger"]')!
      fireEvent.focus(trigger)
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("16 base + 1 (Ability Score Improvement Class Feature) + 2 (Hill Dwarf Toughness Species Trait) = 19")
    })

    it("combines a named item bonus and a named feature bonus in the same tooltip", async () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ name: "Belt of Giant Strength", modifiers: { abilityScores: { strength: 2 } } })],
        speciesTraits: [{ id: "f1", name: "Hill Dwarf Toughness", description: "", source: "species-trait", levelEffects: [{ level: 1, effects: { abilityScores: { strength: 1 } } }] }],
      })
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      const trigger = screen.getByTestId("strength-score-value").closest('[data-sem="tooltip-trigger"]')!
      fireEvent.focus(trigger)
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("16 base + 2 (Belt of Giant Strength) + 1 (Hill Dwarf Toughness Species Trait) = 19")
    })

    it("ignores an item's ability bonus when it requires attunement and is not attuned", () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ attuned: false, modifiers: { abilityScores: { strength: 2 } } })],
      })
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      expect(screen.getByText("16")).toBeInTheDocument()
      expect(screen.queryByText(/item|feature/i)).not.toBeInTheDocument()
    })

    it("keeps the base-score input in edit mode unaffected by the item bonus", () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { abilityScores: { strength: 2 } } })],
      })
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      clickEditButton()
      const strInput = screen.getAllByRole("spinbutton")[0]
      expect(strInput).toHaveValue(16)
    })

    it("clamps the base score input to 20 by default (the normal advancement ceiling)", () => {
      const character = makeCharacter()
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      clickEditButton()
      const strInput = screen.getAllByRole("spinbutton")[0]
      fireEvent.input(strInput, { target: { value: "25" } })
      fireEvent.blur(strInput)
      expect(strInput).toHaveValue(20)
    })

    it("allows the base score input past 20 when a feature grants a base-max exception (Epic Boon / capstone)", () => {
      const character = makeCharacter({
        feats: [{ id: "f1", name: "Epic Boon of Fortitude", description: "", source: "feat", levelEffects: [{ level: 1, effects: { abilityScoreBaseMax: { strength: 25 } } }] }],
      })
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      clickEditButton()
      const strInput = screen.getAllByRole("spinbutton")[0]
      fireEvent.input(strInput, { target: { value: "25" } })
      fireEvent.blur(strInput)
      expect(strInput).toHaveValue(25)
    })

    it("reflects a per-ability saving throw item bonus", () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { savingThrows: { strength: 1 } } })],
      })
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      // STR 16 -> +3, Prof +3, Item +1 -> total +7
      expect(screen.getByText("+7")).toBeInTheDocument()
    })

    it("applies an item's ability-score floor even when base+item bonus is lower", () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { abilityScoreFloors: { wisdom: 18 } } })],
      })
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      // base WIS 8, no item bonus, floor 18 -> displayed 18, modifier +4
      expect(screen.getByText("18")).toBeInTheDocument()
      expect(screen.getByText("+4")).toBeInTheDocument()
    })

    it("mentions the floor in the effective-score tooltip when it raises the value", async () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { abilityScoreFloors: { wisdom: 18 } } })],
      })
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      const trigger = screen.getByTestId("wisdom-score-value").closest('[data-sem="tooltip-trigger"]')!
      fireEvent.focus(trigger)
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent(/floor 18/i)
      expect(screen.getByRole("tooltip")).toHaveTextContent("(18 − 10) / 2 = +4")
    })

    it("applies an item's ability-score cap even when base+item bonus is higher", () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { abilityScoreMaxCaps: { strength: 7 } } })],
      })
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      // base STR 16, no item bonus, cap 7 -> displayed 7, modifier -2
      expect(screen.getByText("7")).toBeInTheDocument()
      expect(screen.getByText("-2")).toBeInTheDocument()
    })

    it("mentions the cap in the effective-score tooltip when it lowers the value", async () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { abilityScoreMaxCaps: { strength: 7 } } })],
      })
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      const trigger = screen.getByTestId("strength-score-value").closest('[data-sem="tooltip-trigger"]')!
      fireEvent.focus(trigger)
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent(/cap 7/i)
      expect(screen.getByRole("tooltip")).toHaveTextContent("(7 − 10) / 2 = -2")
    })

    it("never applies the cap to a custom effective-score override", () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { abilityScoreMaxCaps: { strength: 7 } } })],
        abilityScoreOverrides: { strength: 22 },
        useCalculatedAbilityScores: { strength: false },
      })
      render(() => <AbilityScoresModule character={character} onUpdate={vi.fn()} />)
      expect(screen.getByText("22")).toBeInTheDocument()
    })

    it("persists a manual effective-score override on save", () => {
      const onUpdate = vi.fn()
      const character = makeCharacter()
      render(() => <AbilityScoresModule character={character} onUpdate={onUpdate} />)
      clickEditButton()
      fireEvent.click(screen.getByRole("button", { name: /use custom strength effective/i }))
      const overrideInput = screen.getByRole("spinbutton", { name: /strength effective/i })
      fireEvent.input(overrideInput, { target: { value: "20" } })
      fireEvent.blur(overrideInput)
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          abilityScoreOverrides: expect.objectContaining({ strength: 20 }),
          useCalculatedAbilityScores: expect.objectContaining({ strength: false }),
        })
      )
    })
  })
})
