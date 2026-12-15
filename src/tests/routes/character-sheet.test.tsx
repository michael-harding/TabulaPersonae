vi.mock("@/network/firebase-storage", async () => ({
  subscribeToCharacter: vi.fn(() => vi.fn()),
  ...(await import("../mocks/campaign-user-settings")).campaignUserSettingsMock,
}))

vi.mock("@/lib/sync-context", () => ({
  useSyncState: vi.fn(() => null),
}))

vi.mock("@/lib/auth-context", () => ({
  useAuth: vi.fn(),
}))

vi.mock("@/hooks/use-toast", async () => (await import("../mocks/toast")).toastModuleMock)

// theme.ts runs createEffect at module level and calls window.matchMedia (not in jsdom)
vi.mock("@/lib/theme", () => ({
  theme: () => "system",
  setTheme: vi.fn(),
  setSheetTone: vi.fn(),
}))

import { createSignal } from "solid-js"
import { useParams } from "@solidjs/router"
import { axe } from "vitest-axe"
import userEvent from "@testing-library/user-event"

import { useAuth } from "@/lib/auth-context"
import { createDefaultCharacter, type Character, type Equipment, type Feature, type Spell } from "@/lib/character-types"
import { subscribeToCharacter, type CharacterSyncSnapshot } from "@/network/firebase-storage"
import { useSyncState } from "@/lib/sync-context"
import { useTabConfig } from "@/lib/tab-config-context"
import { DEFAULT_TAB_CONFIG } from "@/lib/tab-config-types"
import { sheetBackground } from "@/lib/sheet-background"
import { sheetColorShades } from "@/lib/sheet-color"
import { setSheetTone } from "@/lib/theme"
import CharacterSheet from "@/routes/CharacterSheet"

import { cleanup, cleanupPortals, render, screen, fireEvent, waitFor, within, finishDrawerClosing, finishModalClosing } from "../test-utils"
import { createMockAuth, createTestUser } from "../mocks/auth"
import { leaveTo, mockNavigate } from "../mocks/router"
import { mockStorageManager } from "../mocks/storage-manager"
import { mockToast } from "../mocks/toast"

const mockUseTabConfig = vi.mocked(useTabConfig)
const mockUseAuth = vi.mocked(useAuth)
const mockUseSyncState = vi.mocked(useSyncState)
const mockSubscribeToCharacter = vi.mocked(subscribeToCharacter)

const testUser = createTestUser({ uid: "test-user" })
const testCharacter = { ...createDefaultCharacter(), id: "test-id", name: "Testy McTestface" }

beforeEach(() => {
  vi.clearAllMocks()
  cleanup()
  cleanupPortals()
  document.title = ""
  mockUseAuth.mockReturnValue(createMockAuth({ user: () => testUser }))
  mockUseSyncState.mockReturnValue(undefined)
  mockSubscribeToCharacter.mockReturnValue(vi.fn())
  mockStorageManager.getCharacters.mockResolvedValue([testCharacter])
  mockStorageManager.getCharacter.mockResolvedValue(null)
  mockStorageManager.saveCharacter.mockResolvedValue(true)
  // Restore default config before each test (vi.clearAllMocks resets mock state)
  mockUseTabConfig.mockReturnValue({
    tabConfig: () => DEFAULT_TAB_CONFIG,
    saveTabConfig: vi.fn().mockResolvedValue(undefined),
  })
})

afterEach(() => {
  cleanup()
  cleanupPortals()
})

async function renderAndLoad() {
  render(() => <CharacterSheet />)
  await waitFor(() => expect(screen.getByRole("tablist")).toBeInTheDocument())
}

describe("CharacterSheet tab settings integration", () => {
  it("renders a Configure tabs button in the tab bar area", async () => {
    await renderAndLoad()
    expect(screen.getByRole("button", { name: /configure tabs/i })).toBeInTheDocument()
  })

  it("renders only the tabs returned by tabConfig()", async () => {
    mockUseTabConfig.mockReturnValue({
      tabConfig: () => ({ tabs: [{ id: "custom-1", label: "My Custom Tab", modules: [] }] }),
      saveTabConfig: vi.fn(),
    })
    render(() => <CharacterSheet />)
    await waitFor(() => expect(screen.getByRole("tablist")).toBeInTheDocument())
    expect(screen.getByRole("tab", { name: /my custom tab/i })).toBeInTheDocument()
    expect(screen.queryByRole("tab", { name: /combat/i })).not.toBeInTheDocument()
  })

  it("renders an empty tab panel without crashing when a tab has no modules", async () => {
    mockUseTabConfig.mockReturnValue({
      tabConfig: () => ({ tabs: [{ id: "empty-tab", label: "Empty", modules: [] }] }),
      saveTabConfig: vi.fn(),
    })
    render(() => <CharacterSheet />)
    await waitFor(() => expect(screen.getByRole("tab", { name: /empty/i })).toBeInTheDocument())
  })
})

describe("CharacterSheet tabs", () => {
  it("renders all five tab triggers", async () => {
    await renderAndLoad()
    expect(screen.getByRole("tab", { name: /combat/i })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: /spells/i })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: /features/i })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: /inventory/i })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: /character/i })).toBeInTheDocument()
  })

  it("selects Combat as the default tab", async () => {
    await renderAndLoad()
    expect(screen.getByRole("tab", { name: /combat/i })).toHaveAttribute("data-selected")
  })

  it("shows combat section content on the default tab", async () => {
    await renderAndLoad()
    expect(screen.getByText(/actions & attacks/i)).toBeInTheDocument()
    expect(screen.getByText(/skills & proficiencies/i)).toBeInTheDocument()
  })

  it("does not render non-combat sections before they are visited", async () => {
    await renderAndLoad()
    // Kobalte only mounts a tab's panel on first visit — inventory not yet rendered
    expect(screen.queryByText(/equipment & inventory/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/character information/i)).not.toBeInTheDocument()
  })

  it("switches to the Spells tab and shows spells content", async () => {
    await renderAndLoad()
    fireEvent.click(screen.getByRole("tab", { name: /spells/i }))
    // "Add Spell" button is unique to the SpellsModule
    expect(await screen.findByRole("button", { name: /add spell/i })).toBeInTheDocument()
  })

  it("switches to the Inventory tab and shows inventory content", async () => {
    await renderAndLoad()
    fireEvent.click(screen.getByRole("tab", { name: /inventory/i }))
    expect(await screen.findByText(/equipment & inventory/i)).toBeInTheDocument()
  })

  it("switches to the Character tab and shows character info and notes", async () => {
    await renderAndLoad()
    fireEvent.click(screen.getByRole("tab", { name: /character/i }))
    expect(await screen.findByText(/character information/i)).toBeInTheDocument()
    expect(screen.getByText(/character background & notes/i)).toBeInTheDocument()
  })

  it("always shows the character name in the header", async () => {
    await renderAndLoad()
    expect(screen.getByRole("heading", { name: /testy mctestface/i })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("tab", { name: /spells/i }))
    expect(screen.getByRole("heading", { name: /testy mctestface/i })).toBeInTheDocument()
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <CharacterSheet />)
    await waitFor(() => expect(screen.getByRole("tablist")).toBeInTheDocument())
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})

describe("CharacterSheet loading", () => {
  it("sends a signed-out visitor to the sign-in page without loading any character", async () => {
    mockUseAuth.mockReturnValue(createMockAuth())
    render(() => <CharacterSheet />)

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/auth", expect.anything()))
    expect(mockStorageManager.getCharacters).not.toHaveBeenCalled()
  })

  it("loads the sheet for a visitor who chose to continue without an account", async () => {
    mockUseAuth.mockReturnValue(createMockAuth({ skipAuth: () => true }))
    await renderAndLoad()

    expect(mockNavigate).not.toHaveBeenCalled()
    expect(mockSubscribeToCharacter).not.toHaveBeenCalled()
  })

  it("shows the loading state and loads nothing while the sign-in state is still unknown", () => {
    mockUseAuth.mockReturnValue(createMockAuth({ loading: () => true }))
    render(() => <CharacterSheet />)

    expect(screen.getByText("Loading character...")).toBeInTheDocument()
    expect(mockStorageManager.getCharacters).not.toHaveBeenCalled()
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it("falls back to loading the character by id when the character list does not include it", async () => {
    mockStorageManager.getCharacters.mockResolvedValue([])
    mockStorageManager.getCharacter.mockResolvedValue(testCharacter)
    await renderAndLoad()

    expect(mockStorageManager.getCharacter).toHaveBeenCalledWith("test-id")
    expect(screen.getByRole("heading", { name: /testy mctestface/i })).toBeInTheDocument()
  })

  it("goes to the not-found page when the character does not exist", async () => {
    mockStorageManager.getCharacters.mockResolvedValue([{ ...testCharacter, id: "someone-else" }])
    render(() => <CharacterSheet />)

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/404", expect.anything()))
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument()
  })

  it("logs the failure and stops loading when the characters cannot be read", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {})
    const failure = new Error("storage unavailable")
    mockStorageManager.getCharacters.mockRejectedValue(failure)
    render(() => <CharacterSheet />)

    await waitFor(() => expect(consoleError).toHaveBeenCalledWith("Failed to load character:", failure))
    await waitFor(() => expect(screen.queryByText("Loading character...")).not.toBeInTheDocument())
    consoleError.mockRestore()
  })

  // Regression: following a sidebar link to another sheet, then going Back, could show and save the other
  // character under this one's URL
  describe("when the sheet changes to another character before the last one has loaded", () => {
    // Built for each load, as storage does: the sheet's store changes the object it was given
    const loaded = () => [{ ...testCharacter }, { ...testCharacter, id: "other-id", name: "Someone Else" }]

    async function leaveWhileLoading() {
      const loads: PromiseWithResolvers<Character[]>[] = []
      mockStorageManager.getCharacters.mockImplementation(() => {
        loads.push(Promise.withResolvers<Character[]>())
        return loads.at(-1)!.promise
      })
      const [id, setId] = createSignal("other-id")
      vi.mocked(useParams).mockReturnValueOnce({ get id() { return id() } })
      render(() => <CharacterSheet />)
      setId("test-id")
      await waitFor(() => expect(loads).toHaveLength(2))
      return { otherLoad: loads[0], currentLoad: loads[1] }
    }

    it("shows the current one, even if the other finishes loading last", async () => {
      const { otherLoad, currentLoad } = await leaveWhileLoading()
      currentLoad.resolve(loaded())
      await screen.findByRole("heading", { name: testCharacter.name })
      otherLoad.resolve(loaded())
      await new Promise((resolve) => setTimeout(resolve))
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(testCharacter.name)
    })

    it("keeps loading until the current one is ready, and isn't redirected when the other doesn't exist", async () => {
      const { otherLoad, currentLoad } = await leaveWhileLoading()
      otherLoad.resolve([])
      await new Promise((resolve) => setTimeout(resolve))
      expect(screen.getByText("Loading character...")).toBeInTheDocument()
      expect(mockNavigate).not.toHaveBeenCalled()
      currentLoad.resolve(loaded())
      expect(await screen.findByRole("heading", { name: testCharacter.name })).toBeInTheDocument()
    })
  })

  it("names the character in the page title, and falls back to the app name when it has none", async () => {
    await renderAndLoad()
    expect(document.title).toBe("Testy McTestface | TabulaPersonae")

    cleanup()
    mockStorageManager.getCharacters.mockResolvedValue([{ ...testCharacter, name: "" }])
    await renderAndLoad()
    expect(document.title).toBe("TabulaPersonae")
    expect(screen.getByRole("heading", { name: "Unnamed Character" })).toBeInTheDocument()
  })

  it("restores the app name in the page title when leaving the sheet", async () => {
    await renderAndLoad()
    expect(document.title).toBe("Testy McTestface | TabulaPersonae")

    cleanup()
    expect(document.title).toBe("TabulaPersonae")
  })
})

describe("CharacterSheet saving", () => {
  const savedCharacter = (): Character => mockStorageManager.saveCharacter.mock.calls.at(-1)![0]

  async function renderWith(overrides: Partial<Character>) {
    mockStorageManager.getCharacters.mockResolvedValue([{ ...testCharacter, ...overrides }])
    await renderAndLoad()
  }

  it("saves a change made on the sheet and shows it straight away", async () => {
    await renderWith({ heroicInspiration: false })

    fireEvent.click(screen.getByTestId("toggle-heroic-inspiration"))

    await waitFor(() => expect(mockStorageManager.saveCharacter).toHaveBeenCalledOnce())
    expect(savedCharacter()).toMatchObject({ id: "test-id", heroicInspiration: true })

    fireEvent.click(screen.getByTestId("toggle-heroic-inspiration"))
    await waitFor(() => expect(mockStorageManager.saveCharacter).toHaveBeenCalledTimes(2))
    expect(savedCharacter().heroicInspiration).toBe(false)
  })

  // WCAG 4.1.2: the icon's fill is the only other sign of the state, and it is hidden from assistive tech.
  it("tells assistive tech whether Heroic Inspiration is on", async () => {
    await renderWith({ heroicInspiration: false })
    const toggle = screen.getByRole("button", { name: "Toggle Heroic Inspiration" })
    expect(toggle).toHaveAttribute("aria-pressed", "false")

    fireEvent.click(toggle)

    await waitFor(() => expect(toggle).toHaveAttribute("aria-pressed", "true"))
  })

  it("clears death saves on any save made while the character is at exactly 1 HP", async () => {
    await renderWith({
      hitPoints: { ...testCharacter.hitPoints, current: 1 },
      deathSaves: { successes: 2, failures: 1 },
    })

    fireEvent.click(screen.getByTestId("toggle-heroic-inspiration"))

    await waitFor(() => expect(mockStorageManager.saveCharacter).toHaveBeenCalledOnce())
    expect(savedCharacter().deathSaves).toEqual({ successes: 0, failures: 0 })
  })

  it.each([0, 2])("keeps death saves as they are when the character is at %i HP", async (current) => {
    await renderWith({
      hitPoints: { ...testCharacter.hitPoints, current },
      deathSaves: { successes: 2, failures: 1 },
    })

    fireEvent.click(screen.getByTestId("toggle-heroic-inspiration"))

    await waitFor(() => expect(mockStorageManager.saveCharacter).toHaveBeenCalledOnce())
    expect(savedCharacter().deathSaves).toEqual({ successes: 2, failures: 1 })
  })

  // Every module's change comes through here, so a spell that can no longer be cast (its item
  // unequipped, its feature removed, the level lowered) never stays in effect with no card to end it
  it("ends a spell in effect that can no longer be cast, whatever the change", async () => {
    const bless: Spell = {
      id: "bless", name: "Bless", description: "", level: 1, school: "Enchantment", castingTime: "1 action", range: "30 ft",
      components: "V, S, M", duration: "Concentration, up to 1 minute", concentration: true, prepared: false, known: true,
    }
    const ring: Equipment = {
      id: "ring", name: "Ring", quantity: 1, weight: 0, description: "", type: "other", magic: true, equipped: false,
      modifiers: { grantedSpells: [{ spellId: "bless", chargesPerCast: 0 }] },
    }
    await renderWith({ spells: [bless], equipment: [ring], activeSpellIds: ["bless"], heroicInspiration: false })

    fireEvent.click(screen.getByTestId("toggle-heroic-inspiration"))

    await waitFor(() => expect(mockStorageManager.saveCharacter).toHaveBeenCalledOnce())
    expect(savedCharacter()).toMatchObject({ heroicInspiration: true, activeSpellIds: [] })
  })

  // The sheet knows what was concentrated on before the change, so what newly needs it takes over
  it("ends the spell concentrated on when a feature in effect is edited to need concentration", async () => {
    const bless: Spell = {
      id: "bless", name: "Bless", description: "", level: 1, school: "Enchantment", castingTime: "1 action", range: "30 ft",
      components: "V, S, M", duration: "up to 1 minute", concentration: true, prepared: true, known: true,
    }
    const aura: Feature = {
      id: "aura", name: "Aura", description: "", source: "class-feature", featureType: "Action", actionKind: "action", duration: "1 minute",
    }
    const spark = { ...aura, id: "spark", name: "Spark" }
    await renderWith({ spells: [bless], classFeatures: [aura, spark], activeSpellIds: ["bless"], activeFeatureIds: ["aura", "spark"] })

    fireEvent.click(screen.getByRole("tab", { name: "Features" }))
    fireEvent.click(await screen.findByTestId("feature-edit-aura"))
    fireEvent.click(await screen.findByRole("checkbox", { name: "Concentration" }))
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }))

    await waitFor(() => expect(mockStorageManager.saveCharacter).toHaveBeenCalledOnce())
    expect(savedCharacter()).toMatchObject({ activeSpellIds: [], activeFeatureIds: ["aura", "spark"] })
  })

  it("tells the user when the save fails", async () => {
    mockStorageManager.saveCharacter.mockResolvedValue(false)
    await renderWith({})

    fireEvent.click(screen.getByTestId("toggle-heroic-inspiration"))

    await waitFor(() => expect(mockToast).toHaveBeenCalledExactlyOnceWith({
      title: "Character not saved",
      description: "Your latest change could not be saved. It may be lost if you reload or leave this page.",
      variant: "destructive",
    }))
  })

  it("says nothing when the save succeeds", async () => {
    await renderWith({})

    fireEvent.click(screen.getByTestId("toggle-heroic-inspiration"))

    await waitFor(() => expect(mockStorageManager.saveCharacter).toHaveBeenCalledOnce())
    expect(mockToast).not.toHaveBeenCalled()
  })
})

// On <body>, not the sheet's root: popups portaled to <body> (modals, menus, popovers) need it too
describe("CharacterSheet colour", () => {
  async function renderWithColour(sheetColor: string | undefined) {
    mockStorageManager.getCharacters.mockResolvedValue([{ ...testCharacter, sheetColor }])
    await renderAndLoad()
    return document.body
  }

  it("gives the sheet its colour's shade for each theme", async () => {
    const shades = sheetColorShades("#eab308")!
    const sheet = await renderWithColour("#eab308")
    expect(sheet).toHaveAttribute("data-sheet-color")
    expect(sheet.style.getPropertyValue("--sheet-primary-light")).toBe(shades.light)
    expect(sheet.style.getPropertyValue("--sheet-primary-dark")).toBe(shades.dark)
    // Never the raw colour as the theme's primary: that is what made text unreadable
    expect(sheet.style.getPropertyValue("--primary")).toBe("")
  })

  it("keeps the theme's own colour when the character has none", async () => {
    const sheet = await renderWithColour(undefined)
    expect(sheet).not.toHaveAttribute("data-sheet-color")
    expect(sheet.style.getPropertyValue("--sheet-primary-light")).toBe("")
  })

  it("goes back to the theme's own colour when the sheet colour is reset", async () => {
    const sheet = await renderWithColour("#eab308")
    fireEvent.click(screen.getByTestId("sidebar-menu-trigger"))
    fireEvent.click(await screen.findByTestId("sheet-color-reset-button"))
    await waitFor(() => expect(sheet).not.toHaveAttribute("data-sheet-color"))
    expect(sheet.style.getPropertyValue("--sheet-primary-light")).toBe("")
    expect(sheet.style.getPropertyValue("--sheet-primary-dark")).toBe("")
  })

  it("takes its colour away when the sheet closes, so other pages keep the theme's", async () => {
    const sheet = await renderWithColour("#eab308")
    expect(sheet).toHaveAttribute("data-sheet-color")
    cleanup()
    expect(sheet).not.toHaveAttribute("data-sheet-color")
    expect(sheet.style.getPropertyValue("--sheet-primary-light")).toBe("")
    expect(sheet.style.getPropertyValue("--sheet-primary-dark")).toBe("")
  })
})

// Also on <body>, for the same reason. Its tone goes to theme.ts as the page's light or dark,
// which theme.test.ts covers.
describe("CharacterSheet background", () => {
  const tone = vi.mocked(setSheetTone)

  async function renderWithBackground(sheetBackground: string | undefined) {
    tone.mockClear()
    mockStorageManager.getCharacters.mockResolvedValue([{ ...testCharacter, sheetBackground }])
    await renderAndLoad()
    return document.body
  }

  it("gives the page the background and its shades as the surface colours", async () => {
    const { style } = sheetBackground("#180f08")!
    const body = await renderWithBackground("#180f08")
    for (const [name, value] of Object.entries(style)) expect(body.style.getPropertyValue(name), name).toBe(value)
  })

  it.each([["#180f08", "dark"], ["#fef9ee", "light"]] as const)("shows a %s background in the %s theme", async (hex, expected) => {
    await renderWithBackground(hex)
    expect(tone).toHaveBeenLastCalledWith(expected)
  })

  it("keeps the theme's own surfaces and theme when the character has none", async () => {
    const body = await renderWithBackground(undefined)
    expect(body.style.getPropertyValue("--background")).toBe("")
    expect(tone).not.toHaveBeenCalled()
  })

  it("goes back to the theme's own when the background is reset", async () => {
    const body = await renderWithBackground("#180f08")
    fireEvent.click(screen.getByTestId("sidebar-menu-trigger"))
    fireEvent.click(await screen.findByTestId("sheet-background-reset-button"))
    await waitFor(() => expect(body.style.getPropertyValue("--background")).toBe(""))
    expect(body.style.getPropertyValue("--card")).toBe("")
    expect(tone).toHaveBeenLastCalledWith(null)
  })

  // The background, not the player's theme, can decide light or dark here, so the toggle is left out
  it("leaves the theme toggle out of the sheet's sidebar menu", async () => {
    await renderWithBackground(undefined)
    fireEvent.click(screen.getByTestId("sidebar-menu-trigger"))
    expect(await screen.findByTestId("sheet-background-swatches")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Toggle Theme" })).not.toBeInTheDocument()
  })

  it("takes the background away when the sheet closes, so other pages keep the player's theme", async () => {
    const body = await renderWithBackground("#180f08")
    cleanup()
    expect(body.style.getPropertyValue("--background")).toBe("")
    expect(tone).toHaveBeenLastCalledWith(null)
  })
})

describe("CharacterSheet header actions", () => {
  it("opens the tab settings page from the Configure tabs button", async () => {
    await renderAndLoad()
    fireEvent.click(screen.getByTestId("configure-tabs-button"))
    expect(mockNavigate).toHaveBeenCalledWith("/settings/tabs")
  })

  it("opens the rest dialog from the Take a Rest button", async () => {
    await renderAndLoad()
    fireEvent.click(screen.getByTestId("take-a-rest-button"))
    expect(await screen.findByTestId("rest-confirm-button")).toBeInTheDocument()
  })

  it("links to the character list and the tab settings from the sidebar menu", async () => {
    const user = userEvent.setup()
    await renderAndLoad()
    await user.click(screen.getByTestId("sidebar-menu-trigger"))
    expect(await screen.findByTestId("sidebar-all-characters-link")).toHaveAttribute("href", "/")
    expect(screen.getByTestId("sidebar-tab-settings-link")).toHaveAttribute("href", "/settings/tabs")
  })

  it("keeps the Configure tabs button alongside the sidebar's Tab Settings link", async () => {
    await renderAndLoad()
    expect(screen.getByTestId("configure-tabs-button")).toBeInTheDocument()
  })

  it("offers the open character's sheet settings and sharing in the sidebar menu", async () => {
    const user = userEvent.setup()
    await renderAndLoad()
    await user.click(screen.getByTestId("sidebar-menu-trigger"))
    const menu = within(await screen.findByTestId("sidebar-menu"))
    expect(menu.getByTestId("switch-button-sheet-settings-edition-switch")).toBeInTheDocument()
    expect(menu.getByTestId("sheet-color-swatches")).toBeInTheDocument()
  })

  it("saves a setting changed in the sidebar menu", async () => {
    const user = userEvent.setup()
    await renderAndLoad()
    await user.click(screen.getByTestId("sidebar-menu-trigger"))
    await user.click(await screen.findByTestId("sheet-color-preset-purple"))
    await waitFor(() => expect(mockStorageManager.saveCharacter).toHaveBeenCalledWith(expect.objectContaining({ sheetColor: "#8b5cf6" })))
  })

  it("no longer shows sheet settings on the Character tab", async () => {
    await renderAndLoad()
    fireEvent.click(screen.getByRole("tab", { name: "Character" }))
    expect(screen.queryByTestId("sheet-color-swatches")).not.toBeInTheDocument()
  })

  // The sticky stats bar keeps it in view on every screen size, without covering the sheet
  it("puts the menu button in the stats bar", async () => {
    await renderAndLoad()
    expect(screen.getByTestId("stats-bar")).toContainElement(screen.getByTestId("sidebar-menu-trigger"))
  })

  // Import is offered on the character list only: a modal over the sheet would seem to change this
  // character rather than add new ones
  it("offers no import in the menu", async () => {
    await renderAndLoad()
    fireEvent.click(screen.getByTestId("sidebar-menu-trigger"))
    expect(await screen.findByRole("button", { name: /export testy mctestface/i })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /import character/i })).not.toBeInTheDocument()
  })
})

describe("CharacterSheet cloud sync status", () => {
  const setSyncState = vi.fn()
  // The listener CharacterSheet registers, so a test can deliver a sync snapshot to it
  let deliver: (snap: CharacterSyncSnapshot | null) => void = () => {}
  const unsubscribe = vi.fn()

  beforeEach(() => {
    setSyncState.mockReset()
    unsubscribe.mockReset()
    mockUseSyncState.mockReturnValue({ syncState: () => null, setSyncState })
    mockSubscribeToCharacter.mockImplementation((_id, _userId, callback) => {
      deliver = callback
      return unsubscribe
    })
  })

  it("subscribes to the open character as the signed-in user", async () => {
    await renderAndLoad()
    expect(mockSubscribeToCharacter).toHaveBeenCalledWith("test-id", "test-user", expect.any(Function))
  })

  it("publishes each sync snapshot, and ignores one for a document it may not read", async () => {
    await renderAndLoad()
    const updatedAt = new Date("2026-01-02T03:04:05.000Z")

    deliver({ hasPendingWrites: true, updatedAt })
    expect(setSyncState).toHaveBeenLastCalledWith({ hasPendingWrites: true, updatedAt })

    setSyncState.mockClear()
    deliver(null)
    expect(setSyncState).not.toHaveBeenCalled()
  })

  it("stops listening and clears the sync status when the sheet is closed", async () => {
    const { unmount } = render(() => <CharacterSheet />)
    await waitFor(() => expect(screen.getByRole("tablist")).toBeInTheDocument())
    expect(unsubscribe).not.toHaveBeenCalled()

    unmount()

    expect(unsubscribe).toHaveBeenCalledOnce()
    expect(setSyncState).toHaveBeenLastCalledWith(null)
  })
})

describe("CharacterSheet unsaved changes", () => {
  const savedCharacter = (): Character => mockStorageManager.saveCharacter.mock.calls.at(-1)![0]
  const unsavedDialog = () => screen.queryByTestId("unsaved-changes-dialog")
  // The sheet's store takes the loaded character as its own and changes it in place, so each test
  // loads a copy: a save in one must not show up in the next
  beforeEach(() => mockStorageManager.getCharacters.mockResolvedValue([structuredClone(testCharacter)]))

  /** Opens Ability Scores (on the Combat tab) for editing and changes Strength in its form. */
  async function changeStrength(score: number) {
    await renderAndLoad()
    fireEvent.click(screen.getByTestId("ability-scores-module-edit"))
    // Still focused, as when the player goes straight from typing to a tab: the field puts the
    // number into its form only when it loses focus
    const input = screen.getByTestId("strength-score-input")
    input.focus()
    fireEvent.input(input, { target: { value: String(score) } })
  }

  /** Answers the dialog, and lets it finish closing, which is when what waited on it goes ahead. */
  function answer(choice: "save" | "discard" | "cancel") {
    const dialog = screen.getByTestId("unsaved-changes-dialog")
    fireEvent.click(within(dialog).getByTestId(`unsaved-changes-${choice}`))
    finishModalClosing(dialog)
  }

  it("asks before leaving a tab with unsaved changes, and stays on it meanwhile", async () => {
    await changeStrength(18)
    fireEvent.click(screen.getByRole("tab", { name: /spells/i }))

    const dialog = await screen.findByRole("dialog", { name: "Unsaved Changes" })
    expect(within(dialog).getByRole("button", { name: "Save Changes" })).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "Discard Changes" })).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeInTheDocument()
    // Behind the dialog, hidden from assistive tech while it is open
    expect(screen.getByRole("tab", { name: /combat/i, hidden: true })).toHaveAttribute("data-selected")
    const results = await axe(dialog)
    expect(results.violations).toHaveLength(0)
  })

  it("saves the tab's changes, then goes to the other tab, on Save", async () => {
    await changeStrength(18)
    fireEvent.click(screen.getByRole("tab", { name: /spells/i }))
    await screen.findByTestId("unsaved-changes-dialog")

    answer("save")
    await waitFor(() => expect(screen.getByRole("tab", { name: /spells/i })).toHaveAttribute("data-selected"))
    expect(savedCharacter().abilityScores.strength).toBe(18)
  })

  it("throws the tab's changes away, then goes to the other tab, on Discard", async () => {
    await changeStrength(18)
    fireEvent.click(screen.getByRole("tab", { name: /spells/i }))
    await screen.findByTestId("unsaved-changes-dialog")

    answer("discard")
    await waitFor(() => expect(screen.getByRole("tab", { name: /spells/i })).toHaveAttribute("data-selected"))
    expect(mockStorageManager.saveCharacter).not.toHaveBeenCalled()

    // Back on the tab, the module shows the stored score, not editing
    fireEvent.click(screen.getByRole("tab", { name: /combat/i }))
    await waitFor(() => expect(screen.getByTestId("strength-score-value")).toHaveTextContent("10"))
  })

  it("stays on the tab with the changes still in the form, on Cancel", async () => {
    await changeStrength(18)
    const spellsTab = screen.getByRole("tab", { name: /spells/i })
    fireEvent.click(spellsTab)
    await screen.findByTestId("unsaved-changes-dialog")

    answer("cancel")
    await waitFor(() => expect(unsavedDialog()).not.toBeInTheDocument())
    expect(screen.getByRole("tab", { name: /combat/i })).toHaveAttribute("data-selected")
    expect(screen.getByTestId("strength-score-input")).toHaveValue(18)
    expect(mockStorageManager.saveCharacter).not.toHaveBeenCalled()
  })

  it("treats closing the dialog any other way as Cancel", async () => {
    await changeStrength(18)
    fireEvent.click(screen.getByRole("tab", { name: /spells/i }))
    const dialog = await screen.findByTestId("unsaved-changes-dialog")

    fireEvent.keyDown(dialog, { key: "Escape" })
    finishModalClosing(dialog)
    await waitFor(() => expect(unsavedDialog()).not.toBeInTheDocument())
    expect(screen.getByRole("tab", { name: /combat/i })).toHaveAttribute("data-selected")
    expect(screen.getByTestId("strength-score-input")).toHaveValue(18)
  })

  it("leaves the tab without asking when a module is open for editing but nothing in it changed", async () => {
    await renderAndLoad()
    fireEvent.click(screen.getByTestId("ability-scores-module-edit"))
    fireEvent.click(screen.getByRole("tab", { name: /spells/i }))

    expect(screen.getByRole("tab", { name: /spells/i })).toHaveAttribute("data-selected")
    expect(unsavedDialog()).not.toBeInTheDocument()
  })

  it("asks before opening the rest dialog, and opens it once the changes are saved", async () => {
    await changeStrength(18)
    fireEvent.click(screen.getByTestId("take-a-rest-button"))
    await screen.findByTestId("unsaved-changes-dialog")
    expect(screen.queryByTestId("rest-confirm-button")).not.toBeInTheDocument()

    answer("save")
    expect(await screen.findByTestId("rest-confirm-button")).toBeInTheDocument()
    expect(savedCharacter().abilityScores.strength).toBe(18)
  })

  it("does not open the rest dialog on Cancel", async () => {
    await changeStrength(18)
    const restButton = screen.getByTestId("take-a-rest-button")
    restButton.focus()
    fireEvent.click(restButton)
    await screen.findByTestId("unsaved-changes-dialog")

    answer("cancel")
    await waitFor(() => expect(unsavedDialog()).not.toBeInTheDocument())
    expect(screen.queryByTestId("rest-confirm-button")).not.toBeInTheDocument()
    expect(restButton).toHaveFocus()
  })

  // Text typed in a "+ Add" input is added only by Enter or the + Add chip
  describe("with text typed in a list's + Add input but not added", () => {
    async function typeLanguage(text: string) {
      await renderAndLoad()
      fireEvent.click(screen.getByTestId("skills-proficiencies-module-edit"))
      fireEvent.input(screen.getByTestId("languages-input"), { target: { value: text } })
    }

    it("asks before leaving the tab, and adds and saves the text on Save", async () => {
      await typeLanguage("Elvish")
      fireEvent.click(screen.getByRole("tab", { name: /spells/i }))
      await screen.findByTestId("unsaved-changes-dialog")

      answer("save")
      await waitFor(() => expect(screen.getByRole("tab", { name: /spells/i })).toHaveAttribute("data-selected"))
      expect(savedCharacter().languages).toContain("Elvish")
    })

    it("leaves the tab without saving it on Discard", async () => {
      await typeLanguage("Elvish")
      fireEvent.click(screen.getByRole("tab", { name: /spells/i }))
      await screen.findByTestId("unsaved-changes-dialog")

      answer("discard")
      await waitFor(() => expect(screen.getByRole("tab", { name: /spells/i })).toHaveAttribute("data-selected"))
      expect(mockStorageManager.saveCharacter).not.toHaveBeenCalled()
    })
  })

  describe("Level Up", () => {
    async function editCharacterInfo() {
      mockStorageManager.getCharacters.mockResolvedValue([{ ...structuredClone(testCharacter), level: 3 }])
      await renderAndLoad()
      fireEvent.click(screen.getByRole("tab", { name: /character/i }))
      fireEvent.click(await screen.findByTestId("character-basic-info-module-edit"))
    }

    it("asks before opening the Level Up dialog, and opens it once the changes are discarded", async () => {
      await editCharacterInfo()
      fireEvent.input(screen.getByLabelText(/character name/i), { target: { value: "Strider" } })
      fireEvent.click(screen.getByTestId("level-up-button"))
      await screen.findByTestId("unsaved-changes-dialog")
      expect(screen.queryByTestId("level-up-modal")).not.toBeInTheDocument()

      answer("discard")
      expect(await screen.findByTestId("level-up-modal")).toBeInTheDocument()
      expect(mockStorageManager.saveCharacter).not.toHaveBeenCalled()
    })

    // The button is in the module's header, apart from the form, so saving the form keeps it
    it("returns focus to the Level Up button once the changes are saved, and opens the dialog", async () => {
      await editCharacterInfo()
      fireEvent.input(screen.getByLabelText(/character name/i), { target: { value: "Strider" } })
      const levelUp = screen.getByTestId("level-up-button")
      levelUp.focus()
      fireEvent.click(levelUp)
      await screen.findByTestId("unsaved-changes-dialog")

      answer("save")
      expect(await screen.findByTestId("level-up-modal")).toBeInTheDocument()
      expect(savedCharacter().name).toBe("Strider")
      expect(screen.queryByLabelText(/character name/i)).not.toBeInTheDocument()
      expect(levelUp).toBeInTheDocument()
    })

    it("opens the Level Up dialog without asking when the form has no unsaved changes", async () => {
      await editCharacterInfo()
      fireEvent.click(screen.getByTestId("level-up-button"))
      expect(await screen.findByTestId("level-up-modal")).toBeInTheDocument()
      expect(unsavedDialog()).not.toBeInTheDocument()
    })

    // The level up is saved at once; the new level it puts in the open form is not an unsaved change
    it("leaves the tab without asking after a level up", async () => {
      await editCharacterInfo()
      fireEvent.click(screen.getByTestId("level-up-button"))
      fireEvent.click(await screen.findByTestId("level-up-confirm-button"))
      await waitFor(() => expect(savedCharacter().level).toBe(4))
      finishModalClosing(screen.getByTestId("level-up-modal"))

      fireEvent.click(screen.getByRole("tab", { name: /combat/i }))
      expect(screen.getByRole("tab", { name: /combat/i })).toHaveAttribute("data-selected")
      expect(unsavedDialog()).not.toBeInTheDocument()
    })
  })

  describe("leaving the sheet", () => {
    it("holds back a navigation off the sheet while asking, and makes it once the changes are saved", async () => {
      await changeStrength(18)
      expect(leaveTo("/")).toBe(false)
      await screen.findByTestId("unsaved-changes-dialog")
      expect(mockNavigate).not.toHaveBeenCalled()

      answer("save")
      await waitFor(() => expect(mockNavigate).toHaveBeenCalledExactlyOnceWith("/"))
      expect(savedCharacter().abilityScores.strength).toBe(18)
    })

    it("stays on the sheet with the changes still in the form, on Cancel", async () => {
      await changeStrength(18)
      leaveTo("/settings/tabs")
      await screen.findByTestId("unsaved-changes-dialog")

      answer("cancel")
      await waitFor(() => expect(unsavedDialog()).not.toBeInTheDocument())
      expect(mockNavigate).not.toHaveBeenCalled()
      expect(screen.getByTestId("strength-score-input")).toHaveValue(18)
    })

    it("lets a navigation go without asking when nothing has unsaved changes", async () => {
      await renderAndLoad()
      fireEvent.click(screen.getByTestId("ability-scores-module-edit"))
      expect(leaveTo("/")).toBe(true)
      expect(unsavedDialog()).not.toBeInTheDocument()
    })

    // There is no character to stay on, and its changes can no longer be saved to where it came from
    it("goes to the sign-in page unasked once the user has signed out elsewhere, saving nothing", async () => {
      const [user, setUser] = createSignal<ReturnType<typeof createTestUser> | null>(testUser)
      mockUseAuth.mockReturnValue(createMockAuth({ user }))
      await changeStrength(18)

      setUser(null)
      await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/auth", expect.anything()))
      // The router hears the redirect as it was made, with its options
      const [, options] = mockNavigate.mock.calls.at(-1)!
      expect(leaveTo("/auth", options)).toBe(true)
      expect(unsavedDialog()).not.toBeInTheDocument()
      expect(mockStorageManager.saveCharacter).not.toHaveBeenCalled()
    })

    it("has the browser ask before the page is reloaded or closed with unsaved changes", async () => {
      await changeStrength(18)
      const unload = new Event("beforeunload", { cancelable: true })
      window.dispatchEvent(unload)
      expect(unload.defaultPrevented).toBe(true)
    })

    describe("from the sidebar menu", () => {
      // Both reload the page. window.location.reload is non-configurable in jsdom: replaced for these.
      const reload = vi.fn()
      const realLocation = window.location
      beforeAll(() => Object.defineProperty(window, "location", { value: { ...realLocation, reload }, configurable: true, writable: true }))
      afterAll(() => Object.defineProperty(window, "location", { value: realLocation, configurable: true, writable: true }))
      beforeEach(() => reload.mockReset())

      async function chooseFromMenu(name: string) {
        fireEvent.click(screen.getByTestId("sidebar-menu-trigger"))
        fireEvent.click(await screen.findByRole("button", { name }))
        finishDrawerClosing(screen.getByTestId("sidebar-menu"))
        await screen.findByTestId("unsaved-changes-dialog")
      }

      it("asks before signing out, and stays signed in on Cancel", async () => {
        const logout = vi.fn().mockResolvedValue(undefined)
        mockUseAuth.mockReturnValue(createMockAuth({ user: () => testUser, logout }))
        await changeStrength(18)
        await chooseFromMenu("Sign Out")

        answer("cancel")
        await waitFor(() => expect(unsavedDialog()).not.toBeInTheDocument())
        expect(logout).not.toHaveBeenCalled()
        expect(screen.getByTestId("strength-score-input")).toHaveValue(18)
      })

      it("asks before going back to the login page, and goes once the changes are discarded", async () => {
        const logout = vi.fn().mockResolvedValue(undefined)
        mockUseAuth.mockReturnValue(createMockAuth({ skipAuth: () => true, logout }))
        await changeStrength(18)
        await chooseFromMenu("Back to Login")
        expect(logout).not.toHaveBeenCalled()

        answer("discard")
        await waitFor(() => expect(reload).toHaveBeenCalledOnce())
        expect(logout).toHaveBeenCalledOnce()
        expect(mockStorageManager.saveCharacter).not.toHaveBeenCalled()
      })
    })
  })
})

describe("CharacterSheet header portrait", () => {
  const PORTRAIT = "https://images.example.com/portrait.jpg"

  it("keeps the scroll icon for a character with no portrait", async () => {
    await renderAndLoad()
    expect(screen.queryByTestId("header-portrait")).not.toBeInTheDocument()
  })

  it("shows the portrait in place of the scroll icon, in its shape", async () => {
    mockStorageManager.getCharacters.mockResolvedValue([{ ...testCharacter, portraitUrl: PORTRAIT, portraitShape: "square" }])
    await renderAndLoad()
    const portrait = screen.getByTestId("header-portrait")
    expect(portrait).toHaveAttribute("src", PORTRAIT)
    expect(portrait).toHaveClass("rounded-none")
  })
})
