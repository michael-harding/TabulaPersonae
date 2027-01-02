// theme.ts runs createEffect at module level and calls window.matchMedia (not in jsdom)
vi.mock("@/lib/theme", () => ({ theme: () => "system", setTheme: vi.fn(), setSheetTone: vi.fn() }))

import { axe } from "vitest-axe"
import { useSearchParams } from "@solidjs/router"

import { createCampaignCharacter, createDefaultCampaign, type Campaign } from "@/lib/campaign-types"
import { getPublicCampaign, saveMigratedCampaign, subscribeToCampaign, subscribeToSessions } from "@/network/campaign-storage"
import PublicCampaignSheet from "@/routes/PublicCampaignSheet"

import { cleanup, cleanupPortals, fireEvent, render, screen, waitFor } from "../test-utils"

/** A public copy, as read: nobody in it, and no invite. */
function sharedCampaign(overrides: Partial<Campaign> = {}): Campaign {
  const card = { ...createCampaignCharacter(0, "", { characterName: "Mira" }), id: "card-1" }
  return {
    ...createDefaultCampaign("", ""),
    id: "test-id",
    ownerId: "",
    memberIds: [],
    members: {},
    invite: { token: "", createdAt: null },
    isPublic: true,
    name: "Lost Mine",
    characters: { [card.id]: card },
    npcs: { n1: { id: "n1", order: 0, title: "Sildar", description: "", url: "", ally: false, antagonist: false, tags: [] } },
    ...overrides,
  }
}

async function renderPage(campaign: Campaign | null, tab?: string) {
  vi.mocked(getPublicCampaign).mockResolvedValue(campaign)
  const setSearchParams = vi.fn()
  vi.mocked(useSearchParams).mockReturnValue([tab == null ? {} : { tab }, setSearchParams] as unknown as ReturnType<typeof useSearchParams>) // unknown: the router's own types for its search params
  const result = render(() => <PublicCampaignSheet />)
  await waitFor(() => expect(screen.queryByText(/loading campaign/i)).not.toBeInTheDocument())
  return { ...result, setSearchParams }
}

describe("PublicCampaignSheet", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
  })

  afterEach(() => {
    cleanup()
    cleanupPortals()
  })

  it("is loading while the campaign is read", () => {
    vi.mocked(getPublicCampaign).mockReturnValue(new Promise(() => {}))
    render(() => <PublicCampaignSheet />)

    expect(screen.getByText(/loading campaign/i)).toBeInTheDocument()
  })

  it("says so when the campaign isn't shared, with a link to the app", async () => {
    await renderPage(null)

    expect(screen.getByRole("heading", { name: /campaign not found or not shared publicly/i })).toBeInTheDocument()
    expect(screen.getByTestId("go-to-app-link")).toHaveAttribute("href", "/")
  })

  it("reads the public copy, never the campaign itself", async () => {
    await renderPage(sharedCampaign())

    expect(getPublicCampaign).toHaveBeenCalledWith("test-id")
    expect(subscribeToCampaign).not.toHaveBeenCalled()
    expect(screen.getByRole("heading", { level: 1, name: "Lost Mine" })).toBeInTheDocument()
    expect(screen.getByText("Read-only")).toBeInTheDocument()
  })

  it("shows a copy from before Search existed with it, never saving that", async () => {
    await renderPage(sharedCampaign({ schemaVersion: "0.0.0", tabConfig: { tabs: [{ id: "notes", label: "Notes", modules: ["session-notes"] }] } }))

    expect(screen.getByTestId("search-module")).toBeInTheDocument()
    expect(saveMigratedCampaign).not.toHaveBeenCalled()
  })

  it("says when the copy was saved by a newer app", async () => {
    await renderPage(sharedCampaign({ schemaVersion: "99.0.0" }))

    const banner = screen.getByTestId("campaign-newer-app-banner")
    expect(banner).toHaveTextContent("may not show correctly")
    expect(banner).not.toHaveTextContent("edited")
  })

  it("shows the campaign's tabs, read-only", async () => {
    await renderPage(sharedCampaign(), "npcs-locations")

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Campaign", "NPCs/Locations", "Players", "Session Notes", "Inventory"])
    expect(screen.getByText("Sildar")).toBeInTheDocument()
    expect(screen.queryByTestId("npcs-add")).not.toBeInTheDocument()
    expect(screen.queryByTestId("campaign-settings-button")).not.toBeInTheDocument()
  })

  it("shows the characters, but not the Players module", async () => {
    await renderPage(sharedCampaign(), "players")

    expect(screen.getByTestId("characters-module")).toHaveTextContent("Mira")
    expect(screen.queryByTestId("players-module")).not.toBeInTheDocument()
    expect(screen.queryByTestId("characters-add")).not.toBeInTheDocument()
  })

  it("leaves out a tab with nothing but the Players module", async () => {
    await renderPage(sharedCampaign({ tabConfig: { tabs: [
      { id: "campaign", label: "Campaign", modules: ["campaign-setting"] },
      { id: "players", label: "Players", modules: ["players"] },
    ] } }), "players")

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Campaign"])
    expect(screen.queryByTestId("players-module")).not.toBeInTheDocument()
  })

  it("shows the session notes", async () => {
    vi.mocked(subscribeToSessions).mockImplementation((_id, callback) => {
      callback([{ id: "s1", title: "Goblin Ambush", date: "2026-01-02", body: "", npcIds: [], locationIds: [], groupIds: [], tags: [] }])
      return () => {}
    })
    await renderPage(sharedCampaign(), "session-notes")

    expect(subscribeToSessions).toHaveBeenCalledWith("test-id", expect.any(Function))
    expect(screen.getByText("Goblin Ambush")).toBeInTheDocument()
  })

  it("keeps the open tab in the address", async () => {
    const { setSearchParams } = await renderPage(sharedCampaign())

    fireEvent.click(screen.getByTestId("tab-trigger-inventory"))

    expect(setSearchParams).toHaveBeenCalledWith({ tab: "inventory" }, { replace: true })
  })

  it("shows the page in the campaign's colors", async () => {
    await renderPage(sharedCampaign({ sheetColor: "#ef4444" }))

    expect(document.body).toHaveAttribute("data-sheet-color")
  })

  it("has no accessibility violations", async () => {
    const { container } = await renderPage(sharedCampaign())

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
