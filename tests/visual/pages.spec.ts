import { test, expect } from "@playwright/test"

import { testCharacter, secondCharacter } from "./fixtures"
import { openSheet } from "./helpers"

test.describe("Home page", () => {
  test("empty state", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("dnd-characters", "[]")
      localStorage.setItem("dnd-skip-auth", "true")
    })
    await page.goto("/")
    await page.waitForLoadState("networkidle")
    await expect(page).toHaveScreenshot("home-empty.png", { fullPage: true })
  })

  test("with characters", async ({ page }) => {
    const chars = [testCharacter, secondCharacter]
    await page.addInitScript((data) => {
      localStorage.setItem("dnd-characters", JSON.stringify(data))
      localStorage.setItem("dnd-skip-auth", "true")
    }, chars)
    await page.goto("/")
    await page.waitForLoadState("networkidle")
    await expect(page).toHaveScreenshot("home-with-characters.png", { fullPage: true })
  })
})

test.describe("Auth page", () => {
  test("renders login form", async ({ page }) => {
    await page.goto("/auth")
    await page.waitForLoadState("networkidle")
    await expect(page).toHaveScreenshot("auth.png", { fullPage: true })
  })
})

test.describe("Character sheet page", () => {
  test("unconscious character with death saves", async ({ page }) => {
    await page.addInitScript((char) => {
      localStorage.setItem("dnd-characters", JSON.stringify([char]))
      localStorage.setItem("dnd-skip-auth", "true")
    }, secondCharacter)
    await page.goto(`/character/${secondCharacter.id}`)
    await page.waitForLoadState("networkidle")
    await expect(page).toHaveScreenshot("character-sheet-death-saves.png", { fullPage: true })
  })
})

test.describe("Character sheet tabs", () => {
  test.beforeEach(async ({ page }) => {
    await openSheet(page, testCharacter)
  })

  // The sheet opens on the Combat tab, so this is also the sheet as it first opens
  test("combat tab — actions expanded", async ({ page }) => {
    await page.getByRole("tab", { name: "Combat" }).click()
    await expect(page).toHaveScreenshot("character-sheet-tab-combat.png", { fullPage: true })
  })

  test("spells tab", async ({ page }) => {
    await page.getByRole("tab", { name: "Spells" }).click()
    await page.waitForLoadState("networkidle")
    await expect(page).toHaveScreenshot("character-sheet-tab-spells.png", { fullPage: true })
  })

  test("features tab", async ({ page }) => {
    await page.getByRole("tab", { name: "Features" }).click()
    await page.waitForLoadState("networkidle")
    await expect(page).toHaveScreenshot("character-sheet-tab-features.png", { fullPage: true })
  })

  test("inventory tab", async ({ page }) => {
    await page.getByRole("tab", { name: "Inventory" }).click()
    await page.waitForLoadState("networkidle")
    await expect(page).toHaveScreenshot("character-sheet-tab-inventory.png", { fullPage: true })
  })

  test("character tab", async ({ page }) => {
    await page.getByRole("tab", { name: "Character" }).click()
    await page.waitForLoadState("networkidle")
    await expect(page).toHaveScreenshot("character-sheet-tab-character.png", { fullPage: true })
  })
})

test.describe("Tab Settings page", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("dnd-skip-auth", "true")
    })
  })

  test("default config — first tab expanded", async ({ page }) => {
    await page.goto("/settings/tabs")
    await page.waitForLoadState("networkidle")
    await expect(page).toHaveScreenshot("tab-settings-default.png", { fullPage: true })
  })

  test("add tab form", async ({ page }) => {
    await page.goto("/settings/tabs")
    await page.waitForLoadState("networkidle")
    await page.getByRole("button", { name: /add tab/i }).click()
    // The menu button is fixed, so a full-page screenshot draws it wherever the page is scrolled to.
    // Opening the form makes the page taller, and focusing its field may or may not scroll to the new end.
    await expect(page.locator('[data-test="new-tab-name-input"]')).toBeFocused()
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(page).toHaveScreenshot("tab-settings-add-tab-form.png", { fullPage: true })
  })
})

test.describe("Sheet Settings page", () => {
  test("as a guest, who has nothing to share", async ({ page }) => {
    await page.addInitScript((char) => {
      localStorage.setItem("dnd-characters", JSON.stringify([char]))
      localStorage.setItem("dnd-skip-auth", "true")
    }, testCharacter)
    await page.goto(`/character/${testCharacter.id}/settings`)
    await expect(page.getByRole("heading", { level: 1, name: "Sheet Settings" })).toBeVisible()
    await page.waitForLoadState("networkidle")
    await expect(page).toHaveScreenshot("sheet-settings-guest.png", { fullPage: true })
  })
})

test.describe("418 page", () => {
  test("renders teapot page", async ({ page }) => {
    await page.goto("/418")
    await page.waitForLoadState("networkidle")
    await expect(page).toHaveScreenshot("418.png", { fullPage: true })
  })
})

test.describe("404 page", () => {
  test("renders not found", async ({ page }) => {
    await page.goto("/nonexistent-route-xyz")
    await page.waitForLoadState("networkidle")
    await expect(page).toHaveScreenshot("not-found.png", { fullPage: true })
  })
})
