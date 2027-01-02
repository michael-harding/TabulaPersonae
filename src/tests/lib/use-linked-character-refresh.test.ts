vi.mock("@/network/firebase-storage", () => ({ setCharacterCampaignLink: vi.fn(() => Promise.resolve(true)) }))

import { createRoot, createSignal } from "solid-js"

import { linkedCharacterChanges, useLinkedCharacterRefresh } from "@/hooks/use-linked-character-refresh"
import { characterSnapshot, createDefaultCampaign, createCampaignCharacter, type Campaign } from "@/lib/campaign-types"
import { createDefaultCharacter, type Character } from "@/lib/character-types"
import { updateCampaign } from "@/network/campaign-storage"
import { setCharacterCampaignLink } from "@/network/firebase-storage"

const tordek: Character = { ...createDefaultCharacter(), id: "char-1", name: "Tordek", level: 6 }

function campaignWithCards(...cards: ReturnType<typeof createCampaignCharacter>[]): Campaign {
  return { ...createDefaultCampaign("test-user", "Ann"), id: "camp-1", characters: Object.fromEntries(cards.map((p) => [p.id, p])) }
}

const linked = (userId: string, character: Character, overrides = {}) =>
  ({ ...createCampaignCharacter(0, userId, { characterId: character.id, ...characterSnapshot(character), ...overrides }), id: `card-${userId}` })

describe("linkedCharacterChanges", () => {
  it("brings the user's own linked cards up to date, field by field", () => {
    const campaign = campaignWithCards(linked("test-user", tordek, { level: 5 }))

    expect(linkedCharacterChanges(campaign, "test-user", [tordek])).toEqual([{ path: ["characters", "card-test-user", "level"], value: 6 }])
  })

  it("leaves other members' cards alone", () => {
    const campaign = campaignWithCards(linked("u2", tordek, { level: 5 }))

    expect(linkedCharacterChanges(campaign, "test-user", [tordek])).toEqual([])
  })

  it("leaves a card whose character isn't loaded", () => {
    const campaign = campaignWithCards(linked("test-user", tordek, { level: 5 }))

    expect(linkedCharacterChanges(campaign, "test-user", [])).toEqual([])
  })

  it("has nothing to change on an up-to-date card", () => {
    const campaign = campaignWithCards(linked("test-user", tordek))

    expect(linkedCharacterChanges(campaign, "test-user", [tordek])).toEqual([])
  })
})

describe("useLinkedCharacterRefresh", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("writes the changes once the characters have loaded", () => {
    const [characters, setCharacters] = createSignal<Character[]>([])
    const campaign = campaignWithCards(linked("test-user", tordek, { characterName: "Old name" }))
    const dispose = createRoot((dispose) => {
      useLinkedCharacterRefresh(() => [campaign], characters)
      return dispose
    })
    expect(updateCampaign).not.toHaveBeenCalled()

    setCharacters([tordek])

    expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["characters", "card-test-user", "characterName"], value: "Tordek" }], { isPublic: false })
    dispose()
  })

  function renderRefresh(initial: Campaign, character: Character) {
    const [campaign, setCampaign] = createSignal(initial)
    const [characters, setCharacters] = createSignal([character])
    const dispose = createRoot((dispose) => {
      useLinkedCharacterRefresh(() => [campaign()], characters)
      return dispose
    })
    return { setCampaign, setCharacters, dispose }
  }

  it("doesn't send a refused write again when the snapshot undoes it", async () => {
    vi.mocked(updateCampaign).mockResolvedValueOnce(false)
    const stale = campaignWithCards(linked("test-user", tordek, { level: 5 }))
    const { setCampaign, dispose } = renderRefresh(stale, tordek)
    await Promise.resolve()

    setCampaign(campaignWithCards(linked("test-user", tordek, { level: 5 })))

    expect(updateCampaign).toHaveBeenCalledOnce()
    dispose()
  })

  it("sends a new value after a refused one", async () => {
    vi.mocked(updateCampaign).mockResolvedValueOnce(false)
    const { setCharacters, dispose } = renderRefresh(campaignWithCards(linked("test-user", tordek, { level: 5 })), tordek)
    await Promise.resolve()

    setCharacters([{ ...tordek, level: 7 }])

    expect(updateCampaign).toHaveBeenLastCalledWith("camp-1", [{ path: ["characters", "card-test-user", "level"], value: 7 }], { isPublic: false })
    dispose()
  })

  it("corrects the card again after a saved write, as when another member has changed it since", async () => {
    const { setCampaign, dispose } = renderRefresh(campaignWithCards(linked("test-user", tordek, { level: 5 })), tordek)
    await Promise.resolve()

    setCampaign(campaignWithCards(linked("test-user", tordek, { level: 5 })))

    expect(updateCampaign).toHaveBeenCalledTimes(2)
    dispose()
  })

  it("leaves a campaign from a newer app alone, its cards and the character's record of it", () => {
    const newer = { ...campaignWithCards(linked("test-user", tordek, { level: 5 })), schemaVersion: "2.0.0", isPublic: true }
    const { dispose } = renderRefresh(newer, tordek)

    expect(updateCampaign).not.toHaveBeenCalled()
    expect(setCharacterCampaignLink).not.toHaveBeenCalled()
    dispose()
  })

  it("writes to the public copy too while the campaign is shared", () => {
    const { dispose } = renderRefresh({ ...campaignWithCards(linked("test-user", tordek, { level: 5 })), isPublic: true }, tordek)

    expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["characters", "card-test-user", "level"], value: 6 }], { isPublic: true })
    dispose()
  })
})

describe("useLinkedCharacterRefresh recording a character's campaigns", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  function renderRefresh(initial: Campaign, character: Character) {
    const [campaign, setCampaign] = createSignal(initial)
    const dispose = createRoot((dispose) => {
      useLinkedCharacterRefresh(() => [campaign()], () => [character])
      return dispose
    })
    return { setCampaign, dispose }
  }

  it("records a campaign that links the character", () => {
    const { dispose } = renderRefresh(campaignWithCards(linked("test-user", tordek)), tordek)

    expect(setCharacterCampaignLink).toHaveBeenCalledExactlyOnceWith("char-1", "camp-1", true)
    dispose()
  })

  it("removes a campaign that no longer links it", () => {
    const { dispose } = renderRefresh(campaignWithCards(), { ...tordek, campaignIds: ["camp-1", "camp-2"] })

    expect(setCharacterCampaignLink).toHaveBeenCalledExactlyOnceWith("char-1", "camp-1", false)
    dispose()
  })

  it("writes nothing when the character already records it", () => {
    const { dispose } = renderRefresh(campaignWithCards(linked("test-user", tordek)), { ...tordek, campaignIds: ["camp-1"] })

    expect(setCharacterCampaignLink).not.toHaveBeenCalled()
    dispose()
  })

  it("sends each change once, though the character it was given still holds what it recorded before", () => {
    const { setCampaign, dispose } = renderRefresh(campaignWithCards(linked("test-user", tordek)), tordek)

    setCampaign(campaignWithCards(linked("test-user", tordek, { level: 5 })))
    expect(setCharacterCampaignLink).toHaveBeenCalledOnce()

    setCampaign(campaignWithCards())
    expect(setCharacterCampaignLink).toHaveBeenLastCalledWith("char-1", "camp-1", false)
    expect(setCharacterCampaignLink).toHaveBeenCalledTimes(2)
    dispose()
  })

  it("tries again after a failed write", async () => {
    vi.mocked(setCharacterCampaignLink).mockResolvedValueOnce(false)
    const { setCampaign, dispose } = renderRefresh(campaignWithCards(linked("test-user", tordek)), tordek)
    await Promise.resolve()

    setCampaign(campaignWithCards(linked("test-user", tordek)))

    expect(setCharacterCampaignLink).toHaveBeenCalledTimes(2)
    dispose()
  })
})
