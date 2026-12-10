vi.mock("@/lib/auth-context", () => ({ useAuth: vi.fn() }))

import { axe } from "vitest-axe"

import { CharacterCampaignsModule } from "@/components/character-campaigns-module"
import { useAuth } from "@/lib/auth-context"
import { characterSnapshot, createDefaultCampaign, createCampaignCharacter, type Campaign } from "@/lib/campaign-types"
import { createDefaultCharacter, type Character } from "@/lib/character-types"
import { subscribeToMyCampaigns, updateCampaign } from "@/network/campaign-storage"

import { render, screen, fireEvent } from "../test-utils"
import { createMockAuth, createTestUser } from "../mocks/auth"

const tordek: Character = { ...createDefaultCharacter(), id: "char-1", name: "Tordek", level: 6 }

function campaign(id: string, name: string, characterId: string | null, overrides: Partial<Campaign> = {}): Campaign {
  const card = { ...createCampaignCharacter(0, { userId: "test-user", characterId, ...characterSnapshot(tordek) }), id: `card-${id}` }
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
    expect(screen.getAllByTestId(/^character-campaign-tab-a-/).map((l) => l.textContent?.replace("(opens in a new tab)", ""))).toEqual(["Campaign", "Players", "Session Notes", "Inventory"])
  })

  it("says how to link the character when it is in no campaigns", () => {
    renderModule([campaign("c", "Other", "char-2")])

    expect(screen.getByTestId("character-campaigns-module")).toHaveTextContent("Not in any campaigns yet.")
  })

  it("brings the character's cards up to date", () => {
    const stale = campaign("a", "Lost Mine", "char-1")
    Object.values(stale.characters)[0].level = 5
    renderModule([stale])

    expect(updateCampaign).toHaveBeenCalledWith("a", [{ path: ["characters", "card-a", "level"], value: 6 }])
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
