import { test, expect } from "@playwright/test"

import { testCharacter } from "./fixtures"
import { openSheet, parkPointer, PHONE } from "./helpers"
import { HIGHLIGHT_URL, PORTRAIT_URL, stubImages, waitForImages } from "./images"

// Each screenshot is scoped to one element of the character sheet, in a state the full-page
// baselines in pages.spec.ts don't show: edit mode, an empty module, or a character state other
// than the fixtures' (TESTING.md "Visual Regression Coverage"). A module in view mode with the
// fixture character is in those full-page baselines, so it has no crop here.

// Tall enough that each module fits without scrolling. Scrolled, its title would slide under the
// sticky stats bar, which would then cover the top of the screenshot.
test.use({ viewport: { width: 1280, height: 2000 } })

test.describe("CombatStatsModule component", () => {
  test("edit mode", async ({ page }) => {
    await openSheet(page, testCharacter)
    const card = page.locator('[data-test="combat-stats-module"]')
    await card.getByRole("button", { name: "Edit", exact: true }).click()
    await parkPointer(page)
    await expect(card).toHaveScreenshot("combat-stats-edit.png")
  })
})

test.describe("AbilityScoresModule component", () => {
  test("edit mode", async ({ page }) => {
    await openSheet(page, testCharacter)
    const card = page.locator('[data-test="ability-scores-module"]')
    await card.getByRole("button", { name: "Edit", exact: true }).click()
    await parkPointer(page)
    await expect(card).toHaveScreenshot("ability-scores-edit.png")
  })
})

// The stats bar's HP bar. The fixture characters are at 38/44 and 0 HP, which the full-page
// baselines show.
test.describe("HpProgressBar component", () => {
  for (const [name, current] of [["full", 44], ["half", 22]] as const) {
    test(`${name} HP`, async ({ page }) => {
      await openSheet(page, { ...testCharacter, hitPoints: { current, maximum: 44, temporary: 0 } })
      await expect(page.locator(".sticky.top-0")).toHaveScreenshot(`hp-bar-${name}.png`)
    })
  }
})

test.describe("SkillsProficienciesModule component", () => {
  test("edit mode", async ({ page }) => {
    await openSheet(page, testCharacter)
    const card = page.locator('[data-test="skills-proficiencies-module"]')
    await card.getByRole("button", { name: "Edit", exact: true }).click()
    await expect(card).toHaveScreenshot("skills-proficiencies-edit.png")
  })
})

const withImages = { ...testCharacter, id: "images-char", highlightImageUrl: HIGHLIGHT_URL, portraitUrl: PORTRAIT_URL, portraitShape: "round" as const }

test.describe("CharacterNotesModule component", () => {
  test("empty notes", async ({ page }) => {
    const emptyChar = {
      ...testCharacter,
      id: "empty-notes-char",
      personalityTraits: "",
      ideals: "",
      bonds: "",
      flaws: "",
      backstory: "",
      notes: "",
    }
    await openSheet(page, emptyChar, { tab: "Character" })
    await expect(page.locator('[data-test="character-notes-module"]')).toHaveScreenshot("character-notes-empty.png")
  })

  test("edit mode", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 2400 })
    await stubImages(page)
    await openSheet(page, withImages, { tab: "Character" })
    const card = page.locator('[data-test="character-notes-module"]')
    await card.getByRole("button", { name: "Edit", exact: true }).click()
    await waitForImages(page)
    await expect(card).toHaveScreenshot("character-notes-edit.png")
  })

  test("highlight image and round portrait", async ({ page }) => {
    await stubImages(page)
    await openSheet(page, withImages, { tab: "Character" })
    await waitForImages(page)
    await expect(page.locator('[data-test="character-notes-module"]')).toHaveScreenshot("character-notes-images.png")
  })

  test("square portrait at phone width", async ({ page }) => {
    await page.setViewportSize({ width: PHONE.width, height: 2000 })
    await stubImages(page)
    await openSheet(page, { ...withImages, portraitShape: "square" }, { tab: "Character" })
    await waitForImages(page)
    await expect(page.locator('[data-test="character-notes-module"]')).toHaveScreenshot("character-notes-images-phone.png")
  })
})

test.describe("Character portrait elsewhere", () => {
  test("sheet header", async ({ page }) => {
    await stubImages(page)
    await openSheet(page, withImages)
    await waitForImages(page)
    await expect(page.locator('[data-test="character-header"]')).toHaveScreenshot("sheet-header-portrait.png")
  })

  test("character card", async ({ page }) => {
    await stubImages(page)
    await page.addInitScript((char) => {
      localStorage.setItem("dnd-characters", JSON.stringify([char]))
      localStorage.setItem("dnd-skip-auth", "true")
    }, withImages)
    await page.goto("/")
    await page.waitForLoadState("networkidle")
    await waitForImages(page)
    await expect(page.locator(`[data-test="character-card-${withImages.id}"]`)).toHaveScreenshot("character-card-portrait.png")
  })
})

test.describe("CharacterBasicInfoModule component", () => {
  test("edit mode", async ({ page }) => {
    await openSheet(page, testCharacter, { tab: "Character" })
    const card = page.locator('[data-test="character-basic-info-module"]')
    await card.getByRole("button", { name: "Edit", exact: true }).click()
    await expect(card).toHaveScreenshot("character-basic-info-edit.png")
  })
})

// Concentrating on Ensnaring Strike, with Pass without Trace as a spell lasting without concentration
const spellsInEffect = {
  ...testCharacter,
  spells: testCharacter.spells.map((spell) => (spell.id === "sp3" ? { ...spell, concentration: false } : spell)),
  activeSpellIds: ["sp2", "sp3"],
}

test.describe("Spells in effect", () => {
  for (const theme of ["light", "dark"] as const) {
    test(`stats bar pills — ${theme}`, async ({ page }) => {
      await openSheet(page, spellsInEffect, { theme })
      await expect(page.locator('[data-test="stats-bar"]')).toHaveScreenshot(`stats-bar-spells-in-effect-${theme}.png`)
    })
  }

  test("action card with its end button", async ({ page }) => {
    await openSheet(page, spellsInEffect, { tab: "Combat" })
    await expect(page.locator('[data-test="action-card-bonus-spell-sp2"]')).toHaveScreenshot("action-card-spell-in-effect.png")
  })
})

// A feature that lasts, with one use spent and giving advantage on a save while in effect
const lastingFeature = {
  ...testCharacter,
  classFeatures: testCharacter.classFeatures?.map((feature) => (feature.id === "cf3"
    ? { ...feature, name: "Rage", duration: "10 minutes", maxUses: 3, spentUses: 1, rollAdvantage: ["strength-save" as const] }
    : feature)),
}

test.describe("Features that last", () => {
  for (const [state, activeFeatureIds] of [["ready", []], ["in-effect", ["cf3"]]] as const) {
    test(`action card — ${state}`, async ({ page }) => {
      await openSheet(page, { ...lastingFeature, activeFeatureIds: [...activeFeatureIds] }, { tab: "Combat" })
      await expect(page.locator('[data-test="action-card-feature-cf3"]')).toHaveScreenshot(`action-card-feature-${state}.png`)
    })
  }

  test("action card — spending another feature's uses", async ({ page }) => {
    const channelDivinity = { id: "cd", name: "Channel Divinity", description: "", source: "class-feature" as const, featureType: "Action" as const, actionKind: "other" as const, maxUses: 2, spentUses: 1 }
    const classFeatures = [
      ...(lastingFeature.classFeatures ?? []).map((feature) => (feature.id === "cf3"
        ? { ...feature, name: "Conjure Undead", duration: "1 hour", maxUses: undefined, spentUses: undefined, usesFromFeatureId: "cd" }
        : feature)),
      channelDivinity,
    ]
    await openSheet(page, { ...testCharacter, classFeatures }, { tab: "Combat" })
    await expect(page.locator('[data-test="action-card-feature-cf3"]')).toHaveScreenshot("action-card-feature-uses-source.png")
  })
})

test.describe("ActionsModule component", () => {
  test("edit mode", async ({ page }) => {
    await openSheet(page, testCharacter, { tab: "Combat" })
    const card = page.locator('[data-test="actions-module"]')
    await card.locator('[data-test="actions-module-edit"]').click()
    await parkPointer(page)
    await expect(card).toHaveScreenshot("actions-module-edit.png")
  })
})

test.describe("SpellsModule component", () => {
  test("edit mode", async ({ page }) => {
    await openSheet(page, testCharacter, { tab: "Spells" })
    const card = page.locator('[data-test="spells-module"]')
    await card.locator('[data-test="spells-module-edit"]').click()
    await parkPointer(page)
    await expect(card).toHaveScreenshot("spells-module-edit.png")
  })
})

test.describe("SearchInput component", () => {
  test("with text to clear", async ({ page }) => {
    await openSheet(page, testCharacter, { tab: "Inventory" })
    await page.locator('[data-test="equipment-search-input"]').fill("ring")
    await page.locator('[data-test="equipment-search-input"]').blur()
    await expect(page.locator('[data-test="equipment-search-input-field"]')).toHaveScreenshot("search-input-with-text.png")
  })
})
