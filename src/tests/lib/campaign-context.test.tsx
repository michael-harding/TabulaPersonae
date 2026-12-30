vi.mock("@/network/campaign-storage", () => ({
  subscribeToCampaign: vi.fn(() => () => {}),
  updateCampaign: vi.fn(() => Promise.resolve(true)),
  syncPublicCopy: vi.fn(() => Promise.resolve(true)),
  saveMigratedCampaign: vi.fn(() => Promise.resolve(true)),
  renameMember: vi.fn(() => Promise.resolve(true)),
  setMemberPronouns: vi.fn(() => Promise.resolve(true)),
}))

const online = vi.hoisted(() => ({ value: null as null | (() => boolean) }))
vi.mock("@/hooks/use-online", () => ({ useOnline: () => () => online.value?.() ?? true }))

import { createEffect, createSignal, Show } from "solid-js"

import { CampaignProvider, PublicCampaignProvider, useCampaign, useLoadedCampaign, type CampaignContextValue } from "@/lib/campaign-context"
import { CAMPAIGN_SCHEMA_VERSION, createDefaultCampaign, type Campaign } from "@/lib/campaign-types"
import { saveMigratedCampaign, subscribeToCampaign, syncPublicCopy, updateCampaign, type CampaignSnapshot } from "@/network/campaign-storage"

import { render } from "../test-utils"

function campaignWith(overrides: Partial<Campaign> = {}): Campaign {
  return { ...createDefaultCampaign("test-user", "Ann"), id: "camp-1", ...overrides }
}

function renderProvider() {
  let send: (snapshot: CampaignSnapshot) => void = () => {}
  const unsubscribe = vi.fn()
  vi.mocked(subscribeToCampaign).mockImplementation((_id, callback) => {
    send = callback
    return unsubscribe
  })
  let ctx!: CampaignContextValue
  function Probe() {
    ctx = useCampaign()
    return null
  }
  render(() => <CampaignProvider campaignId="camp-1"><Probe /></CampaignProvider>)
  return { ctx: () => ctx, send: (snapshot: CampaignSnapshot) => send(snapshot), unsubscribe }
}

describe("CampaignProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    online.value = null
  })

  it("is loading until the first snapshot", () => {
    const { ctx } = renderProvider()

    expect(ctx().status()).toBe("loading")
    expect(ctx().campaign()).toBeNull()
  })

  it("shows a campaign the user is a member of", () => {
    const { ctx, send } = renderProvider()

    send({ status: "loaded", campaign: campaignWith(), fromCache: false })

    expect(ctx().status()).toBe("loaded")
    expect(ctx().campaign()?.id).toBe("camp-1")
    expect(ctx().isOwner()).toBe(true)
    expect(ctx().canEdit()).toBe(true)
  })

  it("shows a campaign from before versions brought up to date, and saves it so", () => {
    const { ctx, send } = renderProvider()
    const tabs = { tabs: [{ id: "notes", label: "Notes", modules: ["session-notes" as const] }] }

    send({ status: "loaded", campaign: campaignWith({ schemaVersion: "0.0.0", tabConfig: tabs }), fromCache: false })

    expect(ctx().campaign()?.tabConfig.tabs[0].modules).toEqual(["search", "session-notes"])
    expect(ctx().campaign()?.schemaVersion).toBe(CAMPAIGN_SCHEMA_VERSION)
    expect(saveMigratedCampaign).toHaveBeenCalledWith("camp-1")
  })

  it("locks a campaign saved by a newer app, and says so", () => {
    const { ctx, send } = renderProvider()

    send({ status: "loaded", campaign: campaignWith({ schemaVersion: "99.0.0" }), fromCache: false })

    expect(ctx().fromNewerApp()).toBe(true)
    expect(ctx().canEdit()).toBe(false)
    expect(saveMigratedCampaign).not.toHaveBeenCalled()
  })

  it("rewrites the public copy once a member has opened the campaign", () => {
    const { send } = renderProvider()
    expect(syncPublicCopy).not.toHaveBeenCalled()

    send({ status: "loaded", campaign: campaignWith(), fromCache: false })

    expect(syncPublicCopy).toHaveBeenCalledWith("camp-1")
  })

  it("keeps what a snapshot didn't change as the same objects, and shows what it did", () => {
    const { ctx, send } = renderProvider()
    const npc = { id: "n1", order: 0, title: "Gundren", description: "", url: "", ally: false, antagonist: false, tags: [] }
    send({ status: "loaded", campaign: campaignWith({ npcs: { n1: npc } }), fromCache: false })
    const tab = ctx().campaign()!.tabConfig.tabs[0]
    const card = ctx().campaign()!.npcs.n1

    send({ status: "loaded", campaign: campaignWith({ name: "Renamed", npcs: { n1: { ...npc, title: "Sildar" } } }), fromCache: false })

    expect(ctx().campaign()!.tabConfig.tabs[0]).toBe(tab)
    expect(ctx().campaign()!.npcs.n1).toBe(card)
    expect(card.title).toBe("Sildar")
    expect(ctx().campaign()!.name).toBe("Renamed")
  })

  it("is not the owner of another member's campaign", () => {
    const { ctx, send } = renderProvider()

    send({ status: "loaded", campaign: campaignWith({ ownerId: "someone-else", memberIds: ["someone-else", "test-user"] }), fromCache: false })

    expect(ctx().isOwner()).toBe(false)
  })

  // A member removed elsewhere still has the campaign in this device's cache
  it("hides a cached campaign the user is no longer a member of", () => {
    const { ctx, send } = renderProvider()

    send({ status: "loaded", campaign: campaignWith({ memberIds: ["someone-else"] }), fromCache: true })

    expect(ctx().status()).toBe("denied")
    expect(ctx().campaign()).toBeNull()
  })

  it("clears the campaign when the server refuses it", () => {
    const { ctx, send } = renderProvider()
    send({ status: "loaded", campaign: campaignWith(), fromCache: false })

    send({ status: "denied" })

    expect(ctx().status()).toBe("denied")
    expect(ctx().campaign()).toBeNull()
    expect(ctx().canEdit()).toBe(false)
  })

  it("says it is offline, not refused, when nothing is cached", () => {
    const { ctx, send } = renderProvider()

    send({ status: "missing", fromCache: true })

    expect(ctx().status()).toBe("offline")
  })

  it("can't be edited offline", () => {
    const [isOnline, setOnline] = createSignal(true)
    online.value = isOnline
    const { ctx, send } = renderProvider()
    send({ status: "loaded", campaign: campaignWith(), fromCache: false })

    setOnline(false)

    expect(ctx().canEdit()).toBe(false)
  })

  it("listens again when asked", () => {
    const { ctx, unsubscribe } = renderProvider()

    ctx().resubscribe()

    expect(unsubscribe).toHaveBeenCalledOnce()
    expect(subscribeToCampaign).toHaveBeenCalledTimes(2)
    expect(ctx().status()).toBe("loading")
  })

  it("saves changes to its campaign", async () => {
    const { ctx } = renderProvider()
    const changes = [{ path: ["name"], value: "Dragons" }]

    await ctx().update(changes)

    expect(updateCampaign).toHaveBeenCalledWith("camp-1", changes, { isPublic: false })
  })

  it("saves changes to the public copy too while the campaign is shared", async () => {
    const { ctx, send } = renderProvider()
    send({ status: "loaded", campaign: campaignWith({ isPublic: true }), fromCache: false })
    const changes = [{ path: ["name"], value: "Dragons" }]

    await ctx().update(changes)

    expect(updateCampaign).toHaveBeenCalledWith("camp-1", changes, { isPublic: true })
  })

  it("is shown on the members' page", () => {
    expect(renderProvider().ctx().pagePath()).toBe("/campaign/camp-1")
  })
})

describe("PublicCampaignProvider", () => {
  function renderPublic() {
    let ctx!: CampaignContextValue
    function Probe() {
      ctx = useCampaign()
      return null
    }
    render(() => <PublicCampaignProvider campaign={campaignWith({ isPublic: true })}><Probe /></PublicCampaignProvider>)
    return ctx
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("has the campaign loaded from the start, without listening to it", () => {
    const ctx = renderPublic()

    expect(ctx.status()).toBe("loaded")
    expect(ctx.campaign()?.id).toBe("camp-1")
    expect(subscribeToCampaign).not.toHaveBeenCalled()
  })

  it("can't be edited, and saves nothing", async () => {
    const ctx = renderPublic()

    expect(ctx.canEdit()).toBe(false)
    expect(ctx.isOwner()).toBe(false)
    await expect(ctx.update([{ path: ["name"], value: "Dragons" }])).resolves.toBe(false)
    expect(updateCampaign).not.toHaveBeenCalled()
  })

  it("is shown on the public page", () => {
    expect(renderPublic().pagePath()).toBe("/share/campaign/camp-1")
  })
})

describe("useLoadedCampaign", () => {
  it("keeps the last loaded version once the campaign is gone", () => {
    let send: (snapshot: CampaignSnapshot) => void = () => {}
    vi.mocked(subscribeToCampaign).mockImplementation((_id, callback) => {
      send = callback
      return () => {}
    })
    let loaded!: () => Campaign
    function Module() {
      loaded = useLoadedCampaign()
      return null
    }
    function Gate() {
      const { campaign } = useCampaign()
      // Shown once loaded, as CampaignGate does, and kept so that the test can read it afterwards
      const [shown, setShown] = createSignal(false)
      createEffect(() => { if (campaign() != null) setShown(true) })
      return <Show when={shown()}><Module /></Show>
    }
    render(() => <CampaignProvider campaignId="camp-1"><Gate /></CampaignProvider>)
    send({ status: "loaded", campaign: campaignWith({ name: "Lost Mine" }), fromCache: false })

    send({ status: "denied" })

    expect(loaded().name).toBe("Lost Mine")
  })

  it("can't be used before the campaign has loaded", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {})
    function Module() {
      useLoadedCampaign()
      return null
    }

    expect(() => render(() => <CampaignProvider campaignId="camp-1"><Module /></CampaignProvider>)).toThrow(/inside CampaignGate/)
    consoleError.mockRestore()
  })
})
