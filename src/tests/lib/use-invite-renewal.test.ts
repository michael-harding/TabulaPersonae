const online = vi.hoisted(() => ({ value: true }))
vi.mock("@/hooks/use-online", () => ({ useOnline: () => () => online.value }))

import { createRoot, createSignal } from "solid-js"

import { INVITE_RENEWAL_RETRY_MS, useInviteRenewal } from "@/hooks/use-invite-renewal"
import { CAMPAIGN_INVITE_DAYS, createDefaultCampaign, type Campaign, type CampaignInvite } from "@/lib/campaign-types"
import { renewExpiredInvite } from "@/network/campaign-storage"

const DAY = 24 * 60 * 60 * 1000
const LIFETIME = CAMPAIGN_INVITE_DAYS * DAY

const campaignWith = (invite: CampaignInvite): Campaign => ({ ...createDefaultCampaign("test-user", "Ann"), id: "camp-1", invite })

function renderHook(initial: Campaign | null) {
  const [campaign, setCampaign] = createSignal<Campaign | null>(initial)
  const dispose = createRoot((dispose) => {
    useInviteRenewal(campaign)
    return dispose
  })
  return { setCampaign, dispose }
}

describe("useInviteRenewal", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ now: 100 * DAY })
    online.value = true
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("replaces an expired invite with a new token", () => {
    const { dispose } = renderHook(campaignWith({ token: "old", createdAt: Date.now() - LIFETIME }))

    expect(renewExpiredInvite).toHaveBeenCalledOnce()
    const [id, expiredToken, invite] = vi.mocked(renewExpiredInvite).mock.calls[0]
    expect(id).toBe("camp-1")
    expect(expiredToken).toBe("old")
    expect(invite.token).not.toBe("old")
    dispose()
  })

  it("leaves a valid invite alone until it expires, while the page stays open", () => {
    const { dispose } = renderHook(campaignWith({ token: "current", createdAt: Date.now() - LIFETIME + DAY }))
    expect(renewExpiredInvite).not.toHaveBeenCalled()

    vi.advanceTimersByTime(DAY - 1)
    expect(renewExpiredInvite).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(renewExpiredInvite).toHaveBeenCalledOnce()
    dispose()
  })

  it("leaves an invite waiting for the server's time alone", () => {
    const { dispose } = renderHook(campaignWith({ token: "new", createdAt: null }))

    expect(renewExpiredInvite).not.toHaveBeenCalled()
    dispose()
  })

  it("replaces a missing invite", () => {
    const { dispose } = renderHook(campaignWith({ token: "", createdAt: null }))

    expect(renewExpiredInvite).toHaveBeenCalledOnce()
    dispose()
  })

  it("starts one renewal for each expired token, however many snapshots bring it", async () => {
    const expired = { token: "old", createdAt: Date.now() - LIFETIME }
    const { setCampaign, dispose } = renderHook(campaignWith(expired))

    setCampaign(campaignWith({ ...expired }))
    await vi.advanceTimersByTimeAsync(INVITE_RENEWAL_RETRY_MS)
    setCampaign(campaignWith({ ...expired }))

    expect(renewExpiredInvite).toHaveBeenCalledOnce()
    dispose()
  })

  it("tries again later when the renewal wasn't made, as when this device's clock runs ahead of the server's", async () => {
    vi.mocked(renewExpiredInvite).mockResolvedValueOnce(false)
    const { dispose } = renderHook(campaignWith({ token: "old", createdAt: Date.now() - LIFETIME }))
    await vi.advanceTimersByTimeAsync(INVITE_RENEWAL_RETRY_MS - 1)
    expect(renewExpiredInvite).toHaveBeenCalledOnce()

    await vi.advanceTimersByTimeAsync(1)

    expect(renewExpiredInvite).toHaveBeenCalledTimes(2)
    expect(vi.mocked(renewExpiredInvite).mock.calls[1][1]).toBe("old")
    dispose()
  })

  it("tries again with the next snapshot when the renewal wasn't made", async () => {
    vi.mocked(renewExpiredInvite).mockResolvedValueOnce(false)
    const expired = { token: "old", createdAt: Date.now() - LIFETIME }
    const { setCampaign, dispose } = renderHook(campaignWith(expired))
    await vi.advanceTimersByTimeAsync(0)

    setCampaign(campaignWith({ ...expired }))

    expect(renewExpiredInvite).toHaveBeenCalledTimes(2)
    dispose()
  })

  it("stops trying once the campaign is closed", async () => {
    vi.mocked(renewExpiredInvite).mockResolvedValueOnce(false)
    const { dispose } = renderHook(campaignWith({ token: "old", createdAt: Date.now() - LIFETIME }))
    await vi.advanceTimersByTimeAsync(0)

    dispose()
    await vi.advanceTimersByTimeAsync(INVITE_RENEWAL_RETRY_MS)

    expect(renewExpiredInvite).toHaveBeenCalledOnce()
  })

  it("waits for a connection", () => {
    online.value = false
    const { dispose } = renderHook(campaignWith({ token: "old", createdAt: Date.now() - LIFETIME }))

    expect(renewExpiredInvite).not.toHaveBeenCalled()
    dispose()
  })

  it("does nothing without a campaign", () => {
    const { dispose } = renderHook(null)

    expect(renewExpiredInvite).not.toHaveBeenCalled()
    dispose()
  })
})
