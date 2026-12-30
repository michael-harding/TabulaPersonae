vi.mock("@/network/firebase-auth", () => ({
  applyEmailActionCode: vi.fn(),
  checkEmailActionCode: vi.fn(),
  checkPasswordResetCode: vi.fn(),
  setPasswordWithResetCode: vi.fn(),
}))

import {
  applyEmailActionCode,
  checkEmailActionCode,
  checkPasswordResetCode,
  setPasswordWithResetCode,
} from "@/network/firebase-auth"
import {
  applyEmailAction,
  checkEmailAction,
  emailActionFailure,
  MismatchedEmailActionError,
  readEmailActionLink,
  resetPasswordWithLink,
  type EmailActionLink,
} from "@/lib/email-actions"

const authError = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code })

/** A link as Firebase writes it into an email, with these parameters replaced. */
function makeEmailActionLink(overrides: Partial<EmailActionLink> = {}): EmailActionLink {
  return { mode: "verifyEmail", code: "oob-code", continuePath: "/", ...overrides }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("readEmailActionLink", () => {
  it.each(["verifyEmail", "resetPassword", "recoverEmail", "verifyAndChangeEmail"])("reads a %s link", (mode) => {
    expect(readEmailActionLink({ mode, oobCode: "abc", apiKey: "key", lang: "en" })).toEqual({ mode, code: "abc", continuePath: "/" })
  })

  it("takes the first of a repeated parameter", () => {
    expect(readEmailActionLink({ mode: ["resetPassword", "verifyEmail"], oobCode: ["abc", "def"] })).toEqual({
      mode: "resetPassword",
      code: "abc",
      continuePath: "/",
    })
  })

  it.each([
    ["no code", { mode: "verifyEmail" }],
    ["an empty code", { mode: "verifyEmail", oobCode: "" }],
    ["no mode", { oobCode: "abc" }],
    ["a mode this app doesn't handle", { mode: "signIn", oobCode: "abc" }],
    ["the mode for a second factor, which accounts here never have", { mode: "revertSecondFactorAddition", oobCode: "abc" }],
  ])("refuses a link with %s", (_label, params) => {
    expect(readEmailActionLink(params)).toBeNull()
  })

  it("offers the continue URL's page of this app, with its query and hash", () => {
    const link = readEmailActionLink({ mode: "verifyEmail", oobCode: "abc", continueUrl: `${window.location.origin}/campaign/c1?tab=players#npcs` })
    expect(link?.continuePath).toBe("/campaign/c1?tab=players#npcs")
  })

  it.each([
    ["another site", "https://evil.example/"],
    ["a scheme-relative address", "//evil.example/"],
    ["a script", "javascript:alert(1)"],
    ["something that isn't a URL", "not a url"],
    ["a value that isn't text", 42],
  ])("offers the home page instead of %s", (_label, continueUrl) => {
    expect(readEmailActionLink({ mode: "verifyEmail", oobCode: "abc", continueUrl })?.continuePath).toBe("/")
  })
})

describe("emailActionFailure", () => {
  it.each([
    ["auth/expired-action-code", "expired"],
    ["auth/invalid-action-code", "invalid"],
    ["auth/user-disabled", "invalid"],
    ["auth/user-not-found", "invalid"],
    ["auth/network-request-failed", "failed"],
    ["auth/internal-error", "failed"],
  ])("takes %s as %s", (code, failure) => {
    expect(emailActionFailure(authError(code))).toBe(failure)
  })

  it("takes a failure without a code as one that may work when tried again", () => {
    expect(emailActionFailure(new Error("offline"))).toBe("failed")
  })
})

describe("checkEmailAction", () => {
  it("reads a password reset link's address from the reset check, which doesn't use the code up", async () => {
    vi.mocked(checkPasswordResetCode).mockResolvedValue("a@b.c")

    await expect(checkEmailAction(makeEmailActionLink({ mode: "resetPassword" }))).resolves.toEqual({ email: "a@b.c", previousEmail: null })
    expect(checkPasswordResetCode).toHaveBeenCalledWith("oob-code")
    expect(checkEmailActionCode).not.toHaveBeenCalled()
  })

  it.each([
    ["verifyEmail", "VERIFY_EMAIL"],
    ["recoverEmail", "RECOVER_EMAIL"],
    ["verifyAndChangeEmail", "VERIFY_AND_CHANGE_EMAIL"],
  ] as const)("reads a %s link's addresses without using it up", async (mode, operation) => {
    vi.mocked(checkEmailActionCode).mockResolvedValue({ operation, email: "old@b.c", previousEmail: "new@b.c" })

    await expect(checkEmailAction(makeEmailActionLink({ mode }))).resolves.toEqual({ email: "old@b.c", previousEmail: "new@b.c" })
    expect(checkEmailActionCode).toHaveBeenCalledWith("oob-code")
    expect(applyEmailActionCode).not.toHaveBeenCalled()
  })

  it("refuses, as invalid, a link whose mode isn't what its code is for", async () => {
    vi.mocked(checkEmailActionCode).mockResolvedValue({ operation: "VERIFY_AND_CHANGE_EMAIL", email: "new@b.c", previousEmail: "old@b.c" })

    const failure = await checkEmailAction(makeEmailActionLink({ mode: "verifyEmail" })).catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(MismatchedEmailActionError)
    expect(emailActionFailure(failure)).toBe("invalid")
  })

  it("passes on an expired link", async () => {
    const failure = authError("auth/expired-action-code")
    vi.mocked(checkEmailActionCode).mockRejectedValue(failure)

    await expect(checkEmailAction(makeEmailActionLink())).rejects.toBe(failure)
  })
})

describe("applyEmailAction and resetPasswordWithLink", () => {
  it("uses the link's code", async () => {
    await applyEmailAction(makeEmailActionLink())

    expect(applyEmailActionCode).toHaveBeenCalledWith("oob-code")
  })

  it("sets the new password with the link's code", async () => {
    await resetPasswordWithLink(makeEmailActionLink({ mode: "resetPassword" }), "new-secret")

    expect(setPasswordWithResetCode).toHaveBeenCalledWith("oob-code", "new-secret")
  })
})
