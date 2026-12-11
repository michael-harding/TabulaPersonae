import { expect } from "@playwright/test"

import { CAMPAIGN_POPUPS } from "../popup-cases"
import { openCampaign } from "../e2e/campaign-fixtures"
import { testCharacter } from "./fixtures"
import { TALL } from "./helpers"
import { EMULATOR_BASE_URL, seedMember, settle, test } from "./campaign-helpers"

// The campaign modals, and the campaign states the full-page baselines (campaign-pages.spec.ts) don't show,
// against the emulators. As in modals.spec.ts, each modal's screenshot is the dialog alone.

test.use({ baseURL: EMULATOR_BASE_URL, viewport: TALL })

test.describe("Campaign modals", () => {
  for (const popup of CAMPAIGN_POPUPS.filter((p) => p.coveredBy == null)) {
    test(popup.name, async ({ page }, testInfo) => {
      const id = await seedMember(page, testInfo)
      if (popup.tab != null) await openCampaign(page, id, popup.tab)
      const shown = await popup.open(page)
      await expect(shown).toBeVisible()
      await settle(page)
      await expect(shown).toHaveScreenshot(`modal-${popup.name}.png`)
    })
  }
})

test.describe("Campaign modules", () => {
  test("campaign setting in edit mode", async ({ page }, testInfo) => {
    await openCampaign(page, await seedMember(page, testInfo), "campaign")
    await page.locator('[data-test="campaign-setting-module-edit"]').click()
    const module = page.locator('[data-test="campaign-setting-module"]')
    await expect(module.locator('[data-test="campaign-setting-input"]')).toBeVisible()
    await settle(page)
    await expect(module).toHaveScreenshot("campaign-setting-module-edit.png")
  })

  // Signed in, a character's Campaigns module links to each tab of its campaigns (guests see a sign-in hint)
  test("a character's Campaigns module", async ({ page }, testInfo) => {
    await seedMember(page, testInfo)
    await page.locator('[data-test^="character-card-"]').getByText(testCharacter.name).click()
    await page.getByRole("tab", { name: "Character" }).click()
    const module = page.locator('[data-test="character-campaigns-module"]')
    await expect(module.getByRole("link").first()).toBeVisible()
    await settle(page)
    await expect(module).toHaveScreenshot("character-campaigns-module.png")
  })
})
