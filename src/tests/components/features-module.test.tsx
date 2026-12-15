import { createSignal } from "solid-js"
import userEvent from "@testing-library/user-event"
import { axe } from "vitest-axe"

import { FeaturesModule, featureFromForm, featureToForm, defaultFeatureForm } from "@/components/features-module"
import { createDefaultCharacter } from "@/lib/character-types"
import type { Character, Feature, Spell } from "@/lib/character-types"
import { ReadOnlyProvider } from "@/lib/read-only-context"
import { preloadMarkdownEditor } from "@/components/ui/markdown-editor"

import { render, screen, fireEvent, within, waitFor, cleanupPortals, confirmClick, markdownOf, setMarkdown } from "../test-utils"

beforeAll(() => preloadMarkdownEditor())

// Opens a ChipListEditor's "+ Add" menu and picks one option (the menu renders in a portal).
async function pickFromAddMenu(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement, option: string) {
  await user.click(trigger)
  await waitFor(() => expect(screen.getByRole("menuitem", { name: option })).toBeInTheDocument())
  await user.click(screen.getByRole("menuitem", { name: option }))
}

function makeFeature(overrides: Partial<Feature> = {}): Feature {
  return {
    id: "feat-1",
    name: "Action Surge",
    description: "Once per turn, you can take an additional action.",
    source: "class-feature",
    ...overrides,
  }
}

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return { ...createDefaultCharacter(), ...overrides }
}

describe("FeaturesModule", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
  })

  describe("section heading and structure", () => {
    it("renders the section heading", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("Class Features, Species Traits, Background & Feats")).toBeInTheDocument()
    })

    it("renders the Class Features section header", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("Class Features")).toBeInTheDocument()
    })

    it("renders the Species Traits section header", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("Species Traits")).toBeInTheDocument()
    })

    it("renders the Feats section header", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("Feats")).toBeInTheDocument()
    })

    it("renders the Background section header", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("Background")).toBeInTheDocument()
    })

    it("renders Add buttons for each section", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByRole("button", { name: /add class feature/i })).toBeInTheDocument()
      expect(screen.getByRole("button", { name: /add species trait/i })).toBeInTheDocument()
      expect(screen.getByRole("button", { name: /add feat/i })).toBeInTheDocument()
      expect(screen.getByRole("button", { name: /add background feature/i })).toBeInTheDocument()
    })
  })

  describe("Background group", () => {
    it("adds a Background Feature and persists it under backgroundFeatures", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /add background feature/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Other Proficiency" }))
      fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Acolyte" } })
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          backgroundFeatures: expect.arrayContaining([
            expect.objectContaining({ name: "Acolyte", source: "background" }),
          ]),
        })
      )
    })

    it("shows an existing background feature under the Background section", () => {
      const feature = makeFeature({ name: "Acolyte", source: "background" })
      render(() => <FeaturesModule character={makeCharacter({ backgroundFeatures: [feature] })} onUpdate={vi.fn()} />)
      expect(screen.getByText("Acolyte")).toBeInTheDocument()
    })

    it("deletes a background feature", () => {
      const onUpdate = vi.fn()
      const feature = makeFeature({ name: "Acolyte", source: "background" })
      render(() => <FeaturesModule character={makeCharacter({ backgroundFeatures: [feature] })} onUpdate={onUpdate} />)
      confirmClick(screen.getByRole("button", { name: /delete acolyte/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ backgroundFeatures: [] }))
    })
  })

  describe("empty state", () => {
    it("shows empty state for class features", () => {
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [] })} onUpdate={vi.fn()} />)
      expect(screen.getByText("No class features added yet.")).toBeInTheDocument()
    })

    it("shows empty state for species traits", () => {
      render(() => <FeaturesModule character={makeCharacter({ speciesTraits: [] })} onUpdate={vi.fn()} />)
      expect(screen.getByText("No species traits added yet.")).toBeInTheDocument()
    })

    it("shows empty state for feats", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("No feats added yet.")).toBeInTheDocument()
    })
  })

  describe("displaying features", () => {
    it("renders a class feature name", () => {
      render(() => (
        <FeaturesModule
          character={makeCharacter({ classFeatures: [makeFeature({ name: "Action Surge" })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText("Action Surge")).toBeInTheDocument()
    })

    it("renders a class feature description", () => {
      render(() => (
        <FeaturesModule
          character={makeCharacter({ classFeatures: [makeFeature({ description: "Once per short rest." })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText("Once per short rest.")).toBeInTheDocument()
    })

    it("renders a species trait name", () => {
      render(() => (
        <FeaturesModule
          character={makeCharacter({ speciesTraits: [makeFeature({ id: "t-1", name: "Darkvision", source: "species-trait" })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText("Darkvision")).toBeInTheDocument()
    })

    it("renders a feat name", () => {
      render(() => (
        <FeaturesModule
          character={makeCharacter({ feats: [makeFeature({ id: "f-1", name: "War Caster", source: "feat" })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText("War Caster")).toBeInTheDocument()
    })

    it("shows action badge when actionKind is 'action'", () => {
      render(() => (
        <FeaturesModule
          character={makeCharacter({ classFeatures: [makeFeature({ actionKind: "action" })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText("Action")).toBeInTheDocument()
    })

    it("shows bonus action badge when actionKind is 'bonus-action'", () => {
      render(() => (
        <FeaturesModule
          character={makeCharacter({ classFeatures: [makeFeature({ actionKind: "bonus-action" })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText("Bonus Action")).toBeInTheDocument()
    })

    it("shows reaction badge when actionKind is 'reaction'", () => {
      render(() => (
        <FeaturesModule
          character={makeCharacter({ classFeatures: [makeFeature({ actionKind: "reaction" })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText("Reaction")).toBeInTheDocument()
    })

    it("does not show an action badge when actionKind is not set", () => {
      render(() => (
        <FeaturesModule
          character={makeCharacter({ classFeatures: [makeFeature({ actionKind: undefined })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.queryByText("Action")).not.toBeInTheDocument()
      expect(screen.queryByText("Bonus Action")).not.toBeInTheDocument()
      expect(screen.queryByText("Reaction")).not.toBeInTheDocument()
    })
  })

  describe("backward compatibility", () => {
    it("renders no entries when classFeatures is a legacy string", () => {
      render(() => (
        <FeaturesModule
          character={makeCharacter({ classFeatures: "old text data" as never })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText("No class features added yet.")).toBeInTheDocument()
    })

    it("renders no entries when classFeatures is undefined", () => {
      render(() => (
        <FeaturesModule
          character={makeCharacter({ classFeatures: undefined })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText("No class features added yet.")).toBeInTheDocument()
    })
  })

  describe("Add Class Feature modal", () => {
    it("opens the add modal when Add Class Feature is clicked", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const dialog = screen.getByRole("dialog")
      expect(dialog).toBeInTheDocument()
      expect(within(dialog).getByText("Add Class Feature")).toBeInTheDocument()
    })

    it("keeps its actions in the sticky modal footer", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const footer = within(screen.getByRole("dialog")).getByTestId("modal-footer")
      expect(within(footer).getByRole("button", { name: "Save" })).toBeInTheDocument()
      expect(within(footer).getByRole("button", { name: "Cancel" })).toBeInTheDocument()
    })

    it("closes the modal when Cancel is clicked", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("button", { name: /cancel/i }))
      expect(screen.getByRole("dialog")).toHaveAttribute("data-closed")
    })

    // With no type and no name the Name field is hidden, so the message points at Feature Type
    it("starts a new feature as Custom, with its Name, Highlights and Description and no effect fields", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      expect(within(modal).getByRole("combobox", { name: /feature type/i })).toHaveTextContent("Custom")
      expect(within(modal).getByLabelText(/^name$/i)).toHaveValue("")
      expect(within(modal).getByLabelText(/^highlights$/i)).toBeInTheDocument()
      expect(within(modal).getByLabelText(/^description$/i)).toBeInTheDocument()
      expect(within(modal).queryByRole("button", { name: /add level/i })).not.toBeInTheDocument()
      expect(within(modal).queryByTestId("feature-action-kind-select")).not.toBeInTheDocument()
    })

    it("saves a Custom feature with its name, highlights and description, and no effects", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /add feat/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Lucky" } })
      setMarkdown(within(modal).getByLabelText(/^highlights$/i), "**3** luck points")
      setMarkdown(within(modal).getByLabelText(/^description$/i), "Reroll a d20.")
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      const saved = onUpdate.mock.calls[0][0].feats.at(-1)
      expect(saved).toEqual(expect.objectContaining({
        name: "Lucky", highlights: "**3** luck points", description: "Reroll a d20.", featureType: "Custom", levelEffects: undefined, actionKind: undefined,
      }))
    })

    it("does not save a new feature with no name, and asks for one", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).not.toHaveBeenCalled()
      expect(within(modal).getByTestId("feature-name-input")).toHaveAccessibleDescription("Name is required")
      expect(within(modal).getByTestId("form-error-summary")).toHaveFocus()
    })

    it("does not name a feature 'Custom' when Custom is picked again", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Senses" }))
      fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "" } })
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Custom" }))
      expect(within(modal).getByLabelText(/^name$/i)).toHaveValue("")
    })

    it("explains the required asterisk only while the Name field shows", () => {
      const hitPoints = makeFeature({ id: "hp", name: "Hit Points", featureType: "Hit Points", levelEffects: [{ level: 1, effects: { hitDiceSize: 8 } }] })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [hitPoints] })} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      expect(within(screen.getByRole("dialog")).getByTestId("required-legend")).toBeInTheDocument()
      fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /cancel/i }))
      // Hit Points has no Name field: the type is its name
      fireEvent.click(screen.getByRole("button", { name: "Edit Hit Points" }))
      expect(within(screen.getByRole("dialog")).queryByTestId("required-legend")).not.toBeInTheDocument()
    })

    it("does not save a typed feature whose name was cleared, and says why", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Other Proficiency" }))
      fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: " " } })
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).not.toHaveBeenCalled()
      expect(within(modal).getByTestId("feature-name-input")).toBeRequired()
      expect(within(modal).getByTestId("feature-name-input")).toHaveAccessibleDescription("Name is required")
    })

    // A type with no Name field cannot be asked for one: a blank name takes the type, as picking it does
    it("saves a nameless-type feature with no name, naming it after its type", () => {
      const onUpdate = vi.fn()
      const feature = makeFeature({ name: "", featureType: "Hit Points", levelEffects: [{ level: 1, effects: { hitDiceSize: 10 } }] })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /^edit$/i }))
      const modal = screen.getByRole("dialog")
      expect(within(modal).queryByTestId("feature-name-input")).not.toBeInTheDocument()

      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))

      expect(within(modal).queryByTestId("form-error-summary")).not.toBeInTheDocument()
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ classFeatures: [expect.objectContaining({ name: "Hit Points" })] })
      )
    })

    it("calls onUpdate with new class feature on valid submit", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Other Proficiency" }))
      fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Action Surge" } })
      setMarkdown(within(modal).getByLabelText(/^description$/i), "Extra action.")
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          classFeatures: expect.arrayContaining([
            expect.objectContaining({ name: "Action Surge", description: "Extra action.", source: "class-feature" }),
          ]),
        })
      )
    })

    it("keeps the modal open, with nothing saved, when Enter is pressed in a text field", async () => {
      const user = userEvent.setup()
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))

      await user.type(screen.getByTestId("feature-name-input"), "Action Surge{Enter}")

      expect(onUpdate).not.toHaveBeenCalled()
      expect(screen.getByRole("dialog")).toBeInTheDocument()
      expect(screen.getByTestId("feature-name-input")).toHaveValue("Action Surge")
    })

    it("new class feature has actionKind='action' when Action is selected", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      // Feature Type = Action reveals the "Action Kind" sub-select; pick "Action" there
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
      fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Action Surge" } })
      fireEvent.click(within(modal).getByRole("combobox", { name: /action kind/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          classFeatures: expect.arrayContaining([
            expect.objectContaining({ actionKind: "action" }),
          ]),
        })
      )
    })

    it("defaults actionKind to 'action' as soon as Feature Type is set to Action, without touching Action Kind", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
      fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Second Wind" } })
      // Type/Range/Uses/Recharge should already be visible — no need to touch the Action Kind sub-select
      expect(within(modal).getByLabelText(/^range$/i)).toBeInTheDocument()
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          classFeatures: expect.arrayContaining([
            expect.objectContaining({ name: "Second Wind", actionKind: "action" }),
          ]),
        })
      )
    })

    it("new class feature has actionKind='bonus-action' when Bonus Action is selected", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
      fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Cunning Action" } })
      fireEvent.click(within(modal).getByRole("combobox", { name: /Action Kind/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Bonus Action" }))
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          classFeatures: expect.arrayContaining([
            expect.objectContaining({ actionKind: "bonus-action" }),
          ]),
        })
      )
    })
  })

  describe("Add Species Trait modal", () => {
    it("calls onUpdate with source='species-trait'", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /add species trait/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Other Proficiency" }))
      fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Darkvision" } })
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          speciesTraits: expect.arrayContaining([
            expect.objectContaining({ name: "Darkvision", source: "species-trait" }),
          ]),
        })
      )
    })
  })

  describe("Add Feat modal", () => {
    it("calls onUpdate with source='feat'", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /add feat/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Other Proficiency" }))
      fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "War Caster" } })
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          feats: expect.arrayContaining([
            expect.objectContaining({ name: "War Caster", source: "feat" }),
          ]),
        })
      )
    })
  })

  describe("Edit Feature modal", () => {
    it("opens the edit modal when edit button is clicked", () => {
      render(() => (
        <FeaturesModule
          character={makeCharacter({ classFeatures: [makeFeature({ name: "Action Surge" })] })}
          onUpdate={vi.fn()}
        />
      ))
      fireEvent.click(screen.getByRole("button", { name: /edit action surge/i }))
      expect(screen.getByRole("dialog")).toBeInTheDocument()
      expect(screen.getByText("Edit Class Feature")).toBeInTheDocument()
    })

    it("opens a feature with no type as Custom, with its Name and Description", () => {
      // makeFeature()'s default has no featureType: before migrateCharacter backfills one, it is
      // shown as the Custom feature migration would make it.
      const feature = makeFeature({ name: "Backstory Note", description: "A bit of flavor text." })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /edit backstory note/i }))
      expect(screen.getByRole("combobox", { name: /feature type/i })).toHaveTextContent("Custom")
      expect(screen.getByLabelText(/^name$/i)).toHaveValue("Backstory Note")
      expect(markdownOf(screen.getByLabelText(/^description$/i))).toBe("A bit of flavor text.")
    })

    it("pre-fills the form with existing feature name", () => {
      render(() => (
        <FeaturesModule
          character={makeCharacter({ classFeatures: [makeFeature({ name: "Action Surge", actionKind: "action" })] })}
          onUpdate={vi.fn()}
        />
      ))
      fireEvent.click(screen.getByRole("button", { name: /edit action surge/i }))
      expect(screen.getByLabelText(/^name$/i)).toHaveValue("Action Surge")
    })

    it("pre-fills the form with existing feature description", () => {
      render(() => (
        <FeaturesModule
          character={makeCharacter({ classFeatures: [makeFeature({ name: "Action Surge", description: "Extra action.", actionKind: "action" })] })}
          onUpdate={vi.fn()}
        />
      ))
      fireEvent.click(screen.getByRole("button", { name: /edit action surge/i }))
      expect(markdownOf(screen.getByLabelText(/^description$/i))).toBe("Extra action.")
    })

    it("calls onUpdate with updated name on save", () => {
      const onUpdate = vi.fn()
      render(() => (
        <FeaturesModule
          character={makeCharacter({ classFeatures: [makeFeature({ name: "Action Surge", actionKind: "action" })] })}
          onUpdate={onUpdate}
        />
      ))
      fireEvent.click(screen.getByRole("button", { name: /edit action surge/i }))
      const nameInput = screen.getByLabelText(/^name$/i)
      fireEvent.input(nameInput, { target: { value: "Surge of Action" } })
      fireEvent.click(screen.getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          classFeatures: expect.arrayContaining([
            expect.objectContaining({ name: "Surge of Action" }),
          ]),
        })
      )
    })

    it("calls onUpdate with updated actionKind on save", () => {
      const onUpdate = vi.fn()
      render(() => (
        <FeaturesModule
          character={makeCharacter({ classFeatures: [makeFeature({ name: "Action Surge", actionKind: undefined })] })}
          onUpdate={onUpdate}
        />
      ))
      fireEvent.click(screen.getByRole("button", { name: /edit action surge/i }))
      fireEvent.click(screen.getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(screen.getByRole("option", { name: "Action" }))
      fireEvent.click(screen.getByRole("combobox", { name: /Action Kind/i }))
      fireEvent.click(screen.getByRole("option", { name: "Reaction" }))
      fireEvent.click(screen.getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          classFeatures: expect.arrayContaining([
            expect.objectContaining({ actionKind: "reaction" }),
          ]),
        })
      )
    })
  })

  describe("action fields in form", () => {
    it("does not show type/range/uses/recharge fields when no actionKind is selected", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      expect(within(modal).queryByRole("combobox", { name: "Type" })).not.toBeInTheDocument()
      expect(within(modal).queryByLabelText(/^range$/i)).not.toBeInTheDocument()
      expect(within(modal).queryByLabelText(/max uses/i)).not.toBeInTheDocument()
      expect(within(modal).queryByLabelText(/recharge on/i)).not.toBeInTheDocument()
    })

    it("shows type/range/uses/recharge fields after selecting an actionKind", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
      fireEvent.click(within(modal).getByRole("combobox", { name: /Action Kind/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
      expect(within(modal).getByRole("combobox", { name: "Type" })).toBeInTheDocument()
      expect(within(modal).getByLabelText(/^range$/i)).toBeInTheDocument()
      expect(within(modal).getByLabelText(/max uses/i)).toBeInTheDocument()
      expect(within(modal).getByLabelText(/recharge on/i)).toBeInTheDocument()
    })

    it("saves range and rechargeOn when actionKind is set", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
      fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Lay on Hands" } })
      fireEvent.click(within(modal).getByRole("combobox", { name: /Action Kind/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
      fireEvent.input(within(modal).getByLabelText(/^range$/i), { target: { value: "Touch" } })
      const maxUsesInput = within(modal).getByLabelText(/max uses/i)
      fireEvent.input(maxUsesInput, { target: { value: "5" } })
      fireEvent.blur(maxUsesInput)
      fireEvent.click(within(modal).getByLabelText(/recharge on/i))
      fireEvent.click(within(modal).getByRole("option", { name: "Long Rest" }))
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          classFeatures: expect.arrayContaining([
            expect.objectContaining({
              name: "Lay on Hands",
              actionKind: "action",
              range: "Touch",
              maxUses: 5,
              rechargeOn: "long-rest",
            }),
          ]),
        })
      )
    })

    it("clears action fields when actionKind is unset on edit", () => {
      const onUpdate = vi.fn()
      const feature = makeFeature({ name: "Lay on Hands", actionKind: "action", featureType: "Action", maxUses: 5, rechargeOn: "long-rest" })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /edit lay on hands/i }))
      fireEvent.click(screen.getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(screen.getByRole("option", { name: "Custom" }))
      fireEvent.click(screen.getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          classFeatures: expect.arrayContaining([
            expect.objectContaining({ actionKind: undefined, maxUses: undefined, rechargeOn: undefined }),
          ]),
        })
      )
    })

    it("offers advantage once the feature lasts, and saves it with the duration", async () => {
      const user = userEvent.setup()
      const onUpdate = vi.fn()
      const feature = makeFeature({ name: "Rage", actionKind: "bonus-action", featureType: "Action" })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /edit rage/i }))
      const modal = screen.getByRole("dialog")
      const group = () => within(modal).queryByRole("group", { name: "Advantage/Disadvantage" })
      expect(group()).not.toBeInTheDocument()
      fireEvent.click(within(modal).getByRole("checkbox", { name: "Concentration" }))
      expect(group()).toHaveAccessibleDescription("Applies only while the feature is in effect.")
      fireEvent.click(within(modal).getByRole("checkbox", { name: "Concentration" }))
      expect(group()).not.toBeInTheDocument()
      fireEvent.input(within(modal).getByLabelText("Duration"), { target: { value: "10 minutes" } })
      await pickFromAddMenu(user, within(modal).getByRole("button", { name: "Add advantage" }), "Athletics")
      expect((await axe(modal)).violations).toHaveLength(0)
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate.mock.calls[0][0].classFeatures[0]).toMatchObject({ duration: "10 minutes", concentration: undefined, skillAdvantage: ["athletics"] })
    })

    it("pre-fills range and rechargeOn in edit modal for action-type features", () => {
      const feature = makeFeature({ name: "Lay on Hands", actionKind: "action", featureType: "Action", range: "Touch", maxUses: 5, rechargeOn: "long-rest" })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /edit lay on hands/i }))
      expect(screen.getByLabelText(/^range$/i)).toHaveValue("Touch")
      expect(screen.getByLabelText(/max uses/i)).toHaveValue(5)
    })

    describe("spending another feature's uses", () => {
      const channelDivinity = makeFeature({ id: "cd", name: "Channel Divinity", featureType: "Action", actionKind: "other", maxUses: 2 })
      const conjureUndead = makeFeature({ id: "undead", name: "Conjure Undead", featureType: "Action", actionKind: "action", duration: "1 hour" })
      const openEditor = (name: string, classFeatures: Feature[], feats: Feature[] = []) => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter({ classFeatures, feats })} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: `Edit ${name}` }))
        const modal = screen.getByRole("dialog")
        return { onUpdate, modal, source: within(modal).getByRole("combobox", { name: "Spends Uses Of" }) }
      }

      it("offers the other features with limited uses, and hides this one's own when one is chosen", async () => {
        const luck = makeFeature({ id: "luck", name: "Lucky", source: "feat", maxUsesMode: "proficiency-bonus" })
        const { onUpdate, modal, source } = openEditor("Conjure Undead", [channelDivinity, { ...conjureUndead, maxUses: 3, spentUses: 1, rechargeOn: "long-rest" }, makeFeature()], [luck])
        expect(source).toHaveTextContent("This feature")
        fireEvent.click(source)
        expect(within(modal).getAllByRole("option").map((option) => option.textContent)).toEqual(["This feature", "Channel Divinity", "Lucky"])
        fireEvent.click(within(modal).getByRole("option", { name: "Channel Divinity" }))
        for (const label of [/uses spent/i, /uses scaling/i, /max uses/i, /recharge on/i]) expect(within(modal).queryByLabelText(label)).not.toBeInTheDocument()
        expect((await axe(modal)).violations).toHaveLength(0)
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate.mock.calls[0][0].classFeatures[1]).toMatchObject({ usesFromFeatureId: "cd", maxUses: undefined, spentUses: undefined, rechargeOn: undefined })
      })

      it("says what is listed when no other feature has limited uses", () => {
        const { modal } = openEditor("Channel Divinity", [channelDivinity, conjureUndead])
        expect(within(modal).getByTestId("feature-uses-source-hint")).toBeInTheDocument()
      })

      it("shows this feature's own uses again when the chosen one no longer exists", () => {
        const { onUpdate, modal, source } = openEditor("Conjure Undead", [{ ...conjureUndead, usesFromFeatureId: "deleted" }])
        expect(source).toHaveTextContent("This feature")
        const maxUses = within(modal).getByLabelText(/max uses/i)
        fireEvent.input(maxUses, { target: { value: "3" } })
        fireEvent.blur(maxUses)
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate.mock.calls[0][0].classFeatures[0]).toMatchObject({ maxUses: 3, usesFromFeatureId: undefined })
      })

      it("names the feature whose uses it spends in the list", () => {
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [channelDivinity, { ...conjureUndead, usesFromFeatureId: "cd" }] })} onUpdate={vi.fn()} />)
        expect(screen.getByText("Uses: Channel Divinity")).toBeInTheDocument()
      })
    })

    describe("repeatable max uses per level", () => {
      it("shows Max Uses (flat) by default and Max Uses per Level after switching Uses Scaling", () => {
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
        expect(within(modal).getByLabelText(/max uses/i)).toBeInTheDocument()
        expect(within(modal).queryByLabelText(/max uses per level/i)).not.toBeInTheDocument()

        fireEvent.click(within(modal).getByRole("combobox", { name: /uses scaling/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Per Level" }))

        expect(within(modal).queryByLabelText(/^max uses \(0 = unlimited\)$/i)).not.toBeInTheDocument()
        expect(within(modal).getByLabelText(/max uses per level/i)).toBeInTheDocument()
      })

      it("saves maxUsesMode and maxUsesPerLevel instead of a flat maxUses when Per Level is selected", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter({ level: 3 })} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Lay on Hands" } })
        fireEvent.click(within(modal).getByRole("combobox", { name: /uses scaling/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Per Level" }))
        const rateInput = within(modal).getByLabelText(/max uses per level/i)
        fireEvent.input(rateInput, { target: { value: "5" } })
        fireEvent.blur(rateInput)
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            classFeatures: expect.arrayContaining([
              expect.objectContaining({
                name: "Lay on Hands",
                maxUsesMode: "per-level",
                maxUsesPerLevel: 5,
                maxUses: undefined,
              }),
            ]),
          })
        )
      })

      it("pre-fills Uses Scaling and the per-level rate when editing a per-level feature", () => {
        const feature = makeFeature({
          name: "Lay on Hands", actionKind: "action", featureType: "Action",
          maxUsesMode: "per-level", maxUsesPerLevel: 5,
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature], level: 3 })} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit lay on hands/i }))
        expect(screen.getByRole("combobox", { name: /uses scaling/i })).toHaveTextContent("Per Level")
        expect(screen.getByLabelText(/max uses per level/i)).toHaveValue(5)
      })

      it("shows the proficiency bonus as Max Uses, with no Max Uses input, when Proficiency Bonus is selected", () => {
        render(() => <FeaturesModule character={makeCharacter({ level: 5, useCalculatedProficiencyBonus: true })} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
        fireEvent.click(within(modal).getByRole("combobox", { name: /uses scaling/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Proficiency Bonus" }))

        expect(within(modal).queryByLabelText(/max uses/i)).not.toBeInTheDocument()
        expect(within(modal).getByText("Max Uses = 3 (Proficiency Bonus)")).toBeInTheDocument()
      })

      it("saves maxUsesMode 'proficiency-bonus' with no flat maxUses when Proficiency Bonus is selected", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Second Wind" } })
        const maxInput = within(modal).getByLabelText(/max uses/i)
        fireEvent.input(maxInput, { target: { value: "4" } })
        fireEvent.blur(maxInput)
        fireEvent.click(within(modal).getByRole("combobox", { name: /uses scaling/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Proficiency Bonus" }))
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            classFeatures: expect.arrayContaining([
              expect.objectContaining({
                name: "Second Wind",
                maxUsesMode: "proficiency-bonus",
                maxUses: undefined,
                maxUsesPerLevel: undefined,
              }),
            ]),
          })
        )
      })

      it("pre-fills Uses Scaling when editing a proficiency-bonus feature", () => {
        const feature = makeFeature({
          name: "Second Wind", actionKind: "action", featureType: "Action", maxUsesMode: "proficiency-bonus",
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit second wind/i }))
        expect(screen.getByRole("combobox", { name: /uses scaling/i })).toHaveTextContent("Proficiency Bonus")
      })
    })
  })

  describe("highlights, attack, damage and gain fields", () => {
    const openActionForm = () => {
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
      fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Breath Weapon" } })
      return modal
    }

    it("saves the new fields of an Action feature", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      const modal = openActionForm()
      setMarkdown(within(modal).getByLabelText("Highlights"), "Cone of *fire*")
      fireEvent.input(within(modal).getByLabelText("Damage"), { target: { value: "2d6" } })
      fireEvent.input(within(modal).getByLabelText("Gain"), { target: { value: "1d10" } })
      fireEvent.click(within(modal).getByRole("checkbox", { name: "Gain recurs each turn" }))
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({
        classFeatures: expect.arrayContaining([expect.objectContaining({
          name: "Breath Weapon", highlights: "Cone of *fire*",
          damage: "2d6", gain: "1d10", gainRecurring: true,
        })]),
      }))
    })

    it("reveals each group's fields inside that group, below the control that turns it on", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      const modal = openActionForm()
      const attackGroup = within(modal).getByRole("group", { name: "Attack Roll" })
      const saveGroup = within(modal).getByRole("group", { name: "Saving Throw" })
      fireEvent.click(within(attackGroup).getByRole("checkbox", { name: "Has attack roll" }))
      fireEvent.click(within(saveGroup).getByRole("combobox", { name: "Saving Throw" }))
      fireEvent.click(within(modal).getByRole("option", { name: "Dexterity" }))
      const attackRoll = within(attackGroup).getByRole("checkbox", { name: "Has attack roll" })
      const attackAbility = within(attackGroup).getByRole("combobox", { name: "Attack Ability" })
      expect(attackRoll.compareDocumentPosition(attackAbility) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(within(attackGroup).getByRole("checkbox", { name: "Proficient" })).toBeInTheDocument()
      expect(within(saveGroup).getByRole("combobox", { name: "Save DC" })).toBeInTheDocument()
      expect(within(attackGroup).queryByRole("combobox", { name: "Save DC" })).not.toBeInTheDocument()
      expect(within(saveGroup).queryByRole("combobox", { name: "Attack Ability" })).not.toBeInTheDocument()
    })

    it("groups the uses, their scaling and maximum, and what recharges them", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      const modal = openActionForm()
      const usesGroup = within(modal).getByRole("group", { name: "Uses" })
      for (const name of ["Uses Spent", "Max Uses (0 = unlimited)"]) expect(within(usesGroup).getByLabelText(name)).toBeInTheDocument()
      for (const name of ["Uses Scaling", "Recharge On"]) expect(within(usesGroup).getByText(name, { selector: "label" })).toBeInTheDocument()
    })

    it("starts a new attack roll at Strength + Proficient, and a new save at 8 + Prof + Constitution", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      const modal = openActionForm()
      expect(within(modal).queryByRole("combobox", { name: "Attack Ability" })).not.toBeInTheDocument()
      expect(within(modal).queryByRole("combobox", { name: "Save DC" })).not.toBeInTheDocument()
      fireEvent.click(within(modal).getByRole("checkbox", { name: "Has attack roll" }))
      expect(within(modal).getByRole("combobox", { name: "Attack Ability" })).toHaveTextContent("Strength")
      expect(within(modal).getByRole("checkbox", { name: "Proficient" })).toBeChecked()
      fireEvent.click(within(modal).getByRole("combobox", { name: "Saving Throw" }))
      fireEvent.click(within(modal).getByRole("option", { name: "Dexterity" }))
      expect(within(modal).getByRole("combobox", { name: "Save DC" })).toHaveTextContent("8 + Prof + Constitution")
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({
        classFeatures: expect.arrayContaining([expect.objectContaining({
          name: "Breath Weapon", attackRoll: true, attackAbility: "strength", saveAbility: "dexterity", saveDCAbility: "constitution",
        })]),
      }))
    })

    it("asks for the bonus or DC itself only for a Custom source", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      const modal = openActionForm()
      fireEvent.click(within(modal).getByRole("checkbox", { name: "Has attack roll" }))
      expect(within(modal).queryByLabelText("Attack Bonus")).not.toBeInTheDocument()
      fireEvent.click(within(modal).getByRole("combobox", { name: "Attack Ability" }))
      fireEvent.click(within(modal).getByRole("option", { name: "Custom" }))
      expect(within(modal).queryByRole("checkbox", { name: "Proficient" })).not.toBeInTheDocument()
      fireEvent.input(within(modal).getByLabelText("Attack Bonus"), { target: { value: "0" } })
      fireEvent.blur(within(modal).getByLabelText("Attack Bonus"))
      fireEvent.click(within(modal).getByRole("combobox", { name: "Saving Throw" }))
      fireEvent.click(within(modal).getByRole("option", { name: "Constitution" }))
      expect(within(modal).queryByLabelText("DC")).not.toBeInTheDocument()
      fireEvent.click(within(modal).getByRole("combobox", { name: "Save DC" }))
      fireEvent.click(within(modal).getByRole("option", { name: "Custom" }))
      fireEvent.input(within(modal).getByLabelText("DC"), { target: { value: "15" } })
      fireEvent.blur(within(modal).getByLabelText("DC"))
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({
        classFeatures: expect.arrayContaining([expect.objectContaining({
          attackRoll: true, attackAbility: "custom", attackBonus: 0, saveAbility: "constitution", saveDCAbility: "custom", saveDC: 15,
        })]),
      }))
    })

    it("saves a saving throw with no DC", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      const modal = openActionForm()
      fireEvent.click(within(modal).getByRole("combobox", { name: "Saving Throw" }))
      fireEvent.click(within(modal).getByRole("option", { name: "Constitution" }))
      fireEvent.click(within(modal).getByRole("combobox", { name: "Save DC" }))
      fireEvent.click(within(modal).getByRole("option", { name: "None" }))
      expect(within(modal).queryByLabelText("DC")).not.toBeInTheDocument()
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({
        classFeatures: expect.arrayContaining([expect.objectContaining({
          name: "Breath Weapon", saveAbility: "constitution", saveDCAbility: "none", saveDC: undefined,
        })]),
      }))
    })

    it("shows None when editing a saving throw with no DC", () => {
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [makeFeature({
        featureType: "Action", actionKind: "action", saveAbility: "constitution", saveDCAbility: "none",
      })] })} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /edit action surge/i }))
      expect(within(screen.getByRole("dialog")).getByRole("combobox", { name: "Save DC" })).toHaveTextContent("None")
    })

    it("pre-fills the new fields when editing", () => {
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [makeFeature({
        featureType: "Action", actionKind: "action", highlights: "Short", attackRoll: true, attackAbility: "custom", attackBonus: 5,
        damage: "1d6", damageType: "Fire", damageRecurring: true,
      })] })} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /edit action surge/i }))
      const modal = screen.getByRole("dialog")
      expect(markdownOf(within(modal).getByLabelText("Highlights"))).toBe("Short")
      expect(within(modal).getByLabelText("Attack Bonus")).toHaveValue(5)
      expect(within(modal).getByLabelText("Damage")).toHaveValue("1d6")
      expect(within(modal).getByLabelText("Damage Type")).toHaveValue("Fire")
      expect(within(modal).getByRole("checkbox", { name: "Damage recurs each turn" })).toBeChecked()
    })
  })

  describe("featureFromForm", () => {
    const actionForm = { ...defaultFeatureForm, name: "Second Wind", featureType: "Action" as const, actionKind: "bonus-action" as const }

    it("creates a feature of the given source with a fresh id", () => {
      const feature = featureFromForm(actionForm, { source: "species-trait" })
      expect(feature.id).toEqual(expect.any(String))
      expect(feature.source).toBe("species-trait")
    })

    it("keeps the base's id, source and fields the form doesn't show", () => {
      const base = { ...makeFeature({ id: "keep", source: "feat" }), legacy: 1 } as Feature
      const feature = featureFromForm(actionForm, base)
      expect(feature).toMatchObject({ id: "keep", source: "feat", legacy: 1 })
    })

    it("keeps an Action feature's attack, save, damage and gain fields", () => {
      const feature = featureFromForm({
        ...actionForm, attackRoll: true, attackAbility: "custom", attackBonus: 4, saveAbility: "constitution", saveDCAbility: "spellcasting",
        damage: "2d6", damageType: "Fire", damageRecurring: true, gain: "1d10", gainType: "Healing", gainRecurring: true,
      }, { source: "class-feature" })
      expect(feature).toMatchObject({
        attackRoll: true, attackAbility: "custom", attackBonus: 4, saveAbility: "constitution", saveDCAbility: "spellcasting",
        damage: "2d6", damageType: "Fire", damageRecurring: true, gain: "1d10", gainType: "Healing", gainRecurring: true,
      })
      expect(feature.saveDC).toBeUndefined()
    })

    it("stores a calculated attack's ability, and its proficiency only when it's left out", () => {
      const proficient = featureFromForm({ ...actionForm, attackRoll: true, attackAbility: "dexterity", attackBonus: 7 }, { source: "feat" })
      expect(proficient).toMatchObject({ attackRoll: true, attackAbility: "dexterity" })
      expect(proficient.attackProficient).toBeUndefined()
      expect(proficient.attackBonus).toBeUndefined()
      const notProficient = featureFromForm({ ...actionForm, attackRoll: true, attackAbility: "dexterity", attackProficient: false }, { source: "feat" })
      expect(notProficient.attackProficient).toBe(false)
    })

    it("stores no attack or save fields when neither is set", () => {
      const feature = featureFromForm({ ...actionForm, attackRoll: false, attackAbility: "custom", attackBonus: 4, saveAbility: "", saveDCAbility: "custom", saveDC: 13 }, { source: "feat" })
      for (const field of ["attackRoll", "attackAbility", "attackProficient", "attackBonus", "saveAbility", "saveDCAbility", "saveDC"] as const) {
        expect(feature[field]).toBeUndefined()
      }
    })

    it("keeps the advantage of a feature that lasts, and drops it from one that doesn't", () => {
      const grants = { skillAdvantage: ["athletics" as const], rollDisadvantage: ["initiative" as const] }
      expect(featureFromForm({ ...actionForm, duration: " 10 minutes ", ...grants }, { source: "class-feature" })).toMatchObject({ duration: "10 minutes", ...grants })
      expect(featureFromForm({ ...actionForm, concentration: true, ...grants }, { source: "class-feature" })).toMatchObject({ concentration: true, ...grants })
      for (const form of [{ ...actionForm, ...grants }, { ...actionForm, featureType: "Custom" as const, actionKind: "" as const, duration: "1 hour", concentration: true, ...grants }]) {
        const feature = featureFromForm(form, { source: "class-feature" })
        for (const field of ["duration", "concentration", "skillAdvantage", "rollDisadvantage"] as const) expect(feature[field]).toBeUndefined()
      }
    })

    it("drops action fields when the feature has no action kind", () => {
      const feature = featureFromForm({
        ...actionForm, featureType: "Custom", actionKind: "", usesFromFeatureId: "cd", attackRoll: true, attackAbility: "custom", attackBonus: 4, saveAbility: "dexterity",
        damage: "2d6", damageRecurring: true, gain: "1d10",
      }, { source: "class-feature" })
      expect(feature.usesFromFeatureId).toBeUndefined()
      expect(feature.attackRoll).toBeUndefined()
      expect(feature.attackBonus).toBeUndefined()
      expect(feature.saveAbility).toBeUndefined()
      expect(feature.damage).toBeUndefined()
      expect(feature.damageRecurring).toBeUndefined()
      expect(feature.gain).toBeUndefined()
    })

    it("keeps a recurring flag only with an amount", () => {
      const feature = featureFromForm({ ...actionForm, damage: "", damageRecurring: true, gain: "", gainRecurring: true }, { source: "class-feature" })
      expect(feature.damageRecurring).toBeUndefined()
      expect(feature.gainRecurring).toBeUndefined()
    })

    it("omits blank highlights and keeps them on any feature", () => {
      expect(featureFromForm({ ...actionForm, highlights: "  " }, { source: "feat" }).highlights).toBeUndefined()
      expect(featureFromForm({ ...defaultFeatureForm, name: "Tough", highlights: " +2 HP/level " }, { source: "feat" }).highlights).toBe("+2 HP/level")
    })

    it("keeps a trigger only on a reaction", () => {
      const form = { ...actionForm, trigger: " When hit " }
      expect(featureFromForm({ ...form, actionKind: "reaction" }, { source: "feat" }).trigger).toBe("When hit")
      expect(featureFromForm({ ...form, actionKind: "reaction", trigger: " " }, { source: "feat" }).trigger).toBeUndefined()
      expect(featureFromForm({ ...form, actionKind: "action" }, { source: "feat" }).trigger).toBeUndefined()
    })

    const dodge = makeFeature({ id: "dodge", name: "Uncanny Dodge", featureType: "Action", actionKind: "reaction", trigger: "When hit" })

    it("lists a reaction's trigger, and saves a change to it", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [dodge] })} onUpdate={onUpdate} />)
      expect(screen.getByTestId("feature-trigger-dodge")).toHaveTextContent("Trigger: When hit")
      fireEvent.click(screen.getByRole("button", { name: "Edit Uncanny Dodge" }))
      const modal = screen.getByRole("dialog")
      expect(within(modal).getByLabelText("Trigger")).toHaveValue("When hit")
      fireEvent.input(within(modal).getByLabelText("Trigger"), { target: { value: "When an attacker hits" } })
      fireEvent.click(within(modal).getByRole("button", { name: "Save" }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ classFeatures: [expect.objectContaining({ id: "dodge", trigger: "When an attacker hits" })] }))
    })

    it("offers a Trigger only for a reaction", () => {
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [dodge] })} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: "Edit Uncanny Dodge" }))
      const modal = screen.getByRole("dialog")
      expect(within(modal).getByLabelText("Trigger")).toBeInTheDocument()
      fireEvent.click(within(modal).getByTestId("feature-action-kind-select"))
      fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
      expect(within(modal).queryByLabelText("Trigger")).not.toBeInTheDocument()
    })

    it("round-trips through featureToForm", () => {
      const feature = makeFeature({
        featureType: "Action", actionKind: "action", type: "Attack", range: "15 ft", attackRoll: true, attackAbility: "custom", attackBonus: 5,
        saveAbility: "dexterity", saveDCAbility: "custom", saveDC: 13, damage: "2d6", damageType: "Fire", damageRecurring: true, gain: "1d4", gainType: "Temp HP", highlights: "Hi",
        maxUses: 2, rechargeOn: "short-rest", level: 3,
        duration: "1 minute", concentration: true, skillAdvantage: ["stealth"], skillDisadvantage: ["arcana"], rollAdvantage: ["attacks"], rollDisadvantage: ["initiative"],
      })
      expect(featureFromForm(featureToForm(feature), feature)).toEqual(expect.objectContaining({
        type: "Attack", range: "15 ft", attackRoll: true, attackAbility: "custom", attackBonus: 5,
        saveAbility: "dexterity", saveDCAbility: "custom", saveDC: 13, damage: "2d6", damageType: "Fire",
        damageRecurring: true, gain: "1d4", gainType: "Temp HP", highlights: "Hi", maxUses: 2, rechargeOn: "short-rest", level: 3,
        duration: "1 minute", concentration: true, skillAdvantage: ["stealth"], skillDisadvantage: ["arcana"], rollAdvantage: ["attacks"], rollDisadvantage: ["initiative"],
      }))
    })
  })

  describe("mechanical effect fields (Feature Type)", () => {
    it("lists the feature types alphabetically, a new feature starting as Custom", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      const typeSelect = within(modal).getByRole("combobox", { name: /feature type/i })
      fireEvent.click(typeSelect)
      const types = screen.getAllByRole("option").map((option) => option.textContent ?? "")
      expect(types).toEqual([...types].sort((a, b) => a.localeCompare(b)))
      expect(types).toContain("Granted Spells")
      expect(within(screen.getByRole("option", { selected: true })).getByText("Custom")).toBeInTheDocument()
    })

    it("shows no effect fields until a mechanical Feature Type is selected", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      expect(within(modal).queryByRole("button", { name: /add level/i })).not.toBeInTheDocument()
      expect(within(modal).queryByRole("combobox", { name: /^spellcasting ability$/i })).not.toBeInTheDocument()
      expect(within(modal).queryByRole("combobox", { name: /^hit die$/i })).not.toBeInTheDocument()
      expect(within(modal).queryByRole("combobox", { name: /max hp calculation/i })).not.toBeInTheDocument()
    })

    it("does not persist levelEffects after switching back to Custom", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Saving Throw Proficiency" }))
      fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Second Wind" } })
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Custom" }))
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          classFeatures: expect.arrayContaining([
            expect.objectContaining({ name: "Second Wind", actionKind: undefined, levelEffects: undefined }),
          ]),
        })
      )
    })

    describe("Hit Points (not level-dependent)", () => {
      it("shows the Hit Die and Max HP Calculation controls, defaulted to 'per-level', with no Add Level button", () => {
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit hit points/i }))
        const modal = screen.getByRole("dialog")
        expect(within(modal).getByRole("combobox", { name: /^hit die$/i })).toBeInTheDocument()
        expect(within(modal).getByRole("combobox", { name: /max hp calculation/i })).toBeInTheDocument()
        expect(within(modal).getByLabelText(/hp per level after 1st/i)).toBeInTheDocument()
        expect(within(modal).queryByLabelText(/flat max hp value/i)).not.toBeInTheDocument()
        expect(within(modal).queryByLabelText(/rolled hp by level/i)).not.toBeInTheDocument()
        expect(within(modal).queryByRole("button", { name: /add level/i })).not.toBeInTheDocument()
      })

      it("persists a changed hit die with the mode left untouched (legacy-equivalent payload)", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /edit hit points/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /^hit die$/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "d10" }))
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            classFeatures: expect.arrayContaining([
              expect.objectContaining({
                name: "Hit Points",
                levelEffects: [{ level: 1, effects: { hitDiceSize: 10 } }],
              }),
            ]),
          })
        )
      })

      it("shows the per-level input defaulted to the selected Hit Die's average, and persists an override", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /edit hit points/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /^hit die$/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "d10" }))
        // d10 average = floor(10/2)+1 = 6
        expect(within(modal).getByLabelText(/hp per level after 1st/i)).toHaveValue(6)
        fireEvent.input(within(modal).getByLabelText(/hp per level after 1st/i), { target: { value: "8" } })
        fireEvent.blur(within(modal).getByLabelText(/hp per level after 1st/i))
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            classFeatures: expect.arrayContaining([
              expect.objectContaining({
                name: "Hit Points",
                levelEffects: [{ level: 1, effects: { hitDiceSize: 10, hitPointsPerLevelAmount: 8 } }],
              }),
            ]),
          })
        )
      })

      it("switching to 'Single value' mode shows the flat-value input and persists it", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /edit hit points/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /max hp calculation/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Single value" }))
        expect(within(modal).queryByLabelText(/hp per level after 1st/i)).not.toBeInTheDocument()
        fireEvent.input(within(modal).getByLabelText(/flat max hp value/i), { target: { value: "40" } })
        fireEvent.blur(within(modal).getByLabelText(/flat max hp value/i))
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            classFeatures: expect.arrayContaining([
              expect.objectContaining({
                name: "Hit Points",
                levelEffects: [{ level: 1, effects: { hitDiceSize: 8, hitPointsMode: "flat", hitPointsFlatValue: 40 } }],
              }),
            ]),
          })
        )
      })

      it("shows at least one roll row per level already reached, none removable", () => {
        render(() => <FeaturesModule character={makeCharacter({ level: 3 })} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit hit points/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /max hp calculation/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Rolled Values" }))
        expect(within(modal).getByLabelText(/rolled amount for level 1/i)).toBeInTheDocument()
        expect(within(modal).getByLabelText(/rolled amount for level 2/i)).toBeInTheDocument()
        expect(within(modal).getByLabelText(/rolled amount for level 3/i)).toBeInTheDocument()
        expect(within(modal).queryByLabelText(/rolled amount for level 4/i)).not.toBeInTheDocument()
        expect(within(modal).queryByRole("button", { name: /remove level 1 roll/i })).not.toBeInTheDocument()
        expect(within(modal).queryByRole("button", { name: /remove level 2 roll/i })).not.toBeInTheDocument()
        expect(within(modal).queryByRole("button", { name: /remove level 3 roll/i })).not.toBeInTheDocument()
      })

      it("switching to 'Rolled Values' mode lets per-level amounts be entered and persisted", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter({ level: 1 })} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /edit hit points/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /max hp calculation/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Rolled Values" }))
        expect(within(modal).queryByLabelText(/hp per level after 1st/i)).not.toBeInTheDocument()

        fireEvent.input(within(modal).getByLabelText(/rolled amount for level 1/i), { target: { value: "8" } })
        fireEvent.blur(within(modal).getByLabelText(/rolled amount for level 1/i))
        fireEvent.click(within(modal).getByRole("button", { name: /add level roll/i }))
        fireEvent.input(within(modal).getByLabelText(/rolled amount for level 2/i), { target: { value: "5" } })
        fireEvent.blur(within(modal).getByLabelText(/rolled amount for level 2/i))

        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            classFeatures: expect.arrayContaining([
              expect.objectContaining({
                name: "Hit Points",
                levelEffects: [{ level: 1, effects: { hitDiceSize: 8, hitPointsMode: "rolled", hitPointsRolledLevels: [8, 5] } }],
              }),
            ]),
          })
        )
      })

      it("removes a rolled entry above the character's current level when its remove button is clicked", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter({ level: 1 })} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /edit hit points/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /max hp calculation/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Rolled Values" }))
        fireEvent.click(within(modal).getByRole("button", { name: /add level roll/i }))
        expect(within(modal).getByRole("button", { name: /remove level 2 roll/i })).toBeInTheDocument()
        confirmClick(within(modal).getByRole("button", { name: /remove level 2 roll/i }))
        expect(within(modal).queryByLabelText(/rolled amount for level 2/i)).not.toBeInTheDocument()
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            classFeatures: expect.arrayContaining([
              expect.objectContaining({
                name: "Hit Points",
                levelEffects: [{ level: 1, effects: { hitDiceSize: 8, hitPointsMode: "rolled", hitPointsRolledLevels: [0] } }],
              }),
            ]),
          })
        )
      })

      it("shows the Hit Points type and defaults the mode control when editing old-shape data (hitDiceSize only)", () => {
        const feature = makeFeature({
          name: "Legacy Hit Die",
          featureType: "Hit Points",
          levelEffects: [{ level: 1, effects: { hitDiceSize: 10 } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit legacy hit die/i }))
        // A required type is shown as the form's title
        expect(screen.getByRole("heading", { name: "Edit Hit Points" })).toBeInTheDocument()
        expect(screen.getByLabelText(/hp per level after 1st/i)).toHaveValue(6)
      })

      it("shows the Speed type when the only effect is an explicit Walk speed of 0", () => {
        const feature = makeFeature({
          name: "Petrified",
          featureType: "Speed",
          levelEffects: [{ level: 1, effects: { speed: 0 } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit petrified/i }))
        expect(screen.getByRole("combobox", { name: /feature type/i })).toHaveTextContent("Speed")
      })

      it("shows the Senses type when the only effect is an explicit Darkvision of 0", () => {
        const feature = makeFeature({
          name: "No Darkvision",
          source: "species-trait",
          featureType: "Senses",
          levelEffects: [{ level: 1, effects: { senses: { darkvision: 0 } } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ speciesTraits: [feature] })} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit no darkvision/i }))
        expect(screen.getByRole("combobox", { name: /feature type/i })).toHaveTextContent("Senses")
      })

      it("shows the Carrying Capacity type when the only effect is an explicit multiplier of 0", () => {
        const feature = makeFeature({
          name: "Encumbered",
          featureType: "Carrying Capacity",
          levelEffects: [{ level: 1, effects: { carryingCapacityMultiplier: 0 } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit encumbered/i }))
        expect(screen.getByRole("combobox", { name: /feature type/i })).toHaveTextContent("Carrying Capacity")
      })

      it("shows the Ability Scores type when the only effect is an explicit floor of 0", () => {
        const feature = makeFeature({
          name: "No Floor",
          featureType: "Ability Scores",
          levelEffects: [{ level: 1, effects: { abilityScoreFloors: { strength: 0 } } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit no floor/i }))
        expect(screen.getByRole("combobox", { name: /feature type/i })).toHaveTextContent("Ability Scores")
      })

      it("shows the Max HP Bonus type when the value is explicitly 0", () => {
        const feature = makeFeature({
          name: "Zero Bonus",
          featureType: "Max HP Bonus",
          levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 0 } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit zero bonus/i }))
        expect(screen.getByRole("combobox", { name: /feature type/i })).toHaveTextContent("Max HP Bonus")
      })

      it("shows the Hit Points type and repopulates rolled entries when editing new-shape rolled data", () => {
        const onUpdate = vi.fn()
        const feature = makeFeature({
          name: "Rolled Legacy",
          featureType: "Hit Points",
          levelEffects: [{
            level: 1,
            effects: {
              hitDiceSize: 8,
              hitPointsMode: "rolled",
              hitPointsRolledLevels: [8, 5],
            },
          }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature], level: 2 })} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /edit rolled legacy/i }))
        expect(screen.getByLabelText(/rolled amount for level 1/i)).toHaveValue(8)
        expect(screen.getByLabelText(/rolled amount for level 2/i)).toHaveValue(5)
        fireEvent.click(screen.getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            classFeatures: expect.arrayContaining([
              expect.objectContaining({
                name: "Rolled Legacy",
                levelEffects: [{
                  level: 1,
                  effects: {
                    hitDiceSize: 8,
                    hitPointsMode: "rolled",
                    hitPointsRolledLevels: [8, 5],
                  },
                }],
              }),
            ]),
          })
        )
      })

      it("pre-fills and round-trips the Spellcasting Ability control when editing", () => {
        const onUpdate = vi.fn()
        const feature = makeFeature({
          name: "Spellcasting",
          featureType: "Spellcasting",
          levelEffects: [{ level: 1, effects: { spellcastingAbility: "wisdom" } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /edit spellcasting/i }))
        expect(screen.getByRole("combobox", { name: /^spellcasting ability$/i })).toBeInTheDocument()
        fireEvent.click(screen.getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            classFeatures: expect.arrayContaining([
              expect.objectContaining({
                name: "Spellcasting",
                levelEffects: [{ level: 1, effects: { spellcastingAbility: "wisdom" } }],
              }),
            ]),
          })
        )
      })
    })

    describe("Saving Throw / Skill / Other Proficiency (level-tiered)", () => {
      it("shows the Add Level button after selecting a level-tiered Feature Type", () => {
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Saving Throw Proficiency" }))
        expect(within(modal).getByRole("button", { name: /add level/i })).toBeInTheDocument()
      })

      it("automatically adds a level 1 entry when a level-tiered Feature Type is selected", () => {
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Saving Throw Proficiency" }))
        expect(within(modal).getByRole("button", { name: /remove level 1 entry/i })).toBeInTheDocument()
        expect(within(modal).getByLabelText(/at level/i)).toHaveValue(1)
      })

      it("auto-adds a level 1 entry for a Saving Throw Proficiency grant, and removing it clears levelEffects", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Saving Throw Proficiency" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Test" } })
        confirmClick(within(modal).getByRole("button", { name: /remove level 1 entry/i }))
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            classFeatures: expect.arrayContaining([
              expect.objectContaining({ name: "Test", levelEffects: undefined }),
            ]),
          })
        )
      })

      it("pre-fills the Feature Type and shows existing level effects when editing", () => {
        const feature = makeFeature({
          name: "Divine Sense",
          featureType: "Saving Throw Proficiency",
          levelEffects: [{ level: 1, effects: { savingThrowProficiencies: ["wisdom"] } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit divine sense/i }))
        expect(screen.getByRole("button", { name: /add level/i })).toBeInTheDocument()
        expect(screen.getByRole("checkbox", { name: "WIS" })).toBeChecked()
      })

      it("round-trips levelEffects through edit and save unchanged", () => {
        const onUpdate = vi.fn()
        const feature = makeFeature({
          name: "Divine Sense",
          levelEffects: [{ level: 1, effects: { savingThrowProficiencies: ["wisdom"] } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /edit divine sense/i }))
        fireEvent.click(screen.getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            classFeatures: expect.arrayContaining([
              expect.objectContaining({
                name: "Divine Sense",
                levelEffects: [{ level: 1, effects: { savingThrowProficiencies: ["wisdom"] } }],
              }),
            ]),
          })
        )
      })

      it("pressing Enter in the other proficiency input adds it without submitting the form", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Other Proficiency" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Test" } })
        const input = within(modal).getByLabelText(/new other proficiency/i)
        fireEvent.input(input, { target: { value: "Light Armor" } })
        fireEvent.keyDown(input, { key: "Enter" })
        expect(within(modal).getByText("Light Armor")).toBeInTheDocument()
        expect(within(modal).getByLabelText(/new other proficiency/i)).toHaveValue("")
        // the modal must still be open — Enter should not have submitted the form
        expect(screen.getByRole("dialog")).toBeInTheDocument()
        expect(onUpdate).not.toHaveBeenCalled()
      })

      it("picking a skill from the Add menu adds it without submitting the form", async () => {
        const user = userEvent.setup()
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Skill Proficiency" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Test" } })
        await pickFromAddMenu(user, within(modal).getByRole("button", { name: "Add skill proficiency" }), "Perception")
        expect(within(modal).getByText("Perception")).toBeInTheDocument()
        // the modal must still be open — Enter should not have submitted the form
        expect(screen.getByRole("dialog")).toBeInTheDocument()
        expect(onUpdate).not.toHaveBeenCalled()
      })

      it("a granted skill chip toggles Expertise from its right half and removes from its left half", async () => {
        const user = userEvent.setup()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Skill Proficiency" }))
        await pickFromAddMenu(user, within(modal).getByRole("button", { name: "Add skill proficiency" }), "Perception")

        const expertise = within(modal).getByRole("checkbox", { name: "Expertise for Perception" })
        expect(expertise).not.toBeChecked()
        fireEvent.click(expertise)
        expect(within(modal).getByRole("checkbox", { name: "Expertise for Perception" })).toBeChecked()
        // toggling Expertise must not remove the grant
        expect(within(modal).getByRole("button", { name: "Remove Perception" })).toBeInTheDocument()

        // the chip is a single-click remove — no confirm step
        fireEvent.click(within(modal).getByRole("button", { name: "Remove Perception" }))
        expect(within(modal).queryByRole("button", { name: "Remove Perception" })).not.toBeInTheDocument()
      })

      it("clicking Add Level a second time adds an independent tier at level 1", () => {
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Saving Throw Proficiency" }))
        fireEvent.click(within(modal).getByRole("button", { name: /add level/i }))
        const atLevelInputs = within(modal).getAllByLabelText(/at level/i)
        expect(atLevelInputs).toHaveLength(2)
        expect(atLevelInputs[0]).toHaveValue(1)
        expect(atLevelInputs[1]).toHaveValue(1)
        fireEvent.input(atLevelInputs[1], { target: { value: "3" } })
        fireEvent.keyDown(atLevelInputs[1], { key: "Enter" })
        // the first tier's remove button is unaffected by the second tier's level change
        expect(within(modal).getByRole("button", { name: /remove level 1 entry/i })).toBeInTheDocument()
        expect(within(modal).getByRole("button", { name: /remove level 3 entry/i })).toBeInTheDocument()
      })

      it("removing the first of two tiers keeps the second tier's data intact", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Saving Throw Proficiency" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Test" } })
        // tier 1 (level 1): grant WIS
        fireEvent.click(within(modal).getAllByRole("checkbox", { name: "WIS" })[0])
        // add a second tier, move it to level 3, and grant CON on it
        fireEvent.click(within(modal).getByRole("button", { name: /add level/i }))
        const atLevelInputs = within(modal).getAllByLabelText(/at level/i)
        fireEvent.input(atLevelInputs[1], { target: { value: "3" } })
        fireEvent.keyDown(atLevelInputs[1], { key: "Enter" })
        fireEvent.click(within(modal).getAllByRole("checkbox", { name: "CON" })[1])
        // remove the first tier — only the level-3 tier should survive
        confirmClick(within(modal).getByRole("button", { name: /remove level 1 entry/i }))
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            classFeatures: expect.arrayContaining([
              expect.objectContaining({
                name: "Test",
                levelEffects: [{ level: 3, effects: { savingThrowProficiencies: ["constitution"] } }],
              }),
            ]),
          })
        )
      })
    })

    describe("Size (not level-dependent)", () => {
      it("shows only the Size control on the required Size trait, with no Add Level button", () => {
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit size/i }))
        const modal = screen.getByRole("dialog")
        expect(within(modal).getByRole("combobox", { name: /^size$/i })).toBeInTheDocument()
        expect(within(modal).queryByRole("button", { name: /add level/i })).not.toBeInTheDocument()
      })

      it("persists the required trait's size with no At Level input", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /edit size/i }))
        const modal = screen.getByRole("dialog")
        expect(within(modal).queryByLabelText(/^name$/i)).not.toBeInTheDocument()
        expect(within(modal).queryByLabelText(/at level/i)).not.toBeInTheDocument()
        fireEvent.click(within(modal).getByRole("combobox", { name: /^size$/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Large" }))
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            speciesTraits: expect.arrayContaining([
              expect.objectContaining({
                name: "Size",
                levelEffects: [{ level: 1, effects: { size: "Large" } }],
              }),
            ]),
          })
        )
      })

      it("pre-fills and round-trips the Size control when editing", () => {
        const onUpdate = vi.fn()
        const feature = makeFeature({
          name: "Powerful Build",
          featureType: "Size",
          levelEffects: [{ level: 1, effects: { size: "Large" } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /edit powerful build/i }))
        expect(screen.getByRole("combobox", { name: /^size$/i })).toBeInTheDocument()
        fireEvent.click(screen.getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            classFeatures: expect.arrayContaining([
              expect.objectContaining({
                name: "Powerful Build",
                levelEffects: [{ level: 1, effects: { size: "Large" } }],
              }),
            ]),
          })
        )
      })
    })

    describe("Speed (level-tiered)", () => {
      it("shows the Add Level button and persists Walk/Fly values", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Speed" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Fleet of Foot" } })
        expect(within(modal).getByRole("button", { name: /add level/i })).toBeInTheDocument()
        fireEvent.input(within(modal).getByLabelText(/^walk$/i), { target: { value: "10" } })
        fireEvent.keyDown(within(modal).getByLabelText(/^walk$/i), { key: "Enter" })
        fireEvent.input(within(modal).getByLabelText(/^fly$/i), { target: { value: "30" } })
        fireEvent.keyDown(within(modal).getByLabelText(/^fly$/i), { key: "Enter" })
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            classFeatures: expect.arrayContaining([
              expect.objectContaining({
                name: "Fleet of Foot",
                levelEffects: [{ level: 1, effects: { speed: 10, flySpeed: 30 } }],
              }),
            ]),
          })
        )
      })

      it("persists an explicit Walk speed of 0 instead of clearing it", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Speed" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Petrified" } })
        fireEvent.input(within(modal).getByLabelText(/^walk$/i), { target: { value: "0" } })
        fireEvent.keyDown(within(modal).getByLabelText(/^walk$/i), { key: "Enter" })
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            classFeatures: expect.arrayContaining([
              expect.objectContaining({
                name: "Petrified",
                levelEffects: [{ level: 1, effects: { speed: 0 } }],
              }),
            ]),
          })
        )
      })
    })

    // One ability for the whole feature, and rows of the class's spell slot table: all the slots
    // from that level on
    describe("Spellcasting (an ability, and a slot table by level)", () => {
      const pickSpellcasting = () => {
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Spellcasting" }))
        return modal
      }
      const setSlots = (modal: HTMLElement, tier: number, slotLevel: number, value: string) => {
        const input = within(modal).getByTestId(`level-effect-${tier}-spell-slots-${slotLevel}`)
        fireEvent.input(input, { target: { value } })
        fireEvent.keyDown(input, { key: "Enter" })
      }
      const setAbility = (modal: HTMLElement, ability: string) => {
        fireEvent.click(within(modal).getByRole("combobox", { name: /^spellcasting ability$/i }))
        fireEvent.click(within(modal).getByRole("option", { name: ability }))
      }
      const saved = (onUpdate: ReturnType<typeof vi.fn>) => (onUpdate.mock.calls[0][0] as Character).classFeatures!.at(-1)!

      it("shows the ability, the hint, and a level row with a slot count for each spell level", () => {
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
        const modal = pickSpellcasting()
        expect(within(modal).getByRole("combobox", { name: /^spellcasting ability$/i })).toHaveTextContent("None")
        expect(within(modal).getByTestId("spellcasting-hint")).toBeInTheDocument()
        expect(within(modal).getByLabelText(/^name$/i)).toHaveValue("Spellcasting")
        for (const ordinal of ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th"]) {
          expect(within(modal).getByRole("spinbutton", { name: `${ordinal} level slots` })).toHaveValue(0)
        }
        // the action-only fields must not appear for a mechanical Feature Type
        expect(within(modal).queryByLabelText(/^range$/i)).not.toBeInTheDocument()
      })

      it("persists the ability and the slot counts, leaving out the levels with none", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        const modal = pickSpellcasting()
        setAbility(modal, "Wisdom")
        setSlots(modal, 0, 1, "2")
        setSlots(modal, 0, 2, "1")
        setSlots(modal, 0, 2, "0")
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(saved(onUpdate)).toMatchObject({
          name: "Spellcasting", featureType: "Spellcasting", actionKind: undefined, level: undefined,
          levelEffects: [{ level: 1, effects: { spellcastingAbility: "wisdom", spellSlots: { 1: 2 } } }],
        })
      })

      // e.g. a species trait's innate spellcasting
      it("persists an ability with no slots", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        const modal = pickSpellcasting()
        setAbility(modal, "Charisma")
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(saved(onUpdate).levelEffects).toStrictEqual([{ level: 1, effects: { spellcastingAbility: "charisma" } }])
      })

      it("starts a new level as the next row of the table, from the highest row so far", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        const modal = pickSpellcasting()
        setAbility(modal, "Wisdom")
        setSlots(modal, 0, 1, "2")
        fireEvent.click(within(modal).getByRole("button", { name: /add level/i }))
        expect(within(modal).getByTestId("level-effect-1-level-input")).toHaveValue(2)
        expect(within(modal).getByTestId("level-effect-1-spell-slots-1")).toHaveValue(2)
        setSlots(modal, 1, 1, "3")
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(saved(onUpdate).levelEffects).toEqual([
          { level: 1, effects: { spellcastingAbility: "wisdom", spellSlots: { 1: 2 } } },
          { level: 2, effects: { spellcastingAbility: "wisdom", spellSlots: { 1: 3 } } },
        ])
      })

      it("saves how many spells can be prepared beside the slots, copying both into a new level", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        const modal = pickSpellcasting()
        const setPrepared = (tier: number, value: string) => {
          const input = within(modal).getByTestId(`level-effect-${tier}-prepared-spells`)
          fireEvent.input(input, { target: { value } })
          fireEvent.keyDown(input, { key: "Enter" })
        }
        expect(within(modal).getByRole("spinbutton", { name: "Prepared Spells" })).toHaveValue(0)
        setPrepared(0, "4")
        setSlots(modal, 0, 1, "2")
        fireEvent.click(within(modal).getByRole("button", { name: /add level/i }))
        expect(within(modal).getByTestId("level-effect-1-prepared-spells")).toHaveValue(4)
        setPrepared(1, "5")
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(saved(onUpdate).levelEffects).toEqual([
          { level: 1, effects: { preparedSpells: 4, spellSlots: { 1: 2 } } },
          { level: 2, effects: { preparedSpells: 5, spellSlots: { 1: 2 } } },
        ])
      })

      it("saves the ability onto every row, and clearing it takes it off every row", () => {
        const onUpdate = vi.fn()
        const feature = makeFeature({
          name: "Spellcasting",
          featureType: "Spellcasting",
          levelEffects: [
            { level: 1, effects: { spellcastingAbility: "wisdom", spellSlots: { 1: 2 } } },
            { level: 3, effects: { spellcastingAbility: "wisdom", spellSlots: { 1: 4 } } },
          ],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /edit spellcasting/i }))
        const modal = screen.getByRole("dialog")
        expect(within(modal).getByRole("combobox", { name: /^spellcasting ability$/i })).toHaveTextContent("Wisdom")
        setAbility(modal, "Intelligence")
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(saved(onUpdate).levelEffects?.map((tier) => tier.effects.spellcastingAbility)).toEqual(["intelligence", "intelligence"])

        onUpdate.mockClear()
        fireEvent.click(screen.getByRole("button", { name: /edit spellcasting/i }))
        setAbility(screen.getByRole("dialog"), "None")
        fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /save/i }))
        expect(saved(onUpdate).levelEffects?.every((tier) => !("spellcastingAbility" in tier.effects))).toBe(true)
      })

      it("starts a level 1 row for an ability chosen after every row was removed", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        const modal = pickSpellcasting()
        confirmClick(within(modal).getByTestId("level-effect-0-remove-button"))
        setAbility(modal, "Wisdom")
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(saved(onUpdate).levelEffects).toEqual([{ level: 1, effects: { spellcastingAbility: "wisdom" } }])
      })

      it("has no accessibility violations", async () => {
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
        const modal = pickSpellcasting()
        fireEvent.click(within(modal).getByRole("button", { name: /add level/i }))
        const results = await axe(modal)
        expect(results.violations).toHaveLength(0)
      })

      it("summarises the ability once and each row on the feature's card", () => {
        const feature = makeFeature({
          name: "Spellcasting",
          featureType: "Spellcasting",
          levelEffects: [
            { level: 1, effects: { spellcastingAbility: "wisdom", spellSlots: { 1: 2 } } },
            { level: 3, effects: { spellcastingAbility: "wisdom", preparedSpells: 6, spellSlots: { 1: 4, 2: 2 } } },
          ],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.getAllByText(/Spellcasting Ability: WIS/)).toHaveLength(1)
        expect(screen.getByText("Spellcasting Ability: WIS").textContent).toBe("Spellcasting Ability: WIS")
        expect(screen.getByText("Spell Slots: 2 × 1st").textContent).toBe("Level 1: Spell Slots: 2 × 1st")
        expect(screen.getByText("Prepared Spells: 6 · Spell Slots: 4 × 1st, 2 × 2nd").textContent).toBe("Level 3: Prepared Spells: 6 · Spell Slots: 4 × 1st, 2 × 2nd")
      })
    })

    describe("Granted Spells (spells the feature gives, by level)", () => {
      const spell = (id: string, name: string, level = 1): Spell => ({
        id, name, level, school: "Evocation", castingTime: "1 action", range: "Self", components: "V", duration: "Instantaneous", description: "", prepared: false, known: true,
      })
      const spells = [spell("bless", "Bless"), spell("cure", "Cure Wounds"), spell("aid", "Aid", 2)]
      const pickSpells = () => {
        fireEvent.click(screen.getByRole("button", { name: /add feat$/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Granted Spells" }))
        return modal
      }
      const setFreeCasts = (modal: HTMLElement, tier: number, value: string) => {
        const input = within(modal).getByTestId(`level-effect-${tier}-spells-free-casts`)
        fireEvent.input(input, { target: { value } })
        fireEvent.keyDown(input, { key: "Enter" })
      }
      const saved = (onUpdate: ReturnType<typeof vi.fn>) => (onUpdate.mock.calls[0][0] as Character).feats!.at(-1)!

      it("is offered, with its hint and a level 1 row picking from the character's spells", async () => {
        const user = userEvent.setup()
        render(() => <FeaturesModule character={makeCharacter({ spells })} onUpdate={vi.fn()} />)
        const modal = pickSpells()
        expect(within(modal).getByTestId("spells-hint")).toBeInTheDocument()
        expect(within(modal).getByTestId("level-effect-0-level-input")).toHaveValue(1)
        await user.click(within(modal).getByTestId("level-effect-0-spells-add"))
        await waitFor(() => expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Bless", "Cure Wounds", "Aid"]))
      })

      it("says to add spells first when the character has none", () => {
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
        const modal = pickSpells()
        expect(within(modal).getByText("Add spells on the Spells tab first")).toBeInTheDocument()
      })

      it("saves each level's spells, slot casting and free casts, and the recharge once free casts are given", async () => {
        const user = userEvent.setup()
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter({ spells })} onUpdate={onUpdate} />)
        const modal = pickSpells()
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Fey Touched" } })
        await pickFromAddMenu(user, within(modal).getByTestId("level-effect-0-spells-add"), "Bless")
        await pickFromAddMenu(user, within(modal).getByTestId("level-effect-0-spells-add"), "Cure Wounds")
        fireEvent.click(within(modal).getByRole("checkbox", { name: "Cast with spell slots (always prepared)" }))
        expect(within(modal).queryByTestId("feature-spells-recharge-select")).not.toBeInTheDocument()
        setFreeCasts(modal, 0, "1")
        fireEvent.click(within(modal).getByTestId("feature-spells-recharge-select"))
        fireEvent.click(screen.getByRole("option", { name: "Short Rest" }))
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(saved(onUpdate)).toEqual(expect.objectContaining({
          name: "Fey Touched",
          featureType: "Granted Spells",
          rechargeOn: "short-rest",
          levelEffects: [{ level: 1, effects: { grantedSpellIds: ["bless", "cure"], grantedSpellsUseSlots: true, grantedSpellsFreeCasts: 1 } }],
        }))
      })

      it("recharges free casts on a Long Rest unless another rest is picked", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter({ spells })} onUpdate={onUpdate} />)
        const modal = pickSpells()
        setFreeCasts(modal, 0, "1")
        expect(within(modal).getByTestId("feature-spells-recharge-select")).toHaveTextContent("Long Rest")
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(saved(onUpdate).rechargeOn).toBe("long-rest")
      })

      it("keeps None once picked, when the free casts change again", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter({ spells })} onUpdate={onUpdate} />)
        const modal = pickSpells()
        setFreeCasts(modal, 0, "1")
        fireEvent.click(within(modal).getByTestId("feature-spells-recharge-select"))
        fireEvent.click(screen.getByRole("option", { name: "None" }))
        setFreeCasts(modal, 0, "2")
        expect(within(modal).getByTestId("feature-spells-recharge-select")).toHaveTextContent("None")
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(saved(onUpdate).rechargeOn).toBeUndefined()
      })

      it("drops the recharge once no level gives free casts", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter({ spells })} onUpdate={onUpdate} />)
        const modal = pickSpells()
        setFreeCasts(modal, 0, "1")
        setFreeCasts(modal, 0, "0")
        expect(within(modal).queryByTestId("feature-spells-recharge-select")).not.toBeInTheDocument()
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(saved(onUpdate).rechargeOn).toBeUndefined()
      })

      it("saves no recharge for a Granted Spells feature stored with one but no free casts", () => {
        const base = makeFeature({ featureType: "Granted Spells", rechargeOn: "long-rest", levelEffects: [{ level: 1, effects: { grantedSpellIds: ["bless"], grantedSpellsUseSlots: true } }] })
        expect(featureFromForm(featureToForm(base), base).rechargeOn).toBeUndefined()
      })

      it("lists each level's spells on the card, by name", () => {
        const feature = makeFeature({
          id: "life", name: "Life Domain", featureType: "Granted Spells",
          levelEffects: [
            { level: 1, effects: { grantedSpellIds: ["bless", "cure"], grantedSpellsUseSlots: true } },
            { level: 3, effects: { grantedSpellIds: ["aid", "gone"], grantedSpellsFreeCasts: 2 } },
          ],
        })
        render(() => <FeaturesModule character={makeCharacter({ spells, classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.getByText(/Spells: Bless, Cure Wounds/).textContent).toBe("Level 1: Spells: Bless, Cure Wounds · Always prepared")
        expect(screen.getByText(/Spells: Aid/).textContent).toBe("Level 3: Spells: Aid, Unknown spell · 2 free casts each")
      })

      it("tracks each spell's free casts on the card, spending and restoring them", () => {
        const onUpdate = vi.fn()
        const feature = makeFeature({
          id: "fey", name: "Fey Touched", source: "feat", featureType: "Granted Spells", rechargeOn: "long-rest", spentFreeCastsBySpellId: { bless: 1 },
          levelEffects: [{ level: 1, effects: { grantedSpellIds: ["bless", "cure"], grantedSpellsFreeCasts: 1 } }, { level: 9, effects: { grantedSpellIds: ["aid"], grantedSpellsFreeCasts: 1 } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ level: 3, spells, feats: [feature] })} onUpdate={onUpdate} />)
        expect(screen.getByTestId("feature-spell-casts-fey-bless")).toHaveTextContent("Bless")
        expect(screen.getByTestId("feature-spell-casts-fey-cure")).toHaveTextContent("Cure Wounds")
        // A tier not reached gives no free casts yet
        expect(screen.queryByTestId("feature-spell-casts-fey-aid")).not.toBeInTheDocument()
        fireEvent.click(within(screen.getByTestId("feature-spell-casts-fey-cure")).getByRole("button", { name: "Cure Wounds free cast available (click to use)" }))
        expect((onUpdate.mock.calls[0][0] as Character).feats![0].spentFreeCastsBySpellId).toEqual({ bless: 1, cure: 1 })
      })

      it("drops the spent free casts when the feature stops being a Granted Spells feature", () => {
        const base = makeFeature({ featureType: "Granted Spells", spentFreeCastsBySpellId: { bless: 1 } })
        const saved = featureFromForm({ ...featureToForm(base), featureType: "Custom", levelEffects: [] }, base)
        expect(saved).not.toHaveProperty("spentFreeCastsBySpellId", expect.anything())
        expect(featureFromForm(featureToForm(base), base).spentFreeCastsBySpellId).toEqual({ bless: 1 })
      })
    })

    describe("Ability Score Improvement (required: a list of levels)", () => {
      const asi = (levels: number[]) => makeFeature({
        id: "asi", name: "Ability Score Improvement", featureType: "Ability Score Improvement",
        levelEffects: [{ level: 1, effects: { abilityScoreImprovementLevels: levels } }],
      })
      const openAsi = (levels: number[], onUpdate = vi.fn()) => {
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [asi(levels)] })} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: "Edit Ability Score Improvement" }))
        return screen.getByRole("dialog")
      }
      const savedLevels = (onUpdate: ReturnType<typeof vi.fn>) =>
        (onUpdate.mock.calls[0][0] as Character).classFeatures!.find((f) => f.id === "asi")!.levelEffects

      it("lists its levels on its card", () => {
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [asi([4, 8, 12, 16, 19])] })} onUpdate={vi.fn()} />)
        expect(screen.getByText("Levels: 4, 8, 12, 16, 19")).toBeInTheDocument()
      })

      it("is titled with its type and has no Name, Feature Type or level rows", () => {
        const modal = openAsi([4, 8, 12, 16, 19])
        expect(within(modal).getByRole("heading", { name: "Edit Ability Score Improvement" })).toBeInTheDocument()
        expect(within(modal).queryByTestId("feature-name-input")).not.toBeInTheDocument()
        expect(within(modal).queryByTestId("feature-type-select")).not.toBeInTheDocument()
        expect(within(modal).queryByTestId("level-effect-0-level-input")).not.toBeInTheDocument()
        for (const level of [4, 8, 12, 16, 19]) {
          expect(within(modal).getByRole("button", { name: `Remove level ${level}` })).toBeInTheDocument()
        }
      })

      it("adds a level in order, so a Fighter's extra levels fit between the others", async () => {
        const user = userEvent.setup()
        const onUpdate = vi.fn()
        const modal = openAsi([4, 8, 12, 16, 19], onUpdate)
        await pickFromAddMenu(user, within(modal).getByRole("button", { name: "Add level" }), "6")
        await pickFromAddMenu(user, within(modal).getByRole("button", { name: "Add level" }), "14")
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(savedLevels(onUpdate)).toEqual([{ level: 1, effects: { abilityScoreImprovementLevels: [4, 6, 8, 12, 14, 16, 19] } }])
      })

      it("removes a level", () => {
        const onUpdate = vi.fn()
        const modal = openAsi([4, 8, 12, 16, 19], onUpdate)
        fireEvent.click(within(modal).getByRole("button", { name: "Remove level 19" }))
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(savedLevels(onUpdate)).toEqual([{ level: 1, effects: { abilityScoreImprovementLevels: [4, 8, 12, 16] } }])
      })
    })

    describe("Custom", () => {
      it("shows no type chip on a Custom feature's card", () => {
        const feature = makeFeature({ id: "lucky", name: "Lucky", featureType: "Custom", description: "Reroll." })
        render(() => <FeaturesModule character={makeCharacter({ feats: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.getByText("Lucky")).toBeInTheDocument()
        expect(screen.queryByText("Custom")).not.toBeInTheDocument()
      })
    })

    describe("Senses (level-tiered)", () => {
      it("persists a Darkvision grant", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add species trait/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Senses" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Darkvision" } })
        fireEvent.input(within(modal).getByLabelText(/^darkvision$/i), { target: { value: "60" } })
        fireEvent.keyDown(within(modal).getByLabelText(/^darkvision$/i), { key: "Enter" })
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            speciesTraits: expect.arrayContaining([
              expect.objectContaining({
                name: "Darkvision",
                levelEffects: [{ level: 1, effects: { senses: { darkvision: 60 } } }],
              }),
            ]),
          })
        )
      })

      it("persists an explicit sense value of 0 instead of clearing it", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add species trait/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Senses" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "No Darkvision" } })
        fireEvent.input(within(modal).getByLabelText(/^darkvision$/i), { target: { value: "0" } })
        fireEvent.keyDown(within(modal).getByLabelText(/^darkvision$/i), { key: "Enter" })
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            speciesTraits: expect.arrayContaining([
              expect.objectContaining({
                name: "No Darkvision",
                levelEffects: [{ level: 1, effects: { senses: { darkvision: 0 } } }],
              }),
            ]),
          })
        )
      })
    })

    describe("Damage Resistance/Immunity/Vulnerability (level-tiered)", () => {
      it("persists a granted damage resistance", async () => {
        const user = userEvent.setup()
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add species trait/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Damage Resistance/Immunity/Vulnerability" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Dwarven Resilience" } })
        await pickFromAddMenu(user, within(modal).getByRole("button", { name: "Add damage resistance" }), "Poison")
        expect(within(modal).getByText("Poison")).toBeInTheDocument()
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            speciesTraits: expect.arrayContaining([
              expect.objectContaining({
                name: "Dwarven Resilience",
                levelEffects: [{ level: 1, effects: { resistances: ["Poison"] } }],
              }),
            ]),
          })
        )
      })
    })

    describe("Condition Immunity (level-tiered)", () => {
      it("persists a granted condition immunity", async () => {
        const user = userEvent.setup()
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add species trait/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Condition Immunity" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Fey Ancestry" } })
        await pickFromAddMenu(user, within(modal).getByRole("button", { name: "Add condition immunity" }), "Charmed")
        expect(within(modal).getByText("Charmed")).toBeInTheDocument()
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            speciesTraits: expect.arrayContaining([
              expect.objectContaining({
                name: "Fey Ancestry",
                levelEffects: [{ level: 1, effects: { conditionImmunities: ["Charmed"] } }],
              }),
            ]),
          })
        )
      })
    })

    describe("Advantage/Disadvantage (level-tiered)", () => {
      function openSkillEffectForm(onUpdate = vi.fn()) {
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add species trait/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Advantage/Disadvantage" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Keen Senses" } })
        return modal
      }
      // The two lists each have a menu, and jsdom keeps a closed one mounted, so a pick is scoped to
      // the menu its own "+ Add" opened.
      async function openMenu(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement) {
        await user.click(trigger)
        return waitFor(() => screen.getAllByRole("menu").find((menu) => menu.getAttribute("aria-labelledby") === trigger.id)!)
      }
      async function pick(user: ReturnType<typeof userEvent.setup>, modal: HTMLElement, list: "advantage" | "disadvantage", skill: string) {
        const menu = await openMenu(user, within(modal).getByRole("button", { name: `Add ${list}` }))
        await user.click(within(menu).getByRole("menuitem", { name: skill }))
      }

      it("persists the rolls and skills it grants advantage and disadvantage on, in the order offered", async () => {
        const user = userEvent.setup()
        const onUpdate = vi.fn()
        const modal = openSkillEffectForm(onUpdate)
        await pick(user, modal, "advantage", "Perception")
        await pick(user, modal, "advantage", "Insight")
        await pick(user, modal, "advantage", "Initiative")
        await pick(user, modal, "disadvantage", "Stealth")
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            speciesTraits: expect.arrayContaining([
              expect.objectContaining({
                name: "Keen Senses",
                featureType: "Advantage/Disadvantage",
                levelEffects: [{ level: 1, effects: { rollAdvantage: ["initiative"], skillAdvantage: ["insight", "perception"], skillDisadvantage: ["stealth"] } }],
              }),
            ]),
          })
        )
      })

      it("doesn't offer a skill in one list once it's in the other", async () => {
        const user = userEvent.setup()
        const modal = openSkillEffectForm()
        await pick(user, modal, "advantage", "Perception")
        const menu = await openMenu(user, within(modal).getByRole("button", { name: "Add disadvantage" }))
        expect(within(menu).getByRole("menuitem", { name: "Stealth" })).toBeInTheDocument()
        expect(within(menu).queryByRole("menuitem", { name: "Perception" })).not.toBeInTheDocument()
        expect(within(menu).queryByRole("menuitem", { name: "This Weapon's Attacks" })).not.toBeInTheDocument()
      })

      it("stores an emptied list as absent", async () => {
        const user = userEvent.setup()
        const onUpdate = vi.fn()
        const modal = openSkillEffectForm(onUpdate)
        await pick(user, modal, "advantage", "Perception")
        fireEvent.click(within(modal).getByRole("button", { name: "Remove advantage Perception" }))
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            speciesTraits: expect.arrayContaining([
              expect.objectContaining({ name: "Keen Senses", levelEffects: [{ level: 1, effects: {} }] }),
            ]),
          })
        )
      })
    })

    describe("Language (level-tiered)", () => {
      it("persists a granted language", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add species trait/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Language" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Draconic Ancestry" } })
        const input = within(modal).getByLabelText(/new language/i)
        fireEvent.input(input, { target: { value: "Draconic" } })
        fireEvent.keyDown(input, { key: "Enter" })
        expect(within(modal).getByText("Draconic")).toBeInTheDocument()
        // Enter should not have submitted the form
        expect(screen.getByRole("dialog")).toBeInTheDocument()
        expect(onUpdate).not.toHaveBeenCalled()
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            speciesTraits: expect.arrayContaining([
              expect.objectContaining({
                name: "Draconic Ancestry",
                levelEffects: [{ level: 1, effects: { languages: ["Draconic"] } }],
              }),
            ]),
          })
        )
      })
    })

    describe("Carrying Capacity (level-tiered)", () => {
      it("persists a bonus and multiplier", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add species trait/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Carrying Capacity" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Powerful Build" } })
        const multiplierInput = within(modal).getByLabelText(/multiplier/i)
        fireEvent.input(multiplierInput, { target: { value: "2" } })
        fireEvent.keyDown(multiplierInput, { key: "Enter" })
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            speciesTraits: expect.arrayContaining([
              expect.objectContaining({
                name: "Powerful Build",
                levelEffects: [{ level: 1, effects: { carryingCapacityMultiplier: 2 } }],
              }),
            ]),
          })
        )
      })
    })

    describe("Ability Scores (level-tiered)", () => {
      it("shows the Add Level button and persists a bonus to a Species Trait", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add species trait/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Ability Scores" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Hill Dwarf Toughness" } })
        expect(within(modal).getByRole("button", { name: /add level/i })).toBeInTheDocument()
        fireEvent.click(within(modal).getByRole("button", { name: "Ability Score" }))
        const conBonus = within(modal).getByLabelText(/^con bonus$/i)
        fireEvent.input(conBonus, { target: { value: "2" } })
        fireEvent.keyDown(conBonus, { key: "Enter" })
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            speciesTraits: expect.arrayContaining([
              expect.objectContaining({
                name: "Hill Dwarf Toughness",
                levelEffects: [{ level: 1, effects: { abilityScores: { constitution: 2 } } }],
              }),
            ]),
          })
        )
      })

      it("persists an ability score floor to a Feat", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add feat/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Ability Scores" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Boon of Combat Prowess" } })
        fireEvent.click(within(modal).getByRole("button", { name: /Ability Score Floor/i }))
        const strFloor = within(modal).getByLabelText(/^str floor$/i)
        fireEvent.input(strFloor, { target: { value: "19" } })
        fireEvent.keyDown(strFloor, { key: "Enter" })
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            feats: expect.arrayContaining([
              expect.objectContaining({
                name: "Boon of Combat Prowess",
                levelEffects: [{ level: 1, effects: { abilityScoreFloors: { strength: 19 } } }],
              }),
            ]),
          })
        )
      })

      it("persists an ability score max cap to a Feat", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add feat/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Ability Scores" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Curse of the Withering Grip" } })
        fireEvent.click(within(modal).getByRole("button", { name: /Ability Score Max Cap/i }))
        const strCap = within(modal).getByLabelText(/^str max cap$/i)
        fireEvent.input(strCap, { target: { value: "15" } })
        fireEvent.keyDown(strCap, { key: "Enter" })
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            feats: expect.arrayContaining([
              expect.objectContaining({
                name: "Curse of the Withering Grip",
                levelEffects: [{ level: 1, effects: { abilityScoreMaxCaps: { strength: 15 } } }],
              }),
            ]),
          })
        )
      })

      it("persists an ability score base max to a Feat", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add feat/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Ability Scores" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Epic Boon of Fortitude" } })
        fireEvent.click(within(modal).getByRole("button", { name: /Ability Score Base Max/i }))
        const strBaseMax = within(modal).getByLabelText(/^str base max$/i)
        fireEvent.input(strBaseMax, { target: { value: "25" } })
        fireEvent.keyDown(strBaseMax, { key: "Enter" })
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            feats: expect.arrayContaining([
              expect.objectContaining({
                name: "Epic Boon of Fortitude",
                levelEffects: [{ level: 1, effects: { abilityScoreBaseMax: { strength: 25 } } }],
              }),
            ]),
          })
        )
      })

      it("persists a Background-granted ability score bonus (2024 Background ASI)", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add background feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Ability Scores" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Acolyte" } })
        fireEvent.click(within(modal).getByRole("button", { name: "Ability Score" }))
        const wisBonus = within(modal).getByLabelText(/^wis bonus$/i)
        fireEvent.input(wisBonus, { target: { value: "2" } })
        fireEvent.keyDown(wisBonus, { key: "Enter" })
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            backgroundFeatures: expect.arrayContaining([
              expect.objectContaining({
                name: "Acolyte",
                source: "background",
                levelEffects: [{ level: 1, effects: { abilityScores: { wisdom: 2 } } }],
              }),
            ]),
          })
        )
      })

      it("pre-fills the Feature Type and shows the existing bonus when editing", () => {
        const feature = makeFeature({
          name: "Hill Dwarf Toughness",
          source: "species-trait",
          featureType: "Ability Scores",
          levelEffects: [{ level: 1, effects: { abilityScores: { constitution: 2 } } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ speciesTraits: [feature] })} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit hill dwarf toughness/i }))
        expect(screen.getByRole("button", { name: /add level/i })).toBeInTheDocument()
        expect(screen.getByLabelText(/^con bonus$/i)).toHaveValue(2)
      })

      it("collapses all four ability score subsections by default on a brand-new feature", () => {
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /add feat/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Ability Scores" }))
        expect(within(modal).queryByLabelText(/^str bonus$/i)).not.toBeInTheDocument()
        expect(within(modal).queryByLabelText(/^str floor$/i)).not.toBeInTheDocument()
        expect(within(modal).queryByLabelText(/^str max cap$/i)).not.toBeInTheDocument()
        expect(within(modal).queryByLabelText(/^str base max$/i)).not.toBeInTheDocument()
      })

      it("expands only the subsection with existing data when editing, leaving empty ones collapsed", () => {
        const feature = makeFeature({
          name: "Curse of the Withering Grip",
          source: "feat",
          featureType: "Ability Scores",
          levelEffects: [{ level: 1, effects: { abilityScoreMaxCaps: { strength: 15 } } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ feats: [feature] })} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit curse of the withering grip/i }))
        expect(screen.getByLabelText(/^str max cap$/i)).toHaveValue(15)
        expect(screen.queryByLabelText(/^str bonus$/i)).not.toBeInTheDocument()
        expect(screen.queryByLabelText(/^str floor$/i)).not.toBeInTheDocument()
        expect(screen.queryByLabelText(/^str base max$/i)).not.toBeInTheDocument()
      })

      it("keeps a manually expanded (empty) subsection open after editing an unrelated field in the same row", () => {
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /add feat/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Ability Scores" }))
        fireEvent.click(within(modal).getByRole("button", { name: /Ability Score Max Cap/i }))
        expect(within(modal).getByLabelText(/^str max cap$/i)).toBeInTheDocument()

        // Editing the (unrelated) "At Level" field in the same row replaces the tier object,
        // remounting the row — the Max Cap section's open state must survive that remount.
        const atLevel = within(modal).getByLabelText(/^at level$/i)
        fireEvent.input(atLevel, { target: { value: "4" } })
        fireEvent.keyDown(atLevel, { key: "Enter" })
        expect(within(modal).getByLabelText(/^str max cap$/i)).toBeInTheDocument()
      })

      it("keeps a manually collapsed (populated) subsection closed after editing an unrelated field in the same row", () => {
        const feature = makeFeature({
          name: "Curse of the Withering Grip",
          source: "feat",
          featureType: "Ability Scores",
          levelEffects: [{ level: 1, effects: { abilityScoreMaxCaps: { strength: 15 } } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ feats: [feature] })} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit curse of the withering grip/i }))
        const capTrigger = screen.getByRole("button", { name: /Ability Score Max Cap/i })
        expect(capTrigger).toHaveAttribute("aria-expanded", "true")
        fireEvent.click(capTrigger)
        // jsdom never fires the transitionend Kobalte's Collapsible waits for before unmounting
        // closed content, so the DOM node can briefly linger here — aria-expanded is the reliable,
        // environment-independent signal that the open state itself actually flipped.
        expect(capTrigger).toHaveAttribute("aria-expanded", "false")

        const atLevel = screen.getByLabelText(/^at level$/i)
        fireEvent.input(atLevel, { target: { value: "4" } })
        fireEvent.keyDown(atLevel, { key: "Enter" })
        expect(screen.getByRole("button", { name: /Ability Score Max Cap/i })).toHaveAttribute("aria-expanded", "false")
      })

      it("re-indexes a manually expanded subsection's open state when an earlier tier is removed", () => {
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /add feat/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Ability Scores" }))
        fireEvent.click(within(modal).getByRole("button", { name: /add level/i }))
        // both tiers start with all subsections collapsed — manually expand the SECOND
        // tier's Max Cap subsection only
        const capTriggers = within(modal).getAllByRole("button", { name: /Ability Score Max Cap/i })
        expect(capTriggers).toHaveLength(2)
        fireEvent.click(capTriggers[1])
        expect(capTriggers[1]).toHaveAttribute("aria-expanded", "true")
        // remove the FIRST tier — without re-indexing, the surviving row (now array index 0)
        // would incorrectly pick up the first tier's (collapsed) open state
        confirmClick(within(modal).getAllByRole("button", { name: /remove level 1 entry/i })[0])
        expect(within(modal).getByRole("button", { name: /Ability Score Max Cap/i })).toHaveAttribute("aria-expanded", "true")
      })

      it("round-trips levelEffects through edit and save unchanged", () => {
        const onUpdate = vi.fn()
        const feature = makeFeature({
          name: "Hill Dwarf Toughness",
          source: "species-trait",
          levelEffects: [{ level: 1, effects: { abilityScores: { constitution: 2 } } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ speciesTraits: [feature] })} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /edit hill dwarf toughness/i }))
        fireEvent.click(screen.getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            speciesTraits: expect.arrayContaining([
              expect.objectContaining({
                name: "Hill Dwarf Toughness",
                levelEffects: [{ level: 1, effects: { abilityScores: { constitution: 2 } } }],
              }),
            ]),
          })
        )
      })
    })

    describe("Max HP Bonus (single tier, fixed at level 1)", () => {
      it("has no Add Level button or At Level field, and persists an HP-per-level bonus to a Species Trait", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add species trait/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Max HP Bonus" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Dwarven Toughness" } })
        expect(within(modal).queryByRole("button", { name: /add level/i })).not.toBeInTheDocument()
        expect(within(modal).queryByLabelText(/^at level$/i)).not.toBeInTheDocument()
        const bonusInput = within(modal).getByLabelText(/max hp bonus/i)
        fireEvent.input(bonusInput, { target: { value: "1" } })
        fireEvent.keyDown(bonusInput, { key: "Enter" })
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            speciesTraits: expect.arrayContaining([
              expect.objectContaining({
                name: "Dwarven Toughness",
                levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 1 } }],
              }),
            ]),
          })
        )
      })

      it("persists a bonus to a Feat added at a later level with no level field to set", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add feat/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Max HP Bonus" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Tough" } })
        const bonusInput = within(modal).getByLabelText(/max hp bonus/i)
        fireEvent.input(bonusInput, { target: { value: "2" } })
        fireEvent.keyDown(bonusInput, { key: "Enter" })
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            feats: expect.arrayContaining([
              expect.objectContaining({
                name: "Tough",
                levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 2 } }],
              }),
            ]),
          })
        )
      })

      it("pre-fills the Feature Type and shows the existing bonus when editing", () => {
        const feature = makeFeature({
          name: "Dwarven Toughness",
          source: "species-trait",
          featureType: "Max HP Bonus",
          levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 1 } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ speciesTraits: [feature] })} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit dwarven toughness/i }))
        expect(screen.queryByRole("button", { name: /add level/i })).not.toBeInTheDocument()
        expect(screen.queryByLabelText(/^at level$/i)).not.toBeInTheDocument()
        expect(screen.getByLabelText(/max hp bonus/i)).toHaveValue(1)
      })

      it("round-trips levelEffects through edit and save unchanged", () => {
        const onUpdate = vi.fn()
        const feature = makeFeature({
          name: "Dwarven Toughness",
          source: "species-trait",
          levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 1 } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ speciesTraits: [feature] })} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /edit dwarven toughness/i }))
        fireEvent.click(screen.getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            speciesTraits: expect.arrayContaining([
              expect.objectContaining({
                name: "Dwarven Toughness",
                levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 1 } }],
              }),
            ]),
          })
        )
      })
    })

    it("clears level effects and action fields when switching the Feature Type", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Spellcasting" }))
      fireEvent.click(within(modal).getByRole("combobox", { name: /^spellcasting ability$/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Wisdom" }))
      // switching away from Spellcasting should drop the value that was just set
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
      expect(within(modal).queryByRole("combobox", { name: /^spellcasting ability$/i })).not.toBeInTheDocument()
      expect(within(modal).getByRole("combobox", { name: /Action Kind/i })).toBeInTheDocument()
      // Name is pre-filled with the type's name, which picking
      // Action keeps — overwrite it with a custom name
      fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Test" } })
      fireEvent.click(within(modal).getByRole("combobox", { name: /Action Kind/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
      expect(within(modal).getByLabelText(/^range$/i)).toBeInTheDocument()
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          classFeatures: expect.arrayContaining([
            expect.objectContaining({ name: "Test", actionKind: "action", levelEffects: undefined }),
          ]),
        })
      )
    })

    describe("Action At Level", () => {
      it("shows an At Level input defaulting to 1 when Feature Type is Action", () => {
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
        expect(within(modal).getByLabelText(/at level/i)).toHaveValue(1)
      })

      it("persists the At Level value on a new action feature", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /add class feature/i }))
        const modal = screen.getByRole("dialog")
        fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Action" }))
        fireEvent.input(within(modal).getByLabelText(/^name$/i), { target: { value: "Extra Attack" } })
        const atLevel = within(modal).getByLabelText(/at level/i)
        fireEvent.input(atLevel, { target: { value: "5" } })
        fireEvent.blur(atLevel)
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            classFeatures: expect.arrayContaining([
              expect.objectContaining({ name: "Extra Attack", actionKind: "action", level: 5 }),
            ]),
          })
        )
      })

      it("pre-fills the At Level input when editing an existing action feature", () => {
        const feature = makeFeature({ name: "Extra Attack", actionKind: "action", featureType: "Action", level: 5 })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        fireEvent.click(screen.getByRole("button", { name: /edit extra attack/i }))
        expect(screen.getByLabelText(/at level/i)).toHaveValue(5)
      })
    })
  })

  describe("uses tracker in feature card", () => {
    it("shows pip tracker when feature has maxUses > 0", () => {
      const feature = makeFeature({ actionKind: "action", maxUses: 3, spentUses: 0 })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
      expect(screen.getAllByLabelText("Charge available (click to use)")).toHaveLength(3)
    })

    it("does not show pip tracker when feature has no maxUses", () => {
      const feature = makeFeature({ actionKind: "action" })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
      expect(screen.queryByLabelText("Charge available (click to use)")).not.toBeInTheDocument()
    })

    it("reflects used pips correctly", () => {
      const feature = makeFeature({ actionKind: "action", maxUses: 3, spentUses: 1 })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
      expect(screen.getAllByLabelText("Charge spent (click to restore)")).toHaveLength(1)
      expect(screen.getAllByLabelText("Charge available (click to use)")).toHaveLength(2)
    })

    it("marks each available use with a sparkle", () => {
      const feature = makeFeature({ actionKind: "action", maxUses: 3, spentUses: 0 })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
      expect(screen.getAllByLabelText("Charge available (click to use)")[0].querySelector(".lucide-sparkle")).not.toBeNull()
    })

    it("calls onUpdate with updated uses when pip is clicked", () => {
      const onUpdate = vi.fn()
      const feature = makeFeature({ id: "f-1", actionKind: "action", maxUses: 3, spentUses: 0 })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={onUpdate} />)
      fireEvent.click(screen.getAllByLabelText("Charge available (click to use)")[0])
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          classFeatures: expect.arrayContaining([
            expect.objectContaining({ id: "f-1", spentUses: 1 }),
          ]),
        })
      )
    })

    describe("repeatable (per-level) max uses", () => {
      it("computes the pip total as maxUsesPerLevel * character level", () => {
        const feature = makeFeature({ actionKind: "action", maxUsesMode: "per-level", maxUsesPerLevel: 1, spentUses: 0 })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature], level: 3 })} onUpdate={vi.fn()} />)
        expect(screen.getAllByLabelText("Charge available (click to use)")).toHaveLength(3)
      })

      it("shows a stepper instead of pips once the per-level total exceeds 5", () => {
        const feature = makeFeature({ actionKind: "action", maxUsesMode: "per-level", maxUsesPerLevel: 5, spentUses: 0 })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature], level: 3 })} onUpdate={vi.fn()} />)
        expect(screen.queryByLabelText("Charge available (click to use)")).not.toBeInTheDocument()
        expect(screen.getByRole("button", { name: /increase/i })).toBeInTheDocument()
        expect(screen.getByDisplayValue("15")).toBeInTheDocument()
      })

      it("recalculates the total when character level changes, with no edit to the feature itself", () => {
        const feature = makeFeature({ actionKind: "action", maxUsesMode: "per-level", maxUsesPerLevel: 1, spentUses: 0 })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature], level: 4 })} onUpdate={vi.fn()} />)
        expect(screen.getAllByLabelText("Charge available (click to use)")).toHaveLength(4)
      })
    })

    describe("proficiency-bonus max uses", () => {
      it("shows one pip per point of the calculated proficiency bonus", () => {
        const feature = makeFeature({ actionKind: "action", maxUsesMode: "proficiency-bonus", spentUses: 0 })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature], level: 9, useCalculatedProficiencyBonus: true })} onUpdate={vi.fn()} />)
        expect(screen.getAllByLabelText("Charge available (click to use)")).toHaveLength(4)
      })

      it("follows a custom proficiency bonus", () => {
        const feature = makeFeature({ actionKind: "action", maxUsesMode: "proficiency-bonus", spentUses: 0 })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature], level: 1, useCalculatedProficiencyBonus: false, proficiencyBonus: 5 })} onUpdate={vi.fn()} />)
        expect(screen.getAllByLabelText("Charge available (click to use)")).toHaveLength(5)
      })
    })
  })

  describe("spent hit dice tracker in feature card", () => {
    it("marks each available hit die with dice", () => {
      const feature = makeFeature({ name: "Hit Points", levelEffects: [{ level: 1, effects: { hitDiceSize: 10 } }] })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature], level: 1, spentHitDice: 0 })} onUpdate={vi.fn()} />)
      expect(screen.getByLabelText("Hit die available").querySelector(".lucide-dices")).not.toBeNull()
    })

    it("shows the pip tracker on the card of the feature currently granting hitDiceSize", () => {
      const feature = makeFeature({ name: "Hit Points", levelEffects: [{ level: 1, effects: { hitDiceSize: 10 } }] })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature], level: 1, spentHitDice: 0 })} onUpdate={vi.fn()} />)
      expect(screen.getByText("Spent Hit Dice")).toBeInTheDocument()
      expect(screen.getAllByLabelText("Hit die available")).toHaveLength(1)
    })

    it("does not show the tracker on a feature that doesn't grant hitDiceSize", () => {
      const feature = makeFeature({ name: "Action Surge" })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
      expect(screen.queryByText("Spent Hit Dice")).not.toBeInTheDocument()
    })

    it("does not show the tracker anywhere when no feature grants hitDiceSize", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.queryByText("Spent Hit Dice")).not.toBeInTheDocument()
    })

    it("shows a stepper instead of pips when character level is above 5", () => {
      const feature = makeFeature({ name: "Hit Points", levelEffects: [{ level: 1, effects: { hitDiceSize: 10 } }] })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature], level: 8, spentHitDice: 2 })} onUpdate={vi.fn()} />)
      expect(screen.getByText("Spent Hit Dice")).toBeInTheDocument()
      expect(screen.queryByLabelText("Hit die available")).not.toBeInTheDocument()
      expect(screen.getByRole("button", { name: /increase/i })).toBeInTheDocument()
    })

    it("calls onUpdate with the character's spentHitDice updated when a pip is clicked", () => {
      const onUpdate = vi.fn()
      const feature = makeFeature({ name: "Hit Points", levelEffects: [{ level: 1, effects: { hitDiceSize: 10 } }] })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature], level: 1, spentHitDice: 0 })} onUpdate={onUpdate} />)
      fireEvent.click(screen.getAllByLabelText("Hit die available")[0])
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ spentHitDice: 1 }))
    })

    it("shows the tracker only once when multiple features could grant hitDiceSize", () => {
      const featureA = makeFeature({ id: "f-a", name: "A", levelEffects: [{ level: 1, effects: { hitDiceSize: 8 } }] })
      const featureB = makeFeature({ id: "f-b", name: "B", levelEffects: [{ level: 1, effects: { hitDiceSize: 10 } }] })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [featureA, featureB], level: 1 })} onUpdate={vi.fn()} />)
      expect(screen.getAllByLabelText("Hit die available")).toHaveLength(1)
    })

    it("shows the tracker only once even when two features share the same name and kind", () => {
      // Both compare equal under a name+kind label ("Hit Points Class Feature"); only comparing by
      // the feature's own id can tell them apart and pick the one that's actually currently active.
      const featureA = makeFeature({ id: "f-a", name: "Hit Points", levelEffects: [{ level: 1, effects: { hitDiceSize: 8 } }] })
      const featureB = makeFeature({ id: "f-b", name: "Hit Points", levelEffects: [{ level: 1, effects: { hitDiceSize: 10 } }] })
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [featureA, featureB], level: 1 })} onUpdate={vi.fn()} />)
      expect(screen.getAllByLabelText("Hit die available")).toHaveLength(1)
    })
  })

  describe("feature card detail display", () => {
    describe("Action scalar fields", () => {
      it("shows an 'At Level' badge when level is set", () => {
        const feature = makeFeature({ actionKind: "action", level: 5 })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.getByText("At Level 5")).toBeInTheDocument()
      })

      it("does not show an 'At Level' badge when level is not set", () => {
        const feature = makeFeature({ actionKind: "action" })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.queryByText(/^At Level/)).not.toBeInTheDocument()
      })

      it("shows the type badge when set", () => {
        const feature = makeFeature({ actionKind: "action", type: "Attack" })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.getByText("Attack")).toBeInTheDocument()
      })

      it("shows the range badge when set", () => {
        const feature = makeFeature({ actionKind: "action", range: "30 ft" })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.getByText("Range: 30 ft")).toBeInTheDocument()
      })

      it("shows the duration and concentration badges when set", () => {
        const feature = makeFeature({ actionKind: "action", duration: "1 minute", concentration: true })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.getByText("Duration: 1 minute")).toBeInTheDocument()
        expect(screen.getByText("Concentration")).toBeInTheDocument()
      })

      it("lists the advantage it gives, noting it needs to be in effect until it is", () => {
        const feature = makeFeature({ id: "rage", actionKind: "bonus-action", duration: "10 minutes", skillAdvantage: ["athletics"] })
        const [character, setCharacter] = createSignal(makeCharacter({ classFeatures: [feature] }))
        render(() => <FeaturesModule character={character()} onUpdate={vi.fn()} />)
        expect(screen.getByTestId("feature-advantage-rage")).toHaveTextContent("Advantage: Athletics(while in effect)")
        setCharacter((c) => ({ ...c, activeFeatureIds: ["rage"] }))
        expect(screen.getByTestId("feature-advantage-rage")).toHaveTextContent(/^Advantage: Athletics$/)
      })

      it("shows the recharge label when rechargeOn is set", () => {
        const feature = makeFeature({ actionKind: "action", rechargeOn: "short-rest" })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.getByText("Short Rest")).toBeInTheDocument()
      })

      it("does not show a recharge label when rechargeOn is not set", () => {
        const feature = makeFeature({ actionKind: "action" })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.queryByText("Short Rest")).not.toBeInTheDocument()
        expect(screen.queryByText("Long Rest")).not.toBeInTheDocument()
      })
    })

    describe("featureType badge", () => {
      it("shows the featureType label for a non-Action type", () => {
        const feature = makeFeature({
          featureType: "Skill Proficiency",
          levelEffects: [{ level: 1, effects: { skillProficiencies: [{ skill: "persuasion", expertise: false }] } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.getByText("Skill Proficiency")).toBeInTheDocument()
      })

      it("does not duplicate an 'Action' badge for featureType 'Action' (only the actionKind badge shows)", () => {
        const feature = makeFeature({ featureType: "Action", actionKind: "action" })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        // ACTION_KIND_LABELS['action'] is also the string "Action" — if the featureType badge were
        // (incorrectly) rendered too, this would find two separate "Action" badges instead of one.
        expect(screen.getAllByText("Action")).toHaveLength(1)
      })

      it("does not show a featureType badge when featureType is unset", () => {
        const feature = makeFeature()
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.queryByText("Skill Proficiency")).not.toBeInTheDocument()
      })
    })

    describe("levelEffects summary", () => {
      it("shows the spellcasting ability granted", () => {
        const feature = makeFeature({
          featureType: "Spellcasting",
          levelEffects: [{ level: 1, effects: { spellcastingAbility: "charisma" } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.getByText(/Spellcasting Ability: CHA/)).toBeInTheDocument()
      })

      it("marks a skill granted with expertise", () => {
        const feature = makeFeature({
          featureType: "Skill Proficiency",
          levelEffects: [{ level: 1, effects: { skillProficiencies: [{ skill: "persuasion", expertise: true }] } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.getByText(/Persuasion \(Expertise\)/)).toBeInTheDocument()
      })

      it("lists the skills granted advantage and disadvantage", () => {
        const feature = makeFeature({
          featureType: "Advantage/Disadvantage",
          levelEffects: [{ level: 1, effects: { skillAdvantage: ["perception", "insight"], skillDisadvantage: ["stealth"] } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ speciesTraits: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.getByText("Advantage: Perception, Insight · Disadvantage: Stealth")).toBeInTheDocument()
      })

      it("only lists the speed types that are populated", () => {
        const feature = makeFeature({
          featureType: "Speed",
          levelEffects: [{ level: 1, effects: { flySpeed: 60 } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature], speciesTraits: [] })} onUpdate={vi.fn()} />)
        expect(screen.getByText(/Fly 60 ft/)).toBeInTheDocument()
        expect(screen.queryByText(/Swim/)).not.toBeInTheDocument()
        expect(screen.queryByText(/^Speed: 30 ft$/)).not.toBeInTheDocument()
      })

      it("only lists the populated damage resistance/immunity/vulnerability groups", () => {
        const feature = makeFeature({
          featureType: "Damage Resistance/Immunity/Vulnerability",
          levelEffects: [{ level: 1, effects: { resistances: ["Fire", "Cold"] } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.getByText(/Resistances: Fire, Cold/)).toBeInTheDocument()
        expect(screen.queryByText(/Immunities:/)).not.toBeInTheDocument()
        expect(screen.queryByText(/Vulnerabilities:/)).not.toBeInTheDocument()
      })

      it("prefixes each line with its level when there are multiple tiers", () => {
        const feature = makeFeature({
          featureType: "Saving Throw Proficiency",
          levelEffects: [
            { level: 1, effects: { savingThrowProficiencies: ["strength"] } },
            { level: 5, effects: { savingThrowProficiencies: ["constitution"] } },
          ],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.getByText("Level 1:")).toBeInTheDocument()
        expect(screen.getByText("Level 5:")).toBeInTheDocument()
      })

      it("omits the level prefix when there is only one tier", () => {
        const feature = makeFeature({
          featureType: "Saving Throw Proficiency",
          levelEffects: [{ level: 1, effects: { savingThrowProficiencies: ["strength"] } }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.queryByText("Level 1:")).not.toBeInTheDocument()
        expect(screen.getByText(/Saving Throws: STR/)).toBeInTheDocument()
      })

      it("renders nothing for a tier with no populated effects", () => {
        const feature = makeFeature({
          featureType: "Skill Proficiency",
          levelEffects: [{ level: 1, effects: {} }],
        })
        render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
        expect(screen.queryByText(/Skills:/)).not.toBeInTheDocument()
      })
    })

    it("renders a plain name+description feature exactly as compactly as before (no featureType badge, no summary block)", () => {
      const feature = makeFeature()
      render(() => <FeaturesModule character={makeCharacter({ classFeatures: [feature] })} onUpdate={vi.fn()} />)
      expect(screen.getByText("Action Surge")).toBeInTheDocument()
      expect(screen.getByText(feature.description)).toBeInTheDocument()
      expect(screen.queryByText(/^At Level/)).not.toBeInTheDocument()
      expect(screen.queryByText("Range:", { exact: false })).not.toBeInTheDocument()
    })
  })

  describe("Delete feature", () => {
    it("calls onUpdate with the feature removed", () => {
      const onUpdate = vi.fn()
      render(() => (
        <FeaturesModule
          character={makeCharacter({ classFeatures: [makeFeature({ name: "Action Surge" })] })}
          onUpdate={onUpdate}
        />
      ))
      confirmClick(screen.getByRole("button", { name: /delete action surge/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ classFeatures: [] })
      )
    })

    it("does not delete on a single click — the button arms and asks to confirm", () => {
      const onUpdate = vi.fn()
      render(() => (
        <FeaturesModule
          character={makeCharacter({ classFeatures: [makeFeature({ name: "Action Surge" })] })}
          onUpdate={onUpdate}
        />
      ))
      const button = screen.getByRole("button", { name: /delete action surge/i })
      fireEvent.click(button, { detail: 1 })
      expect(onUpdate).not.toHaveBeenCalled()
      expect(button).toHaveTextContent("Confirm Delete")
    })

    it("removes only the targeted feature, leaving others intact", () => {
      const onUpdate = vi.fn()
      render(() => (
        <FeaturesModule
          character={makeCharacter({
            classFeatures: [
              makeFeature({ id: "f-1", name: "Action Surge" }),
              makeFeature({ id: "f-2", name: "Second Wind" }),
            ],
          })}
          onUpdate={onUpdate}
        />
      ))
      confirmClick(screen.getByRole("button", { name: /delete action surge/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          classFeatures: expect.arrayContaining([
            expect.objectContaining({ name: "Second Wind" }),
          ]),
        })
      )
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          classFeatures: expect.not.arrayContaining([
            expect.objectContaining({ name: "Action Surge" }),
          ]),
        })
      )
    })
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  // Hit Points, Ability Score Improvement, Creature Type and Size: every character has exactly one of each
  describe("required features", () => {
    const REQUIRED_TYPES = ["Hit Points", "Ability Score Improvement", "Creature Type", "Size"]

    it.each(["add class feature", "add species trait", "add feat", "add background feature"])("does not offer a required type from %s", (button) => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: new RegExp(button, "i") }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("combobox", { name: /feature type/i }))
      const offered = within(modal).getAllByRole("option").map((option) => option.textContent)
      // Speed and languages can come from several features, so they stay on offer
      expect(offered).toEqual(expect.arrayContaining(["Senses", "Speed", "Language"]))
      for (const type of REQUIRED_TYPES) expect(offered).not.toContain(type)
      expect(offered.some((label) => label?.includes("(legacy)"))).toBe(false)
    })

    it("has no Delete button on a required feature, but keeps it on the others, the starter Speed and Languages included", () => {
      const rage = makeFeature({ id: "rage", name: "Rage", featureType: "Custom" })
      const character = makeCharacter()
      render(() => <FeaturesModule character={{ ...character, classFeatures: [...character.classFeatures!, rage] }} onUpdate={vi.fn()} />)
      const features = [...character.classFeatures!, ...character.speciesTraits!]
      const required = features.filter((f) => REQUIRED_TYPES.includes(f.featureType ?? ""))
      expect(required.map((f) => f.featureType)).toEqual(REQUIRED_TYPES)
      for (const feature of required) {
        expect(screen.queryByTestId(`feature-delete-${feature.id}`)).not.toBeInTheDocument()
        expect(screen.getByRole("button", { name: `Edit ${feature.name}` })).toBeInTheDocument()
      }
      for (const feature of [...features.filter((f) => !required.includes(f)), rage]) {
        expect(screen.getByTestId(`feature-delete-${feature.id}`)).toBeInTheDocument()
      }
    })

    it("titles a required feature's form with its type, in place of a Feature Type field", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /edit hit points/i }))
      const modal = screen.getByRole("dialog")
      expect(within(modal).getByRole("heading", { name: "Edit Hit Points" })).toBeInTheDocument()
      expect(within(modal).queryByRole("combobox", { name: /feature type/i })).not.toBeInTheDocument()
      expect(within(modal).getByRole("combobox", { name: /^hit die$/i })).toBeInTheDocument()
    })

    it("keeps the section title and Feature Type field for any other feature", () => {
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /edit speed/i }))
      const modal = screen.getByRole("dialog")
      expect(within(modal).getByRole("heading", { name: "Edit Species Trait" })).toBeInTheDocument()
      expect(within(modal).getByRole("combobox", { name: /feature type/i })).toHaveTextContent("Speed")
    })

    it("shows the required Creature Type on its card and saves a changed one", () => {
      const onUpdate = vi.fn()
      render(() => <FeaturesModule character={makeCharacter()} onUpdate={onUpdate} />)
      expect(screen.getByText("Creature Type: Humanoid")).toBeInTheDocument()
      fireEvent.click(screen.getByRole("button", { name: /edit creature type/i }))
      const modal = screen.getByRole("dialog")
      // Named by its type, like Size and Hit Points
      expect(within(modal).queryByLabelText(/^name$/i)).not.toBeInTheDocument()
      fireEvent.click(within(modal).getByRole("combobox", { name: /^creature type$/i }))
      fireEvent.click(within(modal).getByRole("option", { name: "Fey" }))
      fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({
        speciesTraits: expect.arrayContaining([
          expect.objectContaining({ name: "Creature Type", featureType: "Creature Type", levelEffects: [{ level: 1, effects: { creatureType: "Fey" } }] }),
        ]),
      }))
    })

    describe("a legacy feature", () => {
      const legacy = makeFeature({
        id: "giant", name: "Giant Heritage", source: "feat", featureType: "Size (legacy)",
        levelEffects: [{ level: 1, effects: { size: "Large" } }],
      })

      it("shows its legacy type and what it grants, and can be deleted", () => {
        render(() => <FeaturesModule character={makeCharacter({ feats: [legacy] })} onUpdate={vi.fn()} />)
        expect(screen.getByText("Size (legacy)")).toBeInTheDocument()
        expect(screen.getByText("Size: Large")).toBeInTheDocument()
        expect(screen.getByTestId("feature-delete-giant")).toBeInTheDocument()
      })

      it("edits like its required type, and keeps its legacy type on saving", () => {
        const onUpdate = vi.fn()
        render(() => <FeaturesModule character={makeCharacter({ feats: [legacy] })} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByRole("button", { name: /edit giant heritage/i }))
        const modal = screen.getByRole("dialog")
        expect(within(modal).getByRole("heading", { name: "Edit Feat" })).toBeInTheDocument()
        expect(within(modal).getByRole("combobox", { name: /feature type/i })).toHaveTextContent("Size (legacy)")
        fireEvent.click(within(modal).getByRole("combobox", { name: /^size$/i }))
        fireEvent.click(within(modal).getByRole("option", { name: "Huge" }))
        fireEvent.click(within(modal).getByRole("button", { name: /save/i }))
        expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({
          feats: [expect.objectContaining({ id: "giant", featureType: "Size (legacy)", levelEffects: [{ level: 1, effects: { size: "Huge" } }] })],
        }))
      })
    })
  })

  describe("readOnly mode", () => {
    const feature = makeFeature({ name: "Action Surge" })

    function renderReadOnly(overrides: Partial<Character> = {}) {
      return render(() => (
        <ReadOnlyProvider value={() => true}>
          <FeaturesModule character={makeCharacter(overrides)} onUpdate={vi.fn()} />
        </ReadOnlyProvider>
      ))
    }

    it("does not render the Add Class Feature button", () => {
      renderReadOnly()
      expect(screen.queryByRole("button", { name: /add class feature/i })).not.toBeInTheDocument()
    })

    it("does not render the Add Species Trait button", () => {
      renderReadOnly()
      expect(screen.queryByRole("button", { name: /add species trait/i })).not.toBeInTheDocument()
    })

    it("does not render the Add Feat button", () => {
      renderReadOnly()
      expect(screen.queryByRole("button", { name: /add feat/i })).not.toBeInTheDocument()
    })

    it("does not render edit buttons for existing features", () => {
      renderReadOnly({ classFeatures: [feature] })
      expect(screen.queryByRole("button", { name: /edit action surge/i })).not.toBeInTheDocument()
    })

    it("does not render delete buttons for existing features", () => {
      renderReadOnly({ classFeatures: [feature] })
      expect(screen.queryByRole("button", { name: /delete action surge/i })).not.toBeInTheDocument()
    })

    it("still renders the feature name", () => {
      renderReadOnly({ classFeatures: [feature] })
      expect(screen.getByText("Action Surge")).toBeInTheDocument()
    })
  })
})
