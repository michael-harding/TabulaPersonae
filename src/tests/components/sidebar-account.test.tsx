import { axe } from "vitest-axe"

import { SidebarAccount } from "@/components/sidebar-account"
import { useAuth } from "@/lib/auth-context"
import { useUserProfile } from "@/lib/user-profile-context"

import { cleanup, render, screen } from "../test-utils"
import { createMockAuth, createTestUser } from "../mocks/auth"
import { createMockUserProfile } from "../mocks/user-profile"

vi.mock("@/lib/auth-context", () => ({
  useAuth: vi.fn(),
}))

const mockUseAuth = vi.mocked(useAuth)
const mockUseUserProfile = vi.mocked(useUserProfile)

// null: no display name set
function signedIn(displayName: string | null) {
  mockUseAuth.mockReturnValue(createMockAuth({ user: () => createTestUser({ email: "user@test.com" }) }))
  mockUseUserProfile.mockReturnValue(createMockUserProfile({ displayName: () => displayName }))
}

beforeEach(() => {
  vi.clearAllMocks()
  signedIn(null)
})

afterEach(() => {
  cleanup()
})

describe("SidebarAccount", () => {
  it("names the account by its email until a display name is set", () => {
    render(() => <SidebarAccount />)

    expect(screen.getByTestId("sidebar-menu-account")).toHaveTextContent("user@test.com")
    expect(screen.queryByTestId("sidebar-menu-email")).not.toBeInTheDocument()
  })

  it("names the account by its display name, with the email beneath it", () => {
    signedIn("Bilbo")
    render(() => <SidebarAccount />)

    expect(screen.getByTestId("sidebar-menu-account")).toHaveTextContent("Bilbo")
    expect(screen.getByTestId("sidebar-menu-account")).toHaveAttribute("title", "Bilbo")
    expect(screen.getByTestId("sidebar-menu-email")).toHaveTextContent("user@test.com")
    expect(screen.getByTestId("sidebar-menu-email")).toHaveAttribute("title", "user@test.com")
  })

  it("offers nothing to edit in place: the profile is edited on Profile Settings", () => {
    signedIn("Bilbo")
    render(() => <SidebarAccount />)

    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  })

  it("says Not Logged In without an account", () => {
    mockUseAuth.mockReturnValue(createMockAuth({ user: () => null, skipAuth: () => true }))
    render(() => <SidebarAccount />)

    expect(screen.getByTestId("sidebar-menu-account")).toHaveTextContent("Not Logged In")
  })

  it("has no accessibility violations", async () => {
    signedIn("Bilbo")
    const { container } = render(() => <SidebarAccount />)
    expect((await axe(container)).violations).toHaveLength(0)
  })
})
