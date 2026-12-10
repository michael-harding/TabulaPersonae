const online = vi.hoisted(() => ({ value: true }))
vi.mock("@/hooks/use-online", () => ({ useOnline: () => () => online.value }))

import { createRoot, createSignal } from "solid-js"

import { useMemberNameSync } from "@/hooks/use-member-name-sync"
import { createDefaultCampaign, type Campaign } from "@/lib/campaign-types"
import { useUserProfile } from "@/lib/user-profile-context"
import { renameMember } from "@/network/campaign-storage"

import { createMockUserProfile } from "../mocks/user-profile"

const campaignNaming = (name: string): Campaign => ({ ...createDefaultCampaign("test-user", name), id: "camp-1" })

function renderHook(initial: Campaign | null, initialName: string | null) {
  const [campaign, setCampaign] = createSignal<Campaign | null>(initial)
  const [displayName, setDisplayName] = createSignal<string | null>(initialName)
  vi.mocked(useUserProfile).mockReturnValue(createMockUserProfile({ displayName }))
  const dispose = createRoot((dispose) => {
    useMemberNameSync(campaign)
    return dispose
  })
  return { setCampaign, setDisplayName, dispose }
}

describe("useMemberNameSync", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    online.value = true
  })

  it("brings the user's name in the campaign up to their display name", () => {
    const { dispose } = renderHook(campaignNaming("Ann"), "Annie")

    expect(renameMember).toHaveBeenCalledWith("camp-1", "test-user", "Annie")
    dispose()
  })

  it("follows a display name changed while the campaign is open", () => {
    const { setDisplayName, dispose } = renderHook(campaignNaming("Ann"), "Ann")
    expect(renameMember).not.toHaveBeenCalled()

    setDisplayName("Annie")

    expect(renameMember).toHaveBeenCalledWith("camp-1", "test-user", "Annie")
    dispose()
  })

  it("leaves the campaign's copy when the display name is cleared", () => {
    const { dispose } = renderHook(campaignNaming("Ann"), null)

    expect(renameMember).not.toHaveBeenCalled()
    dispose()
  })

  it("writes each name once, so a refused write isn't retried with every snapshot", () => {
    const { setCampaign, dispose } = renderHook(campaignNaming("Ann"), "Annie")

    setCampaign(campaignNaming("Ann"))

    expect(renameMember).toHaveBeenCalledOnce()
    dispose()
  })

  it("waits for a connection", () => {
    online.value = false
    const { dispose } = renderHook(campaignNaming("Ann"), "Annie")

    expect(renameMember).not.toHaveBeenCalled()
    dispose()
  })

  it("does nothing in a campaign that doesn't list the user", () => {
    const { dispose } = renderHook({ ...createDefaultCampaign("u2", "Bo"), id: "camp-1" }, "Annie")

    expect(renameMember).not.toHaveBeenCalled()
    dispose()
  })
})
