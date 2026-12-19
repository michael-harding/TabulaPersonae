vi.mock("@/network/firebase-storage", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/network/firebase-storage")>(),
  ...(await import("../mocks/campaign-user-settings")).campaignUserSettingsMock,
}))
vi.mock("@/lib/theme", () => ({ theme: () => "system", setTheme: vi.fn() }))
vi.mock("@/hooks/use-toast", async () => (await import("../mocks/toast")).toastModuleMock)
vi.mock("@/lib/auth-context", () => ({
  useAuth: vi.fn(),
}))

import { axe } from "vitest-axe"

import UserSettings from "@/routes/UserSettings"
import { useAuth } from "@/lib/auth-context"
import { useTabConfig } from "@/lib/tab-config-context"
import { DEFAULT_TAB_CONFIG } from "@/lib/tab-config-types"
import { useUserProfile } from "@/lib/user-profile-context"

import { createMockAuth, createTestUser } from "../mocks/auth"
import { mockNavigate } from "../mocks/router"
import { createMockUserProfile, makeUserProfile } from "../mocks/user-profile"
import { cleanup, cleanupPortals, render, screen, waitFor } from "../test-utils"

const mockUseAuth = vi.mocked(useAuth)
const mockUseUserProfile = vi.mocked(useUserProfile)

beforeEach(() => {
  vi.clearAllMocks()
  mockUseAuth.mockReturnValue(createMockAuth({ user: () => createTestUser({ email: "user@test.com" }) }))
  mockUseUserProfile.mockReturnValue(createMockUserProfile({ profile: () => makeUserProfile({ displayName: "Bilbo", pronouns: "he/him" }) }))
})

afterEach(() => {
  cleanup()
  cleanupPortals()
  document.title = "TabulaPersonae"
})

describe("UserSettings", () => {
  it("shows the signed-in account's profile and the theme, under one heading", () => {
    render(() => <UserSettings />)

    expect(screen.getByRole("heading", { level: 1, name: "User Settings" })).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Profile" })).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Appearance" })).toBeInTheDocument()
    expect(screen.getByLabelText("Display Name")).toHaveValue("Bilbo")
    expect(screen.getByLabelText("Pronouns")).toHaveValue("he/him")
    expect(screen.getByRole("group", { name: "Theme" })).toBeInTheDocument()
  })

  it("shows the character sheet tabs, for a guest as well as an account", () => {
    render(() => <UserSettings />)
    expect(screen.getByRole("region", { name: "Character Sheet Tabs" })).toBeInTheDocument()

    cleanup()
    mockUseAuth.mockReturnValue(createMockAuth({ user: () => null, skipAuth: () => true }))
    render(() => <UserSettings />)
    expect(screen.getByRole("region", { name: "Character Sheet Tabs" })).toBeInTheDocument()
  })

  it("shows the app logo beside the heading", () => {
    render(() => <UserSettings />)
    expect(screen.getByTestId("user-settings-logo")).toHaveAttribute("src", "/logo.svg")
  })

  it("offers to delete the account, last", () => {
    render(() => <UserSettings />)

    const sections = screen.getAllByRole("region")
    expect(sections.at(-1)).toHaveAccessibleName("Delete Account")
    expect(screen.getByTestId("delete-account-open")).toBeEnabled()
  })

  it("names the page in the browser tab", () => {
    render(() => <UserSettings />)
    expect(document.title).toBe("User Settings | TabulaPersonae")
  })

  it("shows the loading screen until the profile has loaded", () => {
    mockUseUserProfile.mockReturnValue(createMockUserProfile({ profile: () => null, profileLoaded: () => false }))
    render(() => <UserSettings />)

    expect(screen.getByRole("status")).toHaveTextContent("Loading your settings...")
    expect(screen.queryByLabelText("Display Name")).not.toBeInTheDocument()
  })

  it("shows the loading screen until the account's tabs have loaded", () => {
    vi.mocked(useTabConfig).mockReturnValueOnce({ tabConfig: () => DEFAULT_TAB_CONFIG, tabConfigLoaded: () => false, saveTabConfig: vi.fn() })
    render(() => <UserSettings />)

    expect(screen.getByRole("status")).toHaveTextContent("Loading your settings...")
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument()
  })

  it("shows the loading screen while the sign-in state is unknown", () => {
    mockUseAuth.mockReturnValue(createMockAuth({ loading: () => true }))
    render(() => <UserSettings />)

    expect(screen.getByRole("status")).toHaveTextContent("Loading your settings...")
  })

  it("says so when the profile couldn't be read, rather than offering empty fields to save over it", () => {
    mockUseUserProfile.mockReturnValue(createMockUserProfile({ profile: () => null, profileLoaded: () => true }))
    render(() => <UserSettings />)

    expect(screen.getByTestId("profile-load-error")).toHaveTextContent("Your profile could not be loaded.")
    expect(screen.queryByLabelText("Display Name")).not.toBeInTheDocument()
  })

  it("offers a guest the theme, and asks them to sign in for a profile", () => {
    mockUseAuth.mockReturnValue(createMockAuth({ user: () => null, skipAuth: () => true }))
    render(() => <UserSettings />)

    expect(screen.getByTestId("profile-signed-out")).toHaveTextContent("Sign in to set a display name, pronouns and Discord name.")
    expect(screen.queryByLabelText("Display Name")).not.toBeInTheDocument()
    expect(screen.getByRole("group", { name: "Theme" })).toBeInTheDocument()
    expect(screen.queryByRole("region", { name: "Delete Account" })).not.toBeInTheDocument()
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it("sends someone neither signed in nor a guest to sign in", async () => {
    mockUseAuth.mockReturnValue(createMockAuth({ user: () => null, skipAuth: () => false }))
    render(() => <UserSettings />)

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/auth"))
  })

  it("goes back to the page before it", () => {
    render(() => <UserSettings />)
    screen.getByTestId("back-button").click()
    expect(mockNavigate).toHaveBeenCalledWith(-1)
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <UserSettings />)
    expect((await axe(container)).violations).toHaveLength(0)
  })
})
