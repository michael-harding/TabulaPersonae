// Reassigned to a signal in each test, so that going on and offline is seen
const online = vi.hoisted(() => ({ get: (): boolean => true }))
vi.mock("@/hooks/use-online", () => ({ useOnline: () => () => online.get() }))

import { createRoot, createSignal } from "solid-js"

import { usePublicCopySync } from "@/hooks/use-public-copy-sync"
import { createDefaultCampaign, type Campaign } from "@/lib/campaign-types"
import { syncPublicCopy } from "@/network/campaign-storage"

const campaign = (overrides: Partial<Campaign> = {}): Campaign => ({ ...createDefaultCampaign("test-user", "Ann"), id: "camp-1", ...overrides })

function renderHook(initial: Campaign | null) {
  const [current, setCampaign] = createSignal<Campaign | null>(initial)
  const [isOnline, setOnline] = createSignal(true)
  online.get = isOnline
  const dispose = createRoot((dispose) => {
    usePublicCopySync(current)
    return dispose
  })
  return { setCampaign, setOnline, dispose }
}

describe("usePublicCopySync", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("rewrites the public copy once when a member opens the campaign", () => {
    const { setCampaign, dispose } = renderHook(campaign())

    setCampaign(campaign({ name: "Another snapshot" }))

    expect(syncPublicCopy).toHaveBeenCalledOnce()
    expect(syncPublicCopy).toHaveBeenCalledWith("camp-1")
    dispose()
  })

  it("asks the server even when this device thinks the campaign isn't shared", () => {
    const { dispose } = renderHook(campaign({ isPublic: false }))

    expect(syncPublicCopy).toHaveBeenCalledOnce()
    dispose()
  })

  it("waits until the campaign has loaded", () => {
    const { setCampaign, dispose } = renderHook(null)
    expect(syncPublicCopy).not.toHaveBeenCalled()

    setCampaign(campaign())

    expect(syncPublicCopy).toHaveBeenCalledOnce()
    dispose()
  })

  it("waits while offline, and syncs again once the connection is back", () => {
    const { setOnline, dispose } = renderHook(campaign())
    setOnline(false)
    expect(syncPublicCopy).toHaveBeenCalledOnce()

    setOnline(true)

    expect(syncPublicCopy).toHaveBeenCalledTimes(2)
    dispose()
  })
})
