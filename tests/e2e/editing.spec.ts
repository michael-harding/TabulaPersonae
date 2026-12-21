import { type Locator, type Page } from "@playwright/test"

import { secondCharacter, testCharacter } from "../visual/fixtures"
import { SHEET_COLOR_PRESETS } from "../../src/lib/sheet-color"
import { confirmClick, openSheet, openSheetSettings, openSidebar, reload, seedGuest, storedCharacter } from "./helpers"
import { axeBuilder, finishAnimations, test, expect } from "./test"

// Every change made on the sheet must still be there after a reload. Each scenario changes one
// thing, reloads, and checks both what the sheet shows and what was stored on the device. The
// seed is written once (see seedGuest), so a reload shows only what the app itself saved.

const id = testCharacter.id

async function open(page: Page, tab?: string) {
  await seedGuest(page, testCharacter, { expandSections: true })
  await openSheet(page, id, tab)
}

/** An action's card: action-card-<kind>-<id> (see actions-module.tsx). */
const actionCard = (page: Page, hook: string): Locator => page.locator(`[data-test="action-card-${hook}"]`)

/** The Edit button of a module, then its Save button once the edits are made. */
const edit = (page: Page, module: string) => page.locator(`[data-test="${module}-edit"]`).click()
const save = (page: Page, module: string) => page.locator(`[data-test="${module}-save"]`).click()

test.describe("Combat tab", () => {
  test("@mobile current HP", async ({ page }) => {
    await open(page)
    // testCharacter starts at 38/44
    await page.locator('[data-test="hp-increase-button"]').click()
    await expect(page.locator('[data-test="current-hp"]')).toHaveText("39")

    await reload(page)
    await expect(page.locator('[data-test="current-hp"]')).toHaveText("39")
    expect((await storedCharacter(page, id)).hitPoints.current).toBe(39)
  })

  test("temporary HP is used up before current HP", async ({ page }) => {
    await open(page)
    // testCharacter has 5 temporary HP, which the first point of damage comes off
    await page.locator('[data-test="hp-decrease-button"]').click()
    await expect(page.locator('[data-test="temp-hp"]')).toHaveText("+4")

    await reload(page)
    await expect(page.locator('[data-test="temp-hp"]')).toHaveText("+4")
    await expect(page.locator('[data-test="current-hp"]')).toHaveText("38")
    expect((await storedCharacter(page, id)).hitPoints).toMatchObject({ current: 38, temporary: 4 })
  })

  test("@mobile adding and removing a condition", async ({ page }) => {
    await open(page)
    await page.locator('[data-test="condition-add"]').click()
    await page.getByRole("menuitem", { name: "Poisoned" }).click()
    await expect(page.locator('[data-test="condition-remove-Poisoned"]')).toBeVisible()

    await reload(page)
    await expect(page.locator('[data-test="condition-remove-Poisoned"]')).toBeVisible()
    expect((await storedCharacter(page, id)).conditions).toContain("Poisoned")

    await page.locator('[data-test="condition-remove-Poisoned"]').click()
    await reload(page)
    await expect(page.locator('[data-test="condition-remove-Poisoned"]')).toHaveCount(0)
    expect((await storedCharacter(page, id)).conditions ?? []).not.toContain("Poisoned")
  })

  test("@mobile exhaustion and its level", async ({ page }) => {
    await open(page)
    await page.locator('[data-test="condition-add"]').click()
    await page.getByRole("menuitem", { name: "Exhaustion" }).click()
    await page.keyboard.press("Escape")
    await expect(page.locator('[data-test="condition-remove-Exhaustion"]')).toHaveText(/Exhaustion 1/)
    await page.locator('[data-test="exhaustion-level-increase"]').click()
    await page.locator('[data-test="exhaustion-level-increase"]').click()

    await reload(page)
    await expect(page.locator('[data-test="condition-remove-Exhaustion"]')).toHaveText(/Exhaustion 3/)
    // testCharacter is a 2024 character
    await expect(page.locator('[data-test="exhaustion-effects"]')).toContainText("d20 Tests −6")
    const stored = await storedCharacter(page, id)
    expect(stored.exhaustionLevel).toBe(3)
    expect(stored.conditions ?? []).not.toContain("Exhaustion")
  })

  test("Heroic Inspiration", async ({ page }) => {
    await open(page)
    const toggle = page.locator('[data-test="toggle-heroic-inspiration"]')
    await expect(toggle).toHaveAttribute("aria-pressed", "false")
    await toggle.click()

    await reload(page)
    await expect(toggle).toHaveAttribute("aria-pressed", "true")
    expect((await storedCharacter(page, id)).heroicInspiration).toBe(true)
  })

  test("an ability score, and the save and skills that depend on it", async ({ page }) => {
    await open(page)
    const wisdomSave = page.locator('[data-test="saving-throw-modifier-wisdom"]')
    const insight = page.locator('[data-test="skill-modifier-insight"]')
    // Wisdom 16 (+3); proficient Wisdom save at proficiency bonus +3; Insight not proficient
    await expect(wisdomSave).toHaveText("+6")
    await expect(insight).toHaveText("+3")

    await edit(page, "ability-scores-module")
    await page.locator('[data-test="wisdom-score-input"]').fill("18")
    await save(page, "ability-scores-module")
    // The value is shown with its modifier, e.g. "18+4"
    await expect(page.locator('[data-test="wisdom-score-value"]')).toHaveText(/^18/)

    await reload(page)
    await expect(page.locator('[data-test="wisdom-score-value"]')).toHaveText(/^18/)
    await expect(wisdomSave).toHaveText("+7")
    await expect(insight).toHaveText("+4")
    expect((await storedCharacter(page, id)).abilityScores.wisdom).toBe(18)
  })

  test("skill proficiency and expertise", async ({ page }) => {
    await open(page)
    const arcana = page.locator('[data-test="skill-modifier-arcana"]')
    // Intelligence 10 (+0), not proficient
    await expect(arcana).toHaveText("+0")

    await edit(page, "skills-proficiencies-module")
    await page.locator('[data-test="skill-proficient-arcana"]').click()
    await page.locator('[data-test="skill-expertise-arcana"]').click()
    await save(page, "skills-proficiencies-module")

    await reload(page)
    // Expertise doubles the proficiency bonus of +3
    await expect(arcana).toHaveText("+6")
    expect((await storedCharacter(page, id)).skills.arcana).toEqual({ proficient: true, expertise: true })
  })

  test("@mobile adding an action as a feature, and renaming it from its card", async ({ page }) => {
    await open(page)
    await page.locator('[data-test="actions-module-edit"]').click()
    await page.locator('[data-test="add-action-button"]').click()
    await page.getByRole("menuitem", { name: "Class Feature" }).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog.locator('[data-test="feature-action-kind-select"]')).toHaveText("Action")
    await expect(dialog.locator('[data-test="feature-name-input"]')).toHaveValue("")
    await dialog.locator('[data-test="feature-name-input"]').fill("Shove")
    await dialog.getByRole("button", { name: "Save" }).click()
    await expect(dialog).toBeHidden()

    // It's saved at once, without saving the module
    await reload(page)
    const shove = (await storedCharacter(page, id)).classFeatures?.find((feature) => feature.name === "Shove")
    expect(shove).toMatchObject({ featureType: "Action", actionKind: "action" })
    const card = actionCard(page, `feature-${shove!.id}`)
    await expect(card).toContainText("Shove")

    // Edit is in the card's expanded view, which opens over the card
    await card.getByRole("button", { name: "Shove" }).click()
    await page.getByRole("button", { name: "Edit Shove" }).click()
    await dialog.locator('[data-test="feature-name-input"]').fill("Grapple")
    await dialog.getByRole("button", { name: "Save" }).click()
    await reload(page)
    await expect(card).toContainText("Grapple")
    await expect(card).not.toContainText("Shove")
  })

  test("adding a reaction spell and a weapon from the Actions module", async ({ page }) => {
    await open(page)
    await page.locator('[data-test="actions-module-edit"]').click()
    const dialog = page.getByRole("dialog")

    // From the keyboard, which must land in the form and come back to the Add button
    const addReaction = page.locator('[data-test="add-reaction-button"]')
    await addReaction.focus()
    await page.keyboard.press("Enter")
    await page.getByRole("menuitem", { name: "Spell" }).press("Enter")
    await expect(dialog.locator('[data-test="spell-casting-time-combobox"]')).toHaveValue("1 reaction")
    await expect(dialog.locator(":focus")).toHaveCount(1)
    await dialog.locator('[data-test="spell-name"]').fill("Shield")
    await dialog.getByLabel("Trigger").fill("When you are hit by an attack roll")
    await dialog.locator('[data-test="spell-form-submit"]').click()
    await expect(dialog).toBeHidden()
    await expect(addReaction).toBeFocused()

    await page.locator('[data-test="add-action-button"]').click()
    await page.getByRole("menuitem", { name: "Item" }).click()
    await dialog.locator('[data-test="item-name"]').fill("Whip")
    await dialog.locator('[data-test="item-type"]').click()
    await page.getByRole("option", { name: "Weapon" }).click()
    await dialog.getByRole("button", { name: "Add Item" }).click()
    await expect(dialog).toBeHidden()

    await reload(page)
    const stored = await storedCharacter(page, id)
    const shield = stored.spells.find((spell) => spell.name === "Shield")
    const whip = stored.equipment.find((item) => item.name === "Whip")
    expect(shield).toMatchObject({ castingTime: "1 reaction", trigger: "When you are hit by an attack roll", prepared: true })
    expect(whip).toMatchObject({ type: "weapon", actionKind: "action", equipped: true })
    await expect(actionCard(page, `reaction-spell-${shield!.id}`)).toContainText("Trigger: When you are hit by an attack roll")
    await expect(actionCard(page, `weapon-${whip!.id}`)).toBeVisible()
  })

  test("restoring a use of a limited-use action", async ({ page }) => {
    await open(page)
    // All 3 uses of Speak with Animals are spent
    await actionCard(page, "feature-oa1").getByRole("button", { name: "Charge spent (click to restore)" }).first().click()

    await reload(page)
    await expect(actionCard(page, "feature-oa1").getByRole("button", { name: "Charge available (click to use)" })).toHaveCount(1)
    expect((await storedCharacter(page, id)).classFeatures?.find((feature) => feature.name === "Speak with Animals")?.spentUses).toBe(2)
  })

  test("@mobile casting a spell with a chosen higher slot", async ({ page }) => {
    await open(page)
    // Ensnaring Strike is 1st level; testCharacter has 2nd-level slots, none spent
    const card = actionCard(page, "bonus-spell-sp2")
    await card.getByRole("combobox", { name: "Cast Ensnaring Strike using" }).click()
    await page.getByRole("option", { name: "2nd" }).click()
    await card.getByRole("button", { name: "Cast Ensnaring Strike" }).click()
    // The choice is for that cast only
    await expect(card.getByRole("combobox", { name: "Cast Ensnaring Strike using" })).toHaveText("1st")

    await reload(page)
    expect((await storedCharacter(page, id)).spentSpellSlots).toEqual({ ...testCharacter.spentSpellSlots, 2: 1 })
  })
})

test.describe("Spells tab", () => {
  test("adding, editing and deleting a spell", async ({ page }) => {
    await open(page, "Spells")
    await page.locator('[data-test="add-spell-button"]').click()
    await page.locator('[data-test="spell-name"]').fill("Cure Wounds")
    await page.locator('[data-test="spell-form-submit"]').click()

    await reload(page, "Spells")
    const added = (await storedCharacter(page, id)).spells.find((s) => s.name === "Cure Wounds")
    expect(added).toBeDefined()
    await expect(page.locator(`[data-test="spell-name-${added!.id}"]`)).toBeVisible()

    await page.locator(`[data-test="edit-spell-${added!.id}"]`).click()
    await page.locator('[data-test="spell-name"]').fill("Healing Word")
    await page.locator('[data-test="spell-form-submit"]').click()
    await reload(page, "Spells")
    await expect(page.locator(`[data-test="spell-name-${added!.id}"]`)).toHaveText("Healing Word")

    await confirmClick(page.locator(`[data-test="delete-spell-${added!.id}"]`))
    await reload(page, "Spells")
    await expect(page.locator(`[data-test="spell-name-${added!.id}"]`)).toHaveCount(0)
    expect((await storedCharacter(page, id)).spells.map((s) => s.id)).not.toContain(added!.id)
  })

  test("using a spell slot", async ({ page }) => {
    await open(page, "Spells")
    // Level 1: 4 slots, 1 already used
    await page.getByLabel("Available slot (click to use)").first().click()

    await reload(page, "Spells")
    await expect(page.getByLabel("Used slot (click to restore)")).toHaveCount(2)
    expect((await storedCharacter(page, id)).spentSpellSlots).toEqual({ 1: 2 })
  })

  // Spell slots are the Spellcasting class feature's: Edit Slots opens its form
  test("changing the number of spell slots", async ({ page }) => {
    await open(page, "Spells")
    await page.locator('[data-test="edit-spell-slots-button"]').click()
    const dialog = page.getByRole("dialog")
    // testCharacter is level 5: its slots come from the feature's level 5 row, the third
    await expect(dialog.locator('[data-test="level-effect-2-level-input"]')).toHaveValue("5")
    await dialog.locator('[data-test="level-effect-2-spell-slots-3"]').fill("2")
    await dialog.locator('[data-test="level-effect-2-spell-slots-3"]').blur()
    await dialog.getByRole("button", { name: "Save" }).click()
    await expect(dialog).toBeHidden()

    await reload(page, "Spells")
    await expect(page.locator('[data-test="spell-slot-level-3"]').getByLabel("Available slot (click to use)")).toHaveCount(2)
    const feature = (await storedCharacter(page, id)).classFeatures?.find((f) => f.id === "cf5")
    expect(feature?.levelEffects?.[2]).toEqual({ level: 5, effects: { spellcastingAbility: "wisdom", spellSlots: { 1: 4, 2: 2, 3: 2 } } })
  })
})

test.describe("Features tab", () => {
  test("adding and deleting a class feature", async ({ page }) => {
    await open(page, "Features")
    await page.locator('[data-test="add-feature-class-feature"]').click()
    // The Name field appears once a type is picked
    await page.locator('[data-test="feature-type-select"]').click()
    await page.getByRole("option", { name: "Skill Proficiency" }).click()
    await page.locator('[data-test="feature-name-input"]').fill("Primeval Awareness")
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click()

    await reload(page, "Features")
    const added = (await storedCharacter(page, id)).classFeatures?.find((f) => f.name === "Primeval Awareness")
    expect(added).toBeDefined()
    await expect(page.getByText("Primeval Awareness")).toBeVisible()

    await confirmClick(page.locator(`[data-test="feature-delete-${added!.id}"]`))
    await reload(page, "Features")
    await expect(page.getByText("Primeval Awareness")).toHaveCount(0)
    expect((await storedCharacter(page, id)).classFeatures?.map((f) => f.id)).not.toContain(added!.id)
  })
})

test.describe("Inventory tab", () => {
  test("adding, editing and deleting an item", async ({ page }) => {
    await open(page, "Inventory")
    await page.locator('[data-test="add-equipment-button"]').click()
    await page.locator('[data-test="item-name"]').fill("Rope (50 ft)")
    await page.locator('[data-test="equipment-modal-submit"]').click()

    await reload(page, "Inventory")
    const added = (await storedCharacter(page, id)).equipment.find((e) => e.name === "Rope (50 ft)")
    expect(added).toBeDefined()
    await expect(page.locator(`[data-test="equipment-item-name-${added!.id}"]`)).toBeVisible()

    await page.locator(`[data-test="equipment-edit-${added!.id}"]`).click()
    await page.locator('[data-test="item-name"]').fill("Silk Rope (50 ft)")
    await page.locator('[data-test="equipment-modal-submit"]').click()
    await reload(page, "Inventory")
    await expect(page.locator(`[data-test="equipment-item-name-${added!.id}"]`)).toHaveText("Silk Rope (50 ft)")

    await confirmClick(page.locator(`[data-test="equipment-delete-${added!.id}"]`))
    await reload(page, "Inventory")
    await expect(page.locator(`[data-test="equipment-item-name-${added!.id}"]`)).toHaveCount(0)
    expect((await storedCharacter(page, id)).equipment.map((e) => e.id)).not.toContain(added!.id)
  })

  test("equipping and attuning", async ({ page }) => {
    await open(page, "Inventory")
    // The Shortsword starts equipped; the Ring of Protection starts attuned
    await page.locator('[data-test="equipment-toggle-equipped-eq4"]').click()
    await page.locator('[data-test="magic-item-toggle-attuned-mi1"]').click()

    await reload(page, "Inventory")
    const { equipment } = await storedCharacter(page, id)
    expect(equipment.find((e) => e.id === "eq4")?.equipped).toBe(false)
    expect(equipment.find((e) => e.id === "mi1")?.attuned).toBe(false)
  })

  test("currency", async ({ page }) => {
    await open(page, "Inventory")
    const gold = page.getByRole("spinbutton", { name: "GP currency" })
    await gold.fill("123")
    await gold.blur()

    await reload(page, "Inventory")
    await expect(gold).toHaveValue("123")
    expect((await storedCharacter(page, id)).coins?.gp).toBe(123)
  })
})

test.describe("Character tab", () => {
  test("@mobile the character's name", async ({ page }) => {
    await open(page, "Character")
    await edit(page, "character-basic-info-module")
    await page.getByLabel(/character name/i).fill("Zara Brightbow")
    await save(page, "character-basic-info-module")
    await expect(page.getByRole("heading", { name: "Zara Brightbow" })).toBeVisible()

    await reload(page)
    await expect(page.getByRole("heading", { name: "Zara Brightbow" })).toBeVisible()
    expect((await storedCharacter(page, id)).name).toBe("Zara Brightbow")
  })

  test("notes", async ({ page }) => {
    await open(page, "Character")
    await edit(page, "character-notes-module")
    await page.getByLabel("Additional Notes", { exact: true }).fill("Owes the ferryman two silver.")
    await save(page, "character-notes-module")

    await reload(page, "Character")
    await expect(page.getByText("Owes the ferryman two silver.")).toBeVisible()
    expect((await storedCharacter(page, id)).notes).toBe("Owes the ferryman two silver.")
  })

  // On Sheet Settings, beside the sheet colour. The background picks the sheet's theme, so a dark
  // one shows the dark theme in the chromium project, which is otherwise light.
  test("sheet background", async ({ page }) => {
    await seedGuest(page, testCharacter)
    await openSheetSettings(page, id)
    await page.locator('[data-test="sheet-background-preset-dark-brown"]').click()
    await expect(page.locator("html")).toHaveClass(/\bdark\b/)

    await reload(page)
    expect((await storedCharacter(page, id)).sheetBackground).toBe("#180f08")
    await expect(page.locator("html")).toHaveClass(/\bdark\b/)
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(24, 15, 8)")

    await page.locator('[data-test="sheet-background-custom-input"]').fill("#336699")
    await reload(page)
    expect((await storedCharacter(page, id)).sheetBackground).toBe("#336699")

    // Reset returns the sheet to the theme's own background
    await page.locator('[data-test="sheet-background-reset-button"]').click()
    await reload(page)
    expect((await storedCharacter(page, id)).sheetBackground).toBeUndefined()
    expect(await page.evaluate(() => document.body.style.getPropertyValue("--background"))).toBe("")
  })

  // On Sheet Settings, not on a tab
  test("sheet colour and edition", async ({ page }) => {
    await seedGuest(page, testCharacter)
    await openSheetSettings(page, id)
    await page.locator('[data-test="sheet-color-preset-purple"]').click()
    // The edition switch is a checkbox labelled by both editions; 2024 is the checked side
    await page.locator('[data-test="switch-button-sheet-settings-edition-switch"]').uncheck({ force: true })

    await reload(page)
    const stored = await storedCharacter(page, id)
    expect(stored.sheetColor).toBe("#8b5cf6")
    expect(stored.edition).toBe("2014")

    // Reset returns the sheet to the theme's own colour
    await page.locator('[data-test="sheet-color-reset-button"]').click()
    await reload(page)
    expect((await storedCharacter(page, id)).sheetColor).toBeUndefined()
  })

  // Each preset sheet colour has a shade readable on the theme (src/lib/sheet-color.ts). Checked
  // in both themes by the chromium and chromium-dark projects, on Sheet Settings where it is chosen
  // and on every tab. A custom colour is used as picked, and its contrast is the player's to keep.
  const sheetColours = SHEET_COLOR_PRESETS.map(({ name }) => ({ name, choose: (page: Page) => page.locator(`[data-test="sheet-color-preset-${name.toLowerCase().replace(/\s+/g, "-")}"]`).click() }))
  for (const { name, choose } of sheetColours) {
    test(`sheet colour ${name} keeps the sheet's text readable`, async ({ page }) => {
      await seedGuest(page, testCharacter, { expandSections: true })
      await openSheetSettings(page, id)
      await choose(page)
      await expect(page.locator("[data-sheet-color]")).toHaveCount(1)
      await finishAnimations(page)
      const settings = await axeBuilder(page).withRules(["color-contrast"]).analyze()
      expect(settings.violations, "Sheet Settings").toEqual([])
      await page.locator('[data-test="back-to-character-link"]').click()
      await expect(page.getByRole("tab").first()).toBeVisible()
      for (const tab of ["Character", "Combat", "Spells", "Features", "Inventory"]) {
        await page.getByRole("tab", { name: tab }).click()
        await finishAnimations(page)
        const results = await axeBuilder(page).withRules(["color-contrast"]).analyze()
        expect(results.violations, `${tab} tab`).toEqual([])
      }
    })
  }
})

// Leaving a tab or the sheet unmounts its modules, so the sheet asks what to do with their unsaved
// changes first
test.describe("Unsaved changes on leaving a tab or the sheet", () => {
  const unsavedDialog = (page: Page) => page.getByRole("dialog", { name: "Unsaved Changes" })

  // Typed straight into a number field and then a tab clicked: the field has the number in its
  // form only once it loses focus, and a mouse selects the tab before then
  test("@mobile Save keeps a number still being typed, then leaves the tab", async ({ page }) => {
    await open(page)
    await edit(page, "ability-scores-module")
    await page.locator('[data-test="wisdom-score-input"]').fill("18")
    await page.getByRole("tab", { name: "Spells" }).click()
    await expect(unsavedDialog(page)).toBeVisible()
    await expect(page.getByRole("tab", { name: "Combat", includeHidden: true })).toHaveAttribute("aria-selected", "true")

    await unsavedDialog(page).getByRole("button", { name: "Save Changes" }).click()
    await expect(page.getByRole("tab", { name: "Spells" })).toHaveAttribute("aria-selected", "true")

    await reload(page)
    await expect(page.locator('[data-test="wisdom-score-value"]')).toHaveText(/^18/)
    expect((await storedCharacter(page, id)).abilityScores.wisdom).toBe(18)
  })

  test("Discard leaves the tab with nothing saved", async ({ page }) => {
    await open(page, "Character")
    await edit(page, "character-notes-module")
    await page.getByLabel("Additional Notes", { exact: true }).fill("Owes the ferryman two silver.")
    await page.getByRole("tab", { name: "Combat" }).click()

    await unsavedDialog(page).getByRole("button", { name: "Discard Changes" }).click()
    await expect(page.getByRole("tab", { name: "Combat" })).toHaveAttribute("aria-selected", "true")
    await page.getByRole("tab", { name: "Character" }).click()
    await expect(page.getByText("Owes the ferryman two silver.")).toHaveCount(0)
    expect((await storedCharacter(page, id)).notes).toBe(testCharacter.notes)
  })

  test("Cancel stays on the tab with the changes still in the form", async ({ page }) => {
    await open(page, "Character")
    await edit(page, "character-notes-module")
    await page.getByLabel("Additional Notes", { exact: true }).fill("Owes the ferryman two silver.")
    await page.getByRole("tab", { name: "Combat" }).click()

    await unsavedDialog(page).getByRole("button", { name: "Cancel" }).click()
    await expect(unsavedDialog(page)).toBeHidden()
    await expect(page.getByRole("tab", { name: "Character" })).toHaveAttribute("aria-selected", "true")
    await expect(page.getByLabel("Additional Notes", { exact: true })).toHaveText("Owes the ferryman two silver.")
  })

  test("leaving the sheet by a link asks first, and goes once the changes are discarded", async ({ page }) => {
    await open(page, "Character")
    await edit(page, "character-notes-module")
    await page.getByLabel("Additional Notes", { exact: true }).fill("Owes the ferryman two silver.")
    const sidebar = await openSidebar(page)
    await sidebar.locator('[data-test="sidebar-all-characters-link"]').click()
    await expect(unsavedDialog(page)).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`/character/${id}$`))

    await unsavedDialog(page).getByRole("button", { name: "Discard Changes" }).click()
    await expect(page).toHaveURL(/\/$/)
    expect((await storedCharacter(page, id)).notes).toBe(testCharacter.notes)
  })

  test("another character's link asks first, but the open character's only closes the sidebar", async ({ page }) => {
    await seedGuest(page, [testCharacter, secondCharacter])
    await openSheet(page, id, "Character")
    await edit(page, "character-notes-module")
    await page.getByLabel("Additional Notes", { exact: true }).fill("Owes the ferryman two silver.")

    await (await openSidebar(page)).locator(`[data-test="sidebar-recent-character-${id}"]`).click()
    await expect(page.locator('[data-test="sidebar-menu"]')).toHaveCount(0)
    await expect(unsavedDialog(page)).toHaveCount(0)
    await expect(page.getByLabel("Additional Notes", { exact: true })).toHaveText("Owes the ferryman two silver.")

    await (await openSidebar(page)).locator(`[data-test="sidebar-recent-character-${secondCharacter.id}"]`).click()
    await unsavedDialog(page).getByRole("button", { name: "Save Changes" }).click()
    await expect(page).toHaveURL(`/character/${secondCharacter.id}`)
    await expect(page.getByRole("heading", { level: 1, name: secondCharacter.name })).toBeVisible()
    expect((await storedCharacter(page, id)).notes).toBe("Owes the ferryman two silver.")
  })

  test("the browser's Forward asks first, and goes once the changes are saved", async ({ page }) => {
    await open(page)
    await page.locator('[data-test="configure-tabs-button"]').click()
    await expect(page).toHaveURL(/\/settings\/tabs$/)
    await page.goBack()
    await edit(page, "ability-scores-module")
    await page.locator('[data-test="wisdom-score-input"]').fill("18")

    await page.evaluate(() => history.forward())
    await expect(unsavedDialog(page)).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`/character/${id}$`))

    await unsavedDialog(page).getByRole("button", { name: "Save Changes" }).click()
    await expect(page).toHaveURL(/\/settings\/tabs$/)
    expect((await storedCharacter(page, id)).abilityScores.wisdom).toBe(18)
  })

  // The browser allows only its own prompt here, which can't offer to save
  test("closing the page has the browser ask first, and staying keeps the changes", async ({ page }) => {
    await open(page)
    await edit(page, "ability-scores-module")
    await page.locator('[data-test="wisdom-score-input"]').fill("18")
    const dialog = page.waitForEvent("dialog")
    await page.close({ runBeforeUnload: true })
    const prompt = await dialog
    expect(prompt.type()).toBe("beforeunload")
    // Staying keeps the page, and the form, as they were
    await prompt.dismiss()
    await expect(page.locator('[data-test="wisdom-score-input"]')).toHaveValue("18")
  })
})
