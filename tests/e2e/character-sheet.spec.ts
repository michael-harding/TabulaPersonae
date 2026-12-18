import type { Locator } from "@playwright/test"

import type { Feature } from "../../src/lib/character-types"
import { testCharacter, secondCharacter } from "../visual/fixtures"
import { byName, FEATURE_TYPES } from "../popup-cases"
import { openSheet, openSidebar, reload, seedGuest } from "./helpers"
import { test, expect } from "./test"

// Moving around the sheet, and the parts of it that only some characters show. Changes and that
// they are saved are covered by editing.spec.ts. Each scenario's final state is scanned with axe
// by the shared `test` (see ./test.ts).

test.describe("Tab navigation", () => {
  test.beforeEach(async ({ page }) => {
    await seedGuest(page, testCharacter)
    await openSheet(page, testCharacter.id)
  })

  const panel = (page: import("@playwright/test").Page) => page.getByRole("tabpanel")

  test("@mobile Combat (the default tab) shows ability scores and combat stats", async ({ page }) => {
    await expect(page.getByRole("tab", { name: "Combat" })).toHaveAttribute("aria-selected", "true")
    await expect(panel(page).locator('[data-test="ability-scores-module"]')).toBeVisible()
    await expect(panel(page).locator('[data-test="combat-stats-module"]')).toBeVisible()
  })

  test("@mobile Spells shows the spells", async ({ page }) => {
    await page.getByRole("tab", { name: "Spells" }).click()
    await expect(panel(page).locator('[data-test="add-spell-button"]')).toBeVisible()
  })

  test("Features shows the features", async ({ page }) => {
    await page.getByRole("tab", { name: "Features" }).click()
    await expect(panel(page).locator('[data-test="add-feature-class-feature"]')).toBeVisible()
  })

  test("@mobile Inventory shows the equipment", async ({ page }) => {
    await page.getByRole("tab", { name: "Inventory" }).click()
    await expect(panel(page).locator('[data-test="add-equipment-button"]')).toBeVisible()
  })

  test("Character shows the basic information and notes", async ({ page }) => {
    await page.getByRole("tab", { name: "Character" }).click()
    await expect(panel(page).locator('[data-test="character-basic-info-module"]')).toBeVisible()
    await expect(panel(page).locator('[data-test="character-notes-module"]')).toBeVisible()
  })
})

test.describe("Action card expanded view", () => {
  test.beforeEach(async ({ page }) => {
    await seedGuest(page, testCharacter, { expandSections: true })
    await openSheet(page, testCharacter.id)
  })

  test("@mobile opens over the card from its top edge, centered on it, inside the viewport", async ({ page }) => {
    const card = page.locator('[data-test="action-card-feature-atk1"]')
    // Mid-screen, with room below: near the bottom it opens upward instead (tested below)
    await card.evaluate((el) => el.scrollIntoView({ block: "center" }))
    await card.getByRole("button", { name: "Longbow Strike" }).click()
    const view = page.getByRole("dialog", { name: "Longbow Strike" })
    await expect(view).toBeVisible()
    // Measured once open: the click may have scrolled the card into view
    const before = (await card.boundingBox())!
    const after = (await view.boundingBox())!
    const viewport = page.viewportSize()!

    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1)
    expect(after.width).toBeGreaterThan(before.width)
    expect(after.x).toBeGreaterThanOrEqual(0)
    expect(after.x + after.width).toBeLessThanOrEqual(viewport.width)
    // Centered on the card unless that would cross the viewport's edge
    const centeredX = before.x + before.width / 2 - after.width / 2
    if (centeredX >= 16 && centeredX + after.width <= viewport.width - 16) {
      expect(Math.abs(after.x - centeredX)).toBeLessThanOrEqual(1)
    }
  })

  test("@mobile near the bottom of the screen, opens upward from the card's top edge", async ({ page }) => {
    const card = page.locator('[data-test="action-card-feature-atk1"]')
    const viewport = page.viewportSize()!
    // Leave only the card's header showing at the bottom of the screen
    const top = (await card.boundingBox())!.y
    await page.evaluate((by) => window.scrollBy(0, by), top - (viewport.height - 80))
    await card.getByRole("button", { name: "Longbow Strike" }).click()
    const view = page.getByRole("dialog", { name: "Longbow Strike" })
    await expect(view).toBeVisible()
    const cardBox = (await card.boundingBox())!
    const viewBox = (await view.boundingBox())!

    expect(Math.abs(viewBox.y + viewBox.height - cardBox.y)).toBeLessThanOrEqual(1)
    expect(viewBox.y).toBeGreaterThanOrEqual(0)
  })

  test("@mobile a click outside closes it, without opening the card the click lands on", async ({ page }) => {
    const card = page.locator('[data-test="action-card-feature-atk1"]')
    await card.evaluate((el) => el.scrollIntoView({ block: "center" }))
    await card.getByRole("button", { name: "Longbow Strike" }).click()
    await expect(page.getByRole("dialog", { name: "Longbow Strike" })).toBeVisible()

    // Pass without Trace's card sits above Longbow Strike's, clear of its expanded view. A
    // coordinate click, as the user's would be: the open view blocks the page underneath, which
    // a locator click would refuse to click through.
    const other = (await page.getByText("A veil of shadows").boundingBox())!
    await page.mouse.click(other.x + other.width / 2, other.y + other.height / 2)

    await expect(page.getByRole("dialog")).toBeHidden()
    await expect(page.getByRole("dialog", { name: "Pass without Trace" })).toBeHidden()
  })

  test("@mobile closing returns focus to the card's name", async ({ page }) => {
    const name = page.locator('[data-test="action-card-feature-atk1"]').getByRole("button", { name: "Longbow Strike" })
    await name.click()
    await page.getByRole("button", { name: "Close Longbow Strike" }).click()
    await expect(page.getByRole("dialog")).toBeHidden()
    await expect(name).toBeFocused()
  })

  test("opens from the keyboard and closes on Escape", async ({ page }) => {
    const name = page.locator('[data-test="action-card-feature-atk1"]').getByRole("button", { name: "Longbow Strike" })
    await name.focus()
    await page.keyboard.press("Enter")
    await expect(page.getByRole("dialog", { name: "Longbow Strike" })).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("dialog")).toBeHidden()
    await expect(name).toBeFocused()
  })
})

test.describe("Action card description", () => {
  test("has no tab stops where the card cuts it short, and the expanded view has them all", async ({ page }) => {
    const table = `| ${Array(30).fill("A wide column").join(" | ")} |\n|${"---|".repeat(30)}\n| 1 |`
    const rules: Feature = {
      id: "rules", name: "Rules", source: "class-feature", featureType: "Action", actionKind: "action",
      description: `One\n\nTwo\n\nThree\n\n[The rules](https://example.com)\n\n${table}`,
    }
    await seedGuest(page, { ...testCharacter, spells: [], equipment: [], classFeatures: [rules], speciesTraits: [], feats: [] }, { expandSections: true })
    await openSheet(page, testCharacter.id)
    const card = page.locator('[data-test="action-card-feature-rules"]')
    const preview = page.locator('[data-test="action-card-feature-rules-description"]')
    // The table has become scrollable, and so would be a tab stop too
    await expect(preview.locator('[tabindex="0"]')).toHaveCount(1)

    await page.locator('[data-test="action-card-feature-rules-name"]').focus()
    await page.keyboard.press("Tab")
    await expect(card.locator(":focus")).toHaveCount(0)

    // The card still opens from a click on the description. Forced, because the click is meant to land on the
    // card behind the inert text
    await preview.click({ force: true })
    const expanded = page.locator('[data-test="action-card-feature-rules-expanded"]')
    await expanded.getByRole("link", { name: "The rules" }).focus()
    await expect(expanded.getByRole("link", { name: "The rules" })).toBeFocused()
    await expanded.getByRole("group", { name: "Scrollable table" }).focus()
    await expect(expanded.getByRole("group", { name: "Scrollable table" })).toBeFocused()
  })
})

test.describe("Action card type badge", () => {
  for (const { layout, width } of [{ layout: "beside the name", width: 1280 }, { layout: "above the name on a narrow card", width: 320 }]) {
    test(`is in the card's top right corner, ${layout}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await seedGuest(page, testCharacter, { expandSections: true })
      await openSheet(page, testCharacter.id)
      const card = (await page.locator('[data-test="action-card-feature-atk1"]').boundingBox())!
      const name = (await page.locator('[data-test="action-card-feature-atk1-name"]').boundingBox())!
      const badge = (await page.locator('[data-test="action-card-feature-atk1-type"]').boundingBox())!

      // The card's 12px padding and 1px border
      expect(Math.abs(badge.y - card.y - 13)).toBeLessThanOrEqual(1)
      expect(Math.abs(card.x + card.width - badge.x - badge.width - 13)).toBeLessThanOrEqual(1)
      if (width === 320) expect(badge.y + badge.height).toBeLessThanOrEqual(name.y)
      else expect(name.x + name.width).toBeLessThanOrEqual(badge.x)
    })
  }
})

// The sheet colour is on <body>, so popups portaled outside the sheet's own root show it too
test.describe("Sheet colour in popups", () => {
  test("the expanded action card's border is the sheet colour", async ({ page }) => {
    await seedGuest(page, { ...testCharacter, sheetColor: "#22c55e" }, { expandSections: true })
    await openSheet(page, testCharacter.id)
    const borderColor = (locator: Locator) => locator.evaluate((el) => getComputedStyle(el).borderTopColor)
    // A module's card is always outlined in the sheet's primary colour
    const sheetPrimary = await borderColor(page.locator('[data-test="actions-module"]'))

    await page.locator('[data-test="action-card-feature-atk1"]').getByRole("button", { name: "Longbow Strike" }).click()
    const view = page.getByRole("dialog", { name: "Longbow Strike" })
    await expect(view).toBeVisible()
    expect(await borderColor(view)).toBe(sheetPrimary)
  })
})

test.describe("Death saves", () => {
  test("are shown only at 0 HP", async ({ page }) => {
    await seedGuest(page, [testCharacter, secondCharacter])
    await openSheet(page, testCharacter.id)
    await expect(page.getByLabel("Click to add success")).toHaveCount(0)

    await openSheet(page, secondCharacter.id)
    await expect(page.getByText("Death Saves")).toBeVisible()
  })

  test("clicking a success circle fills it", async ({ page }) => {
    await seedGuest(page, secondCharacter)
    await openSheet(page, secondCharacter.id)
    // secondCharacter starts with 1 success already filled; clicking adds a second
    await page.getByLabel("Click to add success").first().click()
    await expect(page.getByLabel("Success (click to remove)")).toHaveCount(2)
  })
})

test.describe("Rest dialog", () => {
  test("@mobile Cancel closes it without resting", async ({ page }) => {
    await seedGuest(page, testCharacter)
    await openSheet(page, testCharacter.id)
    await page.locator('[data-test="take-a-rest-button"]').click()
    await expect(page.getByRole("dialog")).toBeVisible()

    await page.locator('[data-test="rest-cancel-button"]').click()

    await expect(page.getByRole("dialog")).toBeHidden()
    // HP unchanged: a long or short rest would have changed it or the temporary HP
    await expect(page.locator('[data-test="current-hp"]')).toHaveText("38")
    await expect(page.locator('[data-test="temp-hp"]')).toHaveText("+5")
  })
})

test.describe("Add Feature dialog", () => {
  // tests/popup-cases.ts lists the feature types so that the visual and accessibility suites cover
  // each one's form. This fails when that list and the dialog's drift apart.
  test("lists every feature type", async ({ page }) => {
    await seedGuest(page, testCharacter)
    await openSheet(page, testCharacter.id, "Features")
    await byName("feature-add-type-open").open(page)
    await expect(page.getByRole("dialog").getByRole("option")).toHaveText(FEATURE_TYPES)
  })
})

// The menu button: at the start of the bar stuck to the top of every page (the stats bar on a sheet)
test.describe("Sidebar menu button", () => {
  type Page = import("@playwright/test").Page
  const trigger = (page: Page) => page.locator('[data-test="sidebar-menu-trigger"]')
  const position = async (page: Page) => {
    await expect(trigger(page)).toBeVisible()
    const { x, y } = (await trigger(page).boundingBox())!
    return { x, y }
  }

  async function scrollDown(page: Page) {
    // The Combat tab is taller than the viewport
    await page.mouse.wheel(0, 600)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200)
  }

  const screens = [
    { name: "a large screen", viewport: { width: 1280, height: 720 } },
    { name: "a phone", viewport: { width: 390, height: 844 } },
  ]
  for (const { name, viewport } of screens) {
    test.describe(`on ${name}`, () => {
      test.use({ viewport })

      test("stays in the stats bar, in place, while the page scrolls", async ({ page }) => {
        await seedGuest(page, testCharacter)
        await openSheet(page, testCharacter.id)
        await expect(page.locator('[data-test="stats-bar"]').locator('[data-test="sidebar-menu-trigger"]')).toBeVisible()
        const before = await position(page)
        await scrollDown(page)
        expect(await position(page)).toEqual(before)
      })

      test("is in the same place on every page", async ({ page }) => {
        await seedGuest(page, testCharacter)
        await openSheet(page, testCharacter.id)
        const onSheet = await position(page)
        await page.goto("/")
        expect(await position(page)).toEqual(onSheet)
        await page.goto("/settings/tabs")
        expect(await position(page)).toEqual(onSheet)
      })

      // The sidebar's close button opens where the menu button is, so the pointer need not move
      test("opens the sidebar, and closes it, with two clicks in the same spot", async ({ page }) => {
        await seedGuest(page, testCharacter)
        await openSheet(page, testCharacter.id)
        const menu = (await trigger(page).boundingBox())!
        const spot = { x: menu.x + menu.width / 2, y: menu.y + menu.height / 2 }

        await page.mouse.click(spot.x, spot.y)
        const sidebar = page.locator('[data-test="sidebar-menu"]')
        await expect(sidebar).toBeVisible()
        await sidebar.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
        expect(await page.locator('[data-test="drawer-close"]').boundingBox()).toEqual(menu)

        await page.mouse.click(spot.x, spot.y)
        await expect(sidebar).toHaveCount(0)
      })
    })
  }

  test("@mobile opens the sidebar, whose Sheet Settings link goes to the open character's settings and back", async ({ page }) => {
    await seedGuest(page, testCharacter)
    await openSheet(page, testCharacter.id)
    await trigger(page).click()
    await page.locator('[data-test="sidebar-sheet-settings-link"]').click()
    await expect(page).toHaveURL(`/character/${testCharacter.id}/settings`)
    await expect(page.getByRole("heading", { level: 1, name: "Sheet Settings" })).toBeVisible()
    await page.locator('[data-test="back-to-character-link"]').click()
    await expect(page).toHaveURL(`/character/${testCharacter.id}`)
  })

  test("@mobile the tab bar's Configure tabs button goes to the tab settings", async ({ page }) => {
    await seedGuest(page, testCharacter)
    await openSheet(page, testCharacter.id)
    await page.locator('[data-test="configure-tabs-button"]').click()
    await expect(page).toHaveURL("/settings/tabs")
  })
})

test.describe("Sidebar menu links", () => {
  const recentLink = (id: string) => `[data-test="sidebar-recent-character-${id}"]`

  test("the current page's link, and only it, is marked on every page", async ({ page }) => {
    await seedGuest(page, [testCharacter, secondCharacter])
    const pages = [
      { path: "/", link: "sidebar-all-characters-link" },
      { path: "/settings/user", link: "sidebar-user-settings-link" },
      { path: `/character/${testCharacter.id}/settings`, link: "sidebar-sheet-settings-link" },
      { path: `/character/${testCharacter.id}`, link: `sidebar-recent-character-${testCharacter.id}` },
    ]
    for (const { path, link } of pages) {
      await page.goto(path)
      const sidebar = await openSidebar(page)
      // The character list loads after the page it is on
      await expect(sidebar.locator(recentLink(secondCharacter.id))).toBeVisible()
      const marked = await sidebar.getByRole("link").evaluateAll((links) =>
        links.filter((el) => el.getAttribute("aria-current") === "page").map((el) => el.getAttribute("data-test")))
      expect(marked, path).toEqual([link])
    }
  })

  test("@mobile a recent character's link opens its sheet, and the last one changed is listed first", async ({ page }) => {
    await seedGuest(page, [testCharacter, secondCharacter])
    await openSheet(page, testCharacter.id)
    await (await openSidebar(page)).locator(recentLink(secondCharacter.id)).click()
    await expect(page).toHaveURL(`/character/${secondCharacter.id}`)
    await expect(page.getByRole("heading", { level: 1, name: secondCharacter.name })).toBeVisible()
    // The sidebar is gone and the sheet usable
    await page.locator('[data-test="toggle-heroic-inspiration"]').click()

    await reload(page)
    const recent = (await openSidebar(page)).getByRole("navigation", { name: "Recent Characters" }).getByRole("link")
    await expect(recent).toHaveText([secondCharacter.name, testCharacter.name])
  })
})
