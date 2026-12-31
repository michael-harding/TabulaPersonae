import userEvent from "@testing-library/user-event"
import { createSignal, type JSX } from "solid-js"
import { axe } from "vitest-axe"

import { CheckableChip } from "@/components/ui/chip-button"
import { ChipListEditor } from "@/components/ui/chip-list-editor"
import { Modal, ModalContent, ModalTitle } from "@/components/ui/modal"
import { createUnsavedChangesGuard, UnsavedChangesProvider, type UnsavedChangesGuard } from "@/lib/unsaved-changes-context"

import { render, screen, fireEvent, waitFor, cleanup, cleanupPortals, expectTapTooltip } from "../../test-utils"

const DAMAGE_TYPES = ["Acid", "Cold", "Fire"]

function Harness(props: { initial?: string[]; options?: string[]; allowCustom?: boolean; customLabel?: string; addOpensInput?: boolean; editing?: boolean; grantedValues?: string[]; emptyText?: string; variant?: "secondary" | "outline" | "destructive" }) {
  const [values, setValues] = createSignal(props.initial ?? [])
  return (
    <ChipListEditor
      data-test="resistances"
      label="Damage Resistances"
      itemLabel="resistance"
      placeholder="e.g. Fire"
      options={props.options}
      allowCustom={props.allowCustom}
      customLabel={props.customLabel}
      addOpensInput={props.addOpensInput}
      editing={props.editing}
      variant={props.variant}
      grantedValues={props.grantedValues}
      grantedTooltip={(v) => `Granted by ${v} Ring`}
      emptyText={props.emptyText}
      values={values()}
      onChange={setValues}
    />
  )
}

// A value already in the list is marked with a ✓ in the menu, so match on the option text.
async function pick(user: ReturnType<typeof userEvent.setup>, option: string) {
  await user.click(screen.getByRole("button", { name: "Add resistance" }))
  await waitFor(() => expect(screen.getByRole("menuitem", { name: new RegExp(option) })).toBeInTheDocument())
  await user.click(screen.getByRole("menuitem", { name: new RegExp(option) }))
}

describe("ChipListEditor", () => {
  afterEach(() => {
    cleanup()
    cleanupPortals()
  })

  describe("free text (no options)", () => {
    it("adds the typed value with the + Add chip and clears the input", () => {
      render(() => <Harness />)
      const input = screen.getByRole("textbox", { name: "New resistance" })
      fireEvent.input(input, { target: { value: "  Fire  " } })
      fireEvent.click(screen.getByRole("button", { name: "Add resistance" }))
      expect(screen.getByRole("button", { name: "Remove resistance Fire" })).toBeInTheDocument()
      expect(input).toHaveValue("")
    })

    it("adds on Enter without letting the key reach an enclosing form", () => {
      const onSubmit = vi.fn((e: Event) => e.preventDefault())
      render(() => <form onSubmit={onSubmit}><Harness /></form>)
      const input = screen.getByTestId("resistances-input")
      fireEvent.input(input, { target: { value: "Fire" } })
      const notPrevented = fireEvent.keyDown(input, { key: "Enter" })
      expect(notPrevented).toBe(false)
      expect(screen.getByTestId("resistances-remove-Fire")).toBeInTheDocument()
    })

    it("disables the + Add chip until something is typed", () => {
      render(() => <Harness />)
      const add = screen.getByTestId("resistances-add")
      expect(add).toBeDisabled()
      fireEvent.input(screen.getByTestId("resistances-input"), { target: { value: "Fire" } })
      expect(add).not.toBeDisabled()
    })

    it("does not add a value that is already in the list", () => {
      render(() => <Harness initial={["Fire"]} />)
      const input = screen.getByTestId("resistances-input")
      fireEvent.input(input, { target: { value: "Fire" } })
      fireEvent.keyDown(input, { key: "Enter" })
      expect(screen.getAllByText("Fire")).toHaveLength(1)
    })

    it("treats a value differing only by case as already in the list", () => {
      render(() => <Harness initial={["Fire"]} />)
      const input = screen.getByTestId("resistances-input")
      fireEvent.input(input, { target: { value: "fire" } })
      fireEvent.keyDown(input, { key: "Enter" })
      expect(screen.queryByText("fire")).not.toBeInTheDocument()
    })

    it("has no cancel button: its input is always shown", () => {
      render(() => <Harness />)
      expect(screen.queryByTestId("resistances-cancel")).not.toBeInTheDocument()
    })

    it("leaves Escape alone, for an enclosing modal to handle", () => {
      render(() => <Harness />)
      const onDocumentKeyDown = vi.fn()
      document.addEventListener("keydown", onDocumentKeyDown)
      fireEvent.keyDown(screen.getByTestId("resistances-input"), { key: "Escape" })
      expect(onDocumentKeyDown).toHaveBeenCalledTimes(1)
      document.removeEventListener("keydown", onDocumentKeyDown)
    })
  })

  describe("free text behind the + Add chip (addOpensInput)", () => {
    it("shows only the + Add chip beside the label until it is clicked", () => {
      render(() => <Harness addOpensInput />)
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
      expect(screen.getAllByRole("button", { name: "Add resistance" })).toHaveLength(1)
    })

    it("swaps the chip for a focused input with its own + Add chip, and adds the typed value", async () => {
      const user = userEvent.setup()
      render(() => <Harness addOpensInput />)
      await user.click(screen.getByRole("button", { name: "Add resistance" }))
      const input = screen.getByTestId("resistances-input")
      await waitFor(() => expect(input).toHaveFocus())
      expect(screen.getAllByRole("button", { name: "Add resistance" })).toHaveLength(1)
      await user.type(input, "Silvered")
      await user.click(screen.getByRole("button", { name: "Add resistance" }))
      expect(screen.getByRole("button", { name: "Remove resistance Silvered" })).toBeInTheDocument()
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
    })

    it("adds on Enter, then returns to the label's + Add chip and focuses it", async () => {
      const user = userEvent.setup()
      render(() => <Harness addOpensInput />)
      await user.click(screen.getByRole("button", { name: "Add resistance" }))
      await user.type(screen.getByTestId("resistances-input"), "Silvered{Enter}")
      expect(screen.getByRole("button", { name: "Remove resistance Silvered" })).toBeInTheDocument()
      await waitFor(() => expect(screen.getByRole("button", { name: "Add resistance" })).toHaveFocus())
    })

    it("closes on Escape without adding, and refocuses the + Add chip", async () => {
      const user = userEvent.setup()
      render(() => <Harness addOpensInput />)
      await user.click(screen.getByRole("button", { name: "Add resistance" }))
      const input = screen.getByTestId("resistances-input")
      await user.type(input, "Silv")
      fireEvent.keyDown(input, { key: "Escape" })
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
      expect(screen.queryByText("Silv")).not.toBeInTheDocument()
      await waitFor(() => expect(screen.getByRole("button", { name: "Add resistance" })).toHaveFocus())
    })

    it("closes with the cancel button without adding, and refocuses the + Add chip", async () => {
      const user = userEvent.setup()
      render(() => <Harness addOpensInput />)
      await user.click(screen.getByRole("button", { name: "Add resistance" }))
      await user.type(screen.getByTestId("resistances-input"), "Silv")
      await user.click(screen.getByRole("button", { name: "Cancel adding resistance" }))
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
      expect(screen.queryByText("Silv")).not.toBeInTheDocument()
      await waitFor(() => expect(screen.getByRole("button", { name: "Add resistance" })).toHaveFocus())
    })

    it("has no + Add chip when not editing", () => {
      render(() => <Harness addOpensInput editing={false} initial={["Fire"]} />)
      expect(screen.queryByRole("button", { name: "Add resistance" })).not.toBeInTheDocument()
      expect(screen.getByText("Fire")).toBeInTheDocument()
    })

    it("has no accessibility violations with the input open", async () => {
      const user = userEvent.setup()
      const { container } = render(() => <Harness addOpensInput initial={["Fire"]} />)
      await user.click(screen.getByRole("button", { name: "Add resistance" }))
      expect((await axe(container)).violations).toHaveLength(0)
    })
  })

  describe("free text with suggestions", () => {
    function SuggestionHarness(props: { initial?: string[]; addOpensInput?: boolean; max?: number }) {
      const [values, setValues] = createSignal(props.initial ?? [])
      return (
        <ChipListEditor
          data-test="tags"
          label="Tags"
          itemLabel="tag"
          values={values()}
          onChange={setValues}
          suggestions={["Caravan Route", "Merchant", "Inn"]}
          addOpensInput={props.addOpensInput}
          max={props.max}
          maxLength={40}
        />
      )
    }

    it("offers the suggestions not in the list yet, filtered as the text is typed", () => {
      render(() => <SuggestionHarness initial={["Inn"]} />)
      const input = screen.getByRole("combobox", { name: "New tag" })

      fireEvent.focus(input)
      expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Caravan Route", "Merchant"])
      fireEvent.input(input, { target: { value: "mer" } })
      expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Merchant"])
    })

    it("adds a chosen suggestion", () => {
      render(() => <SuggestionHarness />)
      const input = screen.getByRole("combobox", { name: "New tag" })
      fireEvent.input(input, { target: { value: "mer" } })

      fireEvent.click(screen.getByRole("option", { name: "Merchant" }))

      expect(screen.getByRole("button", { name: "Remove tag Merchant" })).toBeInTheDocument()
      expect(input).toHaveValue("")
    })

    it("adds typed text that isn't a suggestion, and a suggestion typed in another case as it is written", () => {
      render(() => <SuggestionHarness />)
      const input = screen.getByRole("combobox", { name: "New tag" })

      fireEvent.input(input, { target: { value: "Guide" } })
      fireEvent.keyDown(input, { key: "Enter" })
      fireEvent.input(input, { target: { value: "merchant" } })
      fireEvent.keyDown(input, { key: "Enter" })

      expect(screen.getAllByRole("button", { name: /^Remove tag/ }).map((chip) => chip.textContent)).toEqual(["Guide", "Merchant"])
    })

    it("adds with the + Add chip beside the field", () => {
      render(() => <SuggestionHarness />)
      fireEvent.input(screen.getByRole("combobox", { name: "New tag" }), { target: { value: "Guide" } })

      fireEvent.click(screen.getByRole("button", { name: "Add tag" }))

      expect(screen.getByRole("button", { name: "Remove tag Guide" })).toBeInTheDocument()
    })

    it("closes behind the + Add chip on Escape", async () => {
      render(() => <SuggestionHarness addOpensInput />)
      fireEvent.click(screen.getByRole("button", { name: "Add tag" }))
      const input = screen.getByRole("combobox", { name: "New tag" })
      await waitFor(() => expect(input).toHaveFocus())
      // Once for the list the focus opened, once for the field
      fireEvent.keyDown(input, { key: "Escape" })
      fireEvent.keyDown(input, { key: "Escape" })

      expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
      await waitFor(() => expect(screen.getByRole("button", { name: "Add tag" })).toHaveFocus())
    })

    it("limits the text's length", () => {
      render(() => <SuggestionHarness />)
      expect(screen.getByRole("combobox", { name: "New tag" })).toHaveAttribute("maxLength", "40")
    })

    it("can't add past its limit", () => {
      render(() => <SuggestionHarness initial={["Inn", "Merchant"]} max={2} addOpensInput />)
      expect(screen.queryByRole("button", { name: "Add tag" })).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole("button", { name: "Remove tag Inn" }))

      expect(screen.getByRole("button", { name: "Add tag" })).toBeInTheDocument()
    })

    it("has no accessibility violations with the suggestions open", async () => {
      const { container } = render(() => <SuggestionHarness initial={["Inn"]} />)
      fireEvent.focus(screen.getByRole("combobox", { name: "New tag" }))

      expect((await axe(container)).violations).toHaveLength(0)
    })
  })

  describe("chips that show something (show)", () => {
    function ShowHarness(props: { initial?: string[]; editing?: boolean; onShow?: (value: string) => void }) {
      const [values, setValues] = createSignal(props.initial ?? [])
      return (
        <ChipListEditor
          data-test="tags"
          label="Tags"
          itemLabel="tag"
          values={values()}
          onChange={setValues}
          show={{ onClick: (value) => props.onShow?.(value), label: (value) => `${value}: show everything tagged` }}
          editing={props.editing}
          addOpensInput
        />
      )
    }
    const edit = () => screen.getByTestId("tags-edit")

    it("shows a value when its outlined chip is clicked, keeping it", () => {
      const onShow = vi.fn()
      render(() => <ShowHarness initial={["Inn", "Merchant"]} onShow={onShow} />)

      const chip = screen.getByRole("button", { name: "Merchant: show everything tagged" })
      expect(chip.querySelector("span")).toHaveClass("text-foreground")
      expect(chip.querySelector("span")).not.toHaveClass("bg-secondary")
      expect(chip.querySelector("svg")).toBeNull()
      fireEvent.click(chip)

      expect(onShow).toHaveBeenCalledWith("Merchant")
      expect(screen.getByTestId("tags-show-Merchant")).toBeInTheDocument()
      expect(screen.queryByTestId("tags-remove-Merchant")).not.toBeInTheDocument()
    })

    it("switches to filled remove chips with Edit, and back with Done, keeping focus on the toggle", async () => {
      const user = userEvent.setup()
      const onShow = vi.fn()
      render(() => <ShowHarness initial={["Inn", "Merchant"]} onShow={onShow} />)
      expect(edit()).toHaveAccessibleName("Edit tags")
      expect(edit()).toHaveTextContent("Edit")

      await user.click(edit())

      expect(edit()).toHaveFocus()
      expect(edit()).toHaveAccessibleName("Done editing tags")
      expect(edit()).toHaveTextContent("Done")
      const remove = screen.getByRole("button", { name: "Remove tag Merchant" })
      expect(remove.querySelector("span")).toHaveClass("bg-secondary")
      fireEvent.click(remove)
      expect(screen.queryByText("Merchant")).not.toBeInTheDocument()
      expect(onShow).not.toHaveBeenCalled()

      await user.click(edit())

      expect(edit()).toHaveFocus()
      expect(edit()).toHaveAccessibleName("Edit tags")
      expect(screen.getByTestId("tags-show-Inn")).toBeInTheDocument()
    })

    it("still adds with + Add while removing", async () => {
      const user = userEvent.setup()
      render(() => <ShowHarness initial={["Inn"]} />)
      await user.click(edit())

      await user.click(screen.getByTestId("tags-add"))
      await user.type(screen.getByTestId("tags-input"), "Merchant{Enter}")

      expect(screen.getByTestId("tags-remove-Merchant")).toBeInTheDocument()
    })

    it("has no Edit chip with nothing to remove, and leaves editing when the last value is removed", async () => {
      const user = userEvent.setup()
      render(() => <ShowHarness initial={["Inn"]} />)
      await user.click(edit())

      fireEvent.click(screen.getByTestId("tags-remove-Inn"))
      expect(screen.queryByTestId("tags-edit")).not.toBeInTheDocument()

      await user.click(screen.getByTestId("tags-add"))
      await user.type(screen.getByTestId("tags-input"), "Merchant{Enter}")
      expect(screen.getByTestId("tags-show-Merchant")).toBeInTheDocument()
      expect(edit()).toHaveAccessibleName("Edit tags")
    })

    it("leaves editing when the list becomes read-only, its chips still showing", async () => {
      const user = userEvent.setup()
      const [editing, setEditing] = createSignal(true)
      const onShow = vi.fn()
      render(() => <ShowHarness initial={["Inn"]} editing={editing()} onShow={onShow} />)
      await user.click(edit())

      setEditing(false)
      expect(screen.queryByTestId("tags-edit")).not.toBeInTheDocument()
      expect(screen.queryByTestId("tags-add")).not.toBeInTheDocument()
      fireEvent.click(screen.getByTestId("tags-show-Inn"))
      expect(onShow).toHaveBeenCalledWith("Inn")

      setEditing(true)
      expect(screen.getByTestId("tags-show-Inn")).toBeInTheDocument()
    })

    it("has no accessibility violations in either mode", async () => {
      const { container } = render(() => <ShowHarness initial={["Inn", "Merchant"]} />)
      expect((await axe(container)).violations).toHaveLength(0)
      fireEvent.click(edit())
      expect((await axe(container)).violations).toHaveLength(0)
    })
  })

  describe("with an input accessory and onAdd", () => {
    function AccessoryHarness(props: { onAdd: (text: string) => boolean; onInputClose?: () => void }) {
      return (
        <ChipListEditor
          data-test="resistances"
          label="Damage Resistances"
          itemLabel="resistance"
          addOpensInput
          values={[]}
          onChange={vi.fn()}
          onAdd={props.onAdd}
          onInputClose={props.onInputClose}
          inputAccessory={<button type="button" data-test="accessory">Accessory</button>}
        />
      )
    }

    it("shows the accessory after the input, then the cancel button and the + Add chip", async () => {
      const user = userEvent.setup()
      render(() => <AccessoryHarness onAdd={() => true} />)
      expect(screen.queryByTestId("accessory")).not.toBeInTheDocument()
      await user.click(screen.getByTestId("resistances-add"))
      const row = ["input", "cancel", "add"].map((part) => screen.getByTestId(`resistances-${part}`))
      row.splice(1, 0, screen.getByTestId("accessory"))
      for (const [i, control] of row.slice(1).entries()) {
        expect(row[i].compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      }
    })

    // Safari doesn't focus a button on click: the input loses focus to nothing as one is pressed
    it("stays open when pressing the accessory takes focus from the empty input without taking it itself", async () => {
      const user = userEvent.setup()
      const { container } = render(() => <AccessoryHarness onAdd={() => true} />)
      container.addEventListener("mousedown", (e) => {
        e.preventDefault()
        ;(document.activeElement as HTMLElement).blur()
      }, true)
      await user.click(screen.getByTestId("resistances-add"))
      await waitFor(() => expect(screen.getByTestId("resistances-input")).toHaveFocus())
      await user.click(screen.getByTestId("accessory"))
      expect(document.body).toHaveFocus()
      expect(screen.getByTestId("resistances-input")).toBeInTheDocument()
    })

    it.each([
      ["the text is added", async (user: ReturnType<typeof userEvent.setup>) => { await user.keyboard("Silvered{Enter}") }],
      ["it is cancelled", async (user: ReturnType<typeof userEvent.setup>) => { await user.click(screen.getByTestId("resistances-cancel")) }],
      ["Escape is pressed", async (user: ReturnType<typeof userEvent.setup>) => { await user.keyboard("{Escape}") }],
    ])("says the input closed once %s", async (_label, close) => {
      const user = userEvent.setup()
      const onInputClose = vi.fn()
      render(() => <AccessoryHarness onAdd={() => true} onInputClose={onInputClose} />)
      await user.click(screen.getByTestId("resistances-add"))
      await waitFor(() => expect(screen.getByTestId("resistances-input")).toHaveFocus())
      expect(onInputClose).not.toHaveBeenCalled()
      await close(user)
      expect(screen.queryByTestId("resistances-input")).not.toBeInTheDocument()
      expect(onInputClose).toHaveBeenCalledOnce()
    })

    it("hands the typed text to onAdd in place of onChange, clearing and closing when it's added", async () => {
      const user = userEvent.setup()
      const onAdd = vi.fn(() => true)
      render(() => <AccessoryHarness onAdd={onAdd} />)
      await user.click(screen.getByTestId("resistances-add"))
      await user.type(screen.getByTestId("resistances-input"), "  Silvered {Enter}")
      expect(onAdd).toHaveBeenCalledWith("Silvered")
      expect(screen.queryByTestId("resistances-input")).not.toBeInTheDocument()
    })

    it("keeps the text when onAdd declines it", async () => {
      const user = userEvent.setup()
      render(() => <AccessoryHarness onAdd={() => false} />)
      await user.click(screen.getByTestId("resistances-add"))
      await user.type(screen.getByTestId("resistances-input"), "Silvered{Enter}")
      expect(screen.getByTestId("resistances-input")).toHaveValue("Silvered")
    })
  })

  describe("closed list (options)", () => {
    it("offers the options in a menu behind the + Add chip, with no text input", async () => {
      const user = userEvent.setup()
      render(() => <Harness options={DAMAGE_TYPES} />)
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
      await pick(user, "Cold")
      expect(screen.getByRole("button", { name: "Remove resistance Cold" })).toBeInTheDocument()
    })

    it("removes a value when it is picked again from the menu", async () => {
      const user = userEvent.setup()
      render(() => <Harness options={DAMAGE_TYPES} initial={["Cold"]} />)
      await pick(user, "Cold")
      expect(screen.queryByRole("button", { name: "Remove resistance Cold" })).not.toBeInTheDocument()
    })

    it("keeps a value that is not among the options, still removable", () => {
      render(() => <Harness options={DAMAGE_TYPES} initial={["Homebrew"]} />)
      fireEvent.click(screen.getByRole("button", { name: "Remove resistance Homebrew" }))
      expect(screen.queryByText("Homebrew")).not.toBeInTheDocument()
    })
  })

  describe("closed list that allows custom values (options + allowCustom)", () => {
    const openCustom = async (user: ReturnType<typeof userEvent.setup>) => {
      await pick(user, "Custom…")
      return await screen.findByRole("textbox", { name: "New resistance" })
    }

    it("offers no Custom… entry unless custom values are allowed", async () => {
      const user = userEvent.setup()
      render(() => <Harness options={DAMAGE_TYPES} />)
      await user.click(screen.getByRole("button", { name: "Add resistance" }))
      await waitFor(() => expect(screen.getByRole("menuitem", { name: "Fire" })).toBeInTheDocument())
      expect(screen.queryByRole("menuitem", { name: "Custom…" })).not.toBeInTheDocument()
    })

    it("names the Custom… entry as given", async () => {
      const user = userEvent.setup()
      render(() => <Harness options={DAMAGE_TYPES} allowCustom customLabel="New…" />)
      await user.click(screen.getByRole("button", { name: "Add resistance" }))
      const entry = await screen.findByRole("menuitem", { name: "New…" })
      expect(screen.queryByRole("menuitem", { name: "Custom…" })).not.toBeInTheDocument()
      await user.click(entry)
      expect(await screen.findByRole("textbox", { name: "New resistance" })).toBeInTheDocument()
    })

    it("swaps the menu's + Add chip for a focused text input, keeping a single + Add chip", async () => {
      const user = userEvent.setup()
      render(() => <Harness options={DAMAGE_TYPES} allowCustom />)
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
      const input = await openCustom(user)
      await waitFor(() => expect(input).toHaveFocus())
      const addChips = screen.getAllByRole("button", { name: "Add resistance" })
      expect(addChips).toHaveLength(1)
      expect(addChips[0]).not.toHaveAttribute("aria-haspopup")
    })

    it("adds the typed value verbatim, then returns to the menu chip and focuses it", async () => {
      const user = userEvent.setup()
      render(() => <Harness options={DAMAGE_TYPES} allowCustom />)
      await user.type(await openCustom(user), "Nonmagical Bludgeoning{Enter}")
      expect(screen.getByRole("button", { name: "Remove resistance Nonmagical Bludgeoning" })).toBeInTheDocument()
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
      const menuChip = screen.getByRole("button", { name: "Add resistance" })
      expect(menuChip).toHaveAttribute("aria-haspopup")
      await waitFor(() => expect(menuChip).toHaveFocus())
    })

    it("adds the standard option when its name is typed in another case", async () => {
      const user = userEvent.setup()
      render(() => <Harness options={DAMAGE_TYPES} allowCustom />)
      await user.type(await openCustom(user), "fire{Enter}")
      expect(screen.getByRole("button", { name: "Remove resistance Fire" })).toBeInTheDocument()
      expect(screen.queryByText("fire")).not.toBeInTheDocument()
    })

    it("adds with the + Add chip beside the input as well as with Enter", async () => {
      const user = userEvent.setup()
      render(() => <Harness options={DAMAGE_TYPES} allowCustom />)
      await user.type(await openCustom(user), "Silvered")
      await user.click(screen.getByRole("button", { name: "Add resistance" }))
      expect(screen.getByRole("button", { name: "Remove resistance Silvered" })).toBeInTheDocument()
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
    })

    it("closes on Escape without adding, refocuses the menu chip, and keeps the key from an enclosing modal", async () => {
      const user = userEvent.setup()
      render(() => <Harness options={DAMAGE_TYPES} allowCustom />)
      const input = await openCustom(user)
      await user.type(input, "Silv")
      const onDocumentKeyDown = vi.fn()
      document.addEventListener("keydown", onDocumentKeyDown)
      fireEvent.keyDown(input, { key: "Escape" })
      document.removeEventListener("keydown", onDocumentKeyDown)
      expect(onDocumentKeyDown).not.toHaveBeenCalled()
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
      expect(screen.queryByText("Silv")).not.toBeInTheDocument()
      await waitFor(() => expect(screen.getByRole("button", { name: "Add resistance" })).toHaveFocus())
      // Reopening starts from an empty input, not the abandoned text.
      expect(await openCustom(user)).toHaveValue("")
    })

    // A slip of the keyboard, or a look at a rulebook in another window, doesn't lose the row
    it("stays open when focus leaves the empty input, until it's cancelled", async () => {
      const user = userEvent.setup()
      render(() => <Harness options={DAMAGE_TYPES} allowCustom />)
      const input = await openCustom(user)
      await waitFor(() => expect(input).toHaveFocus())
      await user.tab()
      expect(screen.getByTestId("resistances-cancel")).toHaveFocus()
      await user.click(document.body)
      expect(input).toBeInTheDocument()
      await user.click(screen.getByTestId("resistances-cancel"))
      expect(input).not.toBeInTheDocument()
    })

    it("ticks an option the list holds in a different case, and picking it removes that value", async () => {
      const user = userEvent.setup()
      render(() => <Harness options={DAMAGE_TYPES} allowCustom initial={["fire"]} />)
      await pick(user, "Fire")
      expect(screen.queryByRole("button", { name: /Remove resistance/ })).not.toBeInTheDocument()
    })

    it("has no accessibility violations with the custom input open", async () => {
      const user = userEvent.setup()
      const { container } = render(() => <Harness options={DAMAGE_TYPES} allowCustom initial={["Fire"]} />)
      await openCustom(user)
      expect((await axe(container)).violations).toHaveLength(0)
    })
  })

  it("uses the same + Add chip for both kinds of list", () => {
    const { unmount } = render(() => <Harness />)
    const freeText = screen.getByTestId("resistances-add").querySelector("span")!.className
    unmount()
    render(() => <Harness options={DAMAGE_TYPES} />)
    const closed = screen.getByTestId("resistances-add")
    expect(closed.querySelector("span")!.className).toBe(freeText)
    expect(closed).toHaveTextContent("Add")
    expect(closed).toHaveClass("min-h-11", "min-w-11")
  })

  it("removes a value on a single click of its chip", () => {
    render(() => <Harness initial={["Fire", "Cold"]} />)
    fireEvent.click(screen.getByTestId("resistances-remove-Fire"))
    expect(screen.queryByText("Fire")).not.toBeInTheDocument()
    expect(screen.getByText("Cold")).toBeInTheDocument()
  })

  it("gives remove chips the removable form of the chosen variant", () => {
    const { unmount } = render(() => <Harness initial={["Fire"]} />)
    expect(screen.getByTestId("resistances-remove-Fire").querySelector("span")).toHaveClass("bg-secondary", "group-hover:border-destructive")
    unmount()
    render(() => <Harness initial={["Fire"]} variant="outline" />)
    const pill = screen.getByTestId("resistances-remove-Fire").querySelector("span")!
    expect(pill).toHaveClass("text-foreground", "group-hover:border-destructive")
    expect(pill).not.toHaveClass("bg-secondary")
  })

  it("shows granted values as read-only chips with their source as a tooltip", async () => {
    render(() => <Harness initial={["Fire"]} grantedValues={["Cold"]} />)
    await expectTapTooltip(screen.getByText("Cold"), "Granted by Cold Ring")
    expect(screen.queryByTestId("resistances-remove-Cold")).not.toBeInTheDocument()
  })

  it("shows the empty text only when there are no own or granted values", () => {
    const { unmount } = render(() => <Harness emptyText="No resistances" />)
    expect(screen.getByText("No resistances")).toBeInTheDocument()
    unmount()
    render(() => <Harness emptyText="No resistances" grantedValues={["Cold"]} />)
    expect(screen.queryByText("No resistances")).not.toBeInTheDocument()
  })

  it("is display-only when not editing: plain chips, no add or remove controls", () => {
    render(() => <Harness initial={["Fire"]} options={DAMAGE_TYPES} editing={false} />)
    expect(screen.getByText("Fire")).toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  })

  it("renders option labels and a custom chip when given", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(() => (
      <ChipListEditor
        data-test="skills"
        label="Skill Proficiencies"
        itemLabel="skill proficiency"
        options={["athletics", "stealth"]}
        optionLabel={(v) => v.toUpperCase()}
        values={["athletics", "stealth"]}
        onChange={onChange}
        renderChip={(v, remove) => (
          <CheckableChip data-test={`skills-${v}`} removeAriaLabel={`Remove ${v}`} onRemove={remove} checkLabel="Exp" checkAriaLabel={`Expertise for ${v}`} checked={false} onCheckedChange={vi.fn()}>
            {v.toUpperCase()}
          </CheckableChip>
        )}
      />
    ))
    expect(screen.getByRole("checkbox", { name: "Expertise for athletics" })).toBeInTheDocument()
    // A custom chip removes its value through the callback it is handed.
    await user.click(screen.getByRole("button", { name: "Remove athletics" }))
    expect(onChange).toHaveBeenCalledWith(["stealth"])
    await user.click(screen.getByRole("button", { name: "Add skill proficiency" }))
    await waitFor(() => expect(screen.getByRole("menuitem", { name: /STEALTH/ })).toBeInTheDocument())
  })

  // Typed text is added only by Enter or the + Add chip, so the sheet asks before it would be lost
  describe("with text typed but not added, on a character sheet", () => {
    function renderOnSheet(content: () => JSX.Element): UnsavedChangesGuard {
      let guard!: UnsavedChangesGuard
      render(() => {
        guard = createUnsavedChangesGuard()
        return <UnsavedChangesProvider value={guard}>{content()}</UnsavedChangesProvider>
      })
      return guard
    }
    const type = (text: string) => fireEvent.input(screen.getByTestId("resistances-input"), { target: { value: text } })

    it("has the sheet ask, and adds the text if the player saves", () => {
      const guard = renderOnSheet(() => <Harness />)
      type("Fire")
      const proceed = vi.fn()
      guard.confirm(proceed)
      expect(guard.isAsking()).toBe(true)

      guard.answer("save")
      expect(screen.getByRole("button", { name: "Remove resistance Fire" })).toBeInTheDocument()
      expect(screen.getByTestId("resistances-input")).toHaveValue("")
    })

    it("clears the text without adding it if the player discards", () => {
      const guard = renderOnSheet(() => <Harness />)
      type("Fire")
      guard.confirm(vi.fn())
      guard.answer("discard")
      expect(screen.queryByRole("button", { name: "Remove resistance Fire" })).not.toBeInTheDocument()
      expect(screen.getByTestId("resistances-input")).toHaveValue("")
    })

    it("does not ask about blank text", () => {
      const guard = renderOnSheet(() => <Harness />)
      type("   ")
      const proceed = vi.fn()
      guard.confirm(proceed)
      expect(proceed).toHaveBeenCalledOnce()
    })

    // The modal saves its own form, which the sheet's guard could not save
    it("leaves text typed in a modal to the modal", () => {
      const guard = renderOnSheet(() => (
        <Modal open>
          <ModalContent>
            <ModalTitle>Edit item</ModalTitle>
            <Harness />
          </ModalContent>
        </Modal>
      ))
      type("Fire")
      const proceed = vi.fn()
      guard.confirm(proceed)
      expect(proceed).toHaveBeenCalledOnce()
    })
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <Harness initial={["Fire"]} grantedValues={["Cold"]} />)
    expect((await axe(container)).violations).toHaveLength(0)
  })
})
