import { unlinkCharacterFromCampaigns, unlinkChanges } from "@/lib/campaign-links"
import { createDefaultCampaign, createCampaignCharacter, type Campaign } from "@/lib/campaign-types"
import { getMyCampaigns, updateCampaign } from "@/network/campaign-storage"

const card = (id: string, userId: string, characterId: string | null) => ({ ...createCampaignCharacter(0, userId, { characterId, characterIsPublic: true, characterName: "Tordek" }), id })

function campaignWith(id: string, ...cards: ReturnType<typeof card>[]): Campaign {
  return { ...createDefaultCampaign("test-user", "Ann"), id, characters: Object.fromEntries(cards.map((c) => [c.id, c])) }
}

describe("unlinkChanges", () => {
  it("unlinks only the user's cards for the character, keeping what they show", () => {
    const campaign = campaignWith("a", card("mine", "test-user", "char-1"), card("other-char", "test-user", "char-2"), card("theirs", "u2", "char-1"))

    expect(unlinkChanges(campaign, "test-user", "char-1")).toEqual([
      { path: ["characters", "mine", "characterId"], value: null },
      { path: ["characters", "mine", "characterIsPublic"], value: false },
    ])
  })
})

describe("unlinkCharacterFromCampaigns", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("updates only the campaigns that had a linked card", async () => {
    vi.mocked(getMyCampaigns).mockResolvedValue([campaignWith("a", card("mine", "test-user", "char-1")), campaignWith("b")])

    expect(await unlinkCharacterFromCampaigns("test-user", "char-1")).toBe(true)

    expect(getMyCampaigns).toHaveBeenCalledWith("test-user")
    expect(updateCampaign).toHaveBeenCalledOnce()
    expect(updateCampaign).toHaveBeenCalledWith("a", expect.any(Array), { isPublic: false })
  })

  it("leaves a campaign from a newer app as it is, saying it wasn't updated", async () => {
    const newer = { ...campaignWith("a", card("mine", "test-user", "char-1")), schemaVersion: "2.0.0" }
    vi.mocked(getMyCampaigns).mockResolvedValue([newer, campaignWith("b", card("mine", "test-user", "char-1"))])

    expect(await unlinkCharacterFromCampaigns("test-user", "char-1")).toBe(false)

    expect(updateCampaign).toHaveBeenCalledExactlyOnceWith("b", expect.any(Array), { isPublic: false })
  })

  it("says when a campaign couldn't be updated", async () => {
    vi.mocked(getMyCampaigns).mockResolvedValue([campaignWith("a", card("mine", "test-user", "char-1"))])
    vi.mocked(updateCampaign).mockResolvedValueOnce(false)

    expect(await unlinkCharacterFromCampaigns("test-user", "char-1")).toBe(false)
  })
})
