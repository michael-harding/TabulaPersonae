vi.mock("@/network/firebase-storage", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/network/firebase-storage")>(),
  ...(await import("../mocks/campaign-user-settings")).campaignUserSettingsMock,
}))
vi.mock("@/lib/theme", () => ({ theme: () => "system", setTheme: vi.fn() }))

vi.mock("@/hooks/use-toast", async () => (await import("../mocks/toast")).toastModuleMock)

vi.mock("@/lib/auth-context", () => ({
  useAuth: vi.fn(),
}))

// Each sortable list the page renders: the ids it holds and the drop handler of the
// DragDropProvider around it, so a test can deliver a drop to the right list (see `drop`).
const sortableLists = vi.hoisted(() => [] as { ids: () => (string | number)[]; onDragEnd: (event: DropEvent) => void }[])

// solid-dnd uses browser layout/pointer APIs unavailable in jsdom, so dragging is replaced by
// calling the handler a real drop would call.
vi.mock("@thisbeyond/solid-dnd", async () => {
  const { createContext, useContext, onCleanup } = await import("solid-js")
  // Holds the enclosing DragDropProvider's props; its handler is read when a drop is delivered
  const DropTarget = createContext<{ onDragEnd: (event: DropEvent) => void }>({ onDragEnd: () => {} })
  return {
  DragDropProvider: (props: ParentProps<{ onDragEnd: (event: DropEvent) => void }>) => (
    <DropTarget.Provider value={props}>{props.children}</DropTarget.Provider>
  ),
  DragDropSensors: () => null,
  SortableProvider: (props: ParentProps<{ ids: (string | number)[] }>) => {
    const target = useContext(DropTarget)
    const list = { ids: () => props.ids, onDragEnd: (event: DropEvent) => target.onDragEnd(event) }
    sortableLists.push(list)
    onCleanup(() => sortableLists.splice(sortableLists.indexOf(list), 1))
    return <>{props.children}</>
  },
  createSortable: () => ({
    ref: () => {},
    transform: { x: 0, y: 0 },
    dragActivators: {},
    isActiveDraggable: false,
    isActiveDroppable: false,
  }),
  createDroppable: () => ({ ref: () => {} }),
  closestCenter: () => null,
  maybeTransformStyle: () => ({}),
  }
})

// The part of solid-dnd's drop event that TabSettings reads
interface DropEvent {
  draggable: { id: string | number }
  // null: the item was released over nothing
  droppable: { id: string | number } | null
}

/** Drops `draggedId` onto `ontoId` (or onto nothing) in whichever sortable list holds it. */
function drop(draggedId: string, ontoId: string | null) {
  const list = sortableLists.find((candidate) => candidate.ids().includes(draggedId))
  if (!list) throw new Error(`No sortable list on the page contains "${draggedId}"`)
  // null: released over nothing
  list.onDragEnd({ draggable: { id: draggedId }, droppable: ontoId != null ? { id: ontoId } : null })
}

// Override the global tab-config-context mock for this file so we can control
// the initial config and capture saveTabConfig calls.
const mockSaveTabConfig = vi.fn()
let currentConfig = {
  tabs: [
    { id: "tab-combat", label: "Combat", modules: ["actions" as const, "skills" as const] },
    { id: "tab-spells", label: "Spells", modules: ["spells" as const] },
  ],
}
let configLoaded = true

vi.mock("@/lib/tab-config-context", () => ({
  useTabConfig: () => ({
    tabConfig: () => currentConfig,
    tabConfigLoaded: () => configLoaded,
    saveTabConfig: mockSaveTabConfig,
  }),
  TabConfigProvider: (props: ParentProps) => <>{props.children}</>,
}))

import { axe } from "vitest-axe"
import userEvent from "@testing-library/user-event"
import { createSignal, type ParentProps } from "solid-js"
import type { User } from "firebase/auth"

import { useAuth } from "@/lib/auth-context"
import { createDefaultCharacter, type Character } from "@/lib/character-types"
import TabSettings from "@/routes/TabSettings"

import { cleanup, cleanupPortals, render, screen, fireEvent, waitFor, confirmClick } from "../test-utils"
import { createMockAuth, createTestUser } from "../mocks/auth"
import { mockNavigate } from "../mocks/router"
import { mockStorageManager } from "../mocks/storage-manager"
import { mockToast } from "../mocks/toast"

const mockUseAuth = vi.mocked(useAuth)

beforeEach(() => {
  vi.clearAllMocks()
  mockUseAuth.mockReturnValue(createMockAuth({ user: () => createTestUser() }))
  cleanup()
  currentConfig = {
    tabs: [
      { id: "tab-combat", label: "Combat", modules: ["actions" as const, "skills" as const] },
      { id: "tab-spells", label: "Spells", modules: ["spells" as const] },
    ],
  }
  mockSaveTabConfig.mockResolvedValue(undefined)
  configLoaded = true
})

afterEach(() => {
  cleanup()
  cleanupPortals()
  document.title = "TabulaPersonae"
})

describe("TabSettings page", () => {
  it("renders each tab as a collapsible section", () => {
    render(() => <TabSettings />)
    // One delete button per tab
    const deleteButtons = screen.getAllByRole("button", { name: /delete tab/i })
    expect(deleteButtons).toHaveLength(2)
    expect(screen.getByText("Combat")).toBeInTheDocument()
  })

  it("renders a heading and the character sheet tabs section", () => {
    render(() => <TabSettings />)
    expect(screen.getByRole("heading", { level: 1, name: "Tab Settings" })).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Character Sheet Tabs" })).toHaveTextContent(/configure the tabs/i)
  })

  it("names the page in the browser tab", () => {
    render(() => <TabSettings />)
    expect(document.title).toBe("Tab Settings | TabulaPersonae")
  })

  it("shows the loading screen, not the default tabs, until the account's tabs have loaded", () => {
    configLoaded = false
    render(() => <TabSettings />)
    expect(screen.getByRole("status")).toHaveTextContent("Loading your tabs...")
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument()
  })

  it("shows the loading screen while the sign-in state is unknown", () => {
    mockUseAuth.mockReturnValue(createMockAuth({ loading: () => true }))
    render(() => <TabSettings />)
    expect(screen.getByRole("status")).toHaveTextContent("Loading your tabs...")
  })

  it("expanding a tab shows its current modules and available modules", async () => {
    render(() => <TabSettings />)
    // Combat tab starts expanded (first tab); click chevron to confirm open state
    // The modules list section header should be visible
    expect(screen.getByText("Actions & Attacks")).toBeInTheDocument()
    expect(screen.getByText("Skills & Proficiencies")).toBeInTheDocument()
  })

  it("shows available modules to add inside an expanded tab", async () => {
    render(() => <TabSettings />)
    // Combat is expanded by default; Spells module is not in Combat → should appear as addable
    expect(screen.getByRole("button", { name: /^spells$/i })).toBeInTheDocument()
  })

  it("clicking an available module calls saveTabConfig with module added", async () => {
    render(() => <TabSettings />)
    fireEvent.click(screen.getByRole("button", { name: /^spells$/i }))
    await waitFor(() => {
      expect(mockSaveTabConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          tabs: expect.arrayContaining([
            expect.objectContaining({
              id: "tab-combat",
              modules: expect.arrayContaining(["actions", "skills", "spells"]),
            }),
          ]),
        }),
      )
    })
  })

  it("clicking the remove button on a module calls saveTabConfig without that module", async () => {
    render(() => <TabSettings />)
    const removeButtons = screen.getAllByRole("button", { name: /remove actions & attacks/i })
    confirmClick(removeButtons[0])
    await waitFor(() => {
      expect(mockSaveTabConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          tabs: expect.arrayContaining([
            expect.objectContaining({
              id: "tab-combat",
              modules: expect.not.arrayContaining(["actions"]),
            }),
          ]),
        }),
      )
    })
  })

  it("shows the Add Tab button", () => {
    render(() => <TabSettings />)
    expect(screen.getByRole("button", { name: /add tab/i })).toBeInTheDocument()
  })

  it("clicking Add Tab reveals a name input", async () => {
    render(() => <TabSettings />)
    fireEvent.click(screen.getByRole("button", { name: /add tab/i }))
    expect(await screen.findByPlaceholderText(/tab name/i)).toBeInTheDocument()
  })

  it("submitting the add tab form calls saveTabConfig with the new tab", async () => {
    render(() => <TabSettings />)
    fireEvent.click(screen.getByRole("button", { name: /add tab/i }))
    const input = await screen.findByPlaceholderText(/tab name/i)
    fireEvent.input(input, { target: { value: "My New Tab" } })
    fireEvent.click(screen.getByRole("button", { name: /^add$/i }))
    await waitFor(() => {
      expect(mockSaveTabConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          tabs: expect.arrayContaining([
            expect.objectContaining({ label: "My New Tab", modules: [] }),
          ]),
        }),
      )
    })
  })

  // A single-field form: the message beside the field is the alert, with no summary (form-validation.tsx)
  it("submitting an empty tab name saves nothing, says why, and keeps focus in the field", async () => {
    render(() => <TabSettings />)
    fireEvent.click(screen.getByRole("button", { name: /add tab/i }))
    const input = await screen.findByRole("textbox", { name: "New tab name" })
    expect(input).toBeRequired()
    fireEvent.input(input, { target: { value: "  " } })
    fireEvent.click(screen.getByRole("button", { name: /^add$/i }))
    expect(mockSaveTabConfig).not.toHaveBeenCalled()
    expect(screen.getByRole("alert")).toHaveTextContent("Tab name is required")
    expect(input).toHaveAttribute("aria-invalid", "true")
    expect(input).toHaveAccessibleDescription("Tab name is required")
    expect(input).toHaveFocus()
    expect(screen.queryByTestId("form-error-summary")).not.toBeInTheDocument()

    fireEvent.input(input, { target: { value: "Loot" } })
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("an add-tab form opened again starts without the message", async () => {
    render(() => <TabSettings />)
    fireEvent.click(screen.getByTestId("add-tab-button"))
    fireEvent.click(screen.getByTestId("add-tab-submit"))
    expect(screen.getByRole("alert")).toBeInTheDocument()
    fireEvent.click(screen.getByTestId("add-tab-cancel"))
    fireEvent.click(screen.getByTestId("add-tab-button"))
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  // It used to close the rename field and quietly keep the old name
  it("saving an empty rename keeps the field open and says why", async () => {
    render(() => <TabSettings />)
    fireEvent.click(screen.getByTestId("tab-rename-tab-combat"))
    const input = screen.getByTestId("tab-rename-input-tab-combat")
    fireEvent.input(input, { target: { value: "" } })
    fireEvent.click(screen.getByTestId("tab-rename-save-tab-combat"))
    expect(mockSaveTabConfig).not.toHaveBeenCalled()
    expect(screen.getByTestId("tab-rename-input-tab-combat")).toHaveAccessibleDescription("Tab name is required")
    expect(screen.getByRole("alert")).toHaveTextContent("Tab name is required")
    expect(input).toHaveFocus()

    fireEvent.click(screen.getByTestId("tab-rename-cancel-tab-combat"))
    fireEvent.click(screen.getByTestId("tab-rename-tab-combat"))
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("has no accessibility violations with a tab name message showing", async () => {
    const { container } = render(() => <TabSettings />)
    fireEvent.click(screen.getByTestId("add-tab-button"))
    fireEvent.click(screen.getByTestId("add-tab-submit"))
    expect((await axe(container)).violations).toHaveLength(0)
  })

  it("a single click on delete tab only arms it — nothing is saved", () => {
    render(() => <TabSettings />)
    const button = screen.getAllByRole("button", { name: /delete tab/i })[0]
    fireEvent.click(button, { detail: 1 })
    expect(button).toHaveTextContent("Confirm Delete")
    expect(mockSaveTabConfig).not.toHaveBeenCalled()
  })

  it("clicking delete on a tab calls saveTabConfig without that tab", async () => {
    render(() => <TabSettings />)
    const deleteButtons = screen.getAllByRole("button", { name: /delete tab/i })
    confirmClick(deleteButtons[0]) // delete Combat
    await waitFor(() => {
      expect(mockSaveTabConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          tabs: expect.not.arrayContaining([
            expect.objectContaining({ id: "tab-combat" }),
          ]),
        }),
      )
    })
  })

  // ACCESSIBILITY.md §13, and a name for the field: it had none
  it("names the rename field after its tab, and makes the field and its buttons 44px tall", async () => {
    render(() => <TabSettings />)
    fireEvent.click(screen.getByRole("button", { name: "Rename Combat" }))
    const input = await screen.findByRole("textbox", { name: "New name for Combat" })
    expect(input).toHaveClass("h-11")
    for (const name of [/^save$/i, /^cancel$/i]) expect(screen.getByRole("button", { name })).toHaveClass("h-11")
  })

  it("rename flow: clicking rename shows input, saving calls saveTabConfig with new label", async () => {
    render(() => <TabSettings />)
    fireEvent.click(screen.getByRole("button", { name: "Rename Combat" }))
    const input = await screen.findByDisplayValue("Combat")
    fireEvent.input(input, { target: { value: "Offense" } })
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }))
    await waitFor(() => {
      expect(mockSaveTabConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          tabs: expect.arrayContaining([
            expect.objectContaining({ id: "tab-combat", label: "Offense" }),
          ]),
        }),
      )
    })
  })

  it("delete button is enabled when multiple tabs exist", () => {
    render(() => <TabSettings />)
    const deleteButtons = screen.getAllByRole("button", { name: /delete tab/i })
    expect(deleteButtons.length).toBe(2)
    deleteButtons.forEach((btn) => expect(btn).not.toBeDisabled())
  })

  it("delete button is disabled when only one tab remains", () => {
    currentConfig = {
      tabs: [{ id: "tab-combat", label: "Combat", modules: ["actions" as const] }],
    }
    render(() => <TabSettings />)
    const deleteButton = screen.getByRole("button", { name: /delete tab/i })
    expect(deleteButton).toBeDisabled()
  })

  it("clicking the disabled delete button on the last tab does not call saveTabConfig", () => {
    currentConfig = {
      tabs: [{ id: "tab-combat", label: "Combat", modules: [] }],
    }
    render(() => <TabSettings />)
    const deleteButton = screen.getByRole("button", { name: /delete tab/i })
    expect(deleteButton).toBeDisabled()
    fireEvent.click(deleteButton)
    expect(mockSaveTabConfig).not.toHaveBeenCalled()
  })
})

describe("TabSettings page — reordering", () => {
  const combat = { id: "tab-combat", label: "Combat", modules: ["actions", "skills"] }
  const spells = { id: "tab-spells", label: "Spells", modules: ["spells"] }

  it("saves the tabs in their new order when one is dropped on another", () => {
    render(() => <TabSettings />)

    drop("tab-spells", "tab-combat")

    expect(mockSaveTabConfig).toHaveBeenCalledExactlyOnceWith({ tabs: [spells, combat] })
  })

  it.each([
    ["released over nothing", null],
    ["dropped back on itself", "tab-spells"],
    ["dropped on something that is not a tab", "not-a-tab"],
  ])("saves nothing when a tab is %s", (_label, ontoId) => {
    render(() => <TabSettings />)

    drop("tab-spells", ontoId)

    expect(mockSaveTabConfig).not.toHaveBeenCalled()
  })

  describe("modules within a tab", () => {
    function renderWithCombatExpanded() {
      render(() => <TabSettings />)
      if (!screen.queryByTestId("remove-module-tab-combat-actions")) fireEvent.click(screen.getByTestId("tab-toggle-tab-combat"))
      expect(screen.getByTestId("remove-module-tab-combat-actions")).toBeInTheDocument()
    }

    it("saves that tab's modules in their new order, leaving other tabs alone", () => {
      renderWithCombatExpanded()

      drop("skills", "actions")

      expect(mockSaveTabConfig).toHaveBeenCalledExactlyOnceWith({
        tabs: [{ ...combat, modules: ["skills", "actions"] }, spells],
      })
    })

    it.each([
      ["released over nothing", null],
      ["dropped back on itself", "skills"],
      ["dropped on a module of another tab", "spells"],
    ])("saves nothing when a module is %s", (_label, ontoId) => {
      renderWithCombatExpanded()

      drop("skills", ontoId)

      expect(mockSaveTabConfig).not.toHaveBeenCalled()
    })

    it("collapses and expands a tab from its toggle", () => {
      renderWithCombatExpanded()
      const toggle = () => screen.getByTestId("tab-toggle-tab-combat")
      expect(toggle()).toHaveAccessibleName("Collapse Combat")

      fireEvent.click(toggle())
      expect(toggle()).toHaveAccessibleName("Expand Combat")

      fireEvent.click(toggle())
      expect(toggle()).toHaveAccessibleName("Collapse Combat")
    })

    // In a list of tabs and modules, "Rename tab" or "Reorder" alone could be any of them
    it("names the tab or module each control belongs to", () => {
      renderWithCombatExpanded()
      for (const name of [
        "Reorder Combat", "Move Combat earlier", "Move Combat later", "Rename Combat", "Collapse Combat",
        "Reorder Spells", "Rename Spells", "Expand Spells",
        "Reorder Actions & Attacks", "Move Actions & Attacks earlier", "Move Actions & Attacks later",
      ]) {
        expect(screen.getByRole("button", { name }), name).toBeInTheDocument()
      }
    })

    // TESTING.md §6: a module can be in more than one tab, so its row's hooks include the tab
    it("gives each module row hooks unique to its tab", () => {
      renderWithCombatExpanded()
      expect(screen.getByTestId("module-drag-handle-tab-combat-actions")).toBeInTheDocument()
      expect(screen.queryByTestId("remove-module-actions")).not.toBeInTheDocument()
    })

    it("moves a module down and up with its arrow buttons, which are disabled at the ends", () => {
      renderWithCombatExpanded()
      expect(screen.getByRole("button", { name: "Move Actions & Attacks earlier" })).toBeDisabled()
      expect(screen.getByRole("button", { name: "Move Skills & Proficiencies later" })).toBeDisabled()

      fireEvent.click(screen.getByRole("button", { name: "Move Actions & Attacks later" }))
      expect(mockSaveTabConfig).toHaveBeenLastCalledWith({ tabs: [{ ...combat, modules: ["skills", "actions"] }, spells] })

      fireEvent.click(screen.getByRole("button", { name: "Move Skills & Proficiencies earlier" }))
      expect(mockSaveTabConfig).toHaveBeenLastCalledWith({ tabs: [{ ...combat, modules: ["skills", "actions"] }, spells] })
    })

    it("moves a module to the end from its handle's menu, which disables the move it can't make", async () => {
      const user = userEvent.setup()
      renderWithCombatExpanded()

      await user.click(screen.getByRole("button", { name: "Reorder Actions & Attacks" }))
      await waitFor(() => expect(screen.getByRole("menu")).toBeInTheDocument())
      expect(screen.getByRole("menuitem", { name: "Move to start" })).toHaveAttribute("aria-disabled", "true")
      await user.click(screen.getByRole("menuitem", { name: "Move to end" }))

      expect(mockSaveTabConfig).toHaveBeenCalledExactlyOnceWith({ tabs: [{ ...combat, modules: ["skills", "actions"] }, spells] })
    })
  })
})

describe("TabSettings page — reordering without dragging", () => {
  const combat = { id: "tab-combat", label: "Combat", modules: ["actions", "skills"] }
  const spells = { id: "tab-spells", label: "Spells", modules: ["spells"] }

  it("moves a tab with its arrow buttons, disabled at the ends of the list", () => {
    render(() => <TabSettings />)
    expect(screen.getByRole("button", { name: "Move Combat earlier" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Move Spells later" })).toBeDisabled()

    fireEvent.click(screen.getByRole("button", { name: "Move Combat later" }))

    expect(mockSaveTabConfig).toHaveBeenCalledExactlyOnceWith({ tabs: [spells, combat] })
  })

  it("opens a tab's handle menu from the keyboard and moves the tab to the start", async () => {
    const user = userEvent.setup()
    render(() => <TabSettings />)

    screen.getByRole("button", { name: "Reorder Spells" }).focus()
    await user.keyboard("{Enter}")
    await waitFor(() => expect(screen.getByRole("menu")).toBeInTheDocument())
    expect(screen.getByRole("menuitem", { name: "Move to end" })).toHaveAttribute("aria-disabled", "true")
    await user.click(screen.getByRole("menuitem", { name: "Move to start" }))

    expect(mockSaveTabConfig).toHaveBeenCalledExactlyOnceWith({ tabs: [spells, combat] })
  })

  it("moves a tab one place from its handle's menu, which phones use in place of the arrow buttons", async () => {
    const user = userEvent.setup()
    render(() => <TabSettings />)

    await user.click(screen.getByRole("button", { name: "Reorder Combat" }))
    await waitFor(() => expect(screen.getByRole("menuitem", { name: "Move up" })).toHaveAttribute("aria-disabled", "true"))
    await user.click(screen.getByRole("menuitem", { name: "Move down" }))

    expect(mockSaveTabConfig).toHaveBeenCalledExactlyOnceWith({ tabs: [spells, combat] })
  })

  it("announces where a moved tab now is", async () => {
    render(() => <TabSettings />)

    fireEvent.click(screen.getByRole("button", { name: "Move Combat later" }))

    // The page's config is fixed in these tests, so the tab is still first when the move is described
    await waitFor(() => expect(screen.getByTestId("tabs-announcement")).toHaveTextContent("Combat moved to position 1 of 2"))
  })
})

describe("TabSettings page — leaving and cancelling", () => {
  it("goes back to the previous page from the Back button", () => {
    render(() => <TabSettings />)

    fireEvent.click(screen.getByTestId("back-button"))

    expect(mockNavigate).toHaveBeenCalledExactlyOnceWith(-1)
  })

  it("cancelling Add Tab saves nothing and forgets what was typed", () => {
    render(() => <TabSettings />)
    fireEvent.click(screen.getByTestId("add-tab-button"))
    fireEvent.input(screen.getByTestId("new-tab-name-input"), { target: { value: "Loot" } })

    fireEvent.click(screen.getByTestId("add-tab-cancel"))

    expect(mockSaveTabConfig).not.toHaveBeenCalled()
    expect(screen.queryByTestId("new-tab-name-input")).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId("add-tab-button"))
    expect(screen.getByTestId("new-tab-name-input")).toHaveValue("")
  })

  it("cancelling a rename saves nothing and restores the tab's name", () => {
    render(() => <TabSettings />)
    fireEvent.click(screen.getByTestId("tab-rename-tab-combat"))
    fireEvent.input(screen.getByTestId("tab-rename-input-tab-combat"), { target: { value: "Fighting" } })

    fireEvent.click(screen.getByTestId("tab-rename-cancel-tab-combat"))

    expect(mockSaveTabConfig).not.toHaveBeenCalled()
    expect(screen.getByText("Combat")).toBeInTheDocument()
    fireEvent.click(screen.getByTestId("tab-rename-tab-combat"))
    expect(screen.getByTestId("tab-rename-input-tab-combat")).toHaveValue("Combat")
  })
})

// Where the character sheet's stats bar holds it (the e2e tests compare the two positions)
describe("TabSettings page — menu", () => {
  it("floats the menu button at the top left", () => {
    render(() => <TabSettings />)
    expect(screen.getByTestId("sidebar-menu-trigger")).toHaveClass("fixed", "left-4", "top-3")
  })

  it("loads the characters, so the menu can export them all", async () => {
    const user = userEvent.setup()
    mockStorageManager.getCharacters.mockResolvedValueOnce([{ ...createDefaultCharacter(), id: "char-1", name: "Testy" }])
    render(() => <TabSettings />)
    await waitFor(() => expect(mockStorageManager.getCharacters).toHaveBeenCalledOnce())
    await user.click(screen.getByTestId("sidebar-menu-trigger"))
    expect(await screen.findByRole("button", { name: "Export All Characters" })).toBeInTheDocument()
  })

  describe("waiting for sign-in", () => {
    // Exporting downloads a file, which jsdom cannot do
    let downloadClick: ReturnType<typeof vi.spyOn>
    beforeEach(() => {
      globalThis.URL.createObjectURL = vi.fn().mockReturnValue("blob:fake")
      globalThis.URL.revokeObjectURL = vi.fn()
      downloadClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
    })

    afterEach(() => {
      downloadClick.mockRestore()
    })

    /** Exports every character from the menu and returns what the toast told the user. */
    async function exportAll(): Promise<string> {
      const user = userEvent.setup()
      await user.click(screen.getByTestId("sidebar-menu-trigger"))
      await user.click(await screen.findByRole("button", { name: "Export All Characters" }))
      return mockToast.mock.calls.at(-1)![0].description
    }

    it("loads nothing while the sign-in state is still unknown, then the account's characters", async () => {
      const [loading, setLoading] = createSignal(true)
      mockUseAuth.mockReturnValue(createMockAuth({ loading, user: () => createTestUser() }))
      render(() => <TabSettings />)
      expect(mockStorageManager.getCharacters).not.toHaveBeenCalled()

      mockStorageManager.getCharacters.mockResolvedValueOnce([{ ...createDefaultCharacter(), id: "char-1", name: "Testy" }])
      setLoading(false)
      await waitFor(() => expect(mockStorageManager.getCharacters).toHaveBeenCalledOnce())
      expect(await exportAll()).toBe("Exported 1 characters successfully!")
    })

    it("keeps the latest load's characters when an earlier one answers after it", async () => {
      const [user, setUser] = createSignal<User | null>(null)
      mockUseAuth.mockReturnValue(createMockAuth({ user, skipAuth: () => true }))
      // The first load, made for the device's guest characters, answers last
      let answerFirst!: (chars: Character[]) => void
      mockStorageManager.getCharacters.mockReturnValueOnce(new Promise((resolve) => { answerFirst = resolve }))
      render(() => <TabSettings />)
      await waitFor(() => expect(mockStorageManager.getCharacters).toHaveBeenCalledOnce())

      mockStorageManager.getCharacters.mockResolvedValueOnce([{ ...createDefaultCharacter(), id: "acct-1", name: "Account" }])
      setUser(createTestUser())
      await waitFor(() => expect(mockStorageManager.getCharacters).toHaveBeenCalledTimes(2))
      answerFirst([
        { ...createDefaultCharacter(), id: "guest-1", name: "Guest 1" },
        { ...createDefaultCharacter(), id: "guest-2", name: "Guest 2" },
      ])
      await Promise.resolve()

      expect(await exportAll()).toBe("Exported 1 characters successfully!")
    })

    it("sends a signed-out visitor to the sign-in page without loading any characters", async () => {
      mockUseAuth.mockReturnValue(createMockAuth())
      render(() => <TabSettings />)

      await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/auth"))
      expect(mockStorageManager.getCharacters).not.toHaveBeenCalled()
    })
  })

  // Import is offered on the character list only: a modal over this page would seem to change it
  it("offers no import in the menu", async () => {
    const user = userEvent.setup()
    render(() => <TabSettings />)
    await user.click(screen.getByTestId("sidebar-menu-trigger"))
    expect(await screen.findByRole("button", { name: /export all characters/i })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /import character/i })).not.toBeInTheDocument()
  })
})

describe("TabSettings page — accessibility", () => {
  it("has no accessibility violations", async () => {
    const { container } = render(() => <TabSettings />)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
