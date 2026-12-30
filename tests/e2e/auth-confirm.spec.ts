import type { Page } from "@playwright/test"

import {
  changeEmailAs,
  createUser,
  emailActionPath,
  emailsSentTo,
  latestEmail,
  lookUpAccount,
  sendPasswordResetEmail,
  sendVerificationEmailAs,
  sendVerifyAndChangeEmail,
  signIn,
  signInWithPassword,
  uniqueEmail,
} from "./emulator"
import { test, expect } from "./test"

// The page that the links in Firebase's emails open (/auth/confirm), against the Auth emulator, which keeps each
// email's code for the test to read instead of sending it. Each final state is scanned with axe by the shared `test`.
// An expired link can't be made in the emulator, so that state is covered by the unit tests only.

const prompt = '[data-test="auth-confirm-prompt"]'
const apply = '[data-test="auth-confirm-apply"]'
const done = '[data-test="auth-confirm-done"]'
const problem = '[data-test="auth-confirm-problem"]'

async function expectHeading(page: Page, name: string) {
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible()
}

test.describe("Verifying an email address from its link", () => {
  test("@mobile verifies the address only once it's confirmed, and the signed-in app stops asking for it", async ({ page }, testInfo) => {
    const user = await createUser(testInfo, "unverified", { verified: false })
    await signIn(page, user)
    await expect(page.locator('[data-test="email-verification-notice"]')).toBeVisible()
    const { idToken } = await signInWithPassword(user.email, user.password)
    await sendVerificationEmailAs(idToken)

    await page.goto(emailActionPath(await latestEmail(user.email, "VERIFY_EMAIL")))

    await expectHeading(page, "Verify Your Email")
    await expect(page.locator(prompt)).toHaveText(`Confirm that ${user.email} is your email address.`)
    // Opening the link alone uses nothing up, as an email scanner opening it would
    expect(await lookUpAccount(user.uid)).toMatchObject({ emailVerified: false })
    await page.locator(apply).click()
    await expect(page.locator(done)).toHaveText("Your email address is verified. You can now share characters and use campaigns.")
    await expect(page.locator(done).locator("..")).toBeFocused()
    expect(await lookUpAccount(user.uid)).toMatchObject({ emailVerified: true })

    await page.locator('[data-test="auth-confirm-continue"]').click()
    await expect(page).toHaveURL("/")
    await expect(page.locator('[data-test="email-verification-notice"]')).toHaveCount(0)
    await expect(page.locator('[data-test="new-campaign-button"]')).toBeVisible()
  })

  test("says a link that has been used already isn't valid, and that a verified address needs nothing more", async ({ page }, testInfo) => {
    const user = await createUser(testInfo, "unverified", { verified: false })
    const { idToken } = await signInWithPassword(user.email, user.password)
    await sendVerificationEmailAs(idToken)
    const link = emailActionPath(await latestEmail(user.email, "VERIFY_EMAIL"))
    await page.goto(link)
    await page.locator(apply).click()
    await expect(page.locator(done)).toBeVisible()

    await page.goto(link)

    await expect(page.locator(problem)).toHaveText(
      "This link isn't valid. It may have been used already, or not copied in full. If you've already verified your address, there's nothing more to do.",
    )
    await expect(page.locator(apply)).toHaveCount(0)
  })
})

test.describe("Resetting a password from its link", () => {
  test("sets the new password, after which the account signs in with it", async ({ page }, testInfo) => {
    const user = await createUser(testInfo)
    await sendPasswordResetEmail(user.email)
    const newPassword = "new-horse-battery"

    await page.goto(emailActionPath(await latestEmail(user.email, "PASSWORD_RESET")))

    await expectHeading(page, "Reset Your Password")
    await expect(page.locator('[data-test="auth-confirm-password-form"]')).toContainText(`Choose a new password for ${user.email}.`)
    await page.getByLabel("New Password").fill(newPassword)
    await page.getByLabel("Confirm Password").fill(newPassword)
    await page.locator('[data-test="auth-confirm-save-password"]').click()
    await expect(page.locator(done)).toHaveText("Your password has been changed. Sign in with your new password.")
    await expect(signInWithPassword(user.email, newPassword)).resolves.toMatchObject({ uid: user.uid })
    await expect(signInWithPassword(user.email, user.password)).rejects.toThrow()

    await page.locator('[data-test="auth-confirm-continue"]').click()
    await expect(page).toHaveURL("/auth")
  })

  test("says a link with a code Firebase never sent isn't valid, and offers no form", async ({ page }) => {
    await page.goto("/auth/confirm?mode=resetPassword&oobCode=not-a-real-code")

    await expectHeading(page, "Reset Your Password")
    await expect(page.locator(problem)).toHaveText("This link isn't valid. It may have been used already, or not copied in full.")
    await expect(page.locator('[data-test="auth-confirm-password-form"]')).toHaveCount(0)
  })
})

test.describe("Undoing an email change from its link", () => {
  test("puts the old address back, then offers to reset the password", async ({ page }, testInfo) => {
    const user = await createUser(testInfo)
    const newEmail = uniqueEmail(testInfo, "changed")
    const { idToken } = await signInWithPassword(user.email, user.password)
    await changeEmailAs(idToken, newEmail)

    await page.goto(emailActionPath(await latestEmail(user.email, "RECOVER_EMAIL")))

    await expectHeading(page, "Undo Email Change")
    // Firebase also says which address it was changed to, but the emulator doesn't: the unit tests cover that wording
    await expect(page.locator(prompt)).toContainText(`Change it back to ${user.email}?`)
    await page.locator(apply).click()
    await expect(page.locator(done)).toHaveText(`Your account's email address is ${user.email} again.`)
    expect(await lookUpAccount(user.uid)).toMatchObject({ email: user.email })

    await page.locator('[data-test="auth-confirm-send-reset"]').click()
    await expect(page.locator('[data-test="auth-confirm-reset-status"]')).toHaveText(`We've sent a link to reset your password to ${user.email}.`)
    await expect.poll(async () => (await emailsSentTo(user.email)).some((email) => email.requestType === "PASSWORD_RESET")).toBe(true)
  })
})

test.describe("Changing the email address from its link", () => {
  test("changes the account to the new address once it's confirmed", async ({ page }, testInfo) => {
    const user = await createUser(testInfo)
    const newEmail = uniqueEmail(testInfo, "new")
    const { idToken } = await signInWithPassword(user.email, user.password)
    await sendVerifyAndChangeEmail(idToken, newEmail)

    await page.goto(emailActionPath(await latestEmail(user.email, "VERIFY_AND_CHANGE_EMAIL")))

    await expectHeading(page, "Change Your Email")
    await expect(page.locator(prompt)).toHaveText(`Change your account's email address from ${user.email} to ${newEmail}?`)
    await page.locator(apply).click()
    await expect(page.locator(done)).toHaveText(`Your account's email address is now ${newEmail}. Sign in with it from now on.`)
    expect(await lookUpAccount(user.uid)).toMatchObject({ email: newEmail, emailVerified: true })
  })

  test("says a link whose code has been used isn't valid", async ({ page }, testInfo) => {
    const user = await createUser(testInfo)
    const { idToken } = await signInWithPassword(user.email, user.password)
    await sendVerifyAndChangeEmail(idToken, uniqueEmail(testInfo, "new"))
    const link = emailActionPath(await latestEmail(user.email, "VERIFY_AND_CHANGE_EMAIL"))
    await page.goto(link)
    await page.locator(apply).click()
    await expect(page.locator(done)).toBeVisible()

    await page.goto(link)

    await expect(page.locator(problem)).toHaveText("This link isn't valid. It may have been used already, or not copied in full.")
  })
})
