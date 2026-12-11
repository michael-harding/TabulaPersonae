vi.mock("@/network/firebase-storage", () => ({
  getPublicCharacterFromFirebase: vi.fn(),
}))

// theme.ts runs createEffect at module level and calls window.matchMedia (not in jsdom)
vi.mock("@/lib/theme", () => ({
  theme: () => "system",
  setTheme: vi.fn(),
  setSheetTone: vi.fn(),
}))

import { axe } from "vitest-axe"

import { createDefaultCharacter } from "@/lib/character-types"
import { getPublicCampaign } from "@/network/campaign-storage"
import { getPublicCharacterFromFirebase } from "@/network/firebase-storage"
import { sheetBackground } from "@/lib/sheet-background"
import { sheetColorShades } from "@/lib/sheet-color"
import { setSheetTone } from "@/lib/theme"
import PublicCharacterSheet from "@/routes/PublicCharacterSheet"

import { cleanup, fireEvent, render, screen, waitFor } from "../test-utils"

const mockGetPublic = vi.mocked(getPublicCharacterFromFirebase)

const testCharacter = {
  ...createDefaultCharacter(),
  id: "public-char-id",
  name: "Gandalf",
  isPublic: true,
}

beforeEach(() => {
  vi.clearAllMocks()
  cleanup()
})

afterEach(() => {
  cleanup()
})

async function renderAndLoad() {
  render(() => <PublicCharacterSheet />)
  await waitFor(() => expect(screen.queryByText(/loading character/i)).not.toBeInTheDocument())
}

describe("PublicCharacterSheet — loading state", () => {
  it("shows the loading spinner while the fetch is in flight", () => {
    mockGetPublic.mockImplementation(() => new Promise(() => {}))
    render(() => <PublicCharacterSheet />)
    expect(screen.getByText(/loading character/i)).toBeInTheDocument()
  })
})

describe("PublicCharacterSheet", () => {
  describe("not found / private", () => {
    it("shows the not-found message when getPublicCharacterFromFirebase returns null", async () => {
      mockGetPublic.mockResolvedValue(null)
      await renderAndLoad()
      expect(screen.getByText(/character not found or not shared publicly/i)).toBeInTheDocument()
    })

    it("shows a link back to the app on the not-found screen", async () => {
      mockGetPublic.mockResolvedValue(null)
      await renderAndLoad()
      expect(screen.getByRole("link", { name: /go to tabulapersonae/i })).toBeInTheDocument()
    })
  })

  describe("public character view", () => {
    beforeEach(() => {
      mockGetPublic.mockResolvedValue(testCharacter)
    })

    it("renders the character name", async () => {
      await renderAndLoad()
      expect(screen.getByText("Gandalf")).toBeInTheDocument()
    })

    // ACCESSIBILITY.md §13: the link is a full 44px tall
    it("gives the link back to the app a 44px-tall touch target", async () => {
      await renderAndLoad()
      expect(screen.getByTestId("app-home-link")).toHaveClass("inline-flex", "min-h-11", "items-center")
    })

    it("renders a Read-only badge", async () => {
      await renderAndLoad()
      expect(screen.getByText("Read-only")).toBeInTheDocument()
    })

    it("renders the tab list", async () => {
      await renderAndLoad()
      expect(screen.getByRole("tablist")).toBeInTheDocument()
    })

    it("does not render the Configure tabs (gear) button", async () => {
      await renderAndLoad()
      expect(screen.queryByRole("button", { name: /configure tabs/i })).not.toBeInTheDocument()
    })

    it("does not render an Add Action button", async () => {
      await renderAndLoad()
      expect(screen.queryByRole("button", { name: /add action/i })).not.toBeInTheDocument()
    })

    it("does not render an Add Spell button", async () => {
      await renderAndLoad()
      expect(screen.queryByRole("button", { name: /add spell/i })).not.toBeInTheDocument()
    })

    it("does not render HP adjustment buttons", async () => {
      await renderAndLoad()
      expect(screen.queryByRole("button", { name: /increase hp/i })).not.toBeInTheDocument()
      expect(screen.queryByRole("button", { name: /decrease hp/i })).not.toBeInTheDocument()
    })

    it("lists the shared campaigns the character plays in, from their public copies", async () => {
      mockGetPublic.mockResolvedValue({ ...testCharacter, campaignIds: ["camp-1"] })
      await renderAndLoad()
      fireEvent.mouseDown(screen.getByTestId("tab-trigger-default-character"))
      fireEvent.click(screen.getByTestId("tab-trigger-default-character"))

      await waitFor(() => expect(screen.getByTestId("character-campaigns-module")).toHaveTextContent("Not in any shared campaigns."))
      expect(getPublicCampaign).toHaveBeenCalledWith("camp-1")
    })

    it("does not render the sheet settings card", async () => {
      await renderAndLoad()
      expect(screen.queryByText("Sheet Settings")).not.toBeInTheDocument()
    })

    it("has no accessibility violations", async () => {
      const { container } = render(() => <PublicCharacterSheet />)
      await waitFor(() => expect(screen.queryByText(/loading character/i)).not.toBeInTheDocument())
      const results = await axe(container)
      expect(results.violations).toHaveLength(0)
    })
  })

  // On <body>, not the sheet's root: popups portaled to <body> (popovers, tooltips) need it too
  describe("sheet colour", () => {
    it("gives the page the character's sheet colour, and takes it away when the sheet closes", async () => {
      mockGetPublic.mockResolvedValue({ ...testCharacter, sheetColor: "#eab308" })
      await renderAndLoad()
      const shades = sheetColorShades("#eab308")!
      expect(document.body).toHaveAttribute("data-sheet-color")
      expect(document.body.style.getPropertyValue("--sheet-primary-light")).toBe(shades.light)
      expect(document.body.style.getPropertyValue("--sheet-primary-dark")).toBe(shades.dark)
      cleanup()
      expect(document.body).not.toHaveAttribute("data-sheet-color")
      expect(document.body.style.getPropertyValue("--sheet-primary-light")).toBe("")
    })

    it("gives the page the character's background and its tone, and takes them away when the sheet closes", async () => {
      vi.mocked(setSheetTone).mockClear()
      mockGetPublic.mockResolvedValue({ ...testCharacter, sheetBackground: "#180f08" })
      await renderAndLoad()
      expect(document.body.style.getPropertyValue("--background")).toBe(sheetBackground("#180f08")!.style["--background"])
      expect(setSheetTone).toHaveBeenLastCalledWith("dark")
      cleanup()
      expect(document.body.style.getPropertyValue("--background")).toBe("")
      expect(setSheetTone).toHaveBeenLastCalledWith(null)
    })
  })
})

describe("PublicCharacterSheet header portrait", () => {
  const PORTRAIT = "https://images.example.com/portrait.jpg"

  it("keeps the scroll icon for a character with no portrait", async () => {
    mockGetPublic.mockResolvedValue(testCharacter)
    await renderAndLoad()
    expect(screen.queryByTestId("header-portrait")).not.toBeInTheDocument()
  })

  it("shows the portrait in place of the scroll icon", async () => {
    mockGetPublic.mockResolvedValue({ ...testCharacter, portraitUrl: PORTRAIT })
    await renderAndLoad()
    const portrait = screen.getByTestId("header-portrait")
    expect(portrait).toHaveAttribute("src", PORTRAIT)
    expect(portrait).toHaveClass("rounded-full")
  })
})

describe("PublicCharacterSheet — search engines", () => {
  it("asks them not to index or follow the shared sheet", () => {
    mockGetPublic.mockImplementation(() => new Promise(() => {}))
    render(() => <PublicCharacterSheet />)

    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow")
  })
})
