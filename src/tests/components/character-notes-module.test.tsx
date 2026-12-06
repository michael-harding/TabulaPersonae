import { axe } from "vitest-axe"
import { createStore, reconcile } from "solid-js/store"

import { CharacterNotesModule } from "@/components/character-notes-module"
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog"
import { createDefaultCharacter } from "@/lib/character-types"
import type { Character } from "@/lib/character-types"
import { createUnsavedChangesGuard, UnsavedChangesProvider, type UnsavedChangesGuard } from "@/lib/unsaved-changes-context"

import { cleanup, cleanupPortals, finishModalClosing, render, screen, fireEvent, waitFor } from "../test-utils"

const emptyCharacter = createDefaultCharacter()

const populatedCharacter = {
  ...emptyCharacter,
  personalityTraits: "Brave and curious",
  ideals: "Justice for all",
  bonds: "My hometown",
  flaws: "Overconfident",
  backstory: "A wandering hero",
  notes: "Remember the tavern",
}

function enterEditMode() {
  fireEvent.click(screen.getByRole("button", { name: /edit/i }))
}

describe("CharacterNotesModule", () => {
  describe("view mode", () => {
    it("shows default text for all empty fields", () => {
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={vi.fn()} />)
      expect(screen.getByText("No personality traits defined yet.")).toBeInTheDocument()
      expect(screen.getByText("No ideals defined yet.")).toBeInTheDocument()
      expect(screen.getByText("No bonds defined yet.")).toBeInTheDocument()
      expect(screen.getByText("No flaws defined yet.")).toBeInTheDocument()
      expect(screen.getByText("No backstory written yet.")).toBeInTheDocument()
      expect(screen.getByText("No additional notes yet.")).toBeInTheDocument()
    })

    it("shows populated field values", () => {
      render(() => <CharacterNotesModule character={populatedCharacter} onUpdate={vi.fn()} />)
      expect(screen.getByText("Brave and curious")).toBeInTheDocument()
      expect(screen.getByText("Justice for all")).toBeInTheDocument()
      expect(screen.getByText("My hometown")).toBeInTheDocument()
      expect(screen.getByText("Overconfident")).toBeInTheDocument()
      expect(screen.getByText("A wandering hero")).toBeInTheDocument()
      expect(screen.getByText("Remember the tavern")).toBeInTheDocument()
    })
  })

  describe("edit mode", () => {
    it("gives the physical description fields the standard 44px input height", () => {
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={vi.fn()} />)
      enterEditMode()
      for (const field of ["age", "height", "weight", "eyes", "skin", "hair"]) {
        const input = screen.getByTestId(`physical-${field}-input`)
        expect(input).toHaveClass("h-11")
        expect(input).not.toHaveClass("h-8")
      }
    })

    it("enters edit mode when edit button is clicked", () => {
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={vi.fn()} />)
      enterEditMode()
      expect(screen.getByLabelText(/personality traits/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/^ideals$/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/^bonds$/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/^flaws$/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/backstory/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/additional notes/i)).toBeInTheDocument()
    })

    it("calls onUpdate with updated personalityTraits on save", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={onUpdate} />)
      enterEditMode()
      fireEvent.input(screen.getByLabelText(/personality traits/i), {
        target: { value: "Curious and bold" },
      })
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ personalityTraits: "Curious and bold" })
      )
    })

    it.each([
      ["^ideals$", "Protect the innocent"],
      ["^bonds$", "My mentor"],
      ["^flaws$", "Greedy"],
      ["backstory", "Born in the mountains"],
      ["additional notes", "Seek the sword"],
    ] as const)("saves updated field matching /%s/i", (labelPattern, value) => {
      const onUpdate = vi.fn()
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={onUpdate} />)
      enterEditMode()
      fireEvent.input(screen.getByLabelText(new RegExp(labelPattern, "i")), {
        target: { value },
      })
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledTimes(1)
    })

    it("persists edits on Ctrl+S without leaving edit mode", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={onUpdate} />)
      enterEditMode()
      const traitsField = screen.getByLabelText(/personality traits/i)
      fireEvent.input(traitsField, { target: { value: "Curious and bold" } })
      fireEvent.keyDown(traitsField, { key: "s", ctrlKey: true })
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ personalityTraits: "Curious and bold" })
      )
      expect(screen.getByRole("button", { name: /save changes/i })).toBeInTheDocument()
    })

    it("does not call onUpdate when cancel is clicked", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={onUpdate} />)
      enterEditMode()
      fireEvent.input(screen.getByLabelText(/personality traits/i), {
        target: { value: "Sneaky" },
      })
      fireEvent.click(screen.getByRole("button", { name: /cancel/i }))
      expect(onUpdate).not.toHaveBeenCalled()
    })

    it("reverts to original content after cancel", () => {
      render(() => <CharacterNotesModule character={populatedCharacter} onUpdate={vi.fn()} />)
      enterEditMode()
      fireEvent.input(screen.getByLabelText(/personality traits/i), {
        target: { value: "Changed text" },
      })
      fireEvent.click(screen.getByRole("button", { name: /cancel/i }))
      expect(screen.getByText("Brave and curious")).toBeInTheDocument()
    })
  })

  describe("physical details", () => {
    const charWithPhysical = { ...emptyCharacter, age: "30", height: "6'0\"", weight: "180lb", eyes: "Blue", skin: "Fair", hair: "Brown" }

    it("shows physical detail values in view mode", () => {
      render(() => <CharacterNotesModule character={charWithPhysical} onUpdate={vi.fn()} />)
      expect(screen.getByText(/30/)).toBeInTheDocument()
      expect(screen.getByText(/Blue/)).toBeInTheDocument()
      expect(screen.getByText(/Brown/)).toBeInTheDocument()
    })

    it("shows dashes for empty physical details in view mode", () => {
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={vi.fn()} />)
      // Six dashes — one per physical field
      expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(6)
    })

    it("shows physical detail inputs in edit mode", () => {
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={vi.fn()} />)
      enterEditMode()
      expect(screen.getByLabelText(/^age$/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/^height$/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/^weight$/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/^eyes$/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/^skin$/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/^hair$/i)).toBeInTheDocument()
    })

    it("saves updated age on save", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={onUpdate} />)
      enterEditMode()
      fireEvent.input(screen.getByLabelText(/^age$/i), { target: { value: "25" } })
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ age: "25" }))
    })
  })

  describe("appearance", () => {
    it("shows empty-state text when appearance is empty", () => {
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={vi.fn()} />)
      expect(screen.getByText("No appearance description yet.")).toBeInTheDocument()
    })

    it("shows appearance value when set", () => {
      render(() => <CharacterNotesModule character={{ ...emptyCharacter, appearance: "Tall and lean" }} onUpdate={vi.fn()} />)
      expect(screen.getByText("Tall and lean")).toBeInTheDocument()
    })

    it("shows appearance textarea in edit mode", () => {
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={vi.fn()} />)
      enterEditMode()
      expect(screen.getByLabelText(/appearance/i)).toBeInTheDocument()
    })

    it("saves updated appearance on save", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={onUpdate} />)
      enterEditMode()
      fireEvent.input(screen.getByLabelText(/appearance/i), { target: { value: "Short with a scar" } })
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ appearance: "Short with a scar" }))
    })
  })

  describe("images", () => {
    const HIGHLIGHT = "https://images.example.com/highlight.jpg"
    const PORTRAIT = "https://images.example.com/portrait.jpg"
    const withImages: Character = { ...emptyCharacter, name: "Thalia", highlightImageUrl: HIGHLIGHT, portraitUrl: PORTRAIT }
    const precedes = (first: Element, second: Element) =>
      !!(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING)

    it("shows no images when none are set", () => {
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={vi.fn()} />)
      expect(screen.queryByTestId("highlight-image")).not.toBeInTheDocument()
      expect(screen.queryByTestId("background-portrait")).not.toBeInTheDocument()
    })

    it("shows the highlight image above the title and the Edit button", () => {
      render(() => <CharacterNotesModule character={withImages} onUpdate={vi.fn()} />)
      const highlight = screen.getByTestId("highlight-image")
      expect(highlight).toHaveAttribute("src", HIGHLIGHT)
      expect(precedes(highlight, screen.getByText("Character Background & Notes"))).toBe(true)
      expect(precedes(highlight, screen.getByTestId("character-notes-module-edit"))).toBe(true)
    })

    it("shows the portrait before the appearance, in its stored shape", () => {
      render(() => <CharacterNotesModule character={{ ...withImages, portraitShape: "square" }} onUpdate={vi.fn()} />)
      const portrait = screen.getByRole("img", { name: "Portrait of Thalia" })
      expect(portrait).toHaveAttribute("src", PORTRAIT)
      expect(portrait).toHaveClass("rounded-none")
      expect(precedes(portrait, screen.getByText("Appearance"))).toBe(true)
    })

    it("saves both links and the portrait shape", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={onUpdate} />)
      enterEditMode()
      fireEvent.input(screen.getByTestId("highlight-image-url-input"), { target: { value: HIGHLIGHT } })
      fireEvent.input(screen.getByTestId("portrait-url-input"), { target: { value: PORTRAIT } })
      fireEvent.click(screen.getByTestId("switch-button-portrait-shape"))
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({
        highlightImageUrl: HIGHLIGHT,
        portraitUrl: PORTRAIT,
        portraitShape: "square",
      }))
    })

    // Each partial link typed would be fetched from wherever it points
    it("shows a new link once it is saved, not while it is typed", () => {
      const [character, setCharacter] = createStore<Character>(createDefaultCharacter())
      render(() => <CharacterNotesModule character={character} onUpdate={(c) => setCharacter(reconcile(c))} />)
      enterEditMode()
      fireEvent.input(screen.getByTestId("highlight-image-url-input"), { target: { value: HIGHLIGHT } })
      fireEvent.input(screen.getByTestId("portrait-url-input"), { target: { value: PORTRAIT } })
      expect(screen.queryByTestId("highlight-image")).not.toBeInTheDocument()
      expect(screen.queryByTestId("background-portrait")).not.toBeInTheDocument()

      fireEvent.keyDown(screen.getByTestId("portrait-url-input"), { key: "s", ctrlKey: true })
      expect(screen.getByTestId("highlight-image")).toHaveAttribute("src", HIGHLIGHT)
      expect(screen.getByTestId("background-portrait")).toHaveAttribute("src", PORTRAIT)
    })

    it("shows a new portrait shape at once", () => {
      render(() => <CharacterNotesModule character={withImages} onUpdate={vi.fn()} />)
      enterEditMode()
      expect(screen.getByTestId("background-portrait")).toHaveClass("rounded-full")
      fireEvent.click(screen.getByTestId("switch-button-portrait-shape"))
      expect(screen.getByTestId("background-portrait")).toHaveClass("rounded-none")
    })

    // A character saved before portraits existed has no shape stored
    it("keeps a portrait shape chosen elsewhere meanwhile when it leaves the shape be", () => {
      const withoutShape: Character = { ...withImages }
      delete withoutShape.portraitShape
      const [character, setCharacter] = createStore<Character>(withoutShape)
      const onUpdate = vi.fn()
      render(() => <CharacterNotesModule character={character} onUpdate={onUpdate} />)
      enterEditMode()
      setCharacter("portraitShape", "square")
      fireEvent.input(screen.getByLabelText(/^backstory$/i), { target: { value: "Raised by wolves" } })
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        backstory: "Raised by wolves",
        portraitShape: "square",
      }))
    })

    it.each([
      { label: "Save", act: () => fireEvent.click(screen.getByRole("button", { name: /save changes/i })) },
      { label: "Ctrl+S", act: () => fireEvent.keyDown(screen.getByTestId("portrait-url-input"), { key: "s", ctrlKey: true }) },
    ])("refuses $label with a link that is not https, and says why", ({ act }) => {
      const onUpdate = vi.fn()
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={onUpdate} />)
      enterEditMode()
      fireEvent.input(screen.getByTestId("portrait-url-input"), { target: { value: "example.com/portrait.jpg" } })
      act()
      expect(onUpdate).not.toHaveBeenCalled()
      expect(screen.getByTestId("form-error-summary")).toHaveFocus()
      expect(screen.getByTestId("portrait-url-input")).toHaveAttribute("aria-invalid", "true")
      expect(screen.getByTestId("field-error-portrait-url")).toHaveTextContent("Portrait URL must be a link starting with https://")
    })

    // ACCESSIBILITY.md §13: tapping the label toggles the switch, so it is a target too
    it("gives the Portrait Shape label a 44×44 touch target", () => {
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={vi.fn()} />)
      enterEditMode()
      expect(screen.getByText("Portrait Shape")).toHaveClass("after:h-11", "after:w-11")
    })

    it("clears the errors of a cancelled edit", () => {
      render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={vi.fn()} />)
      enterEditMode()
      fireEvent.input(screen.getByTestId("highlight-image-url-input"), { target: { value: "not a link" } })
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      fireEvent.click(screen.getByRole("button", { name: /cancel/i }))
      enterEditMode()
      expect(screen.queryByTestId("form-error-summary")).not.toBeInTheDocument()
    })

    // The sheet swaps characters in place
    it("does not carry the errors of a failed save over to another character", () => {
      const [character, setCharacter] = createStore<Character>(createDefaultCharacter())
      render(() => <CharacterNotesModule character={character} onUpdate={vi.fn()} />)
      enterEditMode()
      fireEvent.input(screen.getByTestId("portrait-url-input"), { target: { value: "not a link" } })
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      setCharacter(reconcile({ ...createDefaultCharacter(), id: "other", portraitUrl: "http://images.example.com/p.jpg" }))
      expect(screen.queryByTestId("form-error-summary")).not.toBeInTheDocument()
      expect(screen.getByTestId("portrait-url-input")).not.toHaveAttribute("aria-invalid")
    })

    describe("on leaving the tab with a link that is not https", () => {
      afterEach(() => {
        cleanup()
        cleanupPortals()
      })

      it("refuses Save in the unsaved-changes question, stays, and says why", async () => {
        const onUpdate = vi.fn()
        let guard!: UnsavedChangesGuard
        render(() => {
          guard = createUnsavedChangesGuard()
          return (
            <UnsavedChangesProvider value={guard}>
              <CharacterNotesModule character={emptyCharacter} onUpdate={onUpdate} />
              <UnsavedChangesDialog />
            </UnsavedChangesProvider>
          )
        })
        enterEditMode()
        fireEvent.input(screen.getByTestId("portrait-url-input"), { target: { value: "http://images.example.com/p.jpg" } })
        const proceed = vi.fn()
        guard.confirm(proceed)

        const dialog = await screen.findByRole("dialog")
        fireEvent.click(screen.getByTestId("unsaved-changes-save"))
        finishModalClosing(dialog)
        await waitFor(() => expect(screen.getByTestId("form-error-summary")).toHaveFocus())
        expect(onUpdate).not.toHaveBeenCalled()
        expect(proceed).not.toHaveBeenCalled()
        expect(screen.getByTestId("field-error-portrait-url")).toHaveTextContent("Portrait URL must be a link starting with https://")
      })
    })

    it.each([
      { mode: "view", edit: false },
      { mode: "edit", edit: true },
    ])("has no accessibility violations in $mode mode with images", async ({ edit }) => {
      const { container } = render(() => <CharacterNotesModule character={withImages} onUpdate={vi.fn()} />)
      if (edit) enterEditMode()
      const results = await axe(container)
      expect(results.violations).toHaveLength(0)
    })
  })

  describe("2024-only fields", () => {
    const char2024 = { ...emptyCharacter, edition: "2024" as const }

    it("does not render class features textarea in 2024 mode (managed in FeaturesModule)", () => {
      render(() => <CharacterNotesModule character={char2024} onUpdate={vi.fn()} />)
      expect(screen.queryByText("No class features listed yet.")).not.toBeInTheDocument()
      expect(screen.queryByLabelText(/class features/i)).not.toBeInTheDocument()
    })

    it("does not render species traits textarea in 2024 mode (managed in FeaturesModule)", () => {
      render(() => <CharacterNotesModule character={char2024} onUpdate={vi.fn()} />)
      expect(screen.queryByText("No species traits listed yet.")).not.toBeInTheDocument()
    })

    it("does not render feats textarea in 2024 mode (managed in FeaturesModule)", () => {
      render(() => <CharacterNotesModule character={char2024} onUpdate={vi.fn()} />)
      expect(screen.queryByText("No feats listed yet.")).not.toBeInTheDocument()
    })
  })

  describe("2014-only fields", () => {
    const char2014 = { ...emptyCharacter, edition: "2014" as const }

    it("shows empty-state text for allies & organizations in 2014 mode", () => {
      render(() => <CharacterNotesModule character={char2014} onUpdate={vi.fn()} />)
      expect(screen.getByText("No allies or organizations listed yet.")).toBeInTheDocument()
    })

    it("shows empty-state text for treasure in 2014 mode", () => {
      render(() => <CharacterNotesModule character={char2014} onUpdate={vi.fn()} />)
      expect(screen.getByText("No treasure listed yet.")).toBeInTheDocument()
    })

    it("does not render 2014-only fields in 2024 mode", () => {
      render(() => <CharacterNotesModule character={{ ...emptyCharacter, edition: "2024" }} onUpdate={vi.fn()} />)
      expect(screen.queryByText("No allies or organizations listed yet.")).not.toBeInTheDocument()
      expect(screen.queryByText("No treasure listed yet.")).not.toBeInTheDocument()
    })

    it("saves allies & organizations on save", () => {
      const onUpdate = vi.fn()
      render(() => <CharacterNotesModule character={char2014} onUpdate={onUpdate} />)
      enterEditMode()
      fireEvent.input(screen.getByLabelText(/allies & organizations/i), { target: { value: "The Harpers" } })
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ alliesAndOrganizations: "The Harpers" }))
    })
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <CharacterNotesModule character={emptyCharacter} onUpdate={vi.fn()} />)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})

// Regression: Save wrote back a copy of the whole character taken when editing began, so it undid
// changes other modules saved while this one was being edited
describe("CharacterNotesModule — changes saved elsewhere while editing", () => {
  it("keeps them when Save is clicked", () => {
    const [character, setCharacter] = createStore<Character>(createDefaultCharacter())
    const onUpdate = vi.fn()
    render(() => <CharacterNotesModule character={character} onUpdate={onUpdate} />)
    enterEditMode()
    fireEvent.input(screen.getByLabelText(/^bonds$/i), { target: { value: "My mentor" } })
    setCharacter("hitPoints", "current", 3)
    setCharacter("conditions", ["Prone"])
    fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
    expect(onUpdate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      bonds: "My mentor",
      hitPoints: expect.objectContaining({ current: 3 }),
      conditions: ["Prone"],
    }))
  })
})
