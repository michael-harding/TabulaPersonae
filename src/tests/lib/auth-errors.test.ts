import { authErrorCode, isQuietAuthFailure, signInErrorMessage, verificationEmailErrorMessage } from "@/lib/auth-errors"

describe("authErrorCode", () => {
  it("reads Firebase's error code", () => {
    expect(authErrorCode(Object.assign(new Error("x"), { code: "auth/popup-blocked" }))).toBe("auth/popup-blocked")
  })

  it.each([
    ["an error without a code", new Error("x")],
    ["a code that is not text", { code: 42 }],
    ["null", null],
    ["a string", "auth/popup-blocked"],
  ])("gives no code for %s", (_label, error) => {
    expect(authErrorCode(error)).toBe("")
  })
})

describe("isQuietAuthFailure", () => {
  it.each(["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"])("is true for %s", (code) => {
    expect(isQuietAuthFailure(code)).toBe(true)
  })

  it.each(["auth/popup-blocked", "auth/user-mismatch", ""])("is false for %j", (code) => {
    expect(isQuietAuthFailure(code)).toBe(false)
  })
})

describe("signInErrorMessage", () => {
  it.each([
    ["auth/user-not-found", "No user found with this email address."],
    ["auth/wrong-password", "Incorrect password. If you've used Continue with Google with this email, use it again."],
    ["auth/invalid-credential", "Incorrect email or password. If you've used Continue with Google with this email, use it again."],
    ["auth/invalid-login-credentials", "Incorrect email or password. If you've used Continue with Google with this email, use it again."],
    ["auth/email-already-in-use", "An account with this email already exists."],
    ["auth/weak-password", "Password should be at least 6 characters."],
    ["auth/invalid-email", "Invalid email address."],
    ["auth/too-many-requests", "Too many failed attempts. Please try again later."],
    ["auth/popup-blocked", "Your browser blocked the Google sign-in window. Allow pop-ups for this site, then try again."],
    ["auth/account-exists-with-different-credential", "An account already uses this email with a password. Sign in with your email and password."],
    ["auth/network-request-failed", "Couldn't reach the sign-in service. Check your connection and try again."],
    ["auth/some-new-code", "An error occurred. Please try again."],
    ["", "An error occurred. Please try again."],
  ])("explains %j as %j", (code, message) => {
    expect(signInErrorMessage(code)).toBe(message)
  })
})

describe("verificationEmailErrorMessage", () => {
  it.each([
    ["auth/too-many-requests", "We've sent several emails recently. Try again in a few minutes."],
    ["auth/network-request-failed", "Couldn't send the email. Check your connection and try again."],
    ["auth/internal-error", "Couldn't send the email. Please try again."],
  ])("explains %j as %j", (code, message) => {
    expect(verificationEmailErrorMessage(code)).toBe(message)
  })
})
