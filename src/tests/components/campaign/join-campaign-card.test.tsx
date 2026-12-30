vi.mock("@/lib/campaign-context", () => ({ useCampaign: vi.fn() }))
vi.mock("@/network/campaign-storage", () => ({ joinCampaign: vi.fn(), updateCampaign: vi.fn(() => Promise.resolve(true)) }))

const online = vi.hoisted(() => ({ value: true }))
vi.mock("@/hooks/use-online", () => ({ useOnline: () => () => online.value }))

import { axe } from "vitest-axe"
import { createSignal } from "solid-js"
import { useSearchParams } from "@solidjs/router"

import { JoinCampaignCard } from "@/components/campaign/join-campaign-card"
import { useAuth } from "@/lib/auth-context"
import { useCampaign, type CampaignContextValue } from "@/lib/campaign-context"
import { useUserProfile } from "@/lib/user-profile-context"
import { joinCampaign, updateCampaign } from "@/network/campaign-storage"

import { render, screen, fireEvent, waitFor } from "../../test-utils"
import { createMockUserProfile } from "../../mocks/user-profile"
import { createMockAuth, createTestUser } from "../../mocks/auth"

function renderCard(profile: Parameters<typeof createMockUserProfile>[0] = {}) {
  const mockProfile = createMockUserProfile(profile)
  vi.mocked(useUserProfile).mockReturnValue(mockProfile)
  const resubscribe = vi.fn()
  vi.mocked(useCampaign).mockReturnValue({ campaignId: () => "camp-1", resubscribe } as unknown as CampaignContextValue) // unknown: only what the card reads
  const setSearchParams = vi.fn()
  vi.mocked(useSearchParams).mockReturnValue([{ invite: "token-1" }, setSearchParams])
  const result = render(() => <JoinCampaignCard token="token-1" />)
  return { ...result, resubscribe, mockProfile, setSearchParams }
}

describe("JoinCampaignCard", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    online.value = true
    vi.mocked(joinCampaign).mockResolvedValue("joined")
  })

  describe("with an email address that isn't verified", () => {
    beforeEach(() => {
      vi.mocked(useAuth).mockReturnValue(createMockAuth({ user: () => createTestUser(), emailVerified: () => false }))
    })

    afterEach(() => {
      vi.mocked(useAuth).mockReset()
    })

    it("says joining needs it verified, instead of offering a join the rules would refuse", () => {
      renderCard({ displayName: () => "Ann" })

      expect(screen.getByTestId("join-campaign-unverified")).toHaveTextContent(
        "You've been invited to a campaign. Verify your email to share characters and use campaigns.",
      )
      expect(screen.queryByTestId("join-campaign-button")).not.toBeInTheDocument()
    })

    it("has no accessibility violations", async () => {
      const { container } = renderCard({ displayName: () => "Ann" })
      expect((await axe(container)).violations).toHaveLength(0)
    })
  })

  describe("with a display name", () => {
    it("joins under it without asking for one", async () => {
      const { resubscribe } = renderCard({ displayName: () => "Ann" })

      expect(screen.queryByTestId("member-display-name-input")).not.toBeInTheDocument()
      fireEvent.click(screen.getByTestId("join-campaign-button"))

      await waitFor(() => expect(resubscribe).toHaveBeenCalledOnce())
      expect(joinCampaign).toHaveBeenCalledWith("camp-1", "test-user", "Ann", "token-1")
    })

    it("takes the token out of the address once joined, adding no character card", async () => {
      const { setSearchParams } = renderCard({ displayName: () => "Ann" })

      fireEvent.click(screen.getByTestId("join-campaign-button"))

      await waitFor(() => expect(setSearchParams).toHaveBeenCalledWith({ invite: undefined }, { replace: true }))
      expect(updateCampaign).not.toHaveBeenCalled()
    })
  })

  describe("without a display name", () => {
    it("asks for one", () => {
      renderCard()

      expect(screen.getByTestId("member-display-name-input")).toBeRequired()
    })

    it("won't join without one", () => {
      renderCard()

      fireEvent.click(screen.getByTestId("join-campaign-button"))

      expect(screen.getByTestId("member-display-name-input")).toHaveAttribute("aria-invalid", "true")
      expect(joinCampaign).not.toHaveBeenCalled()
    })

    it("joins under the name given, and keeps it for the account", async () => {
      const { mockProfile, resubscribe } = renderCard()

      fireEvent.input(screen.getByTestId("member-display-name-input"), { target: { value: "  Bo  " } })
      fireEvent.click(screen.getByTestId("join-campaign-button"))

      await waitFor(() => expect(resubscribe).toHaveBeenCalledOnce())
      expect(joinCampaign).toHaveBeenCalledWith("camp-1", "test-user", "Bo", "token-1")
      expect(mockProfile.saveProfile).toHaveBeenCalledWith({ displayName: "Bo" })
    })

    it("keeps the field, filled in, when the account's name arrives late", () => {
      const [displayName, setDisplayName] = createSignal<string | null>(null)
      renderCard({ displayName })

      setDisplayName("Ann")

      expect(screen.getByTestId("member-display-name-input")).toHaveValue("Ann")
    })

    it("has no accessibility violations with the error showing", async () => {
      const { container } = renderCard()
      fireEvent.click(screen.getByTestId("join-campaign-button"))

      const results = await axe(container)
      expect(results.violations).toHaveLength(0)
    })
  })

  it("waits for the profile before it can tell whether to ask for a name", () => {
    renderCard({ profileLoaded: () => false })

    expect(screen.getByTestId("join-campaign-button")).toBeDisabled()
  })

  it("can't join offline", () => {
    online.value = false
    renderCard({ displayName: () => "Ann" })

    expect(screen.getByTestId("join-campaign-button")).toBeDisabled()
    expect(screen.getByTestId("join-campaign-offline")).toBeInTheDocument()
  })

  it("says why a join was refused", async () => {
    vi.mocked(joinCampaign).mockResolvedValue("refused")
    const { resubscribe } = renderCard({ displayName: () => "Ann" })

    fireEvent.click(screen.getByTestId("join-campaign-button"))

    expect(await screen.findByTestId("join-campaign-error")).toHaveTextContent("has expired, or the campaign already has 20 players")
    expect(resubscribe).not.toHaveBeenCalled()
    expect(updateCampaign).not.toHaveBeenCalled()
  })

  it("says to check the connection when a join fails", async () => {
    vi.mocked(joinCampaign).mockResolvedValue("failed")
    renderCard({ displayName: () => "Ann" })

    fireEvent.click(screen.getByTestId("join-campaign-button"))

    expect(await screen.findByTestId("join-campaign-error")).toHaveTextContent("Check your connection")
  })

  it("has no accessibility violations", async () => {
    const { container } = renderCard({ displayName: () => "Ann" })

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
