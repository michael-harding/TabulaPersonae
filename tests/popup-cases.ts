import { expect, type Locator, type Page } from "@playwright/test"

import type { Character } from "../src/lib/character-types"
import { testCharacter, withHitPointsMode } from "./visual/fixtures"

// Every modal and every popup above the page, and how to open it. The test suites share this one
// list, so that none of them can miss one.

const click = (page: Page, dataTest: string) => page.locator(`[data-test="${dataTest}"]`).click()
const dialog = (page: Page) => page.getByRole("dialog")

/** Opens a feature's edit form by its Edit button, which is named after the feature. */
const editFeature = (page: Page, name: string) => page.getByRole("button", { name: `Edit ${name}`, exact: true }).click()

async function openFeatureType(page: Page) {
  await click(page, "add-feature-class-feature")
  await dialog(page).locator('[data-test="feature-type-select"]').click()
}

/** Opens a form from the Reactions section: the Actions module shows its Add buttons only in edit mode. */
export async function addReaction(page: Page, choice: "class-feature" | "spell" = "class-feature") {
  await click(page, "actions-module-edit")
  await click(page, "add-reaction-button")
  await click(page, `add-reaction-button-${choice}`)
  // The form opens once the menu has closed
  await expect(dialog(page)).toBeVisible()
}

async function openLevelUp(page: Page) {
  await click(page, "character-basic-info-module-edit")
  await click(page, "level-up-button")
}

/** Changes a value in a module's edit form, then tries to leave the tab: the sheet asks first. */
export async function leaveTabWithUnsavedChanges(page: Page) {
  await click(page, "ability-scores-module-edit")
  await page.locator('[data-test="strength-score-input"]').fill("16")
  await page.getByRole("tab", { name: "Spells" }).click()
}

export interface ModalCase {
  name: string
  tab?: string
  /** Defaults to testCharacter. */
  character?: Character
  open: (page: Page) => Promise<void>
  /**
   * The modal whose visual baseline also shows this one, because the two have the same layout
   * (TESTING.md §9). The visual suite takes no screenshot of a covered modal; the other suites
   * still check it.
   */
  coveredBy?: string
}

export const MODALS: ModalCase[] = [
  // The forms of an Action feature and a spell, with the Trigger only a reaction has
  { name: "reaction-add", tab: "Combat", open: (page) => addReaction(page) },
  { name: "reaction-add-spell", tab: "Combat", open: (page) => addReaction(page, "spell") },
  // The form validation state every add/edit form shares (src/components/ui/form-validation.tsx):
  // the error summary and field messages after Save is pressed with the required fields empty.
  {
    name: "reaction-add-errors", tab: "Combat", open: async (page) => {
      await addReaction(page)
      await dialog(page).getByRole("button", { name: "Save" }).click()
      await expect(dialog(page).locator('[data-test="form-error-summary"]')).toBeVisible()
    },
  },
  { name: "feature-add", tab: "Features", open: (page) => click(page, "add-feature-class-feature") },
  // Regression: the Feature Type list opens in place, inside the modal's scroll container, and was
  // clipped by it (e001998). Only a screenshot with the list open can catch that.
  { name: "feature-add-type-open", tab: "Features", open: openFeatureType },
  { name: "feature-edit", tab: "Features", open: (page) => click(page, "feature-edit-cf3") },
  // A duration adds the advantage the feature gives while in effect. Typing in it can scroll the
  // modal, so it is scrolled back to the top, as for the magic weapon below.
  {
    name: "feature-edit-lasting", tab: "Features", open: async (page) => {
      await click(page, "feature-edit-cf3")
      await dialog(page).locator('[data-test="feature-duration-input"]').fill("10 minutes")
      await expect(dialog(page).locator('[data-test="feature-advantage-group"]')).toBeVisible()
      await dialog(page).evaluate((el) => el.scrollTo(0, 0))
    },
  },
  // Spending another feature's uses hides this one's own
  {
    name: "feature-edit-uses-source", tab: "Features",
    character: {
      ...testCharacter,
      classFeatures: [
        ...(testCharacter.classFeatures ?? []),
        { id: "cd", name: "Channel Divinity", description: "", source: "class-feature", featureType: "Action", actionKind: "other", maxUses: 2 },
      ],
    },
    open: async (page) => {
      await click(page, "feature-edit-cf3")
      await click(page, "feature-uses-source-select")
      await page.getByRole("option", { name: "Channel Divinity" }).click()
      await expect(dialog(page).locator('[data-test="feature-max-uses-input"]')).toHaveCount(0)
      await dialog(page).evaluate((el) => el.scrollTo(0, 0))
    },
  },
  // The required features (src/lib/required-features.ts). Their types aren't in the Add menu, so
  // their forms open from Edit, titled with the type in place of a Feature Type field.
  { name: "feature-edit-hit-points", tab: "Features", open: (page) => editFeature(page, "Hit Points") },
  { name: "feature-edit-ability-score-improvement", tab: "Features", open: (page) => editFeature(page, "Ability Score Improvement") },
  { name: "feature-edit-creature-type", tab: "Features", open: (page) => editFeature(page, "Creature Type") },
  { name: "feature-edit-size", tab: "Features", open: (page) => editFeature(page, "Size"), coveredBy: "feature-edit-creature-type" }, // one select
  { name: "spell-add", tab: "Spells", open: (page) => click(page, "add-spell-button") },
  { name: "spell-edit", tab: "Spells", open: (page) => click(page, "edit-spell-sp3") },
  // Edit Slots opens the Spellcasting class feature's form: its ability, and the fixture's three level rows
  { name: "spell-slots", tab: "Spells", open: (page) => click(page, "edit-spell-slots-button") },
  { name: "item-add", tab: "Inventory", open: (page) => click(page, "add-equipment-button") },
  {
    name: "item-add-consumable", tab: "Inventory", open: async (page) => {
      await click(page, "add-equipment-button")
      await dialog(page).locator('[data-test="item-type"]').click()
      await page.getByRole("option", { name: "Consumable", exact: true }).click()
    },
    coveredBy: "item-add",
  },
  { name: "item-edit-weapon", tab: "Inventory", open: (page) => click(page, "equipment-edit-eq1") },
  { name: "item-edit-armor", tab: "Inventory", open: (page) => click(page, "equipment-edit-eq2") },
  { name: "item-edit-magic", tab: "Inventory", open: (page) => click(page, "magic-item-edit-mi1") },
  // The weapon-only Attack & Damage Bonus sits inside the magic section's Combat Bonuses group.
  // Opening the group scrolls the modal, so it is scrolled back to the top: a scroll edge cutting
  // across text is something axe cannot judge.
  {
    name: "item-edit-weapon-magic-combat-bonuses", tab: "Inventory", open: async (page) => {
      await click(page, "equipment-edit-eq1")
      await dialog(page).getByText("This is a Magic Item").click()
      await click(page, "modifier-group-combat-bonuses")
      await dialog(page).evaluate((el) => el.scrollTo(0, 0))
    },
  },
  { name: "rest-short", open: (page) => click(page, "take-a-rest-button") },
  {
    name: "rest-long", open: async (page) => {
      await click(page, "take-a-rest-button")
      await click(page, "rest-type-long-button")
    },
  },
  // Level Up opens from beside the Level field in Character Information's edit form. Its Hit Points
  // input depends on how the Hit Points feature calculates Max HP: none per level (testCharacter's
  // default), a New HP field for a single value, a roll for each level gained for rolled values.
  { name: "level-up", tab: "Character", open: openLevelUp },
  { name: "level-up-flat-hp", tab: "Character", character: withHitPointsMode("flat", { hitPointsFlatValue: 44 }), open: openLevelUp },
  // Three levels at once: a roll for each, and the Ability Score Improvement at 8
  {
    name: "level-up-rolled-hp", tab: "Character", character: withHitPointsMode("rolled", { hitPointsRolledLevels: [10, 6, 8, 7, 5] }), open: async (page) => {
      await openLevelUp(page)
      const level = dialog(page).getByLabel("New Level")
      await level.fill("8")
      await level.press("Enter")
      await expect(dialog(page).getByLabel("Rolled HP (Level 8)")).toBeVisible()
    },
  },
  // Asked on leaving a tab (or opening Rest or Level Up) with unsaved changes in its modules
  { name: "unsaved-changes", tab: "Combat", open: leaveTabWithUnsavedChanges },
  {
    // Offered on the character list only
    name: "import", open: async (page) => {
      await page.goto("/")
      await click(page, "sidebar-menu-trigger")
      await page.locator('[data-test="sidebar-menu"]').getByRole("button", { name: "Import Character" }).click()
      // The dialog opens once the sidebar, a dialog too, has closed
      await expect(page.locator('[data-test="import-dialog"]')).toBeVisible()
    },
  },
  // From the footer, which every page shows
  { name: "attribution", open: (page) => click(page, "attribution-link") },
]

export const byName = (name: string) => MODALS.find((m) => m.name === name)!

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")

/** The name of the visual baseline (and of the screenshot) for a feature type's form. */
export const featureTypeBaseline = (type: string) => `feature-add-type-${slug(type)}`

// Every feature type the Add menu offers, in the order of FEATURE_TYPES in
// src/components/features-module.tsx, which is alphabetical (the required types are not offered:
// see the feature-edit-* modals above for their forms), mapped to the baseline that shows its form: null for a form with a layout of its own, which gets its own
// baseline, or the name of a baseline that already shows the same layout (TESTING.md §9). The
// "lists every feature type" test (tests/e2e/character-sheet.spec.ts) fails when this and the app's
// list drift, so a new type can't ship until it is given a baseline or mapped to one.
const FEATURE_TYPE_COVERED_BY: Record<string, string | null> = {
  "Ability Scores": null,
  "Action": "feature-edit", // the edit case opens an Action feature
  "Advantage/Disadvantage": featureTypeBaseline("Damage Resistance/Immunity/Vulnerability"), // chip-list rows per level
  "Carrying Capacity": featureTypeBaseline("Speed"),
  "Condition Immunity": featureTypeBaseline("Damage Resistance/Immunity/Vulnerability"),
  "Custom": "feature-add", // a new feature starts as Custom
  "Damage Resistance/Immunity/Vulnerability": null,
  "Granted Spells": null, // a spell chip list, a slots checkbox and a free casts count per level
  "Language": null,
  "Max HP Bonus": null,
  "Other Proficiency": featureTypeBaseline("Language"), // a text input and Add per level
  "Saving Throw Proficiency": null,
  "Senses": featureTypeBaseline("Speed"), // a grid of number inputs per level
  "Skill Proficiency": featureTypeBaseline("Damage Resistance/Immunity/Vulnerability"), // a chip-list row per level
  "Speed": null,
  "Spellcasting": "spell-slots", // the Edit Slots case opens the fixture's Spellcasting feature
}

export const FEATURE_TYPES = Object.keys(FEATURE_TYPE_COVERED_BY)
/** The feature types with a baseline of their own. */
export const FEATURE_TYPES_WITH_BASELINE = FEATURE_TYPES.filter((type) => FEATURE_TYPE_COVERED_BY[type] == null)

// A case covered by something with no baseline of its own would be shown by none, so any suite
// importing this file refuses to load until the mapping is fixed.
const ownBaselines = new Set([
  ...MODALS.filter((modal) => modal.coveredBy == null).map((modal) => modal.name),
  ...FEATURE_TYPES_WITH_BASELINE.map(featureTypeBaseline),
])
const coverage = [
  ...MODALS.map((modal) => [modal.name, modal.coveredBy] as const),
  ...FEATURE_TYPES.map((type) => [type, FEATURE_TYPE_COVERED_BY[type]] as const),
]
for (const [name, coveredBy] of coverage) {
  if (coveredBy != null && !ownBaselines.has(coveredBy)) {
    throw new Error(`"${name}" is covered by "${coveredBy}", which has no visual baseline of its own`)
  }
}

/** The modals also checked at phone width. The visual suite's modal shell baselines show rest-short. */
export const PHONE_MODALS = ["feature-add", "feature-add-type-open", "item-edit-weapon", "spell-add", "rest-short", "level-up", "import", "attribution"]

const byTest = (page: Page, dataTest: string) => page.locator(`[data-test="${dataTest}"]`)

export interface OverlayCase {
  name: string
  tab?: string
  /** Defaults to testCharacter. */
  character?: Character
  /** Opens the popup and returns it. */
  open: (page: Page) => Promise<Locator>
}

export const OVERLAYS: OverlayCase[] = [
  {
    // The sidebar menu, with the open character's settings in it
    name: "sidebar-menu", open: async (page) => {
      await byTest(page, "sidebar-menu-trigger").click()
      return byTest(page, "sidebar-menu")
    },
  },
  {
    name: "select-list", tab: "Character", open: async (page) => {
      await byTest(page, "character-basic-info-module-edit").click()
      await byTest(page, "alignment-select").click()
      return page.getByRole("listbox")
    },
  },
  {
    name: "combobox-list", tab: "Character", open: async (page) => {
      await byTest(page, "character-basic-info-module-edit").click()
      await byTest(page, "class-combobox").click()
      return page.getByRole("listbox")
    },
  },
  {
    name: "chip-list-add-menu", open: async (page) => {
      await byTest(page, "skills-proficiencies-module-edit").click()
      await byTest(page, "damage-resistances-add").click()
      return page.getByRole("menu")
    },
  },
  {
    name: "action-add-menu", tab: "Combat", open: async (page) => {
      await byTest(page, "actions-module-edit").click()
      await byTest(page, "add-action-button").click()
      return page.getByRole("menu")
    },
  },
  {
    name: "action-card-expanded", tab: "Combat", open: async (page) => {
      await byTest(page, "action-card-feature-atk1-name").click()
      return page.getByRole("dialog")
    },
  },
  {
    // Ensnaring Strike scales with slot level, and the fixture has 2nd-level slots
    name: "action-card-slot-select", tab: "Combat", open: async (page) => {
      await byTest(page, "action-card-bonus-spell-sp2-slot-select").click()
      return page.getByRole("listbox")
    },
  },
  {
    // Pinned open by a click (how a touch user sees it), so it doesn't close mid-screenshot the way
    // a focus- or hover-opened tooltip can. The fixture's stored AC differs from its calculated AC,
    // which migrates to a custom value whose tooltip is just "Custom"; this shows the breakdown.
    name: "calculated-value-tooltip", character: { ...testCharacter, useCalculatedArmorClass: true }, open: async (page) => {
      await byTest(page, "armor-class-display").click()
      return page.getByRole("tooltip")
    },
  },
  {
    // An armed ConfirmButton reverts after CONFIRM_TIMEOUT_MS (4s); the screenshot is taken well within it.
    name: "confirm-button-armed", tab: "Spells", open: async (page) => {
      const button = byTest(page, "delete-spell-sp1")
      await button.click()
      await expect(button).toHaveAttribute("data-armed", "")
      return button
    },
  },
  {
    // A toast dismisses itself after 5s; the screenshot is taken well within it.
    name: "toast", open: async (page) => {
      await byTest(page, "sidebar-menu-trigger").click()
      await byTest(page, "sidebar-menu").getByRole("button", { name: "Export All Characters" }).click()
      return page.locator('[data-test^="toast-"]')
    },
  },
]

/**
 * A modal or popup only an account sees: of a campaign, or of the account itself. Opened by a member signed in to
 * the account (see seedFullCampaign in tests/e2e/campaign-fixtures.ts), against the emulators.
 */
export interface CampaignPopupCase {
  name: string
  /** A tab of the campaign, or Home when there is none. */
  tab?: string
  /** Opens the popup and returns it. */
  open: (page: Page) => Promise<Locator>
  /** The overlay or campaign popup whose visual baseline also shows this one (see ModalCase). */
  coveredBy?: string
  /** Opened from an image, so the campaign needs its images, which only the visual suite seeds otherwise. */
  images?: boolean
  /**
   * What the audits check, when not the whole modal: a list that opens over the page or the modal covers what is
   * under it, which is checked with the list closed.
   */
  scanWithin?: string
}

/**
 * The member's characters can arrive after the player form opens, adding a field for them above the one it focused.
 * Focus goes where the form puts it when they arrive first.
 */
async function focusCharacterSelect(page: Page) {
  const select = byTest(page, "campaign-character-select")
  await expect(select).toBeVisible()
  await select.focus()
}

export const CAMPAIGN_POPUPS: CampaignPopupCase[] = [
  {
    name: "campaign-new", open: async (page) => {
      await click(page, "new-campaign-button")
      return byTest(page, "new-campaign-dialog")
    },
  },
  {
    name: "campaign-join", open: async (page) => {
      await click(page, "join-campaign-open-button")
      return byTest(page, "join-campaign-dialog")
    },
  },
  {
    // Links, Locations and Groups have the same form, named for them
    name: "campaign-entry-add", tab: "campaign", open: async (page) => {
      await click(page, "npcs-add")
      return dialog(page)
    },
  },
  {
    // The campaign's tags, offered inside the entry form as one is typed
    name: "campaign-entry-tag-suggestions", tab: "campaign", scanWithin: "[role=listbox]", open: async (page) => {
      await click(page, "npcs-edit-sildar")
      await click(page, "entry-tags-input")
      await expect(page.getByRole("listbox")).toBeVisible()
      return dialog(page)
    },
  },
  {
    // Every tag's list is the same, opened from a card's or a read-only session's tag
    name: "campaign-tag-search", tab: "campaign", open: async (page) => {
      await click(page, "npcs-gundren-tag-merchant")
      return byTest(page, "tag-search-dialog")
    },
  },
  {
    name: "campaign-character-add", tab: "players", open: async (page) => {
      await click(page, "characters-add")
      await focusCharacterSelect(page)
      return dialog(page)
    },
  },
  {
    // A card linked to one of the member's characters shows the character's details, not fields for them
    name: "campaign-character-edit-linked", tab: "players", open: async (page) => {
      await click(page, "campaign-character-edit-linked")
      await expect(byTest(page, "campaign-character-linked-summary")).toBeVisible()
      await focusCharacterSelect(page)
      return dialog(page)
    },
  },
  {
    name: "campaign-player-add", tab: "players", open: async (page) => {
      await click(page, "players-add")
      await expect(byTest(page, "campaign-player-pronouns-input")).toBeVisible()
      return dialog(page)
    },
  },
  {
    // A member's own entry: their name and pronouns come from their profile, so the form has contacts alone
    name: "campaign-member-contacts", tab: "players", open: async (page) => {
      await page.locator('[data-test^="campaign-member-edit-"]').click()
      await expect(byTest(page, "campaign-player-profile-hint")).toBeVisible()
      return dialog(page)
    },
  },
  {
    name: "campaign-initiative-names", tab: "players", coveredBy: "combobox-list", scanWithin: "[role=listbox]", open: async (page) => {
      await click(page, "initiative-new-name")
      return page.getByRole("listbox")
    },
  },
  {
    // Every campaign image enlarges in the same lightbox
    name: "campaign-image-lightbox", tab: "campaign", images: true, open: async (page) => {
      await click(page, "locations-image-phandalin-enlarge")
      return byTest(page, "locations-image-phandalin-lightbox")
    },
  },
  {
    name: "campaign-party-item-add", tab: "inventory", open: async (page) => {
      await click(page, "add-equipment-button")
      return dialog(page)
    },
  },
  {
    // From User Settings. The member owns the campaign, so the warning names it as deleted for every player.
    name: "account-delete", open: async (page) => {
      await page.goto("/settings/user")
      await click(page, "delete-account-open")
      const shown = byTest(page, "delete-account-dialog")
      await expect(shown.locator('[data-test="delete-account-owned-campaigns"]')).toBeVisible()
      return shown
    },
  },
]

const campaignBaselines = new Set([
  ...OVERLAYS.map((overlay) => overlay.name),
  ...CAMPAIGN_POPUPS.filter((popup) => popup.coveredBy == null).map((popup) => popup.name),
])
for (const popup of CAMPAIGN_POPUPS) {
  if (popup.coveredBy != null && !campaignBaselines.has(popup.coveredBy)) {
    throw new Error(`"${popup.name}" is covered by "${popup.coveredBy}", which has no visual baseline of its own`)
  }
}
