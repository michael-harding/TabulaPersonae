vi.mock("@/lib/auth-context", () => ({ useAuth: vi.fn() }))
vi.mock("@/lib/campaign-context", () => ({ useCampaign: vi.fn() }))
vi.mock("@/network/campaign-storage", () => ({ joinCampaign: vi.fn(), updateCampaign: vi.fn() }))

import { axe } from "vitest-axe"
import { useSearchParams } from "@solidjs/router"

import { CampaignGate } from "@/components/campaign/campaign-gate"
import { useAuth } from "@/lib/auth-context"
import { useCampaign, type CampaignContextValue, type CampaignStatus } from "@/lib/campaign-context"

import { render, screen, fireEvent } from "../../test-utils"
import { createMockAuth, createTestUser } from "../../mocks/auth"
import { mockNavigate } from "../../mocks/router"

function renderGate(status: CampaignStatus, auth: Parameters<typeof createMockAuth>[0] = { user: () => createTestUser() }) {
  const mockAuth = createMockAuth(auth)
  vi.mocked(useAuth).mockReturnValue(mockAuth)
  const resubscribe = vi.fn()
  vi.mocked(useCampaign).mockReturnValue({ status: () => status, campaignId: () => "camp-1", resubscribe } as unknown as CampaignContextValue) // unknown: only what the gate reads
  const result = render(() => <CampaignGate><p data-test="campaign-content">content</p></CampaignGate>)
  return { ...result, mockAuth, resubscribe }
}

describe("CampaignGate", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(useSearchParams).mockReturnValue([{}, vi.fn()])
  })

  it("shows the campaign once it has loaded", () => {
    renderGate("loaded")

    expect(screen.getByTestId("campaign-content")).toBeInTheDocument()
  })

  it("says it is loading", () => {
    renderGate("loading")

    expect(screen.getByTestId("campaign-loading")).toBeInTheDocument()
    expect(screen.queryByTestId("campaign-content")).not.toBeInTheDocument()
  })

  it("sends a signed-out visitor to sign in, and back here afterwards", () => {
    renderGate("loading", {})

    expect(mockNavigate).toHaveBeenCalledWith(`/auth?redirect=${encodeURIComponent("/")}`, { replace: true })
  })

  it("asks a guest to sign in, and back here afterwards", () => {
    const { mockAuth } = renderGate("loading", { skipAuth: () => true })

    fireEvent.click(screen.getByTestId("campaign-sign-in-button"))

    expect(mockAuth.leaveGuestMode).toHaveBeenCalledWith("/")
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it("says it can't load the campaign offline", () => {
    renderGate("offline")

    expect(screen.getByTestId("campaign-offline")).toHaveTextContent("Offline: can't load this campaign")
  })

  it("offers to try again after an error", () => {
    const { resubscribe } = renderGate("error")

    fireEvent.click(screen.getByTestId("campaign-retry-button"))

    expect(resubscribe).toHaveBeenCalledOnce()
  })

  it("offers to join a campaign the user isn't a member of, given an invite link", () => {
    vi.mocked(useSearchParams).mockReturnValue([{ invite: "token-1" }, vi.fn()])
    renderGate("denied")

    expect(screen.getByTestId("join-campaign-button")).toBeInTheDocument()
    expect(screen.queryByTestId("campaign-content")).not.toBeInTheDocument()
  })

  it("says to ask for an invite link without one", () => {
    renderGate("denied")

    expect(screen.getByTestId("campaign-denied")).toHaveTextContent("invite link")
    expect(screen.queryByTestId("join-campaign-button")).not.toBeInTheDocument()
  })

  it.each<CampaignStatus>(["offline", "error", "denied"])("has no accessibility violations when %s", async (status) => {
    const { container } = renderGate(status)

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  it("has no accessibility violations offering to join", async () => {
    vi.mocked(useSearchParams).mockReturnValue([{ invite: "token-1" }, vi.fn()])
    const { container } = renderGate("denied")

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  it("has no accessibility violations for a guest", async () => {
    const { container } = renderGate("loading", { skipAuth: () => true })

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
