vi.mock("@/lib/auth-context", () => ({
  useAuth: vi.fn(),
  AuthProvider: (props: ParentProps) => <>{props.children}</>,
  AuthContext: {},
}))

import { axe } from "vitest-axe"
import type { ParentProps } from "solid-js"
import { useSearchParams } from "@solidjs/router"

import { useAuth } from "@/lib/auth-context"
import Auth from "@/routes/Auth"

import { cleanup, render, screen, fireEvent, waitFor, within, cleanupPortals } from "../test-utils"
import { createMockAuth, createTestUser } from "../mocks/auth"
import { mockNavigate } from "../mocks/router"

const mockUseAuth = vi.mocked(useAuth)

// window.location.reload is non-configurable in jsdom by default — redefine once.
const mockReload = vi.fn()
Object.defineProperty(window, "location", {
  value: { ...window.location, reload: mockReload },
  configurable: true,
  writable: true,
})

function setupAuth(overrides: Partial<ReturnType<typeof useAuth>> = {}) {
  mockUseAuth.mockReturnValue(createMockAuth({
    signIn: vi.fn().mockResolvedValue(undefined),
    signUp: vi.fn().mockResolvedValue(undefined),
    signInWithGoogle: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(undefined),
    resetPassword: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }))
}

// Kobalte keeps the dialog element in the DOM with data-closed when closed;
// it is only "open" when data-expanded is present.
function dialogIsOpen() {
  const dialog = screen.queryByRole("dialog")
  return dialog != null && dialog.hasAttribute("data-expanded")
}

beforeEach(() => {
  vi.clearAllMocks()
  cleanup()
  cleanupPortals()
  localStorage.clear()
  mockReload.mockReset()
  setupAuth()
})

afterEach(() => {
  cleanup()
  cleanupPortals()
})

// TermsOfUse and PrivacyPolicy pages have their own dedicated test files
// (src/tests/routes/terms-of-use.test.tsx, privacy-policy.test.tsx) — see those
// for heading/content/back-link/accessibility coverage.

describe("Auth page — loading", () => {
  it("shows the loading screen, not the sign-in form, while the sign-in state is unknown", () => {
    setupAuth({ loading: () => true })
    render(() => <Auth />)
    expect(screen.getByRole("status")).toHaveTextContent("Loading...")
    expect(screen.queryByTestId("auth-skip-button")).not.toBeInTheDocument()
  })
})

describe("Auth page — logo", () => {
  it("shows the app logo above the title", () => {
    render(() => <Auth />)
    expect(screen.getByTestId("auth-logo")).toHaveAttribute("src", "/logo.svg")
  })
})

// ─── Auth page — sign-up legal notice ────────────────────────────────────────

describe("Auth page — sign-up legal notice", () => {
  it("shows Terms of Use and Privacy Policy links once sign-up tab is selected", async () => {
    render(() => <Auth />)
    fireEvent.click(screen.getByRole("button", { name: /sign up/i }))

    const termsLink = await screen.findByRole("link", { name: /terms of use/i })
    const privacyLink = await screen.findByRole("link", { name: /privacy policy/i })
    expect(termsLink).toHaveAttribute("href", "/terms")
    expect(privacyLink).toHaveAttribute("href", "/privacy")
  })

  it("hides the legal notice when sign-in tab is selected", () => {
    render(() => <Auth />)
    expect(screen.queryByText(/by creating an account/i)).not.toBeInTheDocument()
  })
})

// ─── Auth page — ConsentModal (sign-up flow) ─────────────────────────────────

describe("Auth page — ConsentModal shown during sign-up", () => {
  function fillAndSubmitSignUp() {
    fireEvent.click(screen.getByRole("button", { name: /sign up/i }))
    fireEvent.input(screen.getByLabelText(/^display name$/i), { target: { value: "Bilbo" } })
    fireEvent.input(screen.getByLabelText(/^email$/i), { target: { value: "user@test.com" } })
    fireEvent.input(screen.getByLabelText(/^password$/i), { target: { value: "password123" } })
    fireEvent.input(screen.getByLabelText(/confirm password/i), { target: { value: "password123" } })
    fireEvent.submit(screen.getByRole("button", { name: /create account/i }).closest("form")!)
  }

  it("opens the consent modal when sign-up form is submitted", async () => {
    render(() => <Auth />)
    fillAndSubmitSignUp()
    await waitFor(() => expect(dialogIsOpen()).toBe(true))
    expect(screen.getByText(/terms of use.*privacy policy/i)).toBeInTheDocument()
  })

  it("modal contains Terms of Use and Privacy Policy links", async () => {
    render(() => <Auth />)
    fillAndSubmitSignUp()
    await waitFor(() => expect(dialogIsOpen()).toBe(true))

    const links = screen.getAllByRole("link")
    const hrefs = links.map((l) => l.getAttribute("href"))
    expect(hrefs).toContain("/terms")
    expect(hrefs).toContain("/privacy")
  })

  it("closes modal and calls signUp when user clicks I Agree", async () => {
    const signUp = vi.fn().mockResolvedValue(undefined)
    setupAuth({ signUp })
    render(() => <Auth />)
    fillAndSubmitSignUp()

    await waitFor(() => expect(dialogIsOpen()).toBe(true))
    fireEvent.click(screen.getByRole("button", { name: /i agree/i }))

    await waitFor(() => expect(dialogIsOpen()).toBe(false))
    expect(signUp).toHaveBeenCalledWith("user@test.com", "password123", "Bilbo")
  })

  it("saves terms acceptance to localStorage when user agrees", async () => {
    render(() => <Auth />)
    fillAndSubmitSignUp()

    await waitFor(() => expect(dialogIsOpen()).toBe(true))
    fireEvent.click(screen.getByRole("button", { name: /i agree/i }))

    await waitFor(() => expect(localStorage.getItem("dnd-terms-accepted")).toBe("true"))
  })

  it("closes modal without calling signUp when user clicks Decline", async () => {
    const signUp = vi.fn()
    setupAuth({ signUp })
    render(() => <Auth />)
    fillAndSubmitSignUp()

    await waitFor(() => expect(dialogIsOpen()).toBe(true))
    fireEvent.click(screen.getByRole("button", { name: /decline/i }))

    await waitFor(() => expect(dialogIsOpen()).toBe(false))
    expect(signUp).not.toHaveBeenCalled()
  })

  it("does not save terms acceptance when user declines", async () => {
    render(() => <Auth />)
    fillAndSubmitSignUp()

    await waitFor(() => expect(dialogIsOpen()).toBe(true))
    fireEvent.click(screen.getByRole("button", { name: /decline/i }))

    await waitFor(() => expect(dialogIsOpen()).toBe(false))
    expect(localStorage.getItem("dnd-terms-accepted")).toBeNull()
  })
})

// ─── Auth page — ConsentModal (continue without account flow) ────────────────

// ACCESSIBILITY.md §13: every control on the page is a 44px-tall touch target
describe("Auth page — touch targets", () => {
  it("makes the tabs, fields, buttons and links 44px tall", () => {
    render(() => <Auth />)
    fireEvent.click(screen.getByTestId("auth-signup-tab"))
    for (const id of ["auth-signin-tab", "auth-signup-tab", "auth-display-name-input", "auth-email-input", "auth-password-input", "auth-confirm-password-input", "auth-submit-button"]) {
      expect(screen.getByTestId(id), id).toHaveClass("h-11")
    }
    for (const link of screen.getAllByRole("link")) expect(link, link.textContent ?? "").toHaveClass("inline-flex", "min-h-11")
    fireEvent.click(screen.getByTestId("auth-signin-tab"))
    expect(screen.getByTestId("auth-reset-password-button")).toHaveClass("inline-flex", "min-h-11")
  })

  // Positioned like every other modal: its top-left corner at the centre of the screen would put
  // more than half of it off a phone's screen
  it("centres the consent dialog on the screen, scrolling it when taller than the screen", async () => {
    render(() => <Auth />)
    fireEvent.click(screen.getByTestId("auth-skip-button"))
    await waitFor(() => expect(dialogIsOpen()).toBe(true))
    expect(screen.getByRole("dialog")).toHaveClass("left-[50%]", "top-[50%]", "translate-x-[-50%]", "translate-y-[-50%]", "max-h-[100dvh]", "overflow-y-auto")
  })

  it("makes the consent dialog's links and buttons 44px tall", async () => {
    render(() => <Auth />)
    fireEvent.click(screen.getByTestId("auth-skip-button"))
    await waitFor(() => expect(dialogIsOpen()).toBe(true))
    const dialog = screen.getByRole("dialog")
    for (const link of within(dialog).getAllByRole("link")) expect(link).toHaveClass("inline-flex", "min-h-11")
    for (const name of ["Decline", "I Agree"]) expect(within(dialog).getByRole("button", { name })).toHaveClass("h-11")
  })
})

describe("Auth page — ConsentModal shown for Continue without account", () => {
  it("opens consent modal when terms have not been accepted", async () => {
    render(() => <Auth />)
    fireEvent.click(screen.getByRole("button", { name: /continue without account/i }))
    await waitFor(() => expect(dialogIsOpen()).toBe(true))
  })

  it("skips consent modal when terms were previously accepted", () => {
    localStorage.setItem("dnd-terms-accepted", "true")
    render(() => <Auth />)
    fireEvent.click(screen.getByRole("button", { name: /continue without account/i }))
    expect(dialogIsOpen()).toBe(false)
    expect(localStorage.getItem("dnd-skip-auth")).toBe("true")
    expect(mockReload).toHaveBeenCalled()
  })

  it("saves terms acceptance and sets skip-auth flag when user agrees", async () => {
    render(() => <Auth />)
    fireEvent.click(screen.getByRole("button", { name: /continue without account/i }))

    await waitFor(() => expect(dialogIsOpen()).toBe(true))
    fireEvent.click(screen.getByRole("button", { name: /i agree/i }))

    await waitFor(() => expect(localStorage.getItem("dnd-terms-accepted")).toBe("true"))
    expect(localStorage.getItem("dnd-skip-auth")).toBe("true")
    expect(mockReload).toHaveBeenCalled()
  })

  it("does not set skip-auth when user declines", async () => {
    render(() => <Auth />)
    fireEvent.click(screen.getByRole("button", { name: /continue without account/i }))

    await waitFor(() => expect(dialogIsOpen()).toBe(true))
    fireEvent.click(screen.getByRole("button", { name: /decline/i }))

    await waitFor(() => expect(dialogIsOpen()).toBe(false))
    expect(localStorage.getItem("dnd-skip-auth")).toBeNull()
  })
})

// ─── Auth page — signing in ──────────────────────────────────────────────────

// A Firebase Auth failure as the SDK throws it: an Error carrying a `code`.
function makeAuthError(code: string) {
  return Object.assign(new Error(`Firebase: Error (${code}).`), { code })
}

function fillCredentials(email: string, password: string) {
  fireEvent.input(screen.getByTestId("auth-email-input"), { target: { value: email } })
  fireEvent.input(screen.getByTestId("auth-password-input"), { target: { value: password } })
}

function fillDisplayName(displayName: string) {
  fireEvent.input(screen.getByTestId("auth-display-name-input"), { target: { value: displayName } })
}

function submitForm() {
  fireEvent.submit(screen.getByTestId("auth-submit-button").closest("form")!)
}

describe("Auth page — signing in", () => {
  it("signs in with the entered email and password, without asking for consent", async () => {
    const signIn = vi.fn().mockResolvedValue(undefined)
    setupAuth({ signIn })
    render(() => <Auth />)

    fillCredentials("user@test.com", "password123")
    submitForm()

    await waitFor(() => expect(signIn).toHaveBeenCalledWith("user@test.com", "password123"))
    expect(dialogIsOpen()).toBe(false)
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it.each([
    ["auth/user-not-found", "No user found with this email address."],
    ["auth/wrong-password", "Incorrect password. If you've used Continue with Google with this email, use it again."],
    ["auth/email-already-in-use", "An account with this email already exists."],
    ["auth/weak-password", "Password should be at least 6 characters."],
    ["auth/invalid-email", "Invalid email address."],
    ["auth/too-many-requests", "Too many failed attempts. Please try again later."],
    ["auth/some-new-code", "An error occurred. Please try again."],
  ])("explains a %s failure as \"%s\"", async (code, message) => {
    setupAuth({ signIn: vi.fn().mockRejectedValue(makeAuthError(code)) })
    render(() => <Auth />)

    fillCredentials("user@test.com", "password123")
    submitForm()

    expect(await screen.findByRole("alert")).toHaveTextContent(message)
  })

  it("shows the generic message for a failure that carries no code", async () => {
    setupAuth({ signIn: vi.fn().mockRejectedValue(new Error("network down")) })
    render(() => <Auth />)

    fillCredentials("user@test.com", "password123")
    submitForm()

    expect(await screen.findByRole("alert")).toHaveTextContent("An error occurred. Please try again.")
  })

  it("clears the previous error when the form is submitted again", async () => {
    const signIn = vi.fn().mockRejectedValueOnce(makeAuthError("auth/wrong-password")).mockResolvedValue(undefined)
    setupAuth({ signIn })
    render(() => <Auth />)
    fillCredentials("user@test.com", "password123")
    submitForm()
    expect(await screen.findByRole("alert")).toBeInTheDocument()

    submitForm()

    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument())
  })

  it("disables the form's buttons and shows progress until sign-in finishes", async () => {
    let finishSignIn: () => void = () => {}
    setupAuth({ signIn: vi.fn(() => new Promise<void>((resolve) => { finishSignIn = resolve })) })
    render(() => <Auth />)
    fillCredentials("user@test.com", "password123")

    submitForm()

    const submit = screen.getByTestId("auth-submit-button")
    await waitFor(() => expect(submit).toBeDisabled())
    expect(submit).toHaveTextContent("Please wait...")
    expect(screen.getByTestId("auth-reset-password-button")).toBeDisabled()

    finishSignIn()
    await waitFor(() => expect(submit).toBeEnabled())
    expect(submit).toHaveTextContent("Sign In")
  })
})

// ─── Auth page — required fields ─────────────────────────────────────────────

describe("Auth page — required fields", () => {
  it("says every field is required when signing in, without marking each one", () => {
    render(() => <Auth />)
    expect(screen.getByTestId("required-legend")).toHaveTextContent("All fields are required")
    expect(screen.getByTestId("auth-email-input")).toBeRequired()
    expect(screen.getByTestId("auth-password-input")).toBeRequired()
    expect(screen.queryByTestId("required-mark-auth-email")).not.toBeInTheDocument()
    expect(screen.queryByTestId("required-mark-auth-password")).not.toBeInTheDocument()
  })

  it.each([
    { label: "an empty email", email: "", password: "password123", field: "auth-email-input", message: "Email is required" },
    { label: "a malformed email", email: "user@test", password: "password123", field: "auth-email-input", message: "Enter a valid email address" },
    { label: "an empty password", email: "user@test.com", password: "", field: "auth-password-input", message: "Password is required" },
  ])("does not sign in with $label, and says why beside the field", ({ email, password, field, message }) => {
    const signIn = vi.fn()
    setupAuth({ signIn })
    render(() => <Auth />)

    fillCredentials(email, password)
    submitForm()

    expect(screen.getByTestId(field)).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByTestId(field)).toHaveAccessibleDescription(message)
    expect(screen.getByTestId("form-error-summary")).toHaveFocus()
    expect(signIn).not.toHaveBeenCalled()
  })

  it("accepts a password of only spaces, since spaces are characters too", async () => {
    const signIn = vi.fn().mockResolvedValue(undefined)
    setupAuth({ signIn })
    render(() => <Auth />)

    fillCredentials("user@test.com", "      ")
    submitForm()

    await waitFor(() => expect(signIn).toHaveBeenCalledWith("user@test.com", "      "))
    expect(screen.queryByTestId("form-error-summary")).not.toBeInTheDocument()
  })

  it("clears the last server error when a new attempt fails the checks", async () => {
    setupAuth({ signIn: vi.fn().mockRejectedValue(makeAuthError("auth/wrong-password")) })
    render(() => <Auth />)
    fillCredentials("user@test.com", "password123")
    submitForm()
    expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect password.")

    fillCredentials("", "password123")
    submitForm()

    expect(screen.getByTestId("form-error-summary")).toHaveTextContent("Email is required")
    expect(screen.queryByText("Incorrect password.")).not.toBeInTheDocument()
  })

  it("does not apply the sign-up password length to signing in", async () => {
    const signIn = vi.fn().mockResolvedValue(undefined)
    setupAuth({ signIn })
    render(() => <Auth />)

    fillCredentials("user@test.com", "12345")
    submitForm()

    await waitFor(() => expect(signIn).toHaveBeenCalledWith("user@test.com", "12345"))
  })

  it("clears the messages on switching between Sign In and Sign Up", () => {
    render(() => <Auth />)
    submitForm()
    expect(screen.getByTestId("form-error-summary")).toBeInTheDocument()

    fireEvent.click(screen.getByTestId("auth-signup-tab"))

    expect(screen.queryByTestId("form-error-summary")).not.toBeInTheDocument()
    expect(screen.getByTestId("auth-email-input")).not.toHaveAttribute("aria-invalid")
  })
})

// ─── Auth page — sign-up validation ──────────────────────────────────────────

describe("Auth page — sign-up validation", () => {
  async function signUpWith(password: string, confirmPassword: string, displayName = "Bilbo") {
    fireEvent.click(screen.getByTestId("auth-signup-tab"))
    fillDisplayName(displayName)
    fillCredentials("user@test.com", password)
    fireEvent.input(screen.getByTestId("auth-confirm-password-input"), { target: { value: confirmPassword } })
    submitForm()
    await waitFor(() => expect(dialogIsOpen()).toBe(true))
    fireEvent.click(screen.getByRole("button", { name: /i agree/i }))
    await waitFor(() => expect(dialogIsOpen()).toBe(false))
  }

  // Checked before the consent dialog: there is no point asking for consent to a form that cannot be sent
  it.each([
    { label: "passwords that do not match", password: "password123", confirm: "password124", field: "auth-confirm-password-input", message: "Passwords do not match" },
    { label: "a password shorter than 6 characters", password: "12345", confirm: "12345", field: "auth-password-input", message: "Password should be at least 6 characters" },
    { label: "an empty Confirm Password", password: "password123", confirm: "", field: "auth-confirm-password-input", message: "Confirm Password is required" },
  ])("rejects $label beside the field, without asking for consent or creating an account", ({ password, confirm, field, message }) => {
    const signUp = vi.fn()
    setupAuth({ signUp })
    render(() => <Auth />)

    fireEvent.click(screen.getByTestId("auth-signup-tab"))
    fillDisplayName("Bilbo")
    fillCredentials("user@test.com", password)
    fireEvent.input(screen.getByTestId("auth-confirm-password-input"), { target: { value: confirm } })
    submitForm()

    expect(screen.getByTestId(field)).toHaveAccessibleDescription(message)
    expect(screen.getByTestId("form-error-summary")).toHaveTextContent(message)
    expect(dialogIsOpen()).toBe(false)
    expect(signUp).not.toHaveBeenCalled()
    expect(screen.getByTestId("auth-submit-button")).toBeEnabled()
  })

  it("accepts a password of exactly 6 characters", async () => {
    const signUp = vi.fn().mockResolvedValue(undefined)
    setupAuth({ signUp })
    render(() => <Auth />)

    await signUpWith("123456", "123456")

    await waitFor(() => expect(signUp).toHaveBeenCalledWith("user@test.com", "123456", "Bilbo"))
  })

  it.each(["", "   "])("creates the account without a display name when it is left as %j", async (displayName) => {
    const signUp = vi.fn().mockResolvedValue(undefined)
    setupAuth({ signUp })
    render(() => <Auth />)

    await signUpWith("password123", "password123", displayName)

    expect(screen.queryByTestId("form-error-summary")).not.toBeInTheDocument()
    await waitFor(() => expect(signUp).toHaveBeenCalledWith("user@test.com", "password123", displayName))
  })

  it("asks for an optional Display Name only when signing up, and explains who sees it", () => {
    render(() => <Auth />)
    expect(screen.queryByTestId("auth-display-name-input")).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId("auth-signup-tab"))

    const field = screen.getByLabelText("Display Name")
    expect(field).not.toBeRequired()
    expect(screen.queryByTestId("required-mark-auth-display-name")).not.toBeInTheDocument()
    expect(field).toHaveAttribute("autocomplete", "nickname")
    expect(field).toHaveAttribute("maxlength", "40")
    expect(field).toHaveAccessibleDescription("Optional. Shown to other players in campaigns. Your email address is never shown to them.")
  })

  it("marks the fields signing up requires, since the Display Name is not one of them", () => {
    render(() => <Auth />)
    fireEvent.click(screen.getByTestId("auth-signup-tab"))

    expect(screen.getByTestId("required-legend")).toHaveTextContent("Fields marked * are required")
    for (const id of ["auth-email", "auth-password", "confirm-password"]) {
      expect(screen.getByTestId(`required-mark-${id}`), id).toBeInTheDocument()
      expect(document.getElementById(id), id).toBeRequired()
    }
  })

  it("explains why the account could not be created", async () => {
    setupAuth({ signUp: vi.fn().mockRejectedValue(makeAuthError("auth/email-already-in-use")) })
    render(() => <Auth />)

    await signUpWith("password123", "password123")

    expect(await screen.findByText("An account with this email already exists.")).toBeInTheDocument()
  })

  it("offers password reset only on the sign-in tab", () => {
    render(() => <Auth />)
    expect(screen.getByTestId("auth-reset-password-button")).toBeInTheDocument()

    fireEvent.click(screen.getByTestId("auth-signup-tab"))
    expect(screen.queryByTestId("auth-reset-password-button")).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId("auth-signin-tab"))
    expect(screen.getByTestId("auth-reset-password-button")).toBeInTheDocument()
  })
})

// ─── Auth page — password reset ──────────────────────────────────────────────

describe("Auth page — password reset", () => {
  it.each([
    { label: "no email", email: "", message: "Email is required" },
    { label: "a malformed email", email: "foo", message: "Enter a valid email address" },
  ])("sends nothing for $label, and says why beside the email field", ({ email, message }) => {
    const resetPassword = vi.fn()
    setupAuth({ resetPassword })
    render(() => <Auth />)
    fireEvent.input(screen.getByTestId("auth-email-input"), { target: { value: email } })

    fireEvent.click(screen.getByTestId("auth-reset-password-button"))

    expect(screen.getByTestId("auth-email-input")).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByTestId("auth-email-input")).toHaveAccessibleDescription(message)
    expect(screen.getByTestId("form-error-summary")).toHaveFocus()
    expect(resetPassword).not.toHaveBeenCalled()
  })

  // Forgot password needs no password, so a blank one is not held against it
  it("checks only the email, not the password", async () => {
    const resetPassword = vi.fn().mockResolvedValue(undefined)
    setupAuth({ resetPassword })
    render(() => <Auth />)
    fireEvent.input(screen.getByTestId("auth-email-input"), { target: { value: "user@test.com" } })

    fireEvent.click(screen.getByTestId("auth-reset-password-button"))

    await waitFor(() => expect(resetPassword).toHaveBeenCalledWith("user@test.com"))
    expect(screen.getByTestId("auth-password-input")).not.toHaveAttribute("aria-invalid")
  })

  it("sends the reset email to the entered address and confirms it", async () => {
    const resetPassword = vi.fn().mockResolvedValue(undefined)
    setupAuth({ resetPassword })
    render(() => <Auth />)
    fireEvent.input(screen.getByTestId("auth-email-input"), { target: { value: "user@test.com" } })

    fireEvent.click(screen.getByTestId("auth-reset-password-button"))

    expect(await screen.findByRole("status")).toHaveTextContent(
      "If an account uses this email, we've sent it a link to reset the password. If you signed up with Google, use Continue with Google instead.",
    )
    expect(resetPassword).toHaveBeenCalledWith("user@test.com")
  })

  it("explains why the reset email could not be sent, and does not claim it was", async () => {
    setupAuth({ resetPassword: vi.fn().mockRejectedValue(makeAuthError("auth/user-not-found")) })
    render(() => <Auth />)
    fireEvent.input(screen.getByTestId("auth-email-input"), { target: { value: "nobody@test.com" } })

    fireEvent.click(screen.getByTestId("auth-reset-password-button"))

    expect(await screen.findByRole("alert")).toHaveTextContent("No user found with this email address.")
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
    expect(screen.getByTestId("auth-reset-password-button")).toBeEnabled()
  })
})

// ─── Auth page — who sees it ─────────────────────────────────────────────────

describe("Auth page — redirect", () => {
  it.each([
    { label: "is already signed in", auth: { user: () => createTestUser() } },
    { label: "chose to continue without an account", auth: { skipAuth: () => true } },
  ])("sends a visitor who $label to the home page", ({ auth }) => {
    setupAuth(auth)
    render(() => <Auth />)

    expect(mockNavigate).toHaveBeenCalledWith("/")
  })

  it("returns a signed-in visitor to the page that sent them to sign in", () => {
    vi.mocked(useSearchParams).mockReturnValueOnce([{ redirect: "/campaign/c1?tab=players" }, vi.fn()])
    setupAuth({ user: () => createTestUser() })
    render(() => <Auth />)

    expect(mockNavigate).toHaveBeenCalledWith("/campaign/c1?tab=players")
  })

  it("never redirects to another site", () => {
    vi.mocked(useSearchParams).mockReturnValueOnce([{ redirect: "//evil.example" }, vi.fn()])
    setupAuth({ user: () => createTestUser() })
    render(() => <Auth />)

    expect(mockNavigate).toHaveBeenCalledWith("/")
  })

  it("stays on the page for a signed-out visitor", () => {
    render(() => <Auth />)

    expect(mockNavigate).not.toHaveBeenCalled()
    expect(screen.getByTestId("auth-submit-button")).toBeInTheDocument()
  })

  it("renders nothing and does not redirect while the sign-in state is still unknown", () => {
    setupAuth({ loading: () => true, user: () => createTestUser() })
    render(() => <Auth />)

    expect(screen.queryByTestId("auth-submit-button")).not.toBeInTheDocument()
    expect(mockNavigate).not.toHaveBeenCalled()
  })
})

// ─── Auth page — ConsentModal cannot be dismissed ────────────────────────────

describe("Auth page — ConsentModal requires an explicit choice", () => {
  it("stays open when Escape is pressed", async () => {
    render(() => <Auth />)
    fireEvent.click(screen.getByTestId("auth-skip-button"))
    await waitFor(() => expect(dialogIsOpen()).toBe(true))

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })

    expect(dialogIsOpen()).toBe(true)
    expect(localStorage.getItem("dnd-skip-auth")).toBeNull()
  })
})

describe("Auth page — Continue with Google", () => {
  const clickGoogle = () => fireEvent.click(screen.getByTestId("auth-google-button"))

  it.each([["Sign In", "auth-signin-tab"], ["Sign Up", "auth-signup-tab"]])("is offered on the %s tab", (_tab, tabTestId) => {
    render(() => <Auth />)
    fireEvent.click(screen.getByTestId(tabTestId))
    expect(screen.getByTestId("auth-google-button")).toHaveTextContent("Continue with Google")
  })

  it("asks to accept the terms first on a device that hasn't, as it can create an account", async () => {
    const signInWithGoogle = vi.fn().mockResolvedValue(undefined)
    setupAuth({ signInWithGoogle })
    render(() => <Auth />)

    clickGoogle()

    await waitFor(() => expect(dialogIsOpen()).toBe(true))
    expect(signInWithGoogle).not.toHaveBeenCalled()
  })

  it("opens Google's popup from the I Agree click itself, so that the browser lets it open", async () => {
    const signInWithGoogle = vi.fn().mockResolvedValue(undefined)
    setupAuth({ signInWithGoogle })
    render(() => <Auth />)
    clickGoogle()
    await waitFor(() => expect(dialogIsOpen()).toBe(true))

    fireEvent.click(screen.getByRole("button", { name: "I Agree" }))

    expect(signInWithGoogle).toHaveBeenCalledOnce()
    expect(localStorage.getItem("dnd-terms-accepted")).toBe("true")
  })

  it("does nothing when the terms are declined", async () => {
    const signInWithGoogle = vi.fn().mockResolvedValue(undefined)
    setupAuth({ signInWithGoogle })
    render(() => <Auth />)
    clickGoogle()
    await waitFor(() => expect(dialogIsOpen()).toBe(true))

    fireEvent.click(screen.getByRole("button", { name: "Decline" }))

    expect(signInWithGoogle).not.toHaveBeenCalled()
  })

  it("opens Google's popup straight away on a device that has accepted the terms", () => {
    localStorage.setItem("dnd-terms-accepted", "true")
    const signInWithGoogle = vi.fn().mockResolvedValue(undefined)
    setupAuth({ signInWithGoogle })
    render(() => <Auth />)

    clickGoogle()

    expect(signInWithGoogle).toHaveBeenCalledOnce()
    expect(dialogIsOpen()).toBe(false)
  })

  describe("on a device that has accepted the terms", () => {
    beforeEach(() => {
      localStorage.setItem("dnd-terms-accepted", "true")
    })

    it.each(["auth/popup-closed-by-user", "auth/cancelled-popup-request"])("says nothing when %s: the user changed their mind", async (code) => {
      const signInWithGoogle = vi.fn().mockRejectedValue(makeAuthError(code))
      setupAuth({ signInWithGoogle })
      render(() => <Auth />)

      clickGoogle()

      await waitFor(() => expect(screen.getByTestId("auth-google-button")).toBeEnabled())
      expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    })

    it.each([
      ["auth/popup-blocked", "Your browser blocked the Google sign-in window. Allow pop-ups for this site, then try again."],
      ["auth/account-exists-with-different-credential", "An account already uses this email with a password. Sign in with your email and password."],
    ])("explains %s beside the button", async (code, message) => {
      setupAuth({ signInWithGoogle: vi.fn().mockRejectedValue(makeAuthError(code)) })
      render(() => <Auth />)

      clickGoogle()

      expect(await screen.findByTestId("auth-google-error")).toHaveTextContent(message)
      expect(screen.getByRole("alert")).toBe(screen.getByTestId("auth-google-error"))
    })

    it("clears its message when the email form is submitted", async () => {
      setupAuth({ signInWithGoogle: vi.fn().mockRejectedValue(makeAuthError("auth/popup-blocked")) })
      render(() => <Auth />)
      clickGoogle()
      expect(await screen.findByTestId("auth-google-error")).toBeInTheDocument()

      fillCredentials("user@test.com", "password123")
      submitForm()

      await waitFor(() => expect(screen.queryByTestId("auth-google-error")).not.toBeInTheDocument())
    })

    it("disables both ways of signing in until the popup is done", async () => {
      let finish: () => void = () => {}
      setupAuth({ signInWithGoogle: vi.fn(() => new Promise<void>((resolve) => { finish = resolve })) })
      render(() => <Auth />)

      clickGoogle()

      await waitFor(() => expect(screen.getByTestId("auth-google-button")).toBeDisabled())
      expect(screen.getByTestId("auth-submit-button")).toBeDisabled()
      finish()
      await waitFor(() => expect(screen.getByTestId("auth-google-button")).toBeEnabled())
    })
  })

  it("has no accessibility violations while showing a failure", async () => {
    localStorage.setItem("dnd-terms-accepted", "true")
    setupAuth({ signInWithGoogle: vi.fn().mockRejectedValue(makeAuthError("auth/popup-blocked")) })
    const { container } = render(() => <Auth />)
    clickGoogle()
    await screen.findByTestId("auth-google-error")

    expect((await axe(container)).violations).toHaveLength(0)
  })
})

describe("Auth page — accessibility", () => {
  it("has no accessibility violations", async () => {
    setupAuth()
    const { container } = render(() => <Auth />)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  it("has no accessibility violations on the sign-up tab", async () => {
    setupAuth()
    const { container } = render(() => <Auth />)
    fireEvent.click(screen.getByTestId("auth-signup-tab"))
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
