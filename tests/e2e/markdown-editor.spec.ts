import { type Locator, type Page } from "@playwright/test"

import { testCharacter } from "../visual/fixtures"
import { openSheet, seedGuest, storedCharacter } from "./helpers"
import { axeBuilder, finishAnimations, test, expect } from "./test"

// MarkdownEditor (src/components/ui/markdown-editor.tsx) in a real browser, which jsdom can't stand in
// for: what it shows as it is typed into, and how it fits its text. It grows rather than scrolling inside
// itself, so no text is left hidden in it, and fitting it doesn't disturb the modal around it.

const id = testCharacter.id

const paragraph =
  "You can see in dim light within 60 feet as if it were bright light, and in darkness as if it were dim light."
const longText = (paragraphs: number) => Array.from({ length: paragraphs }, () => paragraph).join("\n\n")

async function openAddAction(page: Page): Promise<{ dialog: Locator; description: Locator; box: Locator }> {
  await seedGuest(page, testCharacter, { expandSections: true })
  await openSheet(page, id)
  await page.locator('[data-test="actions-module-edit"]').click()
  await page.locator('[data-test="add-action-button"]').click()
  await page.locator('[data-test="add-action-button-class-feature"]').click()
  const dialog = page.getByRole("dialog")
  await finishAnimations(page)
  return {
    dialog,
    description: dialog.getByLabel("Description", { exact: true }),
    box: dialog.locator('[data-test="feature-description-input-control"]'),
  }
}

/** The editor's height, and whether all its text is shown, with none past its bottom edge. */
const measure = async (box: Locator, text: Locator) => {
  const boxBounds = (await box.boundingBox())!
  const textBounds = (await text.boundingBox())!
  return { height: boxBounds.height, fits: textBounds.y + textBounds.height <= boxBounds.y + boxBounds.height + 1 }
}

test("@mobile formats text from the toolbar and shortcuts, hiding the markers off the line being edited", async ({ page }) => {
  await seedGuest(page, testCharacter)
  await openSheet(page, id, "Character")
  await page.locator('[data-test="character-notes-module-edit"]').click()
  const notes = page.getByLabel("Additional Notes", { exact: true })

  await notes.fill("Wolves")
  await notes.press("ControlOrMeta+A")
  await page.locator('[data-test="notes-input-bold"]').click()
  await expect(notes).toHaveText("**Wolves**")
  await expect(notes).toBeFocused()

  await notes.press("End")
  await notes.press("Enter")
  // On Android, CodeMirror applies Enter a frame later, and keys pressed before then land on the wrong line. Line 1
  // hiding its markers shows the cursor has left it.
  await expect(notes).toHaveText("Wolves")
  await notes.pressSequentially("Raised by them")
  await expect(notes).toHaveText("WolvesRaised by them")
  await notes.press("Shift+Home")
  await notes.press("ControlOrMeta+I")
  await expect(notes).toHaveText("Wolves*Raised by them*")
  await expect(notes.getByText("Wolves", { exact: true })).toHaveCSS("font-weight", "600")

  expect((await axeBuilder(page).include('[data-test="character-notes-module"]').analyze()).violations).toEqual([])

  await page.locator('[data-test="character-notes-module-save"]').click()
  expect((await storedCharacter(page, id)).notes).toBe("**Wolves**\n*Raised by them*")
})

test("a description grows to fit pasted and typed text, and fits it again when the modal reopens", async ({ page }) => {
  const { dialog, description, box } = await openAddAction(page)
  const empty = await measure(box, description)

  // fill() replaces the text in one input event, as a paste does
  await description.fill(longText(4))
  const pasted = await measure(box, description)
  expect(pasted.fits).toBe(true)
  expect(pasted.height).toBeGreaterThan(empty.height)

  await description.press("ControlOrMeta+End")
  await description.pressSequentially("\n\nOne more line.")
  const typed = await measure(box, description)
  expect(typed.fits).toBe(true)
  expect(typed.height).toBeGreaterThan(pasted.height)

  expect((await axeBuilder(page).include("[role=dialog]").analyze()).violations).toEqual([])

  await dialog.locator('[data-test="feature-name-input"]').fill("Darkvision")
  await dialog.getByRole("button", { name: /^(add|save)/i }).click()
  await expect(dialog).toBeHidden()

  // A card opens its expanded view, where Edit is, only out of edit mode
  await page.locator('[data-test="actions-module-save"]').click()
  await page.getByRole("button", { name: "Darkvision" }).first().click()
  await page.getByRole("button", { name: "Edit Darkvision" }).click()
  await finishAnimations(page)
  expect(await measure(box, description)).toEqual(typed)
})

test("typing at the end of a long description leaves the modal scrolled where it was", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 600 })
  const { dialog, description } = await openAddAction(page)
  await description.fill(longText(40))
  // Brings the caret into view, which it has to be, or typing would rightly scroll to it
  await description.press("ControlOrMeta+End")
  await dialog.evaluate((el) => { el.scrollTop += 50 })
  const scrolled = await dialog.evaluate((el) => el.scrollTop)
  expect(scrolled).toBeGreaterThan(0)

  await description.pressSequentially(" More.")
  expect(await dialog.evaluate((el) => el.scrollTop)).toBe(scrolled)
})

test("a description fits its text again when the modal narrows and the text rewraps", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 })
  const { description, box } = await openAddAction(page)
  await description.fill(longText(3))
  const wide = await measure(box, description)

  await page.setViewportSize({ width: 360, height: 800 })
  await expect.poll(async () => (await measure(box, description)).height).toBeGreaterThan(wide.height)
  expect((await measure(box, description)).fits).toBe(true)
})
