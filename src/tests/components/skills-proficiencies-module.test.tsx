import userEvent from "@testing-library/user-event"
import { axe } from "vitest-axe"
import { createStore } from "solid-js/store"

import { SkillsProficienciesModule } from "@/components/skills-proficiencies-module"
import { createDefaultCharacter } from "@/lib/character-types"
import { getSkillModifier, getSavingThrowModifier, formatModifier } from "@/lib/character-utils"
import type { Character, Equipment, Feature } from "@/lib/character-types"

import { render, screen, fireEvent, within, waitFor, cleanupPortals, expectTapTooltip } from "../test-utils"

function makeCharacter(overrides: Partial<Character> = {}) {
  const base = createDefaultCharacter()
  return {
    ...base,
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
    skills: {
      ...base.skills,
      athletics: { proficient: true, expertise: false },
      stealth: { proficient: true, expertise: true },
      perception: { proficient: false, expertise: false },
    },
    languages: ["Common", "Elvish"],
    otherProficiencies: ["Smith's Tools"],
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

function savingThrowTrigger(ability: string) {
  return screen.getByTestId(`saving-throw-modifier-${ability}`).parentElement as HTMLElement
}

function skillTrigger(skill: string) {
  return screen.getByTestId(`skill-modifier-${skill}`).parentElement as HTMLElement
}

// Passive sense fields render via the shared CalculatedValue component, which doesn't expose a
// per-field data-test on its tooltip trigger — scope by the field's (unique) label instead.
function passiveTrigger(label: string) {
  const fieldContainer = screen.getByText(label).closest('[data-sem="calculated-value"]') as HTMLElement
  return within(fieldContainer).getByRole("group")
}

// Skill order in SKILL_DISPLAY_NAMES (matches component's Object.keys order):
// acrobatics(0), animalHandling(1), arcana(2), athletics(3), deception(4),
// history(5), insight(6), intimidation(7), investigation(8), medicine(9),
// nature(10), perception(11), performance(12), persuasion(13), religion(14),
// sleightOfHand(15), stealth(16), survival(17)

describe("SkillsProficienciesModule", () => {
  describe("view mode", () => {
    it("renders all 6 saving throws", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("Str")).toBeInTheDocument()
      expect(screen.getByText("Dex")).toBeInTheDocument()
      expect(screen.getByText("Con")).toBeInTheDocument()
      expect(screen.getByText("Int")).toBeInTheDocument()
      expect(screen.getByText("Wis")).toBeInTheDocument()
      expect(screen.getByText("Cha")).toBeInTheDocument()
    })

    it("renders all 18 skills", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("Acrobatics")).toBeInTheDocument()
      expect(screen.getByText("Athletics")).toBeInTheDocument()
      expect(screen.getByText("Stealth")).toBeInTheDocument()
      expect(screen.getByText("Perception")).toBeInTheDocument()
      expect(screen.getByText("Persuasion")).toBeInTheDocument()
    })

    it("shows Prof badge for proficient skills in view mode", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getAllByText("Prof").length).toBeGreaterThan(0)
    })

    it("shows Exp badge for expert skills in view mode", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("Exp")).toBeInTheDocument()
    })

    it("shows correct modifier for a proficient saving throw", () => {
      const character = makeCharacter()
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      // Strength: str=16 → mod +3, proficient so +3 bonus → +6
      const expected = formatModifier(getSavingThrowModifier(16, 3, true))
      expect(screen.getAllByText(expected).length).toBeGreaterThan(0)
    })

    it("shows correct modifier for an expert skill", () => {
      const character = makeCharacter()
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      // Stealth (dex=14 → +2, expertise: +2 + 2×3 = +8)
      const expected = formatModifier(getSkillModifier(14, 3, true, true))
      expect(screen.getAllByText(expected).length).toBeGreaterThan(0)
    })

    it("adds the level's proficiency bonus when it is calculated, not the stored one", () => {
      // Level 9: +4. STR 16 (+3) proficient → +7; DEX 14 (+2) with expertise → +10
      render(() => <SkillsProficienciesModule character={makeCharacter({ level: 9, proficiencyBonus: 3, useCalculatedProficiencyBonus: true })} onUpdate={vi.fn()} />)
      expect(screen.getByTestId("saving-throw-modifier-strength")).toHaveTextContent("+7")
      expect(screen.getByTestId("skill-modifier-athletics")).toHaveTextContent("+7")
      expect(screen.getByTestId("skill-modifier-stealth")).toHaveTextContent("+10")
    })

    it("adds a custom proficiency bonus as it is, whatever the level", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter({ level: 9, proficiencyBonus: 3, useCalculatedProficiencyBonus: false })} onUpdate={vi.fn()} />)
      expect(screen.getByTestId("skill-modifier-athletics")).toHaveTextContent("+6")
    })

    it("renders languages", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("Common")).toBeInTheDocument()
      expect(screen.getByText("Elvish")).toBeInTheDocument()
    })

    it("renders other proficiencies", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("Smith's Tools")).toBeInTheDocument()
    })

    it("shows 'No additional proficiencies' when list is empty", () => {
      render(() => (
        <SkillsProficienciesModule
          character={makeCharacter({ otherProficiencies: [] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText(/no additional proficiencies/i)).toBeInTheDocument()
    })

    it("shows D pip for a skill with disadvantage", () => {
      const character = makeCharacter({
        skills: { ...makeCharacter().skills, stealth: { proficient: true, expertise: true, disadvantage: true } },
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      expect(screen.getByText("D")).toBeInTheDocument()
    })

    it("does not show D pip when no skills have disadvantage", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.queryByText("D")).not.toBeInTheDocument()
    })

    it("shows A pip for a skill with advantage", () => {
      const character = makeCharacter({
        skills: { ...makeCharacter().skills, stealth: { proficient: true, expertise: true, advantage: true } },
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      expect(screen.getByText("A")).toBeInTheDocument()
      expect(screen.getByRole("group", { name: "Advantage" })).toContainElement(screen.getByText("A"))
    })

    it("does not show A pip when no skills have advantage", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.queryByText("A")).not.toBeInTheDocument()
    })

    it("shows a D pip granted by a mundane (non-magic), equipped item", () => {
      const character = makeCharacter({
        equipment: [
          {
            id: "chainmail", name: "Chainmail", description: "", quantity: 1, weight: 0,
            equipped: true, type: "armor", magic: false,
            modifiers: { skillDisadvantage: ["stealth"] },
          },
        ],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      expect(screen.getByText("D")).toBeInTheDocument()
    })

    it("does not grant disadvantage from an item that is not equipped", () => {
      const character = makeCharacter({
        equipment: [
          {
            id: "chainmail", name: "Chainmail", description: "", quantity: 1, weight: 0,
            equipped: false, type: "armor", magic: false,
            modifiers: { skillDisadvantage: ["stealth"] },
          },
        ],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      expect(screen.queryByText("D")).not.toBeInTheDocument()
    })

    it("cancels an equipment-granted advantage and disadvantage on the same skill to no pip", () => {
      const character = makeCharacter({
        equipment: [
          {
            id: "boots", name: "Boots of Quiet", description: "", quantity: 1, weight: 0,
            equipped: true, type: "other", modifiers: { skillAdvantage: ["stealth"] },
          },
          {
            id: "chainmail", name: "Chainmail", description: "", quantity: 1, weight: 0,
            equipped: true, type: "armor", magic: false,
            modifiers: { skillDisadvantage: ["stealth"] },
          },
        ],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      expect(screen.queryByText("A")).not.toBeInTheDocument()
      expect(screen.queryByText("D")).not.toBeInTheDocument()
    })

    it("a manual advantage override displays even when an equipped item grants disadvantage on the same skill", () => {
      const character = makeCharacter({
        skills: { ...makeCharacter().skills, stealth: { proficient: true, expertise: true, advantage: true } },
        equipment: [
          {
            id: "chainmail", name: "Chainmail", description: "", quantity: 1, weight: 0,
            equipped: true, type: "armor", magic: false,
            modifiers: { skillDisadvantage: ["stealth"] },
          },
        ],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      expect(screen.getByText("A")).toBeInTheDocument()
      expect(screen.queryByText("D")).not.toBeInTheDocument()
    })

    it("shows an A pip on the skill of an advantage added in combat, named in its tooltip", async () => {
      const character = makeCharacter({ combatAdvantages: [{ name: "Help", kind: "advantage", appliesTo: "stealth" }] })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      const pips = screen.getAllByRole("group", { name: "Advantage" })
      expect(pips).toHaveLength(1)
      expect(screen.getByTestId("skill-name-stealth").closest('[data-sem="skill-block"]')).toContainElement(pips[0])
      await expectTapTooltip(pips[0], "Advantage — granted by Help")
    })

    it("shows an A badge beside the saving throw it's on, named in its tooltip", async () => {
      const feature: Feature = {
        id: "danger", name: "Danger Sense", description: "", source: "class-feature",
        levelEffects: [{ level: 1, effects: { rollAdvantage: ["dexterity-save"] } }],
      }
      render(() => <SkillsProficienciesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
      expect(screen.getByTestId("saving-throw-dexterity-advantage-badge")).toHaveTextContent("A")
      expect(screen.queryByTestId("saving-throw-wisdom-advantage-badge")).not.toBeInTheDocument()
      await expectTapTooltip(
        screen.getByRole("group", { name: "Dexterity saving throw +2, advantage" }),
        "+2 (Dex) · Advantage — granted by Danger Sense Class Feature",
      )
    })

    it("shows no pip for an advantage added in combat with no skill", () => {
      const character = makeCharacter({ combatAdvantages: [{ name: "Help", kind: "advantage", appliesTo: null }] })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      expect(screen.queryByText("A")).not.toBeInTheDocument()
    })
  })

  describe("edit mode — skill proficiency/expertise", () => {
    // In edit mode each skill has a "Prof" and an "Exp" toggle chip to the right of its name
    // (skill-proficient-<skill> / skill-expertise-<skill>), and each saving throw a "Prof" toggle
    // chip (saving-throw-<ability>). They are the pills view mode shows, made pressable.

    it("shows skill names as plain text and names each toggle chip after its skill", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      clickEditButton()
      expect(screen.getByTestId("skill-name-perception").closest("button")).toBeNull()
      expect(screen.getByRole("button", { name: "Perception proficient" })).toHaveTextContent("Prof")
      expect(screen.getByRole("button", { name: "Perception expertise" })).toHaveTextContent("Exp")
      expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
    })

    it("puts the toggle chips after the skill name, where view mode shows the Prof/Exp chips", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      clickEditButton()
      const name = screen.getByTestId("skill-name-stealth")
      const following = Node.DOCUMENT_POSITION_FOLLOWING
      expect(name.compareDocumentPosition(screen.getByTestId("skill-proficient-stealth")) & following).toBeTruthy()
      expect(name.compareDocumentPosition(screen.getByTestId("skill-expertise-stealth")) & following).toBeTruthy()
    })

    it("reflects each skill's on/off state on its chips", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      clickEditButton()
      expect(screen.getByTestId("skill-proficient-stealth")).toHaveAttribute("aria-pressed", "true")
      expect(screen.getByTestId("skill-expertise-stealth")).toHaveAttribute("aria-pressed", "true")
      expect(screen.getByTestId("skill-proficient-perception")).toHaveAttribute("aria-pressed", "false")
      expect(screen.getByTestId("skill-expertise-perception")).toHaveAttribute("aria-pressed", "false")
      fireEvent.click(screen.getByTestId("skill-proficient-perception"))
      expect(screen.getByTestId("skill-proficient-perception")).toHaveAttribute("aria-pressed", "true")
    })

    it("toggles skill proficiency ON for an unproficient skill", () => {
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()

      // perception is currently not proficient
      fireEvent.click(screen.getByTestId("skill-proficient-perception"))
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))

      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          skills: expect.objectContaining({
            perception: expect.objectContaining({ proficient: true }),
          }),
        })
      )
    })

    it("toggling proficiency OFF clears expertise (stealth)", () => {
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()

      // stealth is currently proficient + expert
      const stealthProf = screen.getByTestId("skill-proficient-stealth")
      expect(stealthProf).toHaveAttribute("aria-pressed", "true")

      fireEvent.click(stealthProf) // turn off proficiency
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))

      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          skills: expect.objectContaining({
            stealth: expect.objectContaining({ proficient: false, expertise: false }),
          }),
        })
      )
    })

    it("toggling expertise ON sets proficiency to true (perception)", () => {
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()

      // perception is currently neither proficient nor expert
      fireEvent.click(screen.getByTestId("skill-expertise-perception")) // enable expertise → should also set proficient
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))

      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          skills: expect.objectContaining({
            perception: expect.objectContaining({ proficient: true, expertise: true }),
          }),
        })
      )
    })

    it("toggles skill disadvantage ON (perception)", () => {
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()

      // perception is index 11 — D buttons are rendered as <button title="Disadvantage">
      const disadvButtons = screen.getAllByRole("button", { name: "Disadvantage" })
      fireEvent.click(disadvButtons[11])
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))

      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          skills: expect.objectContaining({
            perception: expect.objectContaining({ disadvantage: true }),
          }),
        })
      )
    })

    it("toggles skill advantage ON (perception)", () => {
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()

      // perception is index 11 — A buttons are rendered as <button title="Advantage">
      const advButtons = screen.getAllByRole("button", { name: "Advantage" })
      fireEvent.click(advButtons[11])
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))

      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          skills: expect.objectContaining({
            perception: expect.objectContaining({ advantage: true }),
          }),
        })
      )
    })

    it("toggling advantage ON clears an existing manual disadvantage (stealth)", () => {
      const onUpdate = vi.fn()
      const character = makeCharacter({
        skills: { ...makeCharacter().skills, stealth: { proficient: true, expertise: true, disadvantage: true } },
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={onUpdate} />)
      clickEditButton()

      const advButtons = screen.getAllByRole("button", { name: "Advantage" })
      fireEvent.click(advButtons[16]) // stealth
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))

      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          skills: expect.objectContaining({
            stealth: expect.objectContaining({ advantage: true, disadvantage: false }),
          }),
        })
      )
    })

    it("toggling disadvantage ON clears an existing manual advantage (stealth)", () => {
      const onUpdate = vi.fn()
      const character = makeCharacter({
        skills: { ...makeCharacter().skills, stealth: { proficient: true, expertise: true, advantage: true } },
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={onUpdate} />)
      clickEditButton()

      const disadvButtons = screen.getAllByRole("button", { name: "Disadvantage" })
      fireEvent.click(disadvButtons[16]) // stealth
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))

      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          skills: expect.objectContaining({
            stealth: expect.objectContaining({ disadvantage: true, advantage: false }),
          }),
        })
      )
    })

    it("toggles saving throw proficiency", () => {
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()

      // dexterity saving throw is currently not proficient
      const dexSave = screen.getByTestId("saving-throw-dexterity")
      expect(dexSave).toHaveAccessibleName("Dexterity saving throw proficient")
      expect(dexSave).toHaveTextContent("Prof")
      expect(dexSave).toHaveAttribute("aria-pressed", "false")
      fireEvent.click(dexSave)
      expect(dexSave).toHaveAttribute("aria-pressed", "true")
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))

      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          savingThrows: expect.objectContaining({ dexterity: true }),
        })
      )
    })
  })

  describe("edit mode — languages", () => {
    it("adds a language via the add button", () => {
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()

      const langInput = screen.getByPlaceholderText("Add language")
      fireEvent.input(langInput, { target: { value: "Dwarvish" } })
      // The add button is the only button in the same flex row as the input
      fireEvent.click(within(langInput.parentElement!).getByRole("button"))
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))

      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          languages: expect.arrayContaining(["Common", "Elvish", "Dwarvish"]),
        })
      )
    })

    it("adds a language via the Enter key", () => {
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()

      const langInput = screen.getByPlaceholderText("Add language")
      fireEvent.input(langInput, { target: { value: "Gnomish" } })
      fireEvent.keyDown(langInput, { key: "Enter" })
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))

      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          languages: expect.arrayContaining(["Gnomish"]),
        })
      )
    })

    it("names the new-language field, separately from its Add button", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      clickEditButton()
      expect(screen.getByRole("textbox", { name: "New language" })).toBeInTheDocument()
      expect(screen.getByRole("button", { name: "Add language" })).toBeInTheDocument()
    })

    it("removes a language when its X button is clicked", () => {
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()

      // Remove language buttons have aria-label="Remove language"; first one removes "Common"
      const removeLangButtons = screen.getAllByRole("button", { name: /remove language/i })
      fireEvent.click(removeLangButtons[0])
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))

      const updatedLanguages = onUpdate.mock.calls[0][0].languages
      expect(updatedLanguages).not.toContain("Common")
      expect(updatedLanguages).toContain("Elvish")
    })
  })

  describe("edit mode — other proficiencies", () => {
    it("adds a proficiency via the add button", () => {
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()

      const profInput = screen.getByPlaceholderText(/add proficiency/i)
      fireEvent.input(profInput, { target: { value: "Thieves' Tools" } })
      fireEvent.click(within(profInput.parentElement!).getByRole("button"))
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))

      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          otherProficiencies: expect.arrayContaining(["Smith's Tools", "Thieves' Tools"]),
        })
      )
    })
  })

  describe("cancel and save", () => {
    it("cancel does not call onUpdate", () => {
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()
      fireEvent.click(screen.getByRole("button", { name: /cancel/i }))
      expect(onUpdate).not.toHaveBeenCalled()
    })

    it("cancel restores view mode", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      clickEditButton()
      fireEvent.click(screen.getByRole("button", { name: /cancel/i }))
      // Back in view mode: the toggle chips are gone
      expect(screen.queryByTestId("skill-proficient-perception")).not.toBeInTheDocument()
      expect(screen.queryByTestId("saving-throw-strength")).not.toBeInTheDocument()
      // Languages still visible
      expect(screen.getByText("Common")).toBeInTheDocument()
    })

    it("save calls onUpdate with updated character", () => {
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledTimes(1)
    })

    it("persists edits on Ctrl+S without leaving edit mode", () => {
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()
      const perceptionProf = screen.getByTestId("skill-proficient-perception")
      fireEvent.click(perceptionProf)
      fireEvent.keyDown(perceptionProf, { key: "s", ctrlKey: true })
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          skills: expect.objectContaining({
            perception: expect.objectContaining({ proficient: true }),
          }),
        })
      )
      expect(screen.getByRole("button", { name: /save changes/i })).toBeInTheDocument()
    })
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  it("has no accessibility violations in edit mode", async () => {
    const { container } = render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
    clickEditButton()
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  describe("calculation tooltips", () => {
    // 27 focusable tooltip triggers total: 6 saving throws + 18 skills + 3 passive senses.

    beforeEach(() => cleanupPortals())

    it("renders 27 focusable tooltip triggers in view mode (6 saves + 18 skills + 3 senses)", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getAllByRole("group")).toHaveLength(27)
    })

    it("names each saving throw and skill trigger by what it is, not just its bare modifier", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(savingThrowTrigger("strength")).toHaveAccessibleName("Strength saving throw +6")
      expect(skillTrigger("stealth")).toHaveAccessibleName(`Stealth ${screen.getByTestId("skill-modifier-stealth").textContent}`)
    })

    it("shows ability mod + proficiency bonus for a proficient saving throw", async () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      // STR is proficient: Str +3 + Prof +3 = +6
      fireEvent.focus(savingThrowTrigger("strength"))
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("+3 (Str) + 3 (Prof)")
    })

    it("shows only ability modifier for a non-proficient saving throw", async () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      // DEX is not proficient: just Dex +2
      fireEvent.focus(savingThrowTrigger("dexterity"))
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("+2 (Dex)")
      expect(screen.getByRole("tooltip").textContent).not.toContain("Prof")
    })

    it("shows expertise bonus in skill modifier tooltip", async () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      // Stealth: Dex +2 + Prof +3 + Exp +3 = +8
      fireEvent.focus(skillTrigger("stealth"))
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("+2 (Dex) + 3 (Prof) + 3 (Exp)")
    })

    it("shows only ability modifier for a skill with no proficiency", async () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      // Acrobatics: Dex +2 (no proficiency in makeCharacter)
      fireEvent.focus(skillTrigger("acrobatics"))
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("+2 (Dex)")
      expect(screen.getByRole("tooltip").textContent).not.toContain("Prof")
    })

    it("shows passive skill formula in the senses section tooltip", async () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      // Passive Perception: Wis 8 → -1, no prof → 10 + (-1) = 9
      fireEvent.focus(passiveTrigger("Passive Perception"))
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("10 - 1 (Wis)")
    })
  })

  describe("calculated passive values", () => {
    beforeEach(() => cleanupPortals())

    function makeDistinctPassivesCharacter(overrides: Partial<Character> = {}) {
      return makeCharacter({
        abilityScores: { ...createDefaultCharacter().abilityScores, wisdom: 14, intelligence: 16 },
        skills: {
          ...createDefaultCharacter().skills,
          perception: { proficient: true, expertise: false },
          insight: { proficient: false, expertise: false },
          investigation: { proficient: true, expertise: true },
        },
        level: 1,
        proficiencyBonus: 2,
        ...overrides,
      })
    }

    it("shows passive values as read-only text in edit mode when flags are true (default)", () => {
      // Wis 14 (+2), Int 16 (+3), prof +2
      // Perception: proficient → 10 + 2 + 2 = 14
      // Insight: no proficiency → 10 + 2 = 12
      // Investigation: proficient + expertise → 10 + 3 + 2 + 2 = 17
      render(() => <SkillsProficienciesModule character={makeDistinctPassivesCharacter()} onUpdate={vi.fn()} />)
      clickEditButton()
      expect(screen.getByText("14")).toBeInTheDocument()
      expect(screen.getByText("12")).toBeInTheDocument()
      expect(screen.getByText("17")).toBeInTheDocument()
      const values = screen.queryAllByRole("spinbutton").map((s) => (s as HTMLInputElement).value)
      expect(values).not.toContain("14")
      expect(values).not.toContain("12")
      expect(values).not.toContain("17")
    })

    it("shows a NumericInput for each passive field when its flag is false", () => {
      render(() => (
        <SkillsProficienciesModule
          character={makeCharacter({
            useCalculatedPassivePerception: false, passivePerception: 11,
            useCalculatedPassiveInsight: false, passiveInsight: 13,
            useCalculatedPassiveInvestigation: false, passiveInvestigation: 15,
          })}
          onUpdate={vi.fn()}
        />
      ))
      clickEditButton()
      const values = screen.getAllByRole("spinbutton").map((s) => (s as HTMLInputElement).value)
      expect(values).toContain("11")
      expect(values).toContain("13")
      expect(values).toContain("15")
    })

    it("saves manually entered passivePerception when its flag is false", () => {
      const onUpdate = vi.fn()
      render(() => (
        <SkillsProficienciesModule
          character={makeCharacter({ useCalculatedPassivePerception: false, passivePerception: 11 })}
          onUpdate={onUpdate}
        />
      ))
      clickEditButton()
      const ppInput = screen.getAllByRole("spinbutton").find(
        (s) => (s as HTMLInputElement).value === "11"
      )!
      fireEvent.input(ppInput, { target: { value: "18" } })
      fireEvent.blur(ppInput)
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ passivePerception: 18 }))
    })

    it("saves manually entered passiveInsight and passiveInvestigation when their flags are false", () => {
      const onUpdate = vi.fn()
      render(() => (
        <SkillsProficienciesModule
          character={makeCharacter({
            useCalculatedPassiveInsight: false, passiveInsight: 13,
            useCalculatedPassiveInvestigation: false, passiveInvestigation: 15,
          })}
          onUpdate={onUpdate}
        />
      ))
      clickEditButton()
      const insightInput = screen.getAllByRole("spinbutton").find(
        (s) => (s as HTMLInputElement).value === "13"
      )!
      const investigationInput = screen.getAllByRole("spinbutton").find(
        (s) => (s as HTMLInputElement).value === "15"
      )!
      fireEvent.input(insightInput, { target: { value: "19" } })
      fireEvent.blur(insightInput)
      fireEvent.input(investigationInput, { target: { value: "20" } })
      fireEvent.blur(investigationInput)
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ passiveInsight: 19, passiveInvestigation: 20 }))
    })

    it("shows manual passive values in view mode when their flags are false", () => {
      render(() => (
        <SkillsProficienciesModule
          character={makeCharacter({
            useCalculatedPassivePerception: false, passivePerception: 11,
            useCalculatedPassiveInsight: false, passiveInsight: 13,
            useCalculatedPassiveInvestigation: false, passiveInvestigation: 15,
          })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText("11")).toBeInTheDocument()
      expect(screen.getByText("13")).toBeInTheDocument()
      expect(screen.getByText("15")).toBeInTheDocument()
    })

    it("shows 'Custom' tooltip in view mode when a passive flag is false", async () => {
      render(() => (
        <SkillsProficienciesModule
          character={makeCharacter({ useCalculatedPassiveInsight: false })}
          onUpdate={vi.fn()}
        />
      ))
      fireEvent.focus(passiveTrigger("Passive Insight"))
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("Custom")
    })
  })

  describe("item modifiers", () => {
    beforeEach(() => cleanupPortals())

    it("reflects a per-ability saving throw item bonus", () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { savingThrows: { strength: 1 } } })],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      // STR 16 -> +3, Prof +3, Item +1 -> +7
      const expected = formatModifier(getSavingThrowModifier(16, 3, true, 1))
      expect(screen.getAllByText(expected).length).toBeGreaterThan(0)
    })

    it("ignores an inactive item's saving throw bonus", () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ requiresAttunement: true, attuned: false, modifiers: { savingThrows: { strength: 1 } } })],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      // No bonus applied: STR 16 -> +3, Prof +3 -> +6
      const expected = formatModifier(getSavingThrowModifier(16, 3, true))
      expect(screen.getAllByText(expected).length).toBeGreaterThan(0)
    })

    it("cascades an ability-score item bonus into the saving throw", () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { abilityScores: { strength: 2 } } })],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      // effective STR 18 -> +4, Prof +3 -> +7
      const expected = formatModifier(getSavingThrowModifier(18, 3, true))
      expect(screen.getAllByText(expected).length).toBeGreaterThan(0)
    })

    it("cascades an ability-score item bonus into a skill modifier", () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { abilityScores: { dexterity: 2 } } })],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      // Stealth: effective DEX 16 -> +3, Prof +3, Exp +3 -> +9
      const expected = formatModifier(getSkillModifier(16, 3, true, true))
      expect(screen.getAllByText(expected).length).toBeGreaterThan(0)
    })

    it("cascades an ability-score item bonus into passive perception", async () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { abilityScores: { wisdom: 2 } } })],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      // effective WIS 10 -> +0, not proficient -> passive = 10
      fireEvent.focus(passiveTrigger("Passive Perception"))
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("10 + 0 (Wis)")
    })
  })

  describe("senses", () => {
    beforeEach(() => cleanupPortals())

    it("shows an active item's darkvision bonus", () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { senses: { darkvision: 60 } } })],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      expect(screen.getByText("60 ft")).toBeInTheDocument()
    })

    it("ignores character.senses entirely, even when set", () => {
      const character = makeCharacter({
        senses: { darkvision: 30 },
        equipment: [makeMagicItem({ modifiers: { senses: { darkvision: 60 } } })],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      expect(screen.getByText("60 ft")).toBeInTheDocument()
    })

    it("adds a feature-granted darkvision bonus alongside the item bonus", () => {
      const feature = {
        id: "feature-1", name: "Darkvision", description: "", source: "species-trait" as const,
        levelEffects: [{ level: 1, effects: { senses: { darkvision: 60 } } }],
      }
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { senses: { darkvision: 10 } } })],
        speciesTraits: [feature],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      expect(screen.getByText("70 ft")).toBeInTheDocument()
    })

    it("does not show always-visible item/feature bonus text next to a sense value", () => {
      const feature = {
        id: "feature-1", name: "Darkvision", description: "", source: "species-trait" as const,
        levelEffects: [{ level: 1, effects: { senses: { darkvision: 60 } } }],
      }
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { senses: { darkvision: 10 } } })],
        speciesTraits: [feature],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      expect(screen.queryByText(/^\+?\d+ item$/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/^\+?\d+ feature$/i)).not.toBeInTheDocument()
    })

    it("names the granting item and feature in the sense's tooltip", async () => {
      const feature = {
        id: "feature-1", name: "Superior Darkvision", description: "", source: "species-trait" as const,
        levelEffects: [{ level: 1, effects: { senses: { darkvision: 60 } } }],
      }
      const character = makeCharacter({
        equipment: [makeMagicItem({ name: "Eyes of the Eagle", modifiers: { senses: { darkvision: 10 } } })],
        speciesTraits: [feature],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      const card = screen.getByText("Darkvision").closest('[data-sem="calculated-value"]')!
      const trigger = within(card as HTMLElement).getByRole("group")
      fireEvent.focus(trigger)
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("+ 10 (Eyes of the Eagle) + 60 (Superior Darkvision Species Trait)")
    })

    it("names both features when two different features each grant the same sense", async () => {
      const featureA = {
        id: "feature-1", name: "Keen Senses", description: "", source: "species-trait" as const,
        levelEffects: [{ level: 1, effects: { senses: { darkvision: 30 } } }],
      }
      const featureB = {
        id: "feature-2", name: "Devil's Sight", description: "", source: "feat" as const,
        levelEffects: [{ level: 1, effects: { senses: { darkvision: 60 } } }],
      }
      const character = makeCharacter({ speciesTraits: [featureA], feats: [featureB] })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      const card = screen.getByText("Darkvision").closest('[data-sem="calculated-value"]')!
      const trigger = within(card as HTMLElement).getByRole("group")
      fireEvent.focus(trigger)
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("+ 30 (Keen Senses Species Trait) + 60 (Devil's Sight Feat)")
    })

    it("names both items when two different items each grant the same sense", async () => {
      const character = makeCharacter({
        equipment: [
          makeMagicItem({ id: "item-1", name: "Eyes of the Eagle", modifiers: { senses: { darkvision: 30 } } }),
          makeMagicItem({ id: "item-2", name: "Goggles of Night", modifiers: { senses: { darkvision: 60 } } }),
        ],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      const card = screen.getByText("Darkvision").closest('[data-sem="calculated-value"]')!
      const trigger = within(card as HTMLElement).getByRole("group")
      fireEvent.focus(trigger)
      await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument())
      expect(screen.getByRole("tooltip")).toHaveTextContent("+ 30 (Eyes of the Eagle) + 60 (Goggles of Night)")
    })

    it("persists a manual sense override on save", () => {
      const onUpdate = vi.fn()
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { senses: { darkvision: 30 } } })],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={onUpdate} />)
      clickEditButton()
      fireEvent.click(screen.getByRole("button", { name: /use custom darkvision/i }))
      const overrideInput = screen.getByRole("spinbutton", { name: /^darkvision$/i })
      fireEvent.input(overrideInput, { target: { value: "120" } })
      fireEvent.blur(overrideInput)
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          senses: expect.objectContaining({ darkvision: 120 }),
          useCalculatedSenses: expect.objectContaining({ darkvision: false }),
        })
      )
    })
  })

  describe("damage resistances / immunities / vulnerabilities", () => {
    it("shows the character's own resistance and an item-granted one as distinct badges", () => {
      const character = makeCharacter({
        damageResistances: ["Cold"],
        equipment: [makeMagicItem({ modifiers: { resistances: ["Fire"] } })],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      expect(screen.getByText("Cold")).toBeInTheDocument()
      expect(screen.getByText("Fire")).toBeInTheDocument()
    })

    it("adds a resistance by picking a damage type from the Add menu", async () => {
      const user = userEvent.setup()
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()
      await user.click(screen.getByRole("button", { name: "Add resistance" }))
      await waitFor(() => expect(screen.getByRole("menuitem", { name: "Necrotic" })).toBeInTheDocument())
      await user.click(screen.getByRole("menuitem", { name: "Necrotic" }))
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ damageResistances: expect.arrayContaining(["Necrotic"]) })
      )
    })

    it("offers the rules list first — the free-text input stays hidden until Custom… is picked", () => {
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      clickEditButton()
      expect(screen.queryByRole("textbox", { name: "New resistance" })).not.toBeInTheDocument()
      expect(screen.queryByRole("textbox", { name: "New immunity" })).not.toBeInTheDocument()
      expect(screen.queryByRole("textbox", { name: "New vulnerability" })).not.toBeInTheDocument()
    })

    it.each([
      ["resistance", "damageResistances"],
      ["immunity", "damageImmunities"],
      ["vulnerability", "damageVulnerabilities"],
    ] as const)("adds a custom %s that is not in the rules list, through Custom…", async (itemLabel, field) => {
      const user = userEvent.setup()
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={makeCharacter()} onUpdate={onUpdate} />)
      clickEditButton()
      await user.click(screen.getByRole("button", { name: `Add ${itemLabel}` }))
      await waitFor(() => expect(screen.getByRole("menuitem", { name: "Custom…" })).toBeInTheDocument())
      await user.click(screen.getByRole("menuitem", { name: "Custom…" }))
      await user.type(await screen.findByRole("textbox", { name: `New ${itemLabel}` }), "Nonmagical Bludgeoning{Enter}")
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ [field]: ["Nonmagical Bludgeoning"] }))
    })

    it("keeps a previously typed off-list resistance, still removable", () => {
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={makeCharacter({ damageResistances: ["Homebrew Ooze"] })} onUpdate={onUpdate} />)
      expect(screen.getByText("Homebrew Ooze")).toBeInTheDocument()
      clickEditButton()
      fireEvent.click(screen.getByRole("button", { name: "Remove resistance Homebrew Ooze" }))
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ damageResistances: [] }))
    })

    it("shows a feature-granted resistance, tooltipped with the granting feature", async () => {
      const feature = {
        id: "feature-1", name: "Dwarven Resilience", description: "", source: "species-trait" as const,
        levelEffects: [{ level: 1, effects: { resistances: ["Poison"] } }],
      }
      const character = makeCharacter({ damageResistances: [], speciesTraits: [feature] })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      await expectTapTooltip(screen.getByText("Poison"), "Granted by Dwarven Resilience Species Trait — edit in Features")
    })
  })

  describe("granted languages and proficiencies", () => {
    it("shows an item-granted language alongside the character's own languages", () => {
      const character = makeCharacter({
        equipment: [makeMagicItem({ modifiers: { languages: ["Auran"] } })],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      expect(screen.getByText("Common")).toBeInTheDocument()
      expect(screen.getByText("Auran")).toBeInTheDocument()
    })

    it("does not duplicate a granted language the character already knows", () => {
      const character = makeCharacter({
        languages: ["Common", "Elvish"],
        equipment: [makeMagicItem({ modifiers: { languages: ["Elvish"] } })],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      expect(screen.getAllByText("Elvish").length).toBe(1)
    })

    it("tooltips an equipment-granted proficiency as granted by equipment", async () => {
      const character = makeCharacter({
        otherProficiencies: [],
        equipment: [makeMagicItem({ modifiers: { proficiencies: ["Herbalism Kit"] } })],
      })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      await expectTapTooltip(screen.getByText("Herbalism Kit"), "Granted by equipment")
    })

    it("tooltips a Class-Feature-granted proficiency, naming the feature and pointing to Features", async () => {
      const feature = {
        id: "feature-1", name: "Martial Training", description: "", source: "class-feature" as const,
        levelEffects: [{ level: 1, effects: { otherProficiencies: ["Light Armor"] } }],
      }
      const character = makeCharacter({ otherProficiencies: [], classFeatures: [feature] })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      await expectTapTooltip(screen.getByText("Light Armor"), "Granted by Martial Training Class Feature — edit in Features")
    })

    it("shows a feature-granted language, tooltipped with the granting feature", async () => {
      const feature = {
        id: "feature-1", name: "Draconic Ancestry", description: "", source: "species-trait" as const,
        levelEffects: [{ level: 1, effects: { languages: ["Draconic"] } }],
      }
      const character = makeCharacter({ speciesTraits: [feature] })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      await expectTapTooltip(screen.getByText("Draconic"), "Granted by Draconic Ancestry Species Trait — edit in Features")
    })
  })

  describe("feature-granted saving throw and skill proficiencies", () => {
    function makeFeature(overrides: Partial<Feature> = {}) {
      return {
        id: "feature-1",
        name: "Divine Sense",
        description: "",
        source: "class-feature" as const,
        ...overrides,
      }
    }

    it("shows a locked, pressed saving throw chip when a feature grants it", () => {
      const feature = makeFeature({ levelEffects: [{ level: 1, effects: { savingThrowProficiencies: ["dexterity"] } }] })
      const character = makeCharacter({ classFeatures: [feature], level: 1 })
      const onUpdate = vi.fn()
      render(() => <SkillsProficienciesModule character={character} onUpdate={onUpdate} />)
      clickEditButton()

      const dexSave = screen.getByTestId("saving-throw-dexterity")
      expect(dexSave).toHaveAttribute("aria-pressed", "true")
      expect(dexSave).toHaveAttribute("aria-disabled", "true")
      fireEvent.click(dexSave)
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ savingThrows: expect.objectContaining({ dexterity: false }) })
      )
    })

    it("names the granting feature when a locked saving throw chip is tapped, but not for an unlocked chip", async () => {
      const feature = makeFeature({ levelEffects: [{ level: 1, effects: { savingThrowProficiencies: ["dexterity"] } }] })
      render(() => <SkillsProficienciesModule character={makeCharacter({ classFeatures: [feature], level: 1 })} onUpdate={vi.fn()} />)
      clickEditButton()

      cleanupPortals()
      fireEvent.click(screen.getByTestId("saving-throw-strength"))
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument()

      await expectTapTooltip(screen.getByTestId("saving-throw-dexterity"), /^Granted by /)
    })

    it("does not lock a saving throw when the granting feature's level requirement is unmet", () => {
      const feature = makeFeature({ levelEffects: [{ level: 10, effects: { savingThrowProficiencies: ["dexterity"] } }] })
      const character = makeCharacter({ classFeatures: [feature], level: 1 })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      clickEditButton()

      const dexSave = screen.getByTestId("saving-throw-dexterity")
      expect(dexSave).toHaveAttribute("aria-pressed", "false")
      expect(dexSave).not.toHaveAttribute("aria-disabled")
    })

    it("shows a locked, pressed Prof chip for a feature-granted skill", () => {
      const feature = makeFeature({ levelEffects: [{ level: 1, effects: { skillProficiencies: [{ skill: "perception" }] } }] })
      const character = makeCharacter({ classFeatures: [feature], level: 1 })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      clickEditButton()

      const perceptionProf = screen.getByTestId("skill-proficient-perception")
      expect(perceptionProf).toHaveAttribute("aria-pressed", "true")
      expect(perceptionProf).toHaveAttribute("aria-disabled", "true")
    })

    it("does not show a Granted badge in the view for a feature-granted skill (still shows Prof)", () => {
      const feature = makeFeature({ name: "Keen Senses", levelEffects: [{ level: 1, effects: { skillProficiencies: [{ skill: "perception" }] } }] })
      const character = makeCharacter({ classFeatures: [feature], level: 1 })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      expect(screen.queryByText("Granted")).not.toBeInTheDocument()
      expect(screen.getAllByText("Prof").length).toBeGreaterThan(0)
    })

    it("does not show a Granted badge in the view for a feature-granted saving throw (still shows Prof)", () => {
      const feature = makeFeature({ name: "Divine Sense", levelEffects: [{ level: 1, effects: { savingThrowProficiencies: ["dexterity"] } }] })
      const character = makeCharacter({ classFeatures: [feature], level: 1 })
      render(() => <SkillsProficienciesModule character={character} onUpdate={vi.fn()} />)
      expect(screen.queryByText("Granted")).not.toBeInTheDocument()
      expect(screen.getAllByText("Prof").length).toBeGreaterThan(0)
    })
  })
})

// Regression: Save wrote back a copy of the whole character taken when editing began, so it undid
// changes other modules saved while this one was being edited
describe("SkillsProficienciesModule — changes saved elsewhere while editing", () => {
  it("keeps them when Save is clicked", () => {
    const [character, setCharacter] = createStore<Character>(makeCharacter())
    const onUpdate = vi.fn()
    render(() => <SkillsProficienciesModule character={character} onUpdate={onUpdate} />)
    clickEditButton()
    fireEvent.click(screen.getByTestId("skill-proficient-perception"))
    setCharacter("hitPoints", "current", 3)
    setCharacter("conditions", ["Prone"])
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
    expect(onUpdate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      skills: expect.objectContaining({ perception: expect.objectContaining({ proficient: true }) }),
      hitPoints: expect.objectContaining({ current: 3 }),
      conditions: ["Prone"],
    }))
  })
})
