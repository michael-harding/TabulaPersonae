import type { Feature } from "../../src/lib/character-types"
import { testCharacter } from "../visual/fixtures"
import { openSheet, reload, seedGuest } from "./helpers"
import { test, expect } from "./test"

// A change in one module showing up in the others that are calculated from it. The unit tests
// check each calculation on its own; these check the wiring between modules in the running app.

test.describe("Effects that cross modules", () => {
  test("taking off armour lowers the AC on the sheet and on the character list", async ({ page }) => {
    // testCharacter's stored AC (16) differs from the calculated one, so it loads as a custom
    // value that equipment never changes; this character uses the calculated AC.
    await seedGuest(page, { ...testCharacter, useCalculatedArmorClass: true })
    await openSheet(page, testCharacter.id)
    const ac = page.locator('[data-test="armor-class"]')
    // Leather armour (11) + Dexterity (+4)
    await expect(ac).toHaveText(/\D15$/)

    await page.getByRole("tab", { name: "Inventory" }).click()
    await page.locator('[data-test="equipment-toggle-equipped-eq2"]').click()
    await page.getByRole("tab", { name: "Combat" }).click()
    // Unarmoured: 10 + Dexterity (+4)
    await expect(ac).toHaveText(/\D14$/)

    await page.goto("/")
    await expect(page.getByRole("link", { name: new RegExp(`^${testCharacter.name}`) })).toContainText("AC: 14")
  })

  test("a feature granting a skill proficiency shows on the Skills module", async ({ page }) => {
    await seedGuest(page, testCharacter, { expandSections: true })
    await openSheet(page, testCharacter.id)
    const arcana = page.locator('[data-test="skill-modifier-arcana"]')
    // Intelligence 10 (+0), not proficient
    await expect(arcana).toHaveText("+0")

    await page.getByRole("tab", { name: "Features" }).click()
    await page.locator('[data-test="add-feature-class-feature"]').click()
    const modal = page.getByRole("dialog")
    await page.locator('[data-test="feature-type-select"]').click()
    await page.getByRole("option", { name: "Skill Proficiency" }).click()
    await page.locator('[data-test="feature-name-input"]').fill("Arcane Studies")
    await modal.getByRole("button", { name: "Add skill proficiency" }).click()
    await page.getByRole("menuitem", { name: "Arcana" }).click()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("menu")).toHaveCount(0)
    await modal.getByRole("button", { name: "Save" }).click()
    await expect(modal).toBeHidden()

    await page.getByRole("tab", { name: "Combat" }).click()
    // Proficiency bonus +3
    await expect(arcana).toHaveText("+3")
    await reload(page)
    await expect(arcana).toHaveText("+3")
  })

  test("using a feature that lasts shows it in the stats bar and gives its advantage until a rest ends it", async ({ page }) => {
    const rage: Feature = {
      id: "rage", name: "Rage", description: "", source: "class-feature", featureType: "Action", actionKind: "bonus-action",
      duration: "10 minutes", maxUses: 2, spentUses: 0, rechargeOn: "long-rest", rollAdvantage: ["strength-save"],
    }
    await seedGuest(page, { ...testCharacter, classFeatures: [...(testCharacter.classFeatures ?? []), rage] })
    await openSheet(page, testCharacter.id)
    const card = page.locator('[data-test="action-card-feature-rage"]')
    const pill = page.locator('[data-test="status-duration-rage"]')
    const strengthSave = page.getByRole("group", { name: /^Strength .*advantage/ })
    await expect(card.getByRole("button", { name: "Use Rage" })).toBeVisible()
    await expect(strengthSave).toHaveCount(0)

    // The end button takes focus from the Use button it replaces
    await card.getByRole("button", { name: "Use Rage" }).press("Enter")
    await expect(card.getByRole("button", { name: "End Rage" })).toBeFocused()
    await expect(card.getByRole("button", { name: /^Charge spent/ })).toHaveCount(1)
    await expect(pill).toContainText("Rage")
    await expect(strengthSave).not.toHaveCount(0)
    await reload(page)
    await expect(pill).toContainText("Rage")

    await page.locator('[data-test="take-a-rest-button"]').click()
    await expect(page.locator('[data-test="rest-ending-features"]')).toContainText("Rage")
    await page.locator('[data-test="rest-confirm-button"]').click()
    await expect(pill).toHaveCount(0)
    await expect(strengthSave).toHaveCount(0)
    await expect(card.getByRole("button", { name: "Use Rage" })).toBeEnabled()
  })

  test("a feature set to spend another's uses spends them from its own card", async ({ page }) => {
    const feature = { description: "", source: "class-feature", featureType: "Action" } as const
    const channelDivinity: Feature = { ...feature, id: "cd", name: "Channel Divinity", actionKind: "other", maxUses: 2, spentUses: 1, rechargeOn: "short-rest" }
    const conjureUndead: Feature = { ...feature, id: "undead", name: "Conjure Undead", actionKind: "action", duration: "1 hour" }
    await seedGuest(page, { ...testCharacter, classFeatures: [...(testCharacter.classFeatures ?? []), channelDivinity, conjureUndead] })
    await openSheet(page, testCharacter.id)
    const card = page.locator('[data-test="action-card-feature-undead"]')
    await card.locator('[data-test="action-card-feature-undead-name"]').click()
    await page.locator('[data-test="action-card-feature-undead-expanded-edit-button"]').click()
    await page.locator('[data-test="feature-uses-source-select"]').click()
    await page.getByRole("option", { name: "Channel Divinity" }).click()
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click()
    await expect(page.getByRole("dialog")).toHaveCount(0)

    await expect(card).toContainText("Channel Divinity (1/2)")
    await card.getByRole("button", { name: "Use Conjure Undead" }).click()
    await expect(page.locator('[data-test="status-duration-undead"]')).toContainText("Conjure Undead")
    await card.getByRole("button", { name: "End Conjure Undead" }).click()
    await reload(page)
    await expect(card).toContainText("Channel Divinity (0/2)")
    await expect(card.getByRole("button", { name: "Use Conjure Undead" })).toBeDisabled()
  })

  test("raising Wisdom raises passive Perception on Combat Stats", async ({ page }) => {
    await seedGuest(page, testCharacter)
    await openSheet(page, testCharacter.id)
    const passive = page.locator('[data-test="passive-perception"]')
    // 10 + Wisdom (+3) + expertise in Perception (+6)
    await expect(passive).toHaveText(/\D19$/)

    await page.locator('[data-test="ability-scores-module-edit"]').click()
    await page.locator('[data-test="wisdom-score-input"]').fill("18")
    await page.locator('[data-test="ability-scores-module-save"]').click()

    await expect(passive).toHaveText(/\D20$/)
  })
})
