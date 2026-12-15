import { testCharacter } from "../visual/fixtures"
import { blankCharacter, seedCampaign } from "./campaign-fixtures"
import { createUser, readCharacter, readDoc, seedCharacter, seedDoc, signIn, signInWithPassword, Timestamp, withUniqueId, type TestUser } from "./emulator"
import { test, expect } from "./test"

// Deleting an account from Profile Settings, against the emulators, so that firestore.rules are what let each
// step through. Each final state is scanned with axe by the shared `test`.

/**
 * An account with a character, a profile, settings, a shared campaign of its own with another member and session
 * notes, and a card in another member's campaign.
 */
async function seedAccount(testInfo: Parameters<typeof createUser>[0]) {
  const user = await createUser(testInfo, "leaver")
  const other = await createUser(testInfo, "other")
  const character = withUniqueId({ ...testCharacter, isPublic: true })
  await seedCharacter(user.uid, character)
  await seedDoc(`userProfiles/${user.uid}`, { displayName: "Ann" })
  await seedDoc(`userSettings/${user.uid}`, { hiddenCampaignIds: [] })

  const owned = await seedCampaign([{ user, name: "Ann" }, { user: other, name: "Bo" }], { name: "Ann's Table", isPublic: true })
  await seedDoc(`publicCampaigns/${owned}`, { name: "Ann's Table" })
  await seedDoc(`campaigns/${owned}/sessions/s1`, { title: "Goblin Arrows", date: "2026-12-01", body: "", updatedAt: new Timestamp(new Date()) })

  const joined = await seedCampaign([{ user: other, name: "Bo" }, { user, name: "Ann" }], {
    name: "Bo's Table",
    characters: { annsCard: { ...blankCharacter, id: "annsCard", order: 0, userId: user.uid, characterName: "Bilbo" } },
  })
  return { user, other, character, owned, joined }
}

async function openDeleteAccount(page: Parameters<typeof signIn>[0], user: TestUser) {
  await signIn(page, user)
  await page.goto("/settings/profile")
  await page.locator('[data-test="delete-account-open"]').click()
  return page.getByRole("dialog", { name: "Delete Account" })
}

test.describe("Deleting an account", () => {
  test("@mobile deletes everything it stores, leaves the campaigns it joined, and signs out", async ({ page }, testInfo) => {
    const { user, character, owned, joined } = await seedAccount(testInfo)
    const dialog = await openDeleteAccount(page, user)

    await expect(dialog.locator(`[data-test="delete-account-owned-campaign-${owned}"]`)).toHaveText("Ann's Table")
    await expect(dialog.locator('[data-test="delete-account-owned-campaigns"]')).not.toContainText("Bo's Table")
    await dialog.getByLabel("Password").fill(user.password)
    await expect(dialog.locator('[data-test="delete-account-submit"]')).toBeDisabled()
    await dialog.getByLabel("Type DELETE to confirm").fill("DELETE")
    await dialog.locator('[data-test="delete-account-submit"]').click()

    await expect(page).toHaveURL("/auth")
    await expect(page.locator('[data-test="auth-email-input"]')).toBeVisible()
    expect(await readCharacter(character.id)).toBeNull()
    expect(await readDoc(`userProfiles/${user.uid}`)).toBeNull()
    expect(await readDoc(`userSettings/${user.uid}`)).toBeNull()
    expect(await readDoc(`campaigns/${owned}`)).toBeNull()
    expect(await readDoc(`campaigns/${owned}/sessions/s1`)).toBeNull()
    expect(await readDoc(`publicCampaigns/${owned}`)).toBeNull()
    const left = await readDoc(`campaigns/${joined}`) as { memberIds: string[]; members: object; characters: object }
    expect(left.memberIds).not.toContain(user.uid)
    expect(left.members).not.toHaveProperty(user.uid)
    expect(left.characters).toEqual({})
    await expect(signInWithPassword(user.email, user.password)).rejects.toThrow()
  })

  test("deletes nothing on a wrong password", async ({ page }, testInfo) => {
    const { user, character, owned } = await seedAccount(testInfo)
    const dialog = await openDeleteAccount(page, user)

    await dialog.getByLabel("Password").fill("not-the-password")
    await dialog.getByLabel("Type DELETE to confirm").fill("DELETE")
    await dialog.locator('[data-test="delete-account-submit"]').click()

    await expect(dialog.locator('[data-test="delete-account-error"]')).toHaveText("Incorrect password.")
    await expect(dialog.getByLabel("Password")).toBeFocused()
    expect(await readCharacter(character.id)).not.toBeNull()
    expect(await readDoc(`campaigns/${owned}`)).not.toBeNull()
    await expect(signInWithPassword(user.email, user.password)).resolves.toMatchObject({ uid: user.uid })
  })
})
