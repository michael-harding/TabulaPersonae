vi.mock("@/lib/theme", () => ({
  theme: () => "system",
  setTheme: vi.fn(),
}))

vi.mock("@/hooks/use-toast", async () => (await import("../mocks/toast")).toastModuleMock)

vi.mock("@/lib/pdf-parser", () => ({
  parsePdfCharacterSheet: vi.fn(),
  mergeWithDefault: vi.fn(),
}))

vi.mock("@/lib/auth-context", () => ({
  useAuth: vi.fn(),
}))

vi.mock("@/network/firebase-storage", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/network/firebase-storage")>(),
  ...(await import("../mocks/campaign-user-settings")).campaignUserSettingsMock,
}))

import { axe } from "vitest-axe"
import userEvent from "@testing-library/user-event"

import { useAuth } from "@/lib/auth-context"
import { createDefaultCharacter, type Character } from "@/lib/character-types"
import { sheetColorShades } from "@/lib/sheet-color"
import Home from "@/routes/Home"
import { getMyCampaigns } from "@/network/campaign-storage"

import { cleanup, cleanupPortals, render, screen, waitFor, fireEvent, confirmClick, finishDrawerClosing } from "../test-utils"
import { createMockAuth, createTestUser } from "../mocks/auth"
import { mockNavigate } from "../mocks/router"
import { mockStorageManager } from "../mocks/storage-manager"
import { mockToast } from "../mocks/toast"

const mockUseAuth = vi.mocked(useAuth)

beforeEach(() => {
  vi.clearAllMocks()
  cleanup()
  cleanupPortals()
  mockUseAuth.mockReturnValue(createMockAuth({ user: () => createTestUser() }))
  mockStorageManager.getCharacters.mockResolvedValue([])
  mockStorageManager.saveCharacter.mockResolvedValue(true)
  mockStorageManager.deleteCharacter.mockResolvedValue(true)
})

afterEach(() => {
  cleanup()
  cleanupPortals()
})

async function renderAndLoad(characters: ReturnType<typeof createDefaultCharacter>[]) {
  mockStorageManager.getCharacters.mockResolvedValue(characters)
  render(() => <Home />)
  await waitFor(() => expect(screen.getByText(/level/i)).toBeInTheDocument())
}

describe("Home character list", () => {
  it("computes AC live from equipped armor rather than the stale stored field", async () => {
    const character = {
      ...createDefaultCharacter(),
      id: "char-1",
      name: "Testy",
      armorClass: 99, // stale/unsaved value — should be ignored while useCalculatedArmorClass is true (default)
      abilityScores: { ...createDefaultCharacter().abilityScores, dexterity: 14 },
      equipment: [{
        id: "arm-1", name: "Chain Shirt", quantity: 1, weight: 20, description: "",
        equipped: true, type: "armor" as const,
        armorStats: { baseAC: 13, armorType: "light" as const },
      }],
    }
    await renderAndLoad([character])
    // 13 base + DEX +2 = 15, not the stale armorClass: 99
    expect(screen.getByText("AC: 15")).toBeInTheDocument()
  })

  it("shows the manually-entered armorClass when useCalculatedArmorClass is false", async () => {
    const character = { ...createDefaultCharacter(), id: "char-1", name: "Testy", armorClass: 17, useCalculatedArmorClass: false }
    await renderAndLoad([character])
    expect(screen.getByText("AC: 17")).toBeInTheDocument()
  })

  it("shows effective max HP including a temporary max HP bonus, not just the stored maximum", async () => {
    const character = {
      ...createDefaultCharacter(),
      id: "char-1",
      name: "Testy",
      hitPoints: { current: 10, maximum: 10, temporary: 0, temporaryMaximum: 5 },
      useCalculatedMaximumHp: false,
    }
    await renderAndLoad([character])
    expect(screen.getByText("HP: 10/15")).toBeInTheDocument()
  })
})

describe("Home character card portrait", () => {
  const PORTRAIT = "https://images.example.com/portrait.jpg"

  it("shows the portrait above the name, and none on a card without one", async () => {
    mockStorageManager.getCharacters.mockResolvedValue([
      { ...createDefaultCharacter(), id: "with", name: "Thalia", portraitUrl: PORTRAIT },
      { ...createDefaultCharacter(), id: "without", name: "Brom" },
    ])
    render(() => <Home />)
    await waitFor(() => expect(screen.getByText("Brom")).toBeInTheDocument())
    const portrait = screen.getByTestId("character-card-portrait-with")
    expect(portrait).toHaveAttribute("src", PORTRAIT)
    expect(portrait).toHaveClass("mx-auto")
    expect(portrait.compareDocumentPosition(screen.getByText("Thalia")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByTestId("character-card-portrait-without")).not.toBeInTheDocument()
  })
})

// On each card rather than <body>: every card has its own character's colour
describe("Home character card colour", () => {
  const card = (id: string) => screen.getByTestId(`character-card-${id}`)

  it("shows each card in a readable shade of its character's sheet colour for each theme", async () => {
    const gold = sheetColorShades("#eab308")!
    const purple = sheetColorShades("#8b5cf6")!
    mockStorageManager.getCharacters.mockResolvedValue([
      { ...createDefaultCharacter(), id: "char-1", name: "Goldie", sheetColor: "#eab308" },
      { ...createDefaultCharacter(), id: "char-2", name: "Violet", sheetColor: "#8b5cf6" },
    ])
    render(() => <Home />)
    await waitFor(() => expect(screen.getByText("Violet")).toBeInTheDocument())

    expect(card("char-1")).toHaveAttribute("data-sheet-color")
    expect(card("char-1").style.getPropertyValue("--sheet-primary-light")).toBe(gold.light)
    expect(card("char-1").style.getPropertyValue("--sheet-primary-dark")).toBe(gold.dark)
    expect(card("char-2").style.getPropertyValue("--sheet-primary-light")).toBe(purple.light)
    expect(card("char-2").style.getPropertyValue("--sheet-primary-dark")).toBe(purple.dark)
    // Never the raw colour as the theme's primary: that is what made text unreadable
    expect(card("char-1").style.getPropertyValue("--primary")).toBe("")
  })

  it("keeps the theme's own colour on a card whose character has none", async () => {
    await renderAndLoad([{ ...createDefaultCharacter(), id: "char-1", name: "Plain" }])
    expect(card("char-1")).not.toHaveAttribute("data-sheet-color")
    expect(card("char-1").style.getPropertyValue("--sheet-primary-light")).toBe("")
  })

  it("keeps the colour on the card, leaving the page in the theme's colour", async () => {
    await renderAndLoad([{ ...createDefaultCharacter(), id: "char-1", name: "Goldie", sheetColor: "#eab308" }])
    expect(document.body).not.toHaveAttribute("data-sheet-color")
    expect(document.body.style.getPropertyValue("--sheet-primary-light")).toBe("")
  })
})

describe("Home logo", () => {
  it("shows the app logo above the title", async () => {
    await renderAndLoad([{ ...createDefaultCharacter(), id: "char-1", name: "Testy" }])
    expect(screen.getByTestId("home-logo")).toHaveAttribute("src", "/logo.svg")
  })

  it("pulses the app logo while the characters load", () => {
    mockUseAuth.mockReturnValue(createMockAuth({ loading: () => true }))
    render(() => <Home />)
    expect(screen.getByTestId("home-loading-logo")).toHaveClass("animate-pulse")
  })
})

describe("Home page — accessibility", () => {
  it("has no accessibility violations", async () => {
    const { container } = render(() => <Home />)
    await waitFor(() => expect(screen.getByText(/TabulaPersonae/i)).toBeInTheDocument())
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  describe("deleting a character", () => {
    const character = () => ({ ...createDefaultCharacter(), id: "char-1", name: "Testy" })
    const deleteButton = () => screen.getByTestId("delete-character-button-char-1")

    it("does not delete on a single click — it asks to confirm instead", async () => {
      await renderAndLoad([character()])
      fireEvent.click(deleteButton(), { detail: 1 })
      expect(deleteButton()).toHaveTextContent("Confirm Delete")
      expect(mockStorageManager.deleteCharacter).not.toHaveBeenCalled()
      expect(screen.getByText("Testy")).toBeInTheDocument()
    })

    it("deletes after a deliberate second click", async () => {
      await renderAndLoad([character()])
      confirmClick(deleteButton())
      expect(mockStorageManager.deleteCharacter).toHaveBeenCalledWith("char-1")
      await waitFor(() => expect(screen.queryByText("Testy")).not.toBeInTheDocument())
    })
  })
})

describe("Home loading", () => {
  it("sends a signed-out visitor to the sign-in page without loading any characters", async () => {
    mockUseAuth.mockReturnValue(createMockAuth())
    render(() => <Home />)

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/auth"))
    expect(mockStorageManager.getCharacters).not.toHaveBeenCalled()
  })

  it("loads characters for a visitor who chose to continue without an account", async () => {
    mockUseAuth.mockReturnValue(createMockAuth({ skipAuth: () => true }))
    await renderAndLoad([{ ...createDefaultCharacter(), id: "char-1", name: "Testy" }])

    expect(screen.getByText("Testy")).toBeInTheDocument()
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it("shows the loading state and loads nothing while the sign-in state is still unknown", () => {
    mockUseAuth.mockReturnValue(createMockAuth({ loading: () => true }))
    render(() => <Home />)

    expect(screen.getByText("Loading your characters...")).toBeInTheDocument()
    expect(mockStorageManager.getCharacters).not.toHaveBeenCalled()
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it("logs the failure and stops loading when the characters cannot be read", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {})
    const failure = new Error("storage unavailable")
    mockStorageManager.getCharacters.mockRejectedValue(failure)
    render(() => <Home />)

    await waitFor(() => expect(consoleError).toHaveBeenCalledWith("Failed to load characters:", failure))
    await waitFor(() => expect(screen.queryByText("Loading your characters...")).not.toBeInTheDocument())
    consoleError.mockRestore()
  })

  it("links each character card to that character's sheet, naming an unnamed one", async () => {
    await renderAndLoad([{ ...createDefaultCharacter(), id: "char-1", name: "" }])

    expect(screen.getByRole("link", { name: /unnamed character/i })).toHaveAttribute("href", "/character/char-1")
  })
})

describe("Home creating a character", () => {
  const savedCharacter = (): Character => mockStorageManager.saveCharacter.mock.calls[0][0]

  it("offers to create the first character when there are none, then saves and opens it", async () => {
    render(() => <Home />)

    fireEvent.click(await screen.findByTestId("create-first-character-button"))

    expect(mockStorageManager.saveCharacter).toHaveBeenCalledOnce()
    expect(savedCharacter()).toMatchObject({ name: "", level: 1 })
    expect(mockNavigate).toHaveBeenCalledWith(`/character/${savedCharacter().id}`)
  })

  it("creates another character from the list without touching the existing ones", async () => {
    await renderAndLoad([{ ...createDefaultCharacter(), id: "char-1", name: "Testy" }])

    fireEvent.click(screen.getByTestId("create-new-character-button"))

    expect(mockStorageManager.saveCharacter).toHaveBeenCalledOnce()
    expect(savedCharacter().id).not.toBe("char-1")
    expect(mockNavigate).toHaveBeenCalledWith(`/character/${savedCharacter().id}`)
    expect(screen.getByText("Testy")).toBeInTheDocument()
  })

  it("tells the user when the new character could not be saved", async () => {
    mockStorageManager.saveCharacter.mockResolvedValue(false)
    render(() => <Home />)

    fireEvent.click(await screen.findByTestId("create-first-character-button"))

    await waitFor(() => expect(mockToast).toHaveBeenCalledExactlyOnceWith({
      title: "Character not saved",
      description: "The new character could not be saved.",
      variant: "destructive",
    }))
  })

  // Offline, a signed-in user's save stays pending until the server answers
  it("opens the new character without waiting for a save that has not finished", async () => {
    mockStorageManager.saveCharacter.mockReturnValue(new Promise<boolean>(() => {}))
    render(() => <Home />)

    fireEvent.click(await screen.findByTestId("create-first-character-button"))

    expect(mockNavigate).toHaveBeenCalledWith(`/character/${savedCharacter().id}`)
    expect(mockToast).not.toHaveBeenCalled()
  })
})

describe("Home importing from the menu", () => {
  async function importJson(content: unknown) {
    const user = userEvent.setup()
    render(() => <Home />)
    await user.click(await screen.findByTestId("sidebar-menu-trigger"))
    await user.click(await screen.findByRole("button", { name: /import character/i }))
    finishDrawerClosing(screen.getByTestId("sidebar-menu"))
    const file = new File([JSON.stringify(content)], "import.json", { type: "application/json" })
    await user.upload(await screen.findByLabelText(/choose json file/i), file)
  }

  it("saves an imported character under a new id and opens it", async () => {
    await importJson({ ...createDefaultCharacter(), id: "id-from-file", name: "Imported" })

    await waitFor(() => expect(mockStorageManager.saveCharacter).toHaveBeenCalledOnce())
    const saved: Character = mockStorageManager.saveCharacter.mock.calls[0][0]
    expect(saved.name).toBe("Imported")
    expect(saved.id).not.toBe("id-from-file")
    expect(mockNavigate).toHaveBeenCalledWith(`/character/${saved.id}`)
  })

  it("saves every character of a multi-character import under new ids and opens the first", async () => {
    await importJson([
      { ...createDefaultCharacter(), id: "file-1", name: "First" },
      { ...createDefaultCharacter(), id: "file-2", name: "Second" },
    ])

    await waitFor(() => expect(mockStorageManager.saveCharacter).toHaveBeenCalledTimes(2))
    const saved: Character[] = mockStorageManager.saveCharacter.mock.calls.map(([character]) => character)
    // The first is saved last, so that it is the most recent
    expect(saved.map((c) => c.name)).toEqual(["Second", "First"])
    expect(saved.map((c) => c.id)).not.toContain("file-1")
    expect(saved[0].id).not.toBe(saved[1].id)
    expect(mockNavigate).toHaveBeenCalledWith(`/character/${saved[1].id}`)
  })

  it.each([
    {
      label: "an imported character",
      saves: [false],
      description: "First could not be saved.",
      content: { ...createDefaultCharacter(), id: "file-1", name: "First" },
    },
    {
      label: "any character of a multi-character import",
      saves: [true, false],
      description: "One or more of the imported characters could not be saved.",
      content: [{ ...createDefaultCharacter(), id: "file-1", name: "First" }, { ...createDefaultCharacter(), id: "file-2", name: "Second" }],
    },
  ])("tells the user when $label could not be saved", async ({ saves, description, content }) => {
    for (const saved of saves) mockStorageManager.saveCharacter.mockResolvedValueOnce(saved)

    await importJson(content)

    await waitFor(() => expect(mockToast).toHaveBeenCalledWith({ title: "Import not saved", description, variant: "destructive" }))
  })
})

describe("Home deleting a character — failure", () => {
  it("tells the user and shows the character again when it could not be deleted", async () => {
    mockStorageManager.deleteCharacter.mockResolvedValue(false)
    await renderAndLoad([{ ...createDefaultCharacter(), id: "char-1", name: "Testy" }])

    confirmClick(screen.getByTestId("delete-character-button-char-1"))

    await waitFor(() => expect(mockToast).toHaveBeenCalledExactlyOnceWith({
      title: "Character not deleted",
      description: "Testy could not be deleted.",
      variant: "destructive",
    }))
    // Removed at once, then reloaded from storage, where it still exists
    expect(await screen.findByText("Testy")).toBeInTheDocument()
    expect(mockStorageManager.getCharacters).toHaveBeenCalledTimes(2)
  })

  it("leaves the character removed and says nothing when the delete succeeds", async () => {
    await renderAndLoad([{ ...createDefaultCharacter(), id: "char-1", name: "Testy" }])

    confirmClick(screen.getByTestId("delete-character-button-char-1"))

    await waitFor(() => expect(screen.queryByText("Testy")).not.toBeInTheDocument())
    expect(mockToast).not.toHaveBeenCalled()
    expect(mockStorageManager.getCharacters).toHaveBeenCalledOnce()
  })

  it("unlinks a deleted character from the user's campaigns", async () => {
    await renderAndLoad([{ ...createDefaultCharacter(), id: "char-1", name: "Testy" }])

    confirmClick(screen.getByTestId("delete-character-button-char-1"))

    await waitFor(() => expect(getMyCampaigns).toHaveBeenCalledWith("test-user"))
  })

  it("leaves the campaigns alone when the character couldn't be deleted", async () => {
    mockStorageManager.deleteCharacter.mockResolvedValue(false)
    await renderAndLoad([{ ...createDefaultCharacter(), id: "char-1", name: "Testy" }])

    confirmClick(screen.getByTestId("delete-character-button-char-1"))

    await waitFor(() => expect(mockToast).toHaveBeenCalled())
    expect(getMyCampaigns).not.toHaveBeenCalled()
  })
})

// Where the character sheet's stats bar holds it (the e2e tests compare the two positions)
describe("Home menu button", () => {
  it("floats at the top left", async () => {
    render(() => <Home />)
    expect(await screen.findByTestId("sidebar-menu-trigger")).toHaveClass("fixed", "left-4", "top-3")
  })
})

describe("Home sections", () => {
  it("puts the campaigns above the characters", async () => {
    render(() => <Home />)

    const headings = (await screen.findAllByRole("heading", { level: 2 })).map((heading) => heading.textContent)
    expect(headings).toEqual(["Campaigns", "Characters"])
  })
})
