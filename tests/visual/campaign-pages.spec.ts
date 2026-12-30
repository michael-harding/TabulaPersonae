import { expect } from "@playwright/test"

import { CAMPAIGN_TABS, inviteToken, openCampaign, seedCampaign } from "../e2e/campaign-fixtures"
import { createUser, seedDoc, signIn } from "../e2e/emulator"
import { EMULATOR_BASE_URL, seedMember, settle, test } from "./campaign-helpers"

// Campaign pages, as a signed-in member sees them, against the emulators. Pages are waited for by their content:
// signed in, Firestore keeps a connection open, so the network never goes idle.

test.use({ baseURL: EMULATOR_BASE_URL })

test.describe("Campaign pages", () => {
  test("home with a campaign", async ({ page }, testInfo) => {
    const id = await seedMember(page, testInfo)
    await expect(page.locator(`[data-test="campaign-card-${id}"]`)).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot("home-with-campaign.png", { fullPage: true })
  })

  // Something seedFullCampaign put on each tab
  const seeded: Record<string, string> = {
    // The sessions tagging an entry come from a subscription of their own, which can arrive after the cards
    "campaign": "npcs-sessions-sildar",
    "players": "campaign-character-card-linked",
    "session-notes": "session-notes-view-s1",
    "inventory": "equipment-item-name-tent",
  }
  for (const tab of CAMPAIGN_TABS) {
    test(`${tab} tab`, async ({ page }, testInfo) => {
      await openCampaign(page, await seedMember(page, testInfo), tab)
      await expect(page.locator(`[data-test="${seeded[tab]}"]`)).toBeVisible()
      await settle(page)
      // Each run's campaign has an id and invite of its own, made today
      const mask = ["campaign-invite-url-input", "campaign-invite-url-qr", "campaign-invite-expiry"]
        .map((hook) => page.locator(`[data-test="${hook}"]`))
      await expect(page).toHaveScreenshot(`campaign-tab-${tab}.png`, { fullPage: true, mask })
    })
  }

  // The full-page baselines show Search with nothing typed
  test("search results", async ({ page }, testInfo) => {
    await openCampaign(page, await seedMember(page, testInfo), "session-notes")
    await page.locator('[data-test="campaign-search"]').fill("caravan")
    const search = page.locator('[data-test="search-module"]')
    await expect(search.getByRole("link")).toHaveCount(3)
    await settle(page)
    await expect(search).toHaveScreenshot("campaign-search-results.png")
  })

  test("settings", async ({ page }, testInfo) => {
    const id = await seedMember(page, testInfo)
    await page.goto(`/campaign/${id}/settings`)
    await expect(page.locator('[data-test="campaign-tabs-section"]')).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot("campaign-settings.png", { fullPage: true })
  })

  test("user settings", async ({ page }, testInfo) => {
    const user = await createUser(testInfo)
    await seedDoc(`userProfiles/${user.uid}`, { displayName: "Ann", pronouns: "she/her", discordName: "ann.adventurer" })
    await signIn(page, user)
    await page.goto("/settings/user")
    await expect(page.locator('[data-test="profile-displayName-input"]')).toHaveValue("Ann")
    await settle(page)
    await expect(page).toHaveScreenshot("user-settings.png", { fullPage: true })
  })

  test("join card, for a user who isn't a member", async ({ page }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const visitor = await createUser(testInfo, "visitor")
    const id = await seedCampaign([{ user: owner, name: "Ann" }])
    await signIn(page, visitor)
    await page.goto(`/campaign/${id}?invite=${inviteToken(id)}`)
    // The visitor has no display name yet, so the card asks for one
    await expect(page.locator('[data-test="member-display-name-input"]')).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot("campaign-join.png", { fullPage: true })
  })
})
