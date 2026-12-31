import { axe } from "vitest-axe"

import { SearchModule } from "@/components/campaign/search-module"
import { PublicCampaignProvider } from "@/lib/campaign-context"
import type { CampaignEntry, CampaignSession, PartyItem } from "@/lib/campaign-types"
import { ReadOnlyProvider } from "@/lib/read-only-context"
import { subscribeToSessions } from "@/network/campaign-storage"

import { render, screen, fireEvent, within, cleanupPortals } from "../../test-utils"
import { renderCampaignModule, testCampaign } from "./render-campaign-module"

const entry = (id: string, title: string, overrides: Partial<CampaignEntry> = {}): CampaignEntry =>
  ({ id, order: 0, title, description: "", url: "", ally: false, antagonist: false, tags: [], ...overrides })

const session = (id: string, overrides: Partial<CampaignSession> = {}): CampaignSession =>
  ({ id, title: `Session ${id}`, date: "2026-12-01", body: "", npcIds: [], locationIds: [], groupIds: [], tags: [], ...overrides })

const campaign = testCampaign({
  setting: "Goblins raid the High Road.",
  npcs: { toblen: entry("toblen", "Toblen", { description: "Runs the **Stonehill** Inn.", tags: ["Merchant"] }) },
  locations: { inn: entry("inn", "Stonehill Inn") },
  inventory: {
    equipment: { rope: { id: "rope", order: 0, name: "Goblin rope", description: "", quantity: 1, weight: 0, equipped: false, type: "other" } as PartyItem },
    coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
  },
})

const sessions = [session("1", { title: "Ambush", body: "Goblins on the road." })]

function renderSearch(options: { readOnly?: boolean } = {}) {
  vi.mocked(subscribeToSessions).mockImplementation((_id, callback) => {
    callback(sessions)
    return () => {}
  })
  return renderCampaignModule(() => <SearchModule />, campaign, options)
}

const search = (query: string) => fireEvent.input(screen.getByTestId("campaign-search"), { target: { value: query } })

describe("SearchModule", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
  })

  it("lists nothing until something is typed", () => {
    renderSearch()

    expect(screen.queryByTestId("campaign-search-empty")).not.toBeInTheDocument()
    expect(screen.queryAllByRole("link")).toHaveLength(0)
  })

  it("lists what matches by kind, each linking to where it is on the page", () => {
    renderSearch()

    search("goblin")

    expect(within(screen.getByTestId("search-module")).getAllByRole("heading").map((heading) => heading.textContent))
      .toEqual(["Campaign Setting", "Session Notes", "Party Inventory"])
    expect(screen.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Campaign Setting", "/campaign/camp-1?tab=campaign#campaign-setting"],
      ["Ambush", "/campaign/camp-1?tab=session-notes#session-notes-1"],
      ["Goblin rope", "/campaign/camp-1?tab=inventory#party-item-rope"],
    ])
  })

  it("quotes where the text matched, and shows a result's tags", () => {
    renderSearch()

    search("stonehill")

    expect(screen.getByTestId("campaign-search-npcs-toblen")).toHaveTextContent("Runs the Stonehill Inn.")
    expect(screen.getByTestId("campaign-search-npcs-toblen-tags")).toHaveTextContent("Merchant")
    expect(screen.getByTestId("campaign-search-locations-inn")).toHaveTextContent("Stonehill Inn")
  })

  it("finds what has a tag", () => {
    renderSearch()

    search("merchant")

    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual(["Toblen"])
  })

  it("lists a result whose module no tab shows without a link", () => {
    vi.mocked(subscribeToSessions).mockImplementation((_id, callback) => {
      callback([])
      return () => {}
    })
    renderCampaignModule(() => <SearchModule />, { ...campaign, tabConfig: { tabs: [{ id: "s", label: "Search", modules: ["search"] }] } })

    search("toblen")

    expect(screen.getByTestId("campaign-search-npcs-toblen")).toHaveTextContent("Toblen")
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
  })

  it("says when nothing matches, and how many results there are", () => {
    renderSearch()

    search("dragon")
    expect(screen.getByTestId("campaign-search-empty")).toBeInTheDocument()
    expect(screen.getByRole("status")).toHaveTextContent("Nothing in the campaign matches your search.")

    search("goblin")
    expect(screen.getByRole("status")).toHaveTextContent("3 results")
  })

  it("links to the public page's tabs on the public page", () => {
    vi.mocked(subscribeToSessions).mockImplementation((_id, callback) => {
      callback([])
      return () => {}
    })
    render(() => (
      <PublicCampaignProvider campaign={{ ...campaign, isPublic: true }}>
        <ReadOnlyProvider value={() => true}>
          <SearchModule />
        </ReadOnlyProvider>
      </PublicCampaignProvider>
    ))

    search("toblen")

    expect(screen.getByRole("link", { name: "Toblen" })).toHaveAttribute("href", "/share/campaign/camp-1?tab=npcs-locations#npcs-toblen")
  })

  it("has no accessibility violations", async () => {
    const { container } = renderSearch()
    search("stonehill")

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
