vi.mock("@/lib/theme", () => ({ theme: () => "system", setTheme: vi.fn() }))

const online = vi.hoisted(() => ({ value: null as null | (() => boolean) }))
vi.mock("@/hooks/use-online", () => ({ useOnline: () => () => online.value?.() ?? true }))

import { axe } from "vitest-axe"
import { useSearchParams } from "@solidjs/router"

import CampaignSheetRoute from "@/routes/CampaignSheet"
import { createDefaultCampaign, type Campaign } from "@/lib/campaign-types"
import { subscribeToCampaign } from "@/network/campaign-storage"

import { render, screen, fireEvent, cleanupPortals } from "../test-utils"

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

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Campaign", "Players", "Session Notes", "Inventory"])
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

  it("has no accessibility violations", async () => {
    const { container } = renderSheet()

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
