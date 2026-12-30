// Reassigned to a signal in each test, so that going on and offline is seen
const online = vi.hoisted(() => ({ get: (): boolean => true }))
vi.mock("@/hooks/use-online", () => ({ useOnline: () => () => online.get() }))

import { createRoot, createSignal } from "solid-js"

import { useCampaignMigration } from "@/hooks/use-campaign-migration"
import { CAMPAIGN_SCHEMA_VERSION } from "@/lib/campaign-types"
import { saveMigratedCampaign } from "@/network/campaign-storage"

type Stored = { id: string; schemaVersion: string }

function renderHook(initial: Stored | null) {
  const [stored, setStored] = createSignal<Stored | null>(initial)
  const [isOnline, setOnline] = createSignal(true)
  online.get = isOnline
  const dispose = createRoot((dispose) => {
    useCampaignMigration(stored)
    return dispose
  })
  return { setStored, setOnline, dispose }
}

describe("useCampaignMigration", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("saves an older campaign once when a member opens it", () => {
    const { setStored, dispose } = renderHook({ id: "camp-1", schemaVersion: "0.0.0" })

    setStored({ id: "camp-1", schemaVersion: "0.0.0" })

    expect(saveMigratedCampaign).toHaveBeenCalledOnce()
    expect(saveMigratedCampaign).toHaveBeenCalledWith("camp-1")
    dispose()
  })

  it.each([
    ["up to date", CAMPAIGN_SCHEMA_VERSION],
    ["from a newer app", "99.0.0"],
  ])("leaves a campaign %s", (_label, schemaVersion) => {
    const { dispose } = renderHook({ id: "camp-1", schemaVersion })

    expect(saveMigratedCampaign).not.toHaveBeenCalled()
    dispose()
  })

  it("waits until the campaign has loaded", () => {
    const { setStored, dispose } = renderHook(null)
    expect(saveMigratedCampaign).not.toHaveBeenCalled()

    setStored({ id: "camp-1", schemaVersion: "0.0.0" })

    expect(saveMigratedCampaign).toHaveBeenCalledOnce()
    dispose()
  })

  it("waits while offline, and tries again once the connection is back", () => {
    const { setOnline, dispose } = renderHook({ id: "camp-1", schemaVersion: "0.0.0" })
    setOnline(false)
    expect(saveMigratedCampaign).toHaveBeenCalledOnce()

    setOnline(true)

    expect(saveMigratedCampaign).toHaveBeenCalledTimes(2)
    dispose()
  })
})
