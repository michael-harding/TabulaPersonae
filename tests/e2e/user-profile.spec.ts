import { testCharacter } from "../visual/fixtures"
import { createUser, readDoc, readDocAs, seedCharacter, seedDoc, signIn, signInWithPassword, withUniqueId, writeDocAs } from "./emulator"
import { expectAccount, openSheet, openSidebar } from "./helpers"
import { test, expect } from "./test"

// The display name: set and changed from the sidebar menu, stored in userProfiles/{uid}, and guarded by
// firestore.rules. Each final state is scanned with axe by the shared `test`.

test.describe("Display name in the sidebar menu", () => {
  test("@mobile an account without one sets it in place, and keeps it after a reload", async ({ page }, testInfo) => {
    const user = await createUser(testInfo)
    await signIn(page, user)

    const sidebar = await openSidebar(page)
    await expect(sidebar.locator('[data-test="sidebar-menu-account"]')).toHaveText(user.email)
    await sidebar.getByRole("button", { name: "Set display name" }).click()
    await sidebar.getByLabel("Display name", { exact: true }).fill("Samwise")
    await sidebar.getByLabel("Display name", { exact: true }).press("Enter")

    await expect(sidebar.locator('[data-test="sidebar-menu-account"]')).toHaveText("Samwise")
    await expect(sidebar.locator('[data-test="sidebar-menu-email"]')).toHaveText(user.email)
    await expect(sidebar.getByRole("button", { name: "Edit display name" })).toBeFocused()
    await expect.poll(() => readDoc(`userProfiles/${user.uid}`)).toEqual({ displayName: "Samwise" })

    await page.keyboard.press("Escape")
    await page.reload()
    await expectAccount(page, "Samwise")
  })

  test("changes an existing one, and Escape backs out of an edit without closing the menu", async ({ page }, testInfo) => {
    const user = await createUser(testInfo)
    await seedDoc(`userProfiles/${user.uid}`, { displayName: "Bilbo" })
    await signIn(page, user)

    const sidebar = await openSidebar(page)
    await expect(sidebar.locator('[data-test="sidebar-menu-account"]')).toHaveText("Bilbo")

    await sidebar.getByRole("button", { name: "Edit display name" }).click()
    await sidebar.getByLabel("Display name", { exact: true }).fill("Mad Baggins")
    await page.keyboard.press("Escape")
    await expect(sidebar).toBeVisible()
    await expect(sidebar.locator('[data-test="sidebar-menu-account"]')).toHaveText("Bilbo")

    await sidebar.getByRole("button", { name: "Edit display name" }).click()
    await sidebar.getByLabel("Display name", { exact: true }).fill("Mad Baggins")
    await sidebar.getByRole("button", { name: "Save display name" }).click()
    await expect(sidebar.locator('[data-test="sidebar-menu-account"]')).toHaveText("Mad Baggins")
    await expect.poll(() => readDoc(`userProfiles/${user.uid}`)).toEqual({ displayName: "Mad Baggins" })
  })

  test("clears it when saved blank, naming the account by its email again", async ({ page }, testInfo) => {
    const user = await createUser(testInfo)
    await seedDoc(`userProfiles/${user.uid}`, { displayName: "Bilbo" })
    await signIn(page, user)

    const sidebar = await openSidebar(page)
    await sidebar.getByRole("button", { name: "Edit display name" }).click()
    await sidebar.getByLabel("Display name", { exact: true }).fill("")
    await sidebar.getByLabel("Display name", { exact: true }).press("Enter")

    await expect(sidebar.locator('[data-test="sidebar-menu-account"]')).toHaveText(user.email)
    await expect(sidebar.locator('[data-test="sidebar-menu-email"]')).toHaveCount(0)
    await expect.poll(() => readDoc(`userProfiles/${user.uid}`)).toEqual({})
  })

  test("an error grows the header, moving the menu down, even when the menu scrolls", async ({ page, context }, testInfo) => {
    const user = await createUser(testInfo)
    const character = withUniqueId(testCharacter)
    await seedCharacter(user.uid, character)
    await signIn(page, user)
    await openSheet(page, character.id)
    // Short enough that the sheet's settings make the menu scroll
    await page.setViewportSize({ width: 390, height: 500 })

    const sidebar = await openSidebar(page)
    expect(await sidebar.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
    await sidebar.getByRole("button", { name: "Set display name" }).click()
    await context.setOffline(true)
    await sidebar.getByRole("button", { name: "Save display name" }).click()
    const error = sidebar.locator('[data-test="sidebar-display-name-save-error"]')
    await expect(error).toBeVisible()

    const header = sidebar.locator('[data-test="sidebar-menu-header"]')
    const headerBox = (await header.boundingBox())!
    for (const part of [sidebar.locator('[data-test="sidebar-display-name-input"]'), sidebar.getByRole("button", { name: "Save display name" }), error]) {
      const box = (await part.boundingBox())!
      expect(box.y).toBeGreaterThanOrEqual(headerBox.y)
      expect(box.y + box.height).toBeLessThanOrEqual(headerBox.y + headerBox.height)
    }
    const firstLink = (await sidebar.locator('[data-test="sidebar-all-characters-link"]').boundingBox())!
    expect(firstLink.y).toBeGreaterThanOrEqual(headerBox.y + headerBox.height)
    await context.setOffline(false)
  })
})

test.describe("Display name storage rules", () => {
  // Requests made straight to the emulator: no page is opened, so there is nothing to scan
  test.use({ axeAfterEach: false })

  test("let an account write only an optional display name of 1 to 40 characters to its own profile", async ({}, testInfo) => {
    const user = await createUser(testInfo)
    const { idToken } = await signInWithPassword(user.email, user.password)
    const path = `userProfiles/${user.uid}`

    expect(await writeDocAs(idToken, path, {})).toBe(200)
    expect(await writeDocAs(idToken, path, { displayName: "x".repeat(40) })).toBe(200)
    expect(await readDocAs(idToken, path)).toBe(200)

    for (const refused of [
      { displayName: "x".repeat(41) },
      { displayName: "   " },
      { displayName: 42 },
      { displayName: "Bilbo", email: user.email },
      { email: user.email },
    ]) {
      expect(await writeDocAs(idToken, path, refused), JSON.stringify(refused)).toBe(403)
    }
    expect(await readDoc(path)).toEqual({ displayName: "x".repeat(40) })
  })

  test("keep another account from reading or changing a profile", async ({}, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const other = await createUser(testInfo, "other")
    await seedDoc(`userProfiles/${owner.uid}`, { displayName: "Bilbo" })
    const { idToken } = await signInWithPassword(other.email, other.password)

    expect(await readDocAs(idToken, `userProfiles/${owner.uid}`)).toBe(403)
    expect(await writeDocAs(idToken, `userProfiles/${owner.uid}`, { displayName: "Gollum" })).toBe(403)
    expect(await readDoc(`userProfiles/${owner.uid}`)).toEqual({ displayName: "Bilbo" })
  })
})
