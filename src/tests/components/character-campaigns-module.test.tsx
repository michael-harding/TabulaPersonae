vi.mock("@/lib/auth-context", () => ({ useAuth: vi.fn() }))
vi.mock("@/network/firebase-storage", () => ({ setCharacterCampaignLink: vi.fn(() => Promise.resolve(true)) }))

import { axe } from "vitest-axe"

import { CharacterCampaignsModule, PublicCharacterCampaignsModule } from "@/components/character-campaigns-module"
import { useAuth } from "@/lib/auth-context"
import { characterSnapshot, createDefaultCampaign, createCampaignCharacter, type Campaign } from "@/lib/campaign-types"
import { createDefaultCharacter, type Character } from "@/lib/character-types"
import { getPublicCampaign, subscribeToMyCampaigns, updateCampaign } from "@/network/campaign-storage"
import { setCharacterCampaignLink } from "@/network/firebase-storage"

import { render, screen, fireEvent, waitFor } from "../test-utils"
import { createMockAuth, createTestUser } from "../mocks/auth"

const tordek: Character = { ...createDefaultCharacter(), id: "char-1", name: "Tordek", level: 6 }

function campaign(id: string, name: string, characterId: string | null, overrides: Partial<Campaign> = {}): Campaign {
  const card = { ...createCampaignCharacter(0, "test-user", { characterId, ...characterSnapshot(tordek) }), id: `card-${id}` }
  return { ...createDefaultCampaign("test-user", "Ann"), id, name, characters: { [card.id]: card }, ...overrides }
}

function renderModule(campaigns: Campaign[], auth: Parameters<typeof createMockAuth>[0] = { user: () => createTestUser() }) {
  const mockAuth = createMockAuth(auth)
  vi.mocked(useAuth).mockReturnValue(mockAuth)
  vi.mocked(subscribeToMyCampaigns).mockImplementation((_uid, callback) => {
    callback(campaigns)
    return () => {}
  })
  return { ...render(() => <CharacterCampaignsModule character={tordek} onUpdate={vi.fn()} />), mockAuth }
}

describe("CharacterCampaignsModule", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("lists only the campaigns the character plays in, by name", () => {
    renderModule([campaign("b", "Storm King", "char-1"), campaign("c", "Other", "char-2"), campaign("a", "Lost Mine", "char-1")])

    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Lost Mine", "Storm King"])
  })

  it("links to each of a campaign's tabs, opening in a new tab", () => {
    renderModule([campaign("a", "Lost Mine", "char-1")])

    const link = screen.getByTestId("character-campaign-tab-a-players")
    expect(link).toHaveAttribute("href", "/campaign/a?tab=players")
    expect(link).toHaveAttribute("target", "_blank")
    expect(screen.getAllByTestId(/^character-campaign-tab-a-/).map((l) => l.textContent?.replace("(opens in a new tab)", ""))).toEqual(["Campaign", "NPCs/Locations", "Players", "Session Notes", "Inventory"])
  })

  it("says how to link the character when it is in no campaigns", () => {
    renderModule([campaign("c", "Other", "char-2")])

    expect(screen.getByTestId("character-campaigns-module")).toHaveTextContent("Not in any campaigns yet.")
  })

  it("brings the character's cards up to date", () => {
    const stale = campaign("a", "Lost Mine", "char-1")
    Object.values(stale.characters)[0].level = 5
    renderModule([stale])

    expect(updateCampaign).toHaveBeenCalledWith("a", [{ path: ["characters", "card-a", "level"], value: 6 }], { isPublic: false })
  })

  it("records the campaigns that link the character, and those that no longer do", () => {
    const character = { ...tordek, campaignIds: ["c"] }
    vi.mocked(useAuth).mockReturnValue(createMockAuth({ user: () => createTestUser() }))
    vi.mocked(subscribeToMyCampaigns).mockImplementation((_uid, callback) => {
      callback([campaign("a", "Lost Mine", "char-1"), campaign("c", "Other", "char-2")])
      return () => {}
    })
    render(() => <CharacterCampaignsModule character={character} onUpdate={vi.fn()} />)

    expect(vi.mocked(setCharacterCampaignLink).mock.calls).toEqual([["char-1", "a", true], ["char-1", "c", false]])
  })

  it("asks a guest to sign in, and back to the sheet afterwards", () => {
    const { mockAuth } = renderModule([], { skipAuth: () => true })

    fireEvent.click(screen.getByTestId("character-campaigns-sign-in"))

    expect(mockAuth.leaveGuestMode).toHaveBeenCalledWith("/character/char-1")
    expect(subscribeToMyCampaigns).not.toHaveBeenCalled()
  })

  it("has no accessibility violations", async () => {
    const { container } = renderModule([campaign("a", "Lost Mine", "char-1")])

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})

describe("PublicCharacterCampaignsModule", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  function renderPublic(campaignIds: string[] | undefined, shared: Campaign[]) {
    vi.mocked(getPublicCampaign).mockImplementation((id) => Promise.resolve(shared.find((c) => c.id === id) ?? null))
    return render(() => <PublicCharacterCampaignsModule character={{ ...tordek, campaignIds }} />)
  }

  it("lists the shared campaigns the character plays in, by name, linking to their public tabs", async () => {
    renderPublic(["b", "a", "private"], [campaign("b", "Storm King", "char-1"), campaign("a", "Lost Mine", "char-1")])

    await waitFor(() => expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Lost Mine", "Storm King"]))
    expect(screen.getByTestId("character-campaign-tab-a-campaign")).toHaveAttribute("href", "/share/campaign/a?tab=campaign")
    expect(screen.getByTestId("character-campaign-tab-a-campaign")).toHaveAttribute("target", "_blank")
    expect(screen.getAllByTestId(/^character-campaign-tab-a-/).map((l) => l.textContent?.replace("(opens in a new tab)", "")))
      .toEqual(["Campaign", "NPCs/Locations", "Players", "Session Notes", "Inventory"])
  })

  it("leaves out a tab that holds only the Players module", async () => {
    const tabConfig = { tabs: [
      { id: "campaign", label: "Campaign", modules: ["campaign-setting" as const] },
      { id: "players", label: "Players", modules: ["players" as const] },
    ] }
    renderPublic(["a"], [campaign("a", "Lost Mine", "char-1", { tabConfig })])

    await waitFor(() => expect(screen.getByTestId("character-campaign-tab-a-campaign")).toBeInTheDocument())
    expect(screen.queryByTestId("character-campaign-tab-a-players")).not.toBeInTheDocument()
  })

  it("leaves out a shared campaign the character has since left", async () => {
    renderPublic(["a"], [campaign("a", "Lost Mine", "char-2")])

    await waitFor(() => expect(screen.getByTestId("character-campaigns-module")).toHaveTextContent("Not in any shared campaigns."))
  })

  it("says so when the character records no campaigns", async () => {
    renderPublic(undefined, [])

    await waitFor(() => expect(screen.getByTestId("character-campaigns-module")).toHaveTextContent("Not in any shared campaigns."))
    expect(getPublicCampaign).not.toHaveBeenCalled()
  })

  it("has no accessibility violations", async () => {
    const { container } = renderPublic(["a"], [campaign("a", "Lost Mine", "char-1")])
    await screen.findByTestId("character-campaign-a")

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
