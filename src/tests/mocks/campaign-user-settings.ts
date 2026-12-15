import { vi } from "vitest"

// The sidebar's Recent Campaigns, the campaign sheet and leaving or deleting a campaign use these, so a page test that
// keeps the real `@/network/firebase-storage` would otherwise log a failed Firestore call. Install with
// `vi.mock("@/network/firebase-storage", ...)`, spread over the module's own exports or a test's other mocks.
export const campaignUserSettingsMock = {
  subscribeToHiddenCampaignIds: vi.fn(() => () => {}),
  setCampaignHidden: vi.fn(() => Promise.resolve(true)),
  subscribeToCampaignOpenedTimes: vi.fn(() => () => {}),
  recordCampaignOpened: vi.fn(() => Promise.resolve(true)),
  forgetCampaignOpened: vi.fn(() => Promise.resolve(true)),
}
