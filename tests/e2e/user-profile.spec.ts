import { openCampaign, seedCampaign } from "./campaign-fixtures"
import { createUser, readDoc, readDocAs, seedDoc, signIn, signInWithPassword, writeDocAs } from "./emulator"
import { expectAccount, openSidebar } from "./helpers"
import { test, expect } from "./test"

// The profile: display name, pronouns and Discord name, set on the Profile Settings page, stored in
// userProfiles/{uid}, and guarded by firestore.rules. Each final state is scanned with axe by the shared `test`.

test.describe("Profile Settings page", () => {
  test("@mobile is reached from the sidebar menu, and saves a profile that stays after a reload", async ({ page }, testInfo) => {
    const user = await createUser(testInfo)
    await signIn(page, user)

    const sidebar = await openSidebar(page)
    await expect(sidebar.locator('[data-test="sidebar-menu-account"]')).toHaveText(user.email)
    await sidebar.locator('[data-test="sidebar-profile-settings-link"]').click()
    await expect(page).toHaveURL("/settings/profile")
    await expect(page.getByRole("heading", { level: 1, name: "Profile Settings" })).toBeVisible()

    await page.getByLabel("Display Name").fill("Samwise")
    await page.getByLabel("Pronouns").fill("he/him")
    await page.getByLabel("Discord Name").fill("sam.gamgee")
    await page.locator('[data-test="profile-save"]').click()

    await expect.poll(() => readDoc(`userProfiles/${user.uid}`))
      .toEqual({ displayName: "Samwise", pronouns: "he/him", discordName: "sam.gamgee" })
    await expect(page.locator('[data-test="profile-save"]')).toBeDisabled()

    await page.reload()
    await expect(page.getByLabel("Pronouns")).toHaveValue("he/him")
    await expectAccount(page, "Samwise")
  })

  test("clears a field saved blank, leaving the others", async ({ page }, testInfo) => {
    const user = await createUser(testInfo)
    await seedDoc(`userProfiles/${user.uid}`, { displayName: "Bilbo", pronouns: "he/him", discordName: "bilbo.b" })
    await signIn(page, user)
    await page.goto("/settings/profile")

    await expect(page.getByLabel("Display Name")).toHaveValue("Bilbo")
    await page.getByLabel("Display Name").fill("")
    await page.getByLabel("Discord Name").fill("")
    await page.locator('[data-test="profile-save"]').click()

    await expect.poll(() => readDoc(`userProfiles/${user.uid}`)).toEqual({ pronouns: "he/him" })
    await expectAccount(page, user.email)
  })

  test("refuses to save while offline, keeping what was typed", async ({ page, context }, testInfo) => {
    const user = await createUser(testInfo)
    await signIn(page, user)
    await page.goto("/settings/profile")
    await expect(page.getByLabel("Display Name")).toBeEditable()

    await context.setOffline(true)
    await page.getByLabel("Display Name").fill("Frodo")
    await page.locator('[data-test="profile-save"]').click()

    await expect(page.locator('[data-test="profile-save-error"]')).toHaveText("You're offline. Reconnect to save your profile.")
    await expect(page.getByLabel("Display Name")).toHaveValue("Frodo")
    await context.setOffline(false)
  })

  test("shows the pronouns to the other players in a campaign, and takes them away when cleared", async ({ page }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const id = await seedCampaign([{ user: owner, name: "Ann" }])
    await seedDoc(`userProfiles/${owner.uid}`, { displayName: "Ann", pronouns: "she/her" })
    await signIn(page, owner)

    await openCampaign(page, id, "players")
    await expect(page.locator(`[data-test="campaign-member-pronouns-${owner.uid}"]`)).toHaveText("(she/her)")
    await expect.poll(async () => (await readDoc(`campaigns/${id}`) as { members: Record<string, { pronouns?: string }> }).members[owner.uid].pronouns)
      .toBe("she/her")

    await page.goto("/settings/profile")
    await page.getByLabel("Pronouns").fill("")
    await page.locator('[data-test="profile-save"]').click()
    await expect.poll(() => readDoc(`userProfiles/${owner.uid}`)).toEqual({ displayName: "Ann" })

    await openCampaign(page, id, "players")
    await expect(page.locator(`[data-test="campaign-member-pronouns-${owner.uid}"]`)).toHaveCount(0)
    await expect.poll(async () => (await readDoc(`campaigns/${id}`) as { members: Record<string, object> }).members[owner.uid])
      .not.toHaveProperty("pronouns")
  })
})

test.describe("Profile storage rules", () => {
  // Requests made straight to the emulator: no page is opened, so there is nothing to scan
  test.use({ axeAfterEach: false })

  test("let an account write only an optional display name, pronouns and Discord name of 1 to 40 characters to its own profile", async ({}, testInfo) => {
    const user = await createUser(testInfo)
    const { idToken } = await signInWithPassword(user.email, user.password)
    const path = `userProfiles/${user.uid}`
    const full = { displayName: "x".repeat(40), pronouns: "y".repeat(40), discordName: "z".repeat(40) }

    expect(await writeDocAs(idToken, path, {})).toBe(200)
    expect(await writeDocAs(idToken, path, full)).toBe(200)
    expect(await readDocAs(idToken, path)).toBe(200)

    for (const field of ["displayName", "pronouns", "discordName"]) {
      for (const value of ["x".repeat(41), "   ", 42]) {
        const refused = { ...full, [field]: value }
        expect(await writeDocAs(idToken, path, refused), JSON.stringify({ [field]: value })).toBe(403)
      }
    }
    for (const refused of [{ ...full, email: user.email }, { email: user.email }]) {
      expect(await writeDocAs(idToken, path, refused), JSON.stringify(refused)).toBe(403)
    }
    expect(await readDoc(path)).toEqual(full)
  })

  test("keep another account from reading or changing a profile", async ({}, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const other = await createUser(testInfo, "other")
    await seedDoc(`userProfiles/${owner.uid}`, { displayName: "Bilbo", pronouns: "he/him" })
    const { idToken } = await signInWithPassword(other.email, other.password)

    expect(await readDocAs(idToken, `userProfiles/${owner.uid}`)).toBe(403)
    expect(await writeDocAs(idToken, `userProfiles/${owner.uid}`, { displayName: "Gollum" })).toBe(403)
    expect(await readDoc(`userProfiles/${owner.uid}`)).toEqual({ displayName: "Bilbo", pronouns: "he/him" })
  })
})
