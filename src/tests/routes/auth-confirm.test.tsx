vi.mock("@/lib/auth-context", () => ({
  useAuth: vi.fn(),
  AuthProvider: (props: ParentProps) => <>{props.children}</>,
  AuthContext: {},
}))

vi.mock("@/network/firebase-auth", () => ({
  applyEmailActionCode: vi.fn(),
  checkEmailActionCode: vi.fn(),
  checkPasswordResetCode: vi.fn(),
  setPasswordWithResetCode: vi.fn(),
}))

import { axe } from "vitest-axe"
import type { ParentProps } from "solid-js"
import { useSearchParams } from "@solidjs/router"
import type { MockInstance } from "vitest"

import { useAuth } from "@/lib/auth-context"
import {
  applyEmailActionCode,
  checkEmailActionCode,
  checkPasswordResetCode,
  setPasswordWithResetCode,
  type EmailActionInfo,
} from "@/network/firebase-auth"
import AuthConfirm from "@/routes/AuthConfirm"

import { cleanup, fireEvent, render, screen, waitFor } from "../test-utils"
import { createMockAuth, createTestUser } from "../mocks/auth"

const authError = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code })

function openLink(params: Record<string, string>) {
  // unknown: the router's own types for its search params
  vi.mocked(useSearchParams).mockReturnValue([params, vi.fn()] as unknown as ReturnType<typeof useSearchParams>)
}

/** What checkActionCode says of a link, with these fields replaced. */
function makeEmailActionInfo(overrides: Partial<EmailActionInfo> = {}): EmailActionInfo {
  return { operation: "VERIFY_EMAIL", email: "bilbo@shire.test", previousEmail: null, ...overrides }
}

let errorSpy: MockInstance<Console["error"]>
const refreshEmailVerified = vi.fn()
const resetPassword = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
  refreshEmailVerified.mockResolvedValue(true)
  resetPassword.mockResolvedValue(undefined)
  vi.mocked(useAuth).mockReturnValue(createMockAuth({ refreshEmailVerified, resetPassword }))
  vi.mocked(checkEmailActionCode).mockResolvedValue(makeEmailActionInfo())
  vi.mocked(checkPasswordResetCode).mockResolvedValue("bilbo@shire.test")
  vi.mocked(applyEmailActionCode).mockResolvedValue(undefined)
  vi.mocked(setPasswordWithResetCode).mockResolvedValue(undefined)
})

afterEach(() => {
  cleanup()
  errorSpy.mockRestore()
})

const heading = () => screen.getByRole("heading", { level: 1 })
const problem = () => screen.findByTestId("auth-confirm-problem")

describe("AuthConfirm — a link it can't use", () => {
  it.each([
    ["no parameters", {}],
    ["no code", { mode: "verifyEmail" }],
    ["a mode this app doesn't handle", { mode: "signIn", oobCode: "abc" }],
  ])("says a link with %s isn't valid, and checks nothing", async (_label, params) => {
    openLink(params)
    render(() => <AuthConfirm />)

    expect(await problem()).toHaveTextContent("This link isn't valid.")
    expect(heading()).toHaveTextContent("Email Link")
    expect(checkEmailActionCode).not.toHaveBeenCalled()
    expect(screen.getByTestId("auth-confirm-continue")).toHaveAttribute("href", "/")
  })
})

describe("AuthConfirm — verifying an email address", () => {
  beforeEach(() => {
    openLink({ mode: "verifyEmail", oobCode: "abc", continueUrl: `${window.location.origin}/character/c1` })
  })

  it("names the address, and waits for a click before using the code", async () => {
    render(() => <AuthConfirm />)

    expect(await screen.findByTestId("auth-confirm-prompt")).toHaveTextContent("Confirm that bilbo@shire.test is your email address.")
    expect(heading()).toHaveTextContent("Verify Your Email")
    expect(document.title).toBe("Verify Your Email | TabulaPersonae")
    expect(checkEmailActionCode).toHaveBeenCalledWith("abc")
    expect(applyEmailActionCode).not.toHaveBeenCalled()
  })

  it("verifies on the click, then offers to continue to the link's page", async () => {
    render(() => <AuthConfirm />)
    fireEvent.click(await screen.findByTestId("auth-confirm-apply"))

    expect(await screen.findByTestId("auth-confirm-done")).toHaveTextContent("Your email address is verified.")
    expect(applyEmailActionCode).toHaveBeenCalledWith("abc")
    expect(screen.getByTestId("auth-confirm-continue")).toHaveAttribute("href", "/character/c1")
  })

  it("moves focus to what verifying led to, as the button it replaced is gone", async () => {
    render(() => <AuthConfirm />)
    fireEvent.click(await screen.findByTestId("auth-confirm-apply"))

    const done = await screen.findByTestId("auth-confirm-done")
    await waitFor(() => expect(document.activeElement).toBe(done.parentElement))
  })

  it("reads a signed-in account again, so that the app and the rules see it verified", async () => {
    vi.mocked(useAuth).mockReturnValue(createMockAuth({ user: () => createTestUser(), refreshEmailVerified }))
    render(() => <AuthConfirm />)
    fireEvent.click(await screen.findByTestId("auth-confirm-apply"))

    await screen.findByTestId("auth-confirm-done")
    expect(refreshEmailVerified).toHaveBeenCalledOnce()
  })

  it("reads nothing again when no account is signed in on this browser", async () => {
    render(() => <AuthConfirm />)
    fireEvent.click(await screen.findByTestId("auth-confirm-apply"))

    await screen.findByTestId("auth-confirm-done")
    expect(refreshEmailVerified).not.toHaveBeenCalled()
  })

  it("still says the address is verified when the signed-in account couldn't be read again", async () => {
    const failure = new Error("offline")
    refreshEmailVerified.mockRejectedValue(failure)
    vi.mocked(useAuth).mockReturnValue(createMockAuth({ user: () => createTestUser(), refreshEmailVerified }))
    render(() => <AuthConfirm />)
    fireEvent.click(await screen.findByTestId("auth-confirm-apply"))

    expect(await screen.findByTestId("auth-confirm-done")).toBeInTheDocument()
    expect(errorSpy).toHaveBeenCalledWith("Failed to read the signed-in account again after an email link was used:", failure)
  })

  it("says how to get a new link when this one has expired", async () => {
    vi.mocked(checkEmailActionCode).mockRejectedValue(authError("auth/expired-action-code"))
    render(() => <AuthConfirm />)

    expect(await problem()).toHaveTextContent("This link has expired. Sign in and use Resend email to get a new one.")
    expect(screen.queryByTestId("auth-confirm-apply")).not.toBeInTheDocument()
  })

  it("says an invalid link may already have done its job", async () => {
    vi.mocked(checkEmailActionCode).mockRejectedValue(authError("auth/invalid-action-code"))
    render(() => <AuthConfirm />)

    expect(await problem()).toHaveTextContent("This link isn't valid. It may have been used already, or not copied in full. If you've already verified your address, there's nothing more to do.")
  })

  it("says so when the code expired between opening the page and the click", async () => {
    vi.mocked(applyEmailActionCode).mockRejectedValue(authError("auth/expired-action-code"))
    render(() => <AuthConfirm />)
    fireEvent.click(await screen.findByTestId("auth-confirm-apply"))

    expect(await problem()).toHaveTextContent("This link has expired.")
    expect(errorSpy).toHaveBeenCalledWith("Failed to use a verifyEmail link:", expect.anything())
  })

  it("offers to try again when the link couldn't be checked, and checks it again", async () => {
    vi.mocked(checkEmailActionCode).mockRejectedValueOnce(authError("auth/network-request-failed"))
    render(() => <AuthConfirm />)

    expect(await problem()).toHaveTextContent("Couldn't check this link. Check your connection and try again.")
    fireEvent.click(screen.getByTestId("auth-confirm-retry"))

    expect(await screen.findByTestId("auth-confirm-apply")).toBeInTheDocument()
    expect(checkEmailActionCode).toHaveBeenCalledTimes(2)
  })

  it("moves focus to the button Try Again led to, as Try Again is gone", async () => {
    vi.mocked(checkEmailActionCode).mockRejectedValueOnce(authError("auth/network-request-failed"))
    render(() => <AuthConfirm />)
    await problem()
    fireEvent.click(screen.getByTestId("auth-confirm-retry"))

    const apply = await screen.findByTestId("auth-confirm-apply")
    await waitFor(() => expect(document.activeElement).toBe(apply))
  })

  it("moves focus to the message when Try Again fails again", async () => {
    vi.mocked(checkEmailActionCode).mockRejectedValue(authError("auth/network-request-failed"))
    render(() => <AuthConfirm />)
    await problem()
    fireEvent.click(screen.getByTestId("auth-confirm-retry"))

    await waitFor(() => expect(checkEmailActionCode).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("auth-confirm-problem").parentElement?.parentElement))
  })

  it("leaves focus alone when the page's own first check finishes", async () => {
    render(() => <AuthConfirm />)

    await screen.findByTestId("auth-confirm-apply")
    expect(document.activeElement).toBe(document.body)
  })

  it("has no accessibility violations, before and after verifying", async () => {
    const { container } = render(() => <AuthConfirm />)
    await screen.findByTestId("auth-confirm-apply")
    expect((await axe(container)).violations).toHaveLength(0)

    fireEvent.click(screen.getByTestId("auth-confirm-apply"))
    await screen.findByTestId("auth-confirm-done")
    expect((await axe(container)).violations).toHaveLength(0)
  })
})

describe("AuthConfirm — resetting a password", () => {
  beforeEach(() => {
    openLink({ mode: "resetPassword", oobCode: "reset-code" })
  })

  const fillPasswords = (password: string, confirmation = password) => {
    fireEvent.input(screen.getByTestId("auth-confirm-new-password-input"), { target: { value: password } })
    fireEvent.input(screen.getByTestId("auth-confirm-confirm-password-input"), { target: { value: confirmation } })
  }
  const save = () => fireEvent.submit(screen.getByTestId("auth-confirm-password-form"))

  it("asks for a new password for the link's account", async () => {
    render(() => <AuthConfirm />)

    expect(await screen.findByTestId("auth-confirm-password-form")).toHaveTextContent("Choose a new password for bilbo@shire.test.")
    expect(heading()).toHaveTextContent("Reset Your Password")
    expect(checkPasswordResetCode).toHaveBeenCalledWith("reset-code")
  })

  it("moves focus to the new password field when Try Again leads to the form", async () => {
    vi.mocked(checkPasswordResetCode).mockRejectedValueOnce(authError("auth/network-request-failed"))
    render(() => <AuthConfirm />)
    await problem()
    fireEvent.click(screen.getByTestId("auth-confirm-retry"))

    const field = await screen.findByTestId("auth-confirm-new-password-input")
    await waitFor(() => expect(document.activeElement).toBe(field))
  })

  it("saves the new password, then offers to sign in", async () => {
    render(() => <AuthConfirm />)
    await screen.findByTestId("auth-confirm-password-form")

    fillPasswords("new-secret")
    save()

    expect(await screen.findByTestId("auth-confirm-done")).toHaveTextContent("Your password has been changed.")
    expect(setPasswordWithResetCode).toHaveBeenCalledWith("reset-code", "new-secret")
    expect(screen.getByTestId("auth-confirm-continue")).toHaveAttribute("href", "/auth")
  })

  it.each([
    ["a short password", "12345", "12345", "Password should be at least 6 characters"],
    ["passwords that differ", "new-secret", "new-secrets", "Passwords do not match"],
    ["no password", "", "", "New Password is required"],
  ])("refuses %s before saving", async (_label, password, confirmation, message) => {
    render(() => <AuthConfirm />)
    await screen.findByTestId("auth-confirm-password-form")

    fillPasswords(password, confirmation)
    save()

    expect(await screen.findByRole("alert")).toHaveTextContent(message)
    expect(setPasswordWithResetCode).not.toHaveBeenCalled()
  })

  it("explains a password the server finds too weak, and keeps the form", async () => {
    vi.mocked(setPasswordWithResetCode).mockRejectedValue(authError("auth/weak-password"))
    render(() => <AuthConfirm />)
    await screen.findByTestId("auth-confirm-password-form")

    fillPasswords("123456")
    save()

    expect(await screen.findByTestId("auth-confirm-error")).toHaveTextContent("Password should be at least 6 characters.")
    expect(screen.getByTestId("auth-confirm-password-form")).toBeInTheDocument()
  })

  it("says how to get a new link when this one has expired", async () => {
    vi.mocked(checkPasswordResetCode).mockRejectedValue(authError("auth/expired-action-code"))
    render(() => <AuthConfirm />)

    expect(await problem()).toHaveTextContent("This link has expired. Ask for a new one with Forgot password? on the sign-in page.")
  })

  it("says an invalid link isn't valid", async () => {
    vi.mocked(checkPasswordResetCode).mockRejectedValue(authError("auth/invalid-action-code"))
    render(() => <AuthConfirm />)

    expect(await problem()).toHaveTextContent("This link isn't valid.")
    expect(screen.queryByTestId("auth-confirm-password-form")).not.toBeInTheDocument()
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <AuthConfirm />)
    await screen.findByTestId("auth-confirm-password-form")
    expect((await axe(container)).violations).toHaveLength(0)
  })
})

describe("AuthConfirm — undoing a change of email address", () => {
  beforeEach(() => {
    openLink({ mode: "recoverEmail", oobCode: "recover-code" })
    vi.mocked(checkEmailActionCode).mockResolvedValue(makeEmailActionInfo({
      operation: "RECOVER_EMAIL",
      email: "bilbo@shire.test",
      previousEmail: "thief@mordor.test",
    }))
  })

  it("names both addresses, and waits for a click", async () => {
    render(() => <AuthConfirm />)

    expect(await screen.findByTestId("auth-confirm-prompt")).toHaveTextContent(
      "Your account's email address was changed to thief@mordor.test. Change it back to bilbo@shire.test?",
    )
    expect(heading()).toHaveTextContent("Undo Email Change")
    expect(applyEmailActionCode).not.toHaveBeenCalled()
  })

  it("restores the address on the click, then offers a new password in case the account was taken over", async () => {
    render(() => <AuthConfirm />)
    fireEvent.click(await screen.findByTestId("auth-confirm-apply"))

    expect(await screen.findByTestId("auth-confirm-done")).toHaveTextContent("Your account's email address is bilbo@shire.test again.")
    expect(applyEmailActionCode).toHaveBeenCalledWith("recover-code")

    fireEvent.click(screen.getByTestId("auth-confirm-send-reset"))

    await waitFor(() => expect(screen.getByTestId("auth-confirm-reset-status")).toHaveTextContent("We've sent a link to reset your password to bilbo@shire.test."))
    expect(resetPassword).toHaveBeenCalledWith("bilbo@shire.test")
    expect(screen.getByTestId("auth-confirm-send-reset")).toBeDisabled()
  })

  it("doesn't read the signed-in account again, as the change it undoes has ended the account's sessions", async () => {
    vi.mocked(useAuth).mockReturnValue(createMockAuth({ user: () => createTestUser(), refreshEmailVerified, resetPassword }))
    render(() => <AuthConfirm />)
    fireEvent.click(await screen.findByTestId("auth-confirm-apply"))

    await screen.findByTestId("auth-confirm-done")
    expect(refreshEmailVerified).not.toHaveBeenCalled()
  })

  it("says so when the reset email couldn't be sent", async () => {
    resetPassword.mockRejectedValue(authError("auth/network-request-failed"))
    render(() => <AuthConfirm />)
    fireEvent.click(await screen.findByTestId("auth-confirm-apply"))
    fireEvent.click(await screen.findByTestId("auth-confirm-send-reset"))

    await waitFor(() => expect(screen.getByTestId("auth-confirm-reset-status")).toHaveTextContent("Couldn't send the email. Please try again."))
    expect(screen.getByTestId("auth-confirm-send-reset")).toBeEnabled()
  })

  it.each([
    ["auth/expired-action-code", "This link has expired."],
    ["auth/invalid-action-code", "This link isn't valid."],
  ])("explains %s", async (code, message) => {
    vi.mocked(checkEmailActionCode).mockRejectedValue(authError(code))
    render(() => <AuthConfirm />)

    expect(await problem()).toHaveTextContent(message)
  })

  it("has no accessibility violations once restored", async () => {
    const { container } = render(() => <AuthConfirm />)
    fireEvent.click(await screen.findByTestId("auth-confirm-apply"))
    await screen.findByTestId("auth-confirm-done")
    expect((await axe(container)).violations).toHaveLength(0)
  })
})

describe("AuthConfirm — verifying a new email address before changing to it", () => {
  beforeEach(() => {
    openLink({ mode: "verifyAndChangeEmail", oobCode: "change-code" })
    vi.mocked(checkEmailActionCode).mockResolvedValue(makeEmailActionInfo({
      operation: "VERIFY_AND_CHANGE_EMAIL",
      email: "bilbo@rivendell.test",
      previousEmail: "bilbo@shire.test",
    }))
  })

  it("names both addresses, and waits for a click", async () => {
    render(() => <AuthConfirm />)

    expect(await screen.findByTestId("auth-confirm-prompt")).toHaveTextContent(
      "Change your account's email address from bilbo@shire.test to bilbo@rivendell.test?",
    )
    expect(heading()).toHaveTextContent("Change Your Email")
    expect(applyEmailActionCode).not.toHaveBeenCalled()
  })

  it("changes the address on the click, without reading the signed-in account again, which would sign it out", async () => {
    vi.mocked(useAuth).mockReturnValue(createMockAuth({ user: () => createTestUser(), refreshEmailVerified }))
    render(() => <AuthConfirm />)
    fireEvent.click(await screen.findByTestId("auth-confirm-apply"))

    expect(await screen.findByTestId("auth-confirm-done")).toHaveTextContent(
      "Your account's email address is now bilbo@rivendell.test. Sign in with it from now on.",
    )
    expect(applyEmailActionCode).toHaveBeenCalledWith("change-code")
    expect(refreshEmailVerified).not.toHaveBeenCalled()
  })

  it("refuses a link whose code is for another operation, rather than doing what the code is for", async () => {
    vi.mocked(checkEmailActionCode).mockResolvedValue(makeEmailActionInfo({ operation: "RECOVER_EMAIL" }))
    render(() => <AuthConfirm />)

    expect(await problem()).toHaveTextContent("This link isn't valid.")
    expect(screen.queryByTestId("auth-confirm-apply")).not.toBeInTheDocument()
  })

  it.each([
    ["auth/expired-action-code", "This link has expired. Ask for the change again."],
    ["auth/invalid-action-code", "This link isn't valid."],
  ])("explains %s", async (code, message) => {
    vi.mocked(checkEmailActionCode).mockRejectedValue(authError(code))
    render(() => <AuthConfirm />)

    expect(await problem()).toHaveTextContent(message)
  })
})
