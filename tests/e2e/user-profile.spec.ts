import { createUser, readDoc, readDocAs, seedDoc, signIn, signInWithPassword, writeDocAs } from "./emulator"
import { expectAccount, openSidebar } from "./helpers"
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
    await sidebar.getByLabel("Display Name", { exact: true }).fill("Samwise")
    await sidebar.getByLabel("Display Name", { exact: true }).press("Enter")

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
    await sidebar.getByLabel("Display Name", { exact: true }).fill("Mad Baggins")
    await page.keyboard.press("Escape")
    await expect(sidebar).toBeVisible()
    await expect(sidebar.locator('[data-test="sidebar-menu-account"]')).toHaveText("Bilbo")

    await sidebar.getByRole("button", { name: "Edit display name" }).click()
    await sidebar.getByLabel("Display Name", { exact: true }).fill("Mad Baggins")
    await sidebar.getByRole("button", { name: "Save display name" }).click()
    await expect(sidebar.locator('[data-test="sidebar-menu-account"]')).toHaveText("Mad Baggins")
    await expect.poll(() => readDoc(`userProfiles/${user.uid}`)).toEqual({ displayName: "Mad Baggins" })
  })
})

test.describe("Display name storage rules", () => {
  // Requests made straight to the emulator: no page is opened, so there is nothing to scan
  test.use({ axeAfterEach: false })

  test("let an account write only a display name of 1 to 40 characters to its own profile", async ({}, testInfo) => {
    const user = await createUser(testInfo)
    const { idToken } = await signInWithPassword(user.email, user.password)
    const path = `userProfiles/${user.uid}`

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
