const online = vi.hoisted(() => ({ value: true }))
vi.mock("@/hooks/use-online", () => ({ useOnline: () => () => online.value }))

import { createRoot, createSignal } from "solid-js"

import { useMemberProfileSync } from "@/hooks/use-member-profile-sync"
import { createDefaultCampaign, type Campaign } from "@/lib/campaign-types"
import { useUserProfile } from "@/lib/user-profile-context"
import type { UserProfile } from "@/lib/user-profile-types"
import { renameMember, setMemberPronouns } from "@/network/campaign-storage"

import { createMockUserProfile, makeUserProfile } from "../mocks/user-profile"

const campaignNaming = (name: string, pronouns = ""): Campaign => {
  const campaign = { ...createDefaultCampaign("test-user", name), id: "camp-1" }
  campaign.members["test-user"].pronouns = pronouns
  return campaign
}

/** `initialProfile` null: the server has not sent the profile yet. */
function renderHook(initial: Campaign | null, initialName: string | null, initialProfile: UserProfile | null = makeUserProfile({ displayName: initialName })) {
  const [campaign, setCampaign] = createSignal<Campaign | null>(initial)
  const [profile, setProfile] = createSignal<UserProfile | null>(initialProfile)
  const setDisplayName = (displayName: string | null) => setProfile((current) => ({ ...(current ?? makeUserProfile()), displayName }))
  // The cached profile, which may be out of date, is offered too: the hook must not copy it
  vi.mocked(useUserProfile).mockReturnValue(createMockUserProfile({
    confirmedProfile: profile,
    profile: () => makeUserProfile({ displayName: "Stale", pronouns: "stale/stale" }),
    displayName: () => "Stale",
  }))
  const dispose = createRoot((dispose) => {
    useMemberProfileSync(campaign)
    return dispose
  })
  return { setCampaign, setDisplayName, setProfile, dispose }
}

describe("useMemberProfileSync: pronouns", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    online.value = true
  })

  it("copies the profile's pronouns into the campaign", () => {
    const { dispose } = renderHook(campaignNaming("Ann"), "Ann", makeUserProfile({ displayName: "Ann", pronouns: "she/her" }))

    expect(setMemberPronouns).toHaveBeenCalledExactlyOnceWith("camp-1", "test-user", "she/her")
    dispose()
  })

  it("follows pronouns changed while the campaign is open", () => {
    const { setProfile, dispose } = renderHook(campaignNaming("Ann", "she/her"), "Ann", makeUserProfile({ pronouns: "she/her" }))
    expect(setMemberPronouns).not.toHaveBeenCalled()

    setProfile(makeUserProfile({ pronouns: "she/they" }))

    expect(setMemberPronouns).toHaveBeenCalledExactlyOnceWith("camp-1", "test-user", "she/they")
    dispose()
  })

  it("removes the campaign's copy when the profile's pronouns are cleared", () => {
    const { dispose } = renderHook(campaignNaming("Ann", "she/her"), "Ann", makeUserProfile())

    expect(setMemberPronouns).toHaveBeenCalledExactlyOnceWith("camp-1", "test-user", null)
    dispose()
  })

  it("leaves the campaign's copy until the server has sent the profile", () => {
    const { dispose } = renderHook(campaignNaming("Ann", "she/her"), "Ann", null)

    expect(setMemberPronouns).not.toHaveBeenCalled()
    dispose()
  })

  it("writes nothing when neither has pronouns", () => {
    const { dispose } = renderHook(campaignNaming("Ann"), "Ann", makeUserProfile())

    expect(setMemberPronouns).not.toHaveBeenCalled()
    dispose()
  })

  it("doesn't send refused pronouns again when the snapshot undoes them", async () => {
    vi.mocked(setMemberPronouns).mockResolvedValueOnce(false)
    const { setCampaign, dispose } = renderHook(campaignNaming("Ann"), "Ann", makeUserProfile({ pronouns: "she/her" }))
    await Promise.resolve()

    setCampaign(campaignNaming("Ann"))

    expect(setMemberPronouns).toHaveBeenCalledOnce()
    dispose()
  })

  it("waits for a connection", () => {
    online.value = false
    const { dispose } = renderHook(campaignNaming("Ann"), "Ann", makeUserProfile({ pronouns: "she/her" }))

    expect(setMemberPronouns).not.toHaveBeenCalled()
    dispose()
  })
})

describe("useMemberProfileSync: display name", () => {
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

  it("keeps the campaign's name until the server has sent the profile", () => {
    const { setDisplayName, dispose } = renderHook(campaignNaming("Ann"), "Annie", null)
    expect(renameMember).not.toHaveBeenCalled()

    setDisplayName("Annie")

    expect(renameMember).toHaveBeenCalledExactlyOnceWith("camp-1", "test-user", "Annie")
    dispose()
  })

  it("leaves the campaign's copy when the display name is cleared", () => {
    const { dispose } = renderHook(campaignNaming("Ann"), null)

    expect(renameMember).not.toHaveBeenCalled()
    dispose()
  })

  it("doesn't send a refused name again when the snapshot undoes it", async () => {
    vi.mocked(renameMember).mockResolvedValueOnce(false)
    const { setCampaign, dispose } = renderHook(campaignNaming("Ann"), "Annie")
    await Promise.resolve()

    setCampaign(campaignNaming("Ann"))

    expect(renameMember).toHaveBeenCalledOnce()
    dispose()
  })

  it("sends a name changed back to an earlier one", async () => {
    const { setCampaign, setDisplayName, dispose } = renderHook(campaignNaming("Ann"), "Annie")
    await Promise.resolve()
    setCampaign(campaignNaming("Annie"))

    setDisplayName("Ann")
    await Promise.resolve()
    setCampaign(campaignNaming("Ann"))
    setDisplayName("Annie")

    expect(renameMember).toHaveBeenLastCalledWith("camp-1", "test-user", "Annie")
    expect(renameMember).toHaveBeenCalledTimes(3)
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
