import { test as base, expect, type Page, type TestInfo } from "@playwright/test"

import { seedFullCampaign } from "../e2e/campaign-fixtures"
import { finishAnimations, guardAgainstFirebase } from "../e2e/test"
import { parkPointer } from "./helpers"
import { HIGHLIGHT_URL, MAP_URL, PORTRAIT_URL, stubImages, waitForImages } from "./images"

/** The visual-mode server connected to the emulators (playwright.visual.config.ts). */
export const EMULATOR_BASE_URL = "http://localhost:5176"

/** For a campaign spec: fails a test whose page reaches real Firebase (TESTING.md §5). */
export const test = base.extend<{ firebaseGuard: void }>({
  firebaseGuard: [async ({ context }, use) => {
    const reached = await guardAgainstFirebase(context)
    await use()
    expect(reached, "requests to real Firebase").toEqual([])
  }, { auto: true }],
})

/** Signs in a member of a campaign with something in every module and its images answered. Returns its id. */
export async function seedMember(page: Page, testInfo: TestInfo): Promise<string> {
  await stubImages(page)
  return seedFullCampaign(page, testInfo, { highlightImageUrl: HIGHLIGHT_URL, portraitUrl: PORTRAIT_URL, mapUrl: MAP_URL })
}

/**
 * Waits until the page is still: the pointer off whatever was clicked, images drawn, and animations over. The
 * pointer moves first, so that a tooltip has no time to open under it, and any that did has closed.
 */
export async function settle(page: Page): Promise<void> {
  await parkPointer(page)
  await waitForImages(page)
  await finishAnimations(page)
  await expect(page.getByRole("tooltip")).toHaveCount(0)
}
