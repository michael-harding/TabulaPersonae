vi.mock("@/network/firebase-storage", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/network/firebase-storage")>(),
  ...(await import("../mocks/campaign-user-settings")).campaignUserSettingsMock,
}))
vi.mock("@/lib/theme", () => ({ theme: () => "system", setTheme: vi.fn(), setSheetTone: vi.fn() }))

const online = vi.hoisted(() => ({ value: null as null | (() => boolean) }))
vi.mock("@/hooks/use-online", () => ({ useOnline: () => () => online.value?.() ?? true }))

import { axe } from "vitest-axe"
import { useSearchParams } from "@solidjs/router"

import CampaignSheetRoute from "@/routes/CampaignSheet"
import { createDefaultCampaign, type Campaign } from "@/lib/campaign-types"
import { sheetBackground } from "@/lib/sheet-background"
import { sheetColorShades } from "@/lib/sheet-color"
import { setSheetTone } from "@/lib/theme"
import { subscribeToCampaign } from "@/network/campaign-storage"
import { forgetCampaignOpened, recordCampaignOpened } from "@/network/firebase-storage"

import { render, screen, fireEvent, cleanup, cleanupPortals } from "../test-utils"

function campaignWith(overrides: Partial<Campaign> = {}): Campaign {
  return { ...createDefaultCampaign("test-user", "Ann"), id: "test-id", name: "Lost Mine", ...overrides }
}

function renderSheet(campaign: Campaign = campaignWith(), search: Record<string, string> = {}) {
  const setSearchParams = vi.fn()
  vi.mocked(useSearchParams).mockReturnValue([search, setSearchParams] as unknown as ReturnType<typeof useSearchParams>) // unknown: the router's own types for its search params
  let send: (next: Campaign) => void = () => {}
  vi.mocked(subscribeToCampaign).mockImplementation((_id, callback) => {
    // A copy, as each snapshot is
    send = (next) => callback({ status: "loaded", campaign: structuredClone(next), fromCache: false })
    send(campaign)
    return () => {}
  })
  return { ...render(() => <CampaignSheetRoute />), setSearchParams, receive: (next: Campaign) => send(next) }
}

describe("CampaignSheet", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
    online.value = null
  })

  it("shows the campaign's name and number of players", () => {
    renderSheet(campaignWith({ memberIds: ["test-user", "u2"] }))

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Lost Mine")
    expect(screen.getByTestId("campaign-header")).toHaveTextContent("2 players")
  })

  it("has the campaign's tabs", () => {
    renderSheet()

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Campaign", "NPCs/Locations", "Players", "Session Notes", "Inventory"])
  })

  it("opens the tab named in the link", () => {
    renderSheet(campaignWith(), { tab: "players" })

    expect(screen.getByTestId("tab-trigger-players")).toHaveAttribute("aria-selected", "true")
  })

  it("opens the first tab when the link names no tab it has", () => {
    renderSheet(campaignWith(), { tab: "gone" })

    expect(screen.getByTestId("tab-trigger-campaign")).toHaveAttribute("aria-selected", "true")
  })

  it("puts the chosen tab in the link", () => {
    const { setSearchParams } = renderSheet()

    fireEvent.mouseDown(screen.getByTestId("tab-trigger-players"))
    fireEvent.click(screen.getByTestId("tab-trigger-players"))

    expect(setSearchParams).toHaveBeenCalledWith({ tab: "players" }, { replace: true })
  })

  it("keeps what a player is typing when another player changes the campaign", () => {
    const { receive } = renderSheet(campaignWith(), { tab: "players" })
    const input = screen.getByTestId("initiative-new-name")
    fireEvent.input(input, { target: { value: "Goblin" } })

    receive(campaignWith({ name: "Renamed" }))

    expect(screen.getByTestId("initiative-new-name")).toBe(input)
    expect(input).toHaveValue("Goblin")
  })

  it("records that the user opened it, for the sidebar's recent campaigns", () => {
    renderSheet()

    expect(recordCampaignOpened).toHaveBeenCalledExactlyOnceWith("test-id", "test-user")
    expect(forgetCampaignOpened).not.toHaveBeenCalled()
  })

  it.each([
    ["the server refuses it, as for one deleted or that they were never in", { status: "denied" as const }],
    ["the user is no longer in it", { status: "loaded" as const, campaign: campaignWith({ memberIds: ["u2"] }), fromCache: true }],
  ])("forgets when the user opened it, instead of recording it, when %s", (_, snapshot) => {
    vi.mocked(subscribeToCampaign).mockImplementation((_id, callback) => {
      callback(snapshot)
      return () => {}
    })
    render(() => <CampaignSheetRoute />)

    expect(forgetCampaignOpened).toHaveBeenCalledExactlyOnceWith("test-id", "test-user")
    expect(recordCampaignOpened).not.toHaveBeenCalled()
  })

  it("records nothing while the campaign is loading", () => {
    vi.mocked(subscribeToCampaign).mockImplementation(() => () => {})
    render(() => <CampaignSheetRoute />)

    expect(recordCampaignOpened).not.toHaveBeenCalled()
    expect(forgetCampaignOpened).not.toHaveBeenCalled()
  })

  it("links to its settings", () => {
    renderSheet()

    expect(screen.getByTestId("campaign-settings-button")).toHaveAttribute("href", "/campaign/test-id/settings")
  })

  it("asks search engines not to index it", () => {
    renderSheet()

    expect(document.head.querySelector('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow")
  })

  it("is titled with the campaign's name", () => {
    renderSheet()

    expect(document.title).toBe("Lost Mine | TabulaPersonae")
  })

  it("says it can't be edited offline", () => {
    online.value = () => false
    renderSheet()

    expect(screen.getByTestId("campaign-offline-banner")).toHaveTextContent("can't be edited")
  })

  it("says nothing about versions for a campaign this app can read", () => {
    renderSheet()

    expect(screen.queryByTestId("campaign-newer-app-banner")).not.toBeInTheDocument()
  })

  it("locks a campaign saved by a newer app, asking for a refresh", () => {
    const reload = vi.fn()
    const location = vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, reload })
    renderSheet(campaignWith({ schemaVersion: "99.0.0" }))

    expect(screen.getByTestId("campaign-newer-app-banner")).toHaveTextContent("saved by a newer version of TabulaPersonae, so it can't be edited here")
    expect(screen.queryByTestId("npcs-add")).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId("campaign-refresh-button"))
    expect(reload).toHaveBeenCalledOnce()
    location.mockRestore()
  })

  it("shows Search above the session notes of a campaign from before it existed", () => {
    renderSheet(campaignWith({ schemaVersion: "0.0.0", tabConfig: { tabs: [{ id: "notes", label: "Notes", modules: ["session-notes"] }] } }))

    expect(screen.getByTestId("search-module")).toBeInTheDocument()
  })

  // On <body>, not the sheet's root: popups portaled to <body> (popovers, tooltips) need it too
  it("gives the page the campaign's colors, and takes them away when it closes", () => {
    renderSheet(campaignWith({ sheetColor: "#d2aa32", sheetBackground: "#180f08" }))

    expect(document.body).toHaveAttribute("data-sheet-color")
    expect(document.body.style.getPropertyValue("--sheet-primary-light")).toBe(sheetColorShades("#d2aa32")!.light)
    expect(document.body.style.getPropertyValue("--background")).toBe(sheetBackground("#180f08")!.style["--background"])
    expect(setSheetTone).toHaveBeenLastCalledWith("dark")
    cleanup()
    expect(document.body).not.toHaveAttribute("data-sheet-color")
    expect(document.body.style.getPropertyValue("--background")).toBe("")
    expect(setSheetTone).toHaveBeenLastCalledWith(null)
  })

  it("keeps the theme's own colors when the campaign has none", () => {
    renderSheet()

    expect(document.body).not.toHaveAttribute("data-sheet-color")
    expect(document.body.style.getPropertyValue("--background")).toBe("")
  })

  it("has no accessibility violations", async () => {
    const { container } = renderSheet()

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
