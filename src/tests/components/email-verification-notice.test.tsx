vi.mock("@/lib/auth-context", () => ({ useAuth: vi.fn() }))
vi.mock("@/hooks/use-toast", async () => (await import("../mocks/toast")).toastModuleMock)

import { createSignal } from "solid-js"
import { axe } from "vitest-axe"
import type { MockInstance } from "vitest"

import EmailVerificationNotice from "@/components/email-verification-notice"
import { useAuth } from "@/lib/auth-context"

import { createMockAuth, createTestUser } from "../mocks/auth"
import { mockToast } from "../mocks/toast"
import { cleanup, fireEvent, render, screen, waitFor } from "../test-utils"

const authError = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code })
const user = createTestUser({ email: "bilbo@shire.test" })
const resendVerificationEmail = vi.fn()
const refreshEmailVerified = vi.fn()
let errorSpy: MockInstance<Console["error"]>

function signInUnverified() {
  const [verified, setVerified] = createSignal(false)
  refreshEmailVerified.mockResolvedValue(false)
  vi.mocked(useAuth).mockReturnValue(createMockAuth({ user: () => user, emailVerified: verified, resendVerificationEmail, refreshEmailVerified }))
  return setVerified
}

const status = () => screen.getByTestId("email-verification-status")

beforeEach(() => {
  vi.clearAllMocks()
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
  resendVerificationEmail.mockResolvedValue(undefined)
})

afterEach(() => {
  cleanup()
  errorSpy.mockRestore()
})

describe("EmailVerificationNotice", () => {
  it("asks a signed-in account with an unverified address to verify it, and says what that unlocks", () => {
    signInUnverified()
    render(() => <EmailVerificationNotice />)

    expect(screen.getByTestId("email-verification-notice")).toHaveTextContent("Verify your email to share characters and use campaigns.")
  })

  it.each([
    ["a verified account", () => createMockAuth({ user: () => user, emailVerified: () => true })],
    ["nobody signed in", () => createMockAuth({ user: () => null, emailVerified: () => false })],
  ])("shows nothing to %s", (_label, auth) => {
    vi.mocked(useAuth).mockReturnValue(auth())
    render(() => <EmailVerificationNotice />)

    expect(screen.queryByTestId("email-verification-notice")).not.toBeInTheDocument()
  })

  it("sends the email again and says where it went", async () => {
    signInUnverified()
    render(() => <EmailVerificationNotice />)

    fireEvent.click(screen.getByTestId("email-verification-resend"))

    await waitFor(() => expect(status()).toHaveTextContent("We've sent a new link to bilbo@shire.test. It can take a few minutes to arrive."))
    expect(resendVerificationEmail).toHaveBeenCalledOnce()
  })

  it.each([
    ["auth/too-many-requests", "We've sent several emails recently. Try again in a few minutes."],
    ["auth/network-request-failed", "Couldn't send the email. Check your connection and try again."],
  ])("explains %s when the email can't be sent", async (code, message) => {
    signInUnverified()
    resendVerificationEmail.mockRejectedValue(authError(code))
    render(() => <EmailVerificationNotice />)

    fireEvent.click(screen.getByTestId("email-verification-resend"))

    await waitFor(() => expect(status()).toHaveTextContent(message))
  })

  it("sends only one email for a double click", async () => {
    signInUnverified()
    render(() => <EmailVerificationNotice />)

    fireEvent.click(screen.getByTestId("email-verification-resend"))
    fireEvent.click(screen.getByTestId("email-verification-resend"))

    await waitFor(() => expect(status()).not.toBeEmptyDOMElement())
    expect(resendVerificationEmail).toHaveBeenCalledOnce()
  })

  it("keeps the buttons focusable while busy, so that the one pressed keeps the focus", () => {
    signInUnverified()
    resendVerificationEmail.mockReturnValue(new Promise(() => {}))
    render(() => <EmailVerificationNotice />)
    const resend = screen.getByTestId("email-verification-resend")
    resend.focus()

    fireEvent.click(resend)

    expect(resend).toBeEnabled()
    expect(resend).toHaveFocus()
  })

  it("says the address isn't verified yet when checking finds it isn't", async () => {
    signInUnverified()
    render(() => <EmailVerificationNotice />)

    fireEvent.click(screen.getByTestId("email-verification-check"))

    await waitFor(() => expect(status()).toHaveTextContent("Your email address isn't verified yet. Open the link in the email we sent to bilbo@shire.test."))
  })

  it("goes away once checking finds the address verified, says so in a toast, and lets the page take focus", async () => {
    const setVerified = signInUnverified()
    refreshEmailVerified.mockImplementation(async () => {
      setVerified(true)
      return true
    })
    const onHidden = vi.fn()
    render(() => <EmailVerificationNotice onHidden={onHidden} />)

    fireEvent.click(screen.getByTestId("email-verification-check"))

    await waitFor(() => expect(screen.queryByTestId("email-verification-notice")).not.toBeInTheDocument())
    expect(mockToast).toHaveBeenCalledWith({ title: "Email verified", description: "You can now share characters and use campaigns." })
    expect(onHidden).toHaveBeenCalledOnce()
  })

  it("says so when the check fails", async () => {
    signInUnverified()
    const failure = new Error("offline")
    refreshEmailVerified.mockRejectedValue(failure)
    render(() => <EmailVerificationNotice />)

    fireEvent.click(screen.getByTestId("email-verification-check"))

    await waitFor(() => expect(status()).toHaveTextContent("Couldn't check. Check your connection and try again."))
    expect(errorSpy).toHaveBeenCalledWith("Failed to check whether the email address has been verified:", failure)
  })

  it("has no accessibility violations while showing a message", async () => {
    signInUnverified()
    const { container } = render(() => <EmailVerificationNotice />)
    fireEvent.click(screen.getByTestId("email-verification-resend"))
    await waitFor(() => expect(status()).not.toBeEmptyDOMElement())

    expect((await axe(container)).violations).toHaveLength(0)
  })
})
