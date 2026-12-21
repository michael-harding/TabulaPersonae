vi.mock("@/network/firebase-storage", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/network/firebase-storage")>(),
  ...(await import("../mocks/campaign-user-settings")).campaignUserSettingsMock,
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

import { axe } from "vitest-axe"

import { useAuth } from "@/lib/auth-context"
import { createDefaultCharacter } from "@/lib/character-types"
import { setSheetTone } from "@/lib/theme"
import SheetSettings from "@/routes/SheetSettings"

import { cleanup, cleanupPortals, fireEvent, render, screen, waitFor } from "../test-utils"
import { createMockAuth, createTestUser } from "../mocks/auth"
import { mockNavigate } from "../mocks/router"
import { mockStorageManager } from "../mocks/storage-manager"
import { mockToast } from "../mocks/toast"

const mockUseAuth = vi.mocked(useAuth)

// useParams gives the id "test-id" (see setup.tsx)
const testCharacter = { ...createDefaultCharacter(), id: "test-id", name: "Testy McTestface" }

async function renderAndLoad() {
  const result = render(() => <SheetSettings />)
  await screen.findByRole("heading", { level: 1, name: "Sheet Settings" })
  return result
}

beforeEach(() => {
  vi.clearAllMocks()
  mockUseAuth.mockReturnValue(createMockAuth({ user: () => createTestUser() }))
  mockStorageManager.getCharacters.mockResolvedValue([testCharacter])
  mockStorageManager.getCharacter.mockResolvedValue(null)
  mockStorageManager.saveCharacter.mockResolvedValue(true)
})

afterEach(() => {
  cleanup()
  cleanupPortals()
  document.title = "TabulaPersonae"
})

describe("SheetSettings", () => {
  it("shows the character's edition, colors and sharing, under the character's name", async () => {
    await renderAndLoad()

    expect(screen.getByText("Testy McTestface", { selector: "p" })).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Edition" })).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Colors" })).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Public Sharing" })).toBeInTheDocument()
  })

  it("names the page in the browser tab", async () => {
    await renderAndLoad()
    expect(document.title).toBe("Testy McTestface Sheet Settings | TabulaPersonae")
  })

  it("shows the character sheet's scroll beside the heading, hidden from screen readers", async () => {
    await renderAndLoad()
    expect(screen.getByTestId("sheet-settings-emblem")).toHaveAttribute("aria-hidden", "true")
  })

  it("leads back to the character's sheet", async () => {
    await renderAndLoad()
    const back = screen.getByTestId("back-to-character-link")
    expect(back).toHaveAttribute("href", "/character/test-id")
    expect(back).toHaveTextContent("Back to Testy McTestface")
  })

  it("offers the sidebar menu, with the open character's Sheet Settings in it", async () => {
    await renderAndLoad()
    fireEvent.click(screen.getByTestId("sidebar-menu-trigger"))
    expect(await screen.findByTestId("sidebar-sheet-settings-link")).toHaveAttribute("href", "/character/test-id/settings")
  })

  it("saves a changed setting, and shows it at once", async () => {
    await renderAndLoad()

    fireEvent.click(screen.getByRole("checkbox", { name: /2014 2024/i }))

    expect(mockStorageManager.saveCharacter).toHaveBeenCalledWith(expect.objectContaining({ id: "test-id", edition: "2014" }))
    expect(screen.getByRole("checkbox", { name: /2014 2024/i })).not.toBeChecked()
  })

  it("tells the user when the save fails", async () => {
    mockStorageManager.saveCharacter.mockResolvedValue(false)
    await renderAndLoad()

    fireEvent.click(screen.getByTestId("sheet-color-preset-purple"))

    await waitFor(() => expect(mockToast).toHaveBeenCalledExactlyOnceWith({
      title: "Character not saved",
      description: "Your latest change could not be saved. It may be lost if you reload or leave this page.",
      variant: "destructive",
    }))
  })

  // The page shows the sheet's colour and background, on <body> as the sheet does, so a change shows at once
  it("goes back to the theme's own colour when the sheet colour is reset", async () => {
    mockStorageManager.getCharacters.mockResolvedValue([{ ...testCharacter, sheetColor: "#d2aa32" }])
    await renderAndLoad()
    expect(document.body).toHaveAttribute("data-sheet-color")

    fireEvent.click(screen.getByTestId("sheet-color-reset-button"))

    await waitFor(() => expect(document.body).not.toHaveAttribute("data-sheet-color"))
    expect(document.body.style.getPropertyValue("--sheet-primary-light")).toBe("")
    expect(document.body.style.getPropertyValue("--sheet-primary-dark")).toBe("")
  })

  it("goes back to the theme's own surfaces when the background is reset", async () => {
    mockStorageManager.getCharacters.mockResolvedValue([{ ...testCharacter, sheetBackground: "#180f08" }])
    await renderAndLoad()
    expect(document.body.style.getPropertyValue("--background")).not.toBe("")

    fireEvent.click(screen.getByTestId("sheet-background-reset-button"))

    await waitFor(() => expect(document.body.style.getPropertyValue("--background")).toBe(""))
    expect(document.body.style.getPropertyValue("--card")).toBe("")
    expect(vi.mocked(setSheetTone)).toHaveBeenLastCalledWith(null)
  })

  it("loads a character not yet among the user's characters on its own", async () => {
    mockStorageManager.getCharacters.mockResolvedValue([])
    mockStorageManager.getCharacter.mockResolvedValue(testCharacter)
    await renderAndLoad()
    expect(mockStorageManager.getCharacter).toHaveBeenCalledWith("test-id")
  })

  it("goes to the not-found page when there is no such character", async () => {
    mockStorageManager.getCharacters.mockResolvedValue([])
    render(() => <SheetSettings />)
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/404"))
  })

  it("sends someone neither signed in nor a guest to sign in", async () => {
    mockUseAuth.mockReturnValue(createMockAuth({ user: () => null, skipAuth: () => false }))
    render(() => <SheetSettings />)
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/auth"))
    expect(mockStorageManager.getCharacters).not.toHaveBeenCalled()
  })

  it("says it is loading until the character has", () => {
    mockStorageManager.getCharacters.mockReturnValue(new Promise(() => {}))
    render(() => <SheetSettings />)
    expect(screen.getByRole("status")).toHaveTextContent("Loading character...")
  })

  it("says so, rather than that it is loading, when the character can't be loaded", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {})
    mockStorageManager.getCharacters.mockRejectedValue(new Error("storage unavailable"))
    render(() => <SheetSettings />)

    expect(await screen.findByRole("alert")).toHaveTextContent("Your character could not be loaded. Check your connection and reload the page.")
    expect(screen.queryByText("Loading character...")).not.toBeInTheDocument()
    expect(screen.getByTestId("character-load-reload")).toBeInTheDocument()
    consoleError.mockRestore()
  })

  it("has no accessibility violations", async () => {
    const { container } = await renderAndLoad()
    expect((await axe(container)).violations).toHaveLength(0)
  })
})
