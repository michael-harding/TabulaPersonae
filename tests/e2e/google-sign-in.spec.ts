import type { Page } from "@playwright/test"

import { testCharacter } from "../visual/fixtures"
import { createUser, lookUpAccount, readCharacter, readDoc, seedCharacter, signInWithGoogleAs, signInWithPassword, uidForEmail, uniqueEmail, withUniqueId } from "./emulator"
import { asGoogleAccountGoogleDoesNotVouchFor, chooseGoogleAccount, expectAccount } from "./helpers"
import { test, expect } from "./test"

// Signing in with Google, and confirming it's you with Google before deleting the account, through the Auth
// emulator's stand-in for Google's sign-in window. Each final state is scanned with axe by the shared `test`.

// In Playwright's default headless shell, the emulator's helper frame in the app's page often never runs the Google
// script it has loaded, so the window's answer never reaches the app. Chromium's full headless mode runs it every time.
test.use({ channel: "chromium" })

const googleButton = '[data-test="auth-google-button"]'

async function signInWithGoogle(page: Page, email: string) {
  await page.addInitScript(() => localStorage.setItem("dnd-terms-accepted", "true"))
  await page.goto("/auth")
  await chooseGoogleAccount(page, () => page.locator(googleButton).click(), email)
  await expect(page).toHaveURL("/")
}

test.describe("Continue with Google", () => {
  test("creates an account after the terms are accepted, with an empty profile and nothing to verify", async ({ page }, testInfo) => {
    const email = uniqueEmail(testInfo, "google")
    await page.goto("/auth")

    await chooseGoogleAccount(page, async () => {
      await page.locator(googleButton).click()
      // Agreeing is the click that opens Google's window
      await page.getByRole("dialog", { name: "Terms of Use & Privacy Policy" }).getByRole("button", { name: "I Agree" }).click()
    }, email)

    await expect(page).toHaveURL("/")
    await expectAccount(page, email)
    const uid = await uidForEmail(email)
    expect(await lookUpAccount(uid!)).toMatchObject({ emailVerified: true, providers: ["google.com"] })
    await expect.poll(() => readDoc(`userProfiles/${uid}`)).toEqual({})
    await expect(page.locator('[data-test="email-verification-notice"]')).toHaveCount(0)
    await expect(page.locator('[data-test="new-campaign-button"]')).toBeVisible()
  })

  test("signs a returning Google account in, without asking for the terms again on this device", async ({ page }, testInfo) => {
    const email = uniqueEmail(testInfo, "google")
    const { uid } = await signInWithGoogleAs(email)
    const character = withUniqueId(testCharacter)
    await seedCharacter(uid, character)
    await page.addInitScript(() => localStorage.setItem("dnd-terms-accepted", "true"))
    await page.goto("/auth")

    await chooseGoogleAccount(page, () => page.locator(googleButton).click(), email)

    await expect(page.getByText(character.name)).toBeVisible()
    await expect(page.getByRole("dialog")).toHaveCount(0)
  })

  test("takes over an unverified password account with its email, which then signs in with Google alone", async ({ page }, testInfo) => {
    const user = await createUser(testInfo, "squatted", { verified: false })
    await page.addInitScript(() => localStorage.setItem("dnd-terms-accepted", "true"))
    await page.goto("/auth")

    await chooseGoogleAccount(page, () => page.locator(googleButton).click(), user.email)

    await expect(page).toHaveURL("/")
    // Firebase trusts Google for the address and drops the password nobody had proved was theirs
    expect(await lookUpAccount(user.uid)).toMatchObject({ emailVerified: true, providers: ["google.com"] })
    await expect(signInWithPassword(user.email, user.password)).rejects.toThrow()
    await expect(page.locator('[data-test="email-verification-notice"]')).toHaveCount(0)
  })

  test("explains that an account already uses the email with a password, when Google doesn't vouch for it", async ({ page }, testInfo) => {
    const user = await createUser(testInfo, "taken")
    await asGoogleAccountGoogleDoesNotVouchFor(page)
    await page.addInitScript(() => localStorage.setItem("dnd-terms-accepted", "true"))
    await page.goto("/auth")

    await chooseGoogleAccount(page, () => page.locator(googleButton).click(), user.email)

    await expect(page.locator('[data-test="auth-google-error"]')).toHaveText(
      "An account already uses this email with a password. Sign in with your email and password.",
    )
    await expect(page).toHaveURL("/auth")
    expect(await lookUpAccount(user.uid)).toMatchObject({ providers: ["password"] })
  })
})

test.describe("Deleting an account that signs in with Google", () => {
  async function openDeleteAccount(page: Page, email: string) {
    await signInWithGoogle(page, email)
    await page.goto("/settings/user")
    await page.locator('[data-test="delete-account-open"]').click()
    const dialog = page.getByRole("dialog", { name: "Delete Account" })
    await dialog.getByLabel("Type DELETE to confirm").fill("DELETE")
    return dialog
  }

  test("confirms it's you with Google rather than a password, then deletes the account", async ({ page }, testInfo) => {
    const email = uniqueEmail(testInfo, "google")
    const { uid } = await signInWithGoogleAs(email)
    const character = withUniqueId(testCharacter)
    await seedCharacter(uid, character)
    const dialog = await openDeleteAccount(page, email)

    await expect(dialog.getByLabel("Password")).toHaveCount(0)
    await chooseGoogleAccount(page, () => dialog.locator('[data-test="delete-account-submit"]').click(), email)

    await expect(page).toHaveURL("/auth")
    expect(await readCharacter(character.id)).toBeNull()
    expect(await uidForEmail(email)).toBeNull()
  })

  test("deletes nothing when another Google account is chosen", async ({ page }, testInfo) => {
    const email = uniqueEmail(testInfo, "google")
    const { uid } = await signInWithGoogleAs(email)
    const character = withUniqueId(testCharacter)
    await seedCharacter(uid, character)
    const dialog = await openDeleteAccount(page, email)

    await chooseGoogleAccount(page, () => dialog.locator('[data-test="delete-account-submit"]').click(), uniqueEmail(testInfo, "other"))

    await expect(dialog.locator('[data-test="delete-account-error"]')).toHaveText(
      "That isn't the Google account you sign in with, and nothing was deleted. Choose the one you use for TabulaPersonae.",
    )
    expect(await readCharacter(character.id)).not.toBeNull()
    expect(await lookUpAccount(uid)).toMatchObject({ providers: ["google.com"] })
  })
})
