vi.mock("@/hooks/use-toast", async () => (await import("../../mocks/toast")).toastModuleMock)

import { axe } from "vitest-axe"

import { PlayersModule } from "@/components/campaign/players-module"
import { CAMPAIGN_INVITE_DAYS, createCampaignCharacter, type Campaign } from "@/lib/campaign-types"
import { removeMember, renewInvite, updateCampaign } from "@/network/campaign-storage"

import { mockToast } from "../../mocks/toast"
import { screen, within, waitFor, cleanupPortals, confirmClick } from "../../test-utils"
import { renderCampaignModule, testCampaign } from "./render-campaign-module"

const DAY = 24 * 60 * 60 * 1000
const bosCard = { ...createCampaignCharacter(0, "u2"), id: "card-bo" }

/** Owned by the test user, with Bo as a second member and an invite made an hour ago. */
function campaignWith(overrides: Partial<Campaign> = {}): Campaign {
  return testCampaign({
    memberIds: ["test-user", "u2"],
    members: { "u2": { displayName: "Bo", joinedAt: 2000 }, "test-user": { displayName: "Ann", joinedAt: 1000 } },
    invite: { token: "token-1", createdAt: Date.now() - 60 * 60 * 1000 },
    characters: { [bosCard.id]: bosCard },
    ...overrides,
  })
}

/** Bo's view: the owner is u2. */
const asPlayer = () => campaignWith({ ownerId: "u2", members: { "u2": { displayName: "Bo", joinedAt: 1000 }, "test-user": { displayName: "Ann", joinedAt: 2000 } } })

const renderPlayers = (campaign = campaignWith(), options: { readOnly?: boolean } = {}) =>
  renderCampaignModule(() => <PlayersModule />, campaign, options)

describe("PlayersModule", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
  })

  it("lists the owner first, then the players in the order they joined", () => {
    renderPlayers(asPlayer())

    const rows = within(screen.getByTestId("players-module")).getAllByRole("listitem")
    expect(rows.map((row) => row.textContent)).toEqual(["BoOwner", "AnnYou"])
  })

  describe("the invite link", () => {
    it("carries the campaign's token, and says when it expires", () => {
      const createdAt = Date.UTC(2026, 11, 1, 12)
      vi.useFakeTimers({ now: createdAt + DAY, toFake: ["Date"] })
      renderPlayers(campaignWith({ invite: { token: "token-1", createdAt } }))
      vi.useRealTimers()

      expect(screen.getByTestId("campaign-invite-url-input")).toHaveValue(`${window.location.origin}/campaign/camp-1?invite=token-1`)
      const expiry = new Date(createdAt + CAMPAIGN_INVITE_DAYS * DAY).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
      expect(screen.getByTestId("campaign-invite-expiry")).toHaveTextContent(`Expires ${expiry}`)
    })

    it("is offered before the server has stamped its time", () => {
      renderPlayers(campaignWith({ invite: { token: "token-1", createdAt: null } }))

      expect(screen.getByTestId("campaign-invite-url-input")).toHaveValue(`${window.location.origin}/campaign/camp-1?invite=token-1`)
      expect(screen.queryByTestId("campaign-invite-expiry")).not.toBeInTheDocument()
    })

    it("isn't offered once expired", () => {
      renderPlayers(campaignWith({ invite: { token: "token-1", createdAt: Date.now() - (CAMPAIGN_INVITE_DAYS + 1) * DAY } }), { readOnly: true })

      expect(screen.queryByTestId("campaign-invite-url-input")).not.toBeInTheDocument()
      expect(screen.getByTestId("campaign-invite-renewing")).toBeInTheDocument()
    })

    it("stops being offered when it expires while the page is open, though no new one has arrived", async () => {
      vi.useFakeTimers()
      renderPlayers(campaignWith({ invite: { token: "token-1", createdAt: Date.now() - CAMPAIGN_INVITE_DAYS * DAY + 60_000 } }), { readOnly: true })
      expect(screen.getByTestId("campaign-invite-url-input")).toBeInTheDocument()

      await vi.advanceTimersByTimeAsync(60_000)
      vi.useRealTimers()

      expect(screen.queryByTestId("campaign-invite-url-input")).not.toBeInTheDocument()
      expect(screen.getByTestId("campaign-invite-renewing")).toBeInTheDocument()
    })

    it("is offered to every player", () => {
      renderPlayers(asPlayer())

      expect(screen.getByTestId("campaign-invite-url-input")).toBeInTheDocument()
    })

    it("can be refreshed by the owner while still valid", async () => {
      renderPlayers()

      confirmClick(screen.getByTestId("campaign-invite-refresh"))

      await waitFor(() => expect(renewInvite).toHaveBeenCalledWith("camp-1", { token: expect.any(String), createdAt: null }))
      expect(vi.mocked(renewInvite).mock.calls[0][1].token).not.toBe("token-1")
    })

    it("can't be refreshed by a player", () => {
      renderPlayers(asPlayer())

      expect(screen.queryByTestId("campaign-invite-refresh")).not.toBeInTheDocument()
    })

    it("can't be refreshed when read-only", () => {
      renderPlayers(campaignWith(), { readOnly: true })

      expect(screen.queryByTestId("campaign-invite-refresh")).not.toBeInTheDocument()
    })
  })

  describe("as the owner", () => {
    it("removes a player, then their character cards", async () => {
      renderPlayers()

      confirmClick(screen.getByTestId("campaign-member-remove-u2"))

      await waitFor(() => expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["characters", "card-bo"], remove: true }], { isPublic: false }))
      expect(removeMember).toHaveBeenCalledWith("camp-1", "u2")
      expect(vi.mocked(removeMember).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(updateCampaign).mock.invocationCallOrder[0])
    })

    it("keeps the player's cards when the player couldn't be removed", async () => {
      vi.mocked(removeMember).mockResolvedValueOnce(false)
      renderPlayers()

      confirmClick(screen.getByTestId("campaign-member-remove-u2"))

      await waitFor(() => expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: "Player not removed" })))
      expect(updateCampaign).not.toHaveBeenCalled()
    })

    it("says so when the player was removed but their cards weren't", async () => {
      vi.mocked(updateCampaign).mockResolvedValueOnce(false)
      renderPlayers()

      confirmClick(screen.getByTestId("campaign-member-remove-u2"))

      await waitFor(() => expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: "Character cards not removed" })))
      expect(mockToast).toHaveBeenCalledOnce()
    })

    it("can't remove themselves", () => {
      renderPlayers()

      expect(screen.queryByTestId("campaign-member-remove-test-user")).not.toBeInTheDocument()
    })

    it("can't remove anyone when read-only", () => {
      renderPlayers(campaignWith(), { readOnly: true })

      expect(screen.queryByTestId("campaign-member-remove-u2")).not.toBeInTheDocument()
    })
  })

  it("lets a player remove nobody", () => {
    renderPlayers(asPlayer())

    expect(screen.queryByTestId("campaign-member-remove-u2")).not.toBeInTheDocument()
  })

  it("has no accessibility violations", async () => {
    const { container } = renderPlayers()

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
