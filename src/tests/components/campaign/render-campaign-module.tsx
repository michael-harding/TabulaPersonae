import type { JSX } from "solid-js"

import { CampaignGate } from "@/components/campaign/campaign-gate"
import { CampaignProvider } from "@/lib/campaign-context"
import { createDefaultCampaign, type Campaign } from "@/lib/campaign-types"
import { ReadOnlyProvider } from "@/lib/read-only-context"
import { subscribeToCampaign, type CampaignSnapshot } from "@/network/campaign-storage"

import { render } from "../../test-utils"

/** Owned by the test user. */
export function testCampaign(overrides: Partial<Campaign> = {}): Campaign {
  return { ...createDefaultCampaign("test-user", "Ann"), id: "camp-1", name: "Lost Mine", ...overrides }
}

/**
 * Renders a campaign module as the campaign page does, for the campaign given. `receive` delivers a later version,
 * as another player's change would.
 */
export function renderCampaignModule(module: () => JSX.Element, campaign: Campaign, options: { readOnly?: boolean } = {}) {
  let send: (snapshot: CampaignSnapshot) => void = () => {}
  vi.mocked(subscribeToCampaign).mockImplementation((_id, callback) => {
    send = callback
    callback({ status: "loaded", campaign, fromCache: false })
    return () => {}
  })
  const result = render(() => (
    <CampaignProvider campaignId={campaign.id}>
      <ReadOnlyProvider value={() => options.readOnly ?? false}>
        <CampaignGate>{module()}</CampaignGate>
      </ReadOnlyProvider>
    </CampaignProvider>
  ))
  // A copy, as each snapshot is
  return { ...result, receive: (next: Campaign) => send({ status: "loaded", campaign: structuredClone(next), fromCache: false }) }
}
