import { axe } from "vitest-axe"
import { createStore } from "solid-js/store"

import { CharacterBasicInfoModule } from "@/components/character-basic-info-module"
import { createDefaultCharacter } from "@/lib/character-types"
import type { Character } from "@/lib/character-types"
import { ReadOnlyProvider } from "@/lib/read-only-context"

import { cleanup, cleanupPortals, render, screen, fireEvent, within } from "../test-utils"

const emptyCharacter = createDefaultCharacter()

const populatedCharacter = {
  ...emptyCharacter,
  name: "Aragorn",
  pronouns: "he/him",
  level: 10,
  race: "Human",
  class: "Ranger",
  background: "Outlander",
  alignment: "Chaotic Good",
  experiencePoints: 64000,
}

const char2014 = { ...emptyCharacter, edition: "2014" as const }
const char2024 = { ...emptyCharacter, edition: "2024" as const, subclass: "Champion" }

function clickEditButton() {
  fireEvent.click(screen.getByRole("button", { name: /edit/i }))
}

describe("CharacterBasicInfoModule", () => {
  describe("view mode", () => {
    it("shows 'Unnamed Character' when name is empty", () => {
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={vi.fn()} />)
      expect(screen.getByText("Unnamed Character")).toBeInTheDocument()
    })

    it("shows populated character values", () => {
      render(() => <CharacterBasicInfoModule character={populatedCharacter} onUpdate={vi.fn()} />)
      expect(screen.getByText("Aragorn")).toBeInTheDocument()
      expect(screen.getByTestId("pronouns-value")).toHaveTextContent("he/him")
      expect(screen.getByText("Human")).toBeInTheDocument()
      expect(screen.getByText("Ranger")).toBeInTheDocument()
      expect(screen.getByText("Outlander")).toBeInTheDocument()
      expect(screen.getByText("Chaotic Good")).toBeInTheDocument()
      expect(screen.getByText(/64,000 XP/)).toBeInTheDocument()
    })

    it("shows level", () => {
      render(() => <CharacterBasicInfoModule character={populatedCharacter} onUpdate={vi.fn()} />)
      expect(screen.getByText("10")).toBeInTheDocument()
    })

    it("shows 'Not specified' for unset optional fields", () => {
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={vi.fn()} />)
      expect(screen.getAllByText("Not specified").length).toBeGreaterThan(0)
    })

    it("shows 'Not specified' for a character saved before pronouns existed", () => {
      render(() => <CharacterBasicInfoModule character={{ ...populatedCharacter, pronouns: undefined }} onUpdate={vi.fn()} />)
      expect(screen.getByTestId("pronouns-value")).toHaveTextContent("Not specified")
    })

  })

  describe("edit mode", () => {
    it("shows name input when edit button is clicked", () => {
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={vi.fn()} />)
      clickEditButton()
      expect(screen.getByLabelText(/character name/i)).toBeInTheDocument()
    })

    it("names the Class combobox via its visible label", () => {
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={vi.fn()} />)
      clickEditButton()
      expect(screen.getByRole("combobox", { name: "Class" })).toBeInTheDocument()
    })

    it("shows save and cancel buttons in the header when editing", () => {
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={vi.fn()} />)
      clickEditButton()
      expect(screen.getByRole("button", { name: /save changes/i })).toBeInTheDocument()
      expect(screen.getByRole("button", { name: /cancel/i })).toBeInTheDocument()
    })

    it("calls onUpdate with updated name on save", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={onUpdate} />)
      clickEditButton()
      fireEvent.input(screen.getByLabelText(/character name/i), {
        target: { value: "Legolas" },
      })
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Legolas" })
      )
    })

    it("calls onUpdate with updated pronouns on save", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={onUpdate} />)
      clickEditButton()
      fireEvent.input(screen.getByLabelText("Pronouns"), { target: { value: "she/her" } })
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ pronouns: "she/her" }))
    })

    it("calls onUpdate with updated level on save", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={onUpdate} />)
      clickEditButton()
      const levelInput = screen.getByLabelText(/^level$/i)
      fireEvent.input(levelInput, { target: { value: "5" } })
      fireEvent.blur(levelInput)
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ level: 5 })
      )
    })

    describe("current HP on a level change", () => {
      // The default Hit Points feature: d8, CON 10 → 8 HP at level 1 and 5 more for each level after
      function saveLevel(character: Character, level: number) {
        const onUpdate = vi.fn()
        render(() => <CharacterBasicInfoModule character={character} onUpdate={onUpdate} />)
        clickEditButton()
        const levelInput = screen.getByLabelText(/^level$/i)
        fireEvent.input(levelInput, { target: { value: String(level) } })
        fireEvent.blur(levelInput)
        fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
        return onUpdate.mock.calls[0][0] as Character
      }

      it("gains the maximum HP the new level adds when maximum HP is calculated", () => {
        const wounded = { ...createDefaultCharacter(), hitPoints: { current: 6, maximum: 8, temporary: 0 } }
        expect(saveLevel(wounded, 3).hitPoints.current).toBe(16)
      })

      it("loses the maximum HP a lower level takes away", () => {
        const character = { ...createDefaultCharacter(), level: 3, hitPoints: { current: 18, maximum: 18, temporary: 0 } }
        expect(saveLevel(character, 2).hitPoints.current).toBe(13)
      })

      it("keeps current HP when maximum HP is custom", () => {
        const character = { ...createDefaultCharacter(), useCalculatedMaximumHp: false, hitPoints: { current: 6, maximum: 8, temporary: 0 } }
        expect(saveLevel(character, 3).hitPoints.current).toBe(6)
      })
    })

    it("persists edits on Ctrl+S without leaving edit mode", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={onUpdate} />)
      clickEditButton()
      const nameInput = screen.getByLabelText(/character name/i)
      fireEvent.input(nameInput, { target: { value: "Legolas" } })
      fireEvent.keyDown(nameInput, { key: "s", ctrlKey: true })
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Legolas" })
      )
      expect(screen.getByRole("button", { name: /save changes/i })).toBeInTheDocument()
    })

    it("does not call onUpdate when cancel is clicked", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={onUpdate} />)
      clickEditButton()
      fireEvent.input(screen.getByLabelText(/character name/i), {
        target: { value: "Gimli" },
      })
      fireEvent.click(screen.getByRole("button", { name: /cancel/i }))
      expect(onUpdate).not.toHaveBeenCalled()
    })

    it("reverts to original name after cancel", () => {
      render(() => <CharacterBasicInfoModule character={populatedCharacter} onUpdate={vi.fn()} />)
      clickEditButton()
      fireEvent.input(screen.getByLabelText(/character name/i), {
        target: { value: "Changed" },
      })
      fireEvent.click(screen.getByRole("button", { name: /cancel/i }))
      expect(screen.getByText("Aragorn")).toBeInTheDocument()
    })

    it("returns to view mode after save", () => {
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={vi.fn()} />)
      clickEditButton()
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(screen.queryByLabelText(/character name/i)).not.toBeInTheDocument()
    })

    it("returns to view mode after cancel", () => {
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={vi.fn()} />)
      clickEditButton()
      fireEvent.click(screen.getByRole("button", { name: /cancel/i }))
      expect(screen.queryByLabelText(/character name/i)).not.toBeInTheDocument()
    })
  })

  describe("Level Up", () => {
    afterEach(() => {
      cleanup()
      cleanupPortals()
    })

    // A level up is saved at once, apart from the form
    it("is in the module's header, before its edit controls, in view and edit mode alike", () => {
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={vi.fn()} />)
      const levelUp = () => screen.getByRole("button", { name: "Level Up" })
      const content = () => screen.getByTestId("character-basic-info-module-content")
      const comesBefore = (control: HTMLElement) => (levelUp().compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0

      expect(levelUp()).toBeEnabled()
      expect(content()).not.toContainElement(levelUp())
      expect(comesBefore(screen.getByTestId("character-basic-info-module-edit"))).toBe(true)

      clickEditButton()
      expect(levelUp()).toBeEnabled()
      expect(content()).not.toContainElement(levelUp())
      expect(comesBefore(screen.getByTestId("character-basic-info-module-cancel"))).toBe(true)
    })

    it("opens the Level Up modal from view mode", () => {
      render(() => <CharacterBasicInfoModule character={{ ...emptyCharacter, level: 3 }} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByTestId("level-up-button"))
      expect(within(screen.getByRole("dialog", { name: "Level Up" })).getByLabelText("New Level")).toHaveValue(4)
    })

    it("is disabled at level 20", () => {
      render(() => <CharacterBasicInfoModule character={{ ...emptyCharacter, level: 20 }} onUpdate={vi.fn()} />)
      clickEditButton()
      expect(screen.getByTestId("level-up-button")).toBeDisabled()
    })

    it("opens the Level Up modal at the next level", () => {
      render(() => <CharacterBasicInfoModule character={{ ...emptyCharacter, level: 3 }} onUpdate={vi.fn()} />)
      clickEditButton()
      fireEvent.click(screen.getByTestId("level-up-button"))
      expect(within(screen.getByRole("dialog", { name: "Level Up" })).getByLabelText("New Level")).toHaveValue(4)
    })

    it("saves the level up at once and shows the new level in the form, keeping its other edits", () => {
      const [character, setCharacter] = createStore<Character>({ ...emptyCharacter, level: 3, name: "Aria" })
      const onUpdate = vi.fn((updated: Character) => setCharacter(updated))
      render(() => <CharacterBasicInfoModule character={character} onUpdate={onUpdate} />)
      clickEditButton()
      fireEvent.input(screen.getByLabelText(/character name/i), { target: { value: "Strider" } })
      fireEvent.click(screen.getByTestId("level-up-button"))
      fireEvent.click(screen.getByTestId("level-up-confirm-button"))

      expect(onUpdate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ level: 4, name: "Aria" }))
      expect(screen.getByLabelText(/^level$/i)).toHaveValue(4)
      expect(screen.getByLabelText(/character name/i)).toHaveValue("Strider")

      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ level: 4, name: "Strider" }))
    })
  })

  describe("race vs species label", () => {
    it("shows 'Race' label in 2014 mode", () => {
      render(() => <CharacterBasicInfoModule character={char2014} onUpdate={vi.fn()} />)
      expect(screen.getByText("Race")).toBeInTheDocument()
    })

    it("shows 'Species' label in 2024 mode", () => {
      render(() => <CharacterBasicInfoModule character={char2024} onUpdate={vi.fn()} />)
      expect(screen.getByText("Species")).toBeInTheDocument()
    })
  })

  describe("subclass (2024 only)", () => {
    it("shows subclass value in 2024 view mode", () => {
      render(() => <CharacterBasicInfoModule character={char2024} onUpdate={vi.fn()} />)
      expect(screen.getByText("Champion")).toBeInTheDocument()
    })

    it("shows 'Not specified' for empty subclass in 2024 mode", () => {
      render(() => <CharacterBasicInfoModule character={{ ...emptyCharacter, edition: "2024" }} onUpdate={vi.fn()} />)
      // There will be multiple "Not specified" entries; subclass is one of them
      expect(screen.getAllByText("Not specified").length).toBeGreaterThan(0)
    })

    it("does not render subclass section in 2014 mode", () => {
      render(() => <CharacterBasicInfoModule character={char2014} onUpdate={vi.fn()} />)
      expect(screen.queryByText("Subclass")).not.toBeInTheDocument()
    })

    it("shows subclass input in edit mode for 2024", () => {
      render(() => <CharacterBasicInfoModule character={char2024} onUpdate={vi.fn()} />)
      clickEditButton()
      expect(screen.getByLabelText(/subclass/i)).toBeInTheDocument()
    })

    it("saves updated subclass on save", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterBasicInfoModule character={char2024} onUpdate={onUpdate} />)
      clickEditButton()
      fireEvent.input(screen.getByLabelText(/subclass/i), { target: { value: "Battlemaster" } })
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ subclass: "Battlemaster" }))
    })
  })

  // Size comes from the character's species: it is a Species Trait, set on the Features tab
  it("does not show Size, in either edition", () => {
    for (const character of [char2014, char2024]) {
      render(() => <CharacterBasicInfoModule character={character} onUpdate={vi.fn()} />)
      expect(screen.queryByText("Size")).not.toBeInTheDocument()
      clickEditButton()
      expect(screen.queryByText("Size")).not.toBeInTheDocument()
      cleanup()
    }
  })

  describe("combobox fields", () => {
    it("saves a custom race value typed into the race combobox", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={onUpdate} />)
      clickEditButton()
      const inputs = screen.getAllByRole("combobox")
      const raceInput = inputs.find((el) => (el as HTMLInputElement).placeholder?.match(/race|species/i))!
      fireEvent.focus(raceInput)
      fireEvent.input(raceInput, { target: { value: "Warforged" } })
      fireEvent.blur(raceInput)
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ race: "Warforged" }))
    })

    it("saves a custom class value typed into the class combobox", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={onUpdate} />)
      clickEditButton()
      const inputs = screen.getAllByRole("combobox")
      const classInput = inputs.find((el) => (el as HTMLInputElement).placeholder?.match(/class/i))!
      fireEvent.focus(classInput)
      fireEvent.input(classInput, { target: { value: "Mystic" } })
      fireEvent.blur(classInput)
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ class: "Mystic" }))
    })

    it("saves a predefined race option selected from the dropdown", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={onUpdate} />)
      clickEditButton()
      const inputs = screen.getAllByRole("combobox")
      const raceInput = inputs.find((el) => (el as HTMLInputElement).placeholder?.match(/race|species/i))!
      fireEvent.focus(raceInput)
      fireEvent.click(screen.getByRole("option", { name: "Elf" }))
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ race: "Elf" }))
    })
  })

  describe("XP field in edit mode", () => {
    it("calls onUpdate with updated experiencePoints when XP changes", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={onUpdate} />)
      clickEditButton()
      const xpInput = screen.getByLabelText(/experience points/i)
      fireEvent.input(xpInput, { target: { value: "6500" } })
      fireEvent.blur(xpInput)
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ experiencePoints: 6500 })
      )
    })
  })

  describe("alignment selection", () => {
    it("calls onUpdate with updated alignment when an alignment option is selected", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={onUpdate} />)
      clickEditButton()
      fireEvent.click(screen.getByRole("combobox", { name: "Alignment" }))
      fireEvent.click(screen.getByRole("option", { name: "Chaotic Good" }))
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ alignment: "Chaotic Good" })
      )
    })
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <CharacterBasicInfoModule character={emptyCharacter} onUpdate={vi.fn()} />)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  describe("readOnly mode", () => {

    it("still renders the character name display", () => {
      render(() => (
        <ReadOnlyProvider value={() => true}>
          <CharacterBasicInfoModule character={populatedCharacter} onUpdate={vi.fn()} />
        </ReadOnlyProvider>
      ))
      expect(screen.getByText("Aragorn")).toBeInTheDocument()
    })

    it("does not render the Edit button", () => {
      render(() => (
        <ReadOnlyProvider value={() => true}>
          <CharacterBasicInfoModule character={emptyCharacter} onUpdate={vi.fn()} />
        </ReadOnlyProvider>
      ))
      expect(screen.queryByRole("button", { name: /edit/i })).not.toBeInTheDocument()
    })

    it("does not offer Level Up", () => {
      render(() => (
        <ReadOnlyProvider value={() => true}>
          <CharacterBasicInfoModule character={emptyCharacter} onUpdate={vi.fn()} />
        </ReadOnlyProvider>
      ))
      expect(screen.queryByTestId("level-up-button")).not.toBeInTheDocument()
    })
  })
})

// Regression: Save wrote back a copy of the whole character taken when editing began, so it undid
// changes other modules saved while this one was being edited
describe("CharacterBasicInfoModule — changes saved elsewhere while editing", () => {
  it("keeps them when Save is clicked", () => {
    const [character, setCharacter] = createStore<Character>({ ...populatedCharacter })
    const onUpdate = vi.fn()
    render(() => <CharacterBasicInfoModule character={character} onUpdate={onUpdate} />)
    clickEditButton()
    fireEvent.input(screen.getByLabelText(/character name/i), { target: { value: "Strider" } })
    setCharacter("hitPoints", "current", 3)
    setCharacter("conditions", ["Prone"])
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
    expect(onUpdate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      name: "Strider",
      level: 10,
      hitPoints: expect.objectContaining({ current: 3 }),
      conditions: ["Prone"],
    }))
  })
})
