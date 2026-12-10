const online = vi.hoisted(() => ({ value: true }))
vi.mock("@/hooks/use-online", () => ({ useOnline: () => () => online.value }))

import { createRoot, createSignal } from "solid-js"

import { useInviteRenewal } from "@/hooks/use-invite-renewal"
import { CAMPAIGN_INVITE_DAYS, createDefaultCampaign, type Campaign, type CampaignInvite } from "@/lib/campaign-types"
import { renewInvite } from "@/network/campaign-storage"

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

    expect(renewInvite).toHaveBeenCalledOnce()
    const [id, invite] = vi.mocked(renewInvite).mock.calls[0]
    expect(id).toBe("camp-1")
    expect(invite.token).not.toBe("old")
    dispose()
  })

  it("leaves a valid invite alone until it expires, while the page stays open", () => {
    const { dispose } = renderHook(campaignWith({ token: "current", createdAt: Date.now() - LIFETIME + DAY }))
    expect(renewInvite).not.toHaveBeenCalled()

    vi.advanceTimersByTime(DAY - 1)
    expect(renewInvite).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(renewInvite).toHaveBeenCalledOnce()
    dispose()
  })

  it("leaves an invite waiting for the server's time alone", () => {
    const { dispose } = renderHook(campaignWith({ token: "new", createdAt: null }))

    expect(renewInvite).not.toHaveBeenCalled()
    dispose()
  })

  it("replaces a missing invite", () => {
    const { dispose } = renderHook(campaignWith({ token: "", createdAt: null }))

    expect(renewInvite).toHaveBeenCalledOnce()
    dispose()
  })

  it("tries each expired token once, as when another member's renewal was first", () => {
    const expired = { token: "old", createdAt: Date.now() - LIFETIME }
    const { setCampaign, dispose } = renderHook(campaignWith(expired))

    setCampaign(campaignWith({ ...expired }))

    expect(renewInvite).toHaveBeenCalledOnce()
    dispose()
  })

  it("waits for a connection", () => {
    online.value = false
    const { dispose } = renderHook(campaignWith({ token: "old", createdAt: Date.now() - LIFETIME }))

    expect(renewInvite).not.toHaveBeenCalled()
    dispose()
  })

  it("does nothing without a campaign", () => {
    const { dispose } = renderHook(null)

    expect(renewInvite).not.toHaveBeenCalled()
    dispose()
  })
})
