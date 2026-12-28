import { expect, type Page, type TestInfo } from "@playwright/test"

import {
  createUser,
  deleteAccountWithEmail,
  emailActionPath,
  latestEmail,
  sendPasswordResetEmail,
  sendVerificationEmailAs,
  signIn,
  signInWithPassword,
} from "../e2e/emulator"
import { EMULATOR_BASE_URL, settle, test } from "./campaign-helpers"

// An account whose email isn't verified yet, and the page that the links in Firebase's emails open, against the
// emulators. The link pages show the account's address, so each test has a fixed one of its own.

test.use({ baseURL: EMULATOR_BASE_URL })

async function accountWithEmail(testInfo: TestInfo, email: string, verified: boolean) {
  await deleteAccountWithEmail(email)
  return createUser(testInfo, undefined, { email, verified })
}

async function openVerifyEmailLink(page: Page, testInfo: TestInfo, email: string) {
  const user = await accountWithEmail(testInfo, email, false)
  const { idToken } = await signInWithPassword(user.email, user.password)
  await sendVerificationEmailAs(idToken)
  await page.goto(emailActionPath(await latestEmail(user.email, "VERIFY_EMAIL")))
  await expect(page.locator('[data-test="auth-confirm-apply"]')).toBeVisible()
}

test.describe("Email not verified", () => {
  test("home page with the notice, and campaigns waiting for it", async ({ page }, testInfo) => {
    await signIn(page, await createUser(testInfo, "unverified", { verified: false }))
    await expect(page.locator('[data-test="email-verification-notice"]')).toBeVisible()
    await expect(page.locator('[data-test="campaigns-unverified"]')).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot("home-email-unverified.png", { fullPage: true })
  })
})

test.describe("Email link page", () => {
  test("asking to verify the address", async ({ page }, testInfo) => {
    await openVerifyEmailLink(page, testInfo, "ann-verify@e2e.test")
    await settle(page)
    await expect(page).toHaveScreenshot("auth-confirm-verify.png", { fullPage: true })
  })

  test("address verified", async ({ page }, testInfo) => {
    await openVerifyEmailLink(page, testInfo, "ann-verified@e2e.test")
    await page.locator('[data-test="auth-confirm-apply"]').click()
    await expect(page.locator('[data-test="auth-confirm-done"]')).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot("auth-confirm-verified.png", { fullPage: true })
  })

  test("choosing a new password", async ({ page }, testInfo) => {
    const user = await accountWithEmail(testInfo, "ann-reset@e2e.test", true)
    await sendPasswordResetEmail(user.email)
    await page.goto(emailActionPath(await latestEmail(user.email, "PASSWORD_RESET")))
    await expect(page.locator('[data-test="auth-confirm-password-form"]')).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot("auth-confirm-reset-password.png", { fullPage: true })
  })

  test("a link that isn't valid", async ({ page }) => {
    await page.goto("/auth/confirm?mode=verifyEmail&oobCode=not-a-real-code")
    await expect(page.locator('[data-test="auth-confirm-problem"]')).toBeVisible()
    await settle(page)
    await expect(page).toHaveScreenshot("auth-confirm-invalid.png", { fullPage: true })
  })
})
