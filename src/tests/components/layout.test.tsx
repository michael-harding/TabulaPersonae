import { createSignal } from "solid-js"
import { axe } from "vitest-axe"

import Layout from "@/components/layout"
import { useAuth } from "@/lib/auth-context"
import { useSyncState } from "@/lib/sync-context"

import pkg from "../../../package.json"
import { createMockAuth, createTestUser } from "../mocks/auth"
import { render, screen, fireEvent, within, cleanupPortals } from "../test-utils"

vi.mock("@/lib/auth-context", () => ({
  useAuth: vi.fn(),
}))
const mockUseAuth = vi.mocked(useAuth)

// The shared router mock in setup.tsx returns a fixed location; route-change focus needs one
// that can change, so this file backs `pathname` with a signal the tests drive.
const [pathname, setPathname] = createSignal("/")
vi.mock("@solidjs/router", async () => ({
  useLocation: () => ({ get pathname() { return pathname() } }),
  A: (await import("../mocks/router")).MockA,
}))

function SyncConsumer() {
  const ctx = useSyncState()
  return <div data-test="sync-consumer">{ctx ? `has-context:${JSON.stringify(ctx.syncState())}` : "no-context"}</div>
}

describe("Layout", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
    setPathname("/")
    mockUseAuth.mockReturnValue(createMockAuth({ user: () => createTestUser() }))
  })

  it("renders children inside a main element", () => {
    render(() => (
      <Layout>
        <div data-test="child-content">Character Sheet Content</div>
      </Layout>
    ))
    const main = screen.getByRole("main")
    expect(screen.getByTestId("child-content")).toBeInTheDocument()
    expect(main).toContainElement(screen.getByTestId("child-content"))
  })

  it("makes main a programmatic focus target without a visible focus ring", () => {
    render(() => <Layout>{null}</Layout>)
    const main = screen.getByRole("main")
    // Route changes move focus here; without focus:outline-none keyboard users would see
    // an outline drawn around the entire page content after every navigation.
    expect(main).toHaveAttribute("tabindex", "-1")
    expect(main).toHaveClass("focus:outline-none")
  })

  it("does not take focus on initial mount", () => {
    render(() => <Layout>{null}</Layout>)
    expect(screen.getByRole("main")).not.toHaveFocus()
  })

  // Focusing an element scrolls it into view by default, which on history Back would override
  // the scroll position the browser had just restored.
  it("moves focus to main on a route change without scrolling the page", () => {
    render(() => <Layout>{null}</Layout>)
    const main = screen.getByRole("main")
    const focus = vi.spyOn(main, "focus")
    setPathname("/settings/tabs")
    expect(main).toHaveFocus()
    expect(focus).toHaveBeenCalledTimes(1)
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
  })

  it("renders the footer copyright and license text", () => {
    render(() => <Layout>{null}</Layout>)
    expect(screen.getByText("© 2025-2026 Michael Harding")).toBeInTheDocument()
    expect(screen.getByText("AGPLv3")).toBeInTheDocument()
  })

  it("renders a GitHub link pointing at the repository", () => {
    render(() => <Layout>{null}</Layout>)
    const link = screen.getByTestId("source-link")
    expect(link).toHaveAttribute("href", "https://github.com/michael-harding/TabulaPersonae")
    expect(link).toHaveAttribute("target", "_blank")
    expect(link).toHaveAttribute("rel", "noopener noreferrer")
    expect(link).toHaveTextContent("GitHub")
  })

  it("links to the Terms of Use and Privacy Policy pages from the footer when signed out", () => {
    mockUseAuth.mockReturnValue(createMockAuth())
    render(() => <Layout>{null}</Layout>)
    const footer = within(screen.getByRole("contentinfo"))
    expect(footer.getByRole("link", { name: "Terms of Use" })).toHaveAttribute("href", "/terms")
    expect(footer.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy")
  })

  it("opens the Terms of Use in a dialog from the footer when signed in", () => {
    render(() => <Layout>{null}</Layout>)
    const footer = within(screen.getByRole("contentinfo"))
    expect(footer.queryByRole("link", { name: "Terms of Use" })).not.toBeInTheDocument()
    fireEvent.click(footer.getByRole("button", { name: "Terms of Use" }))
    const dialog = within(screen.getByRole("dialog", { name: "Terms of Use" }))
    expect(dialog.getByRole("heading", { name: /content standards/i, level: 3 })).toBeInTheDocument()
  })

  it("opens the policies in dialogs when continuing without an account", () => {
    mockUseAuth.mockReturnValue(createMockAuth({ skipAuth: () => true }))
    render(() => <Layout>{null}</Layout>)
    const footer = within(screen.getByRole("contentinfo"))
    expect(footer.getByRole("button", { name: "Terms of Use" })).toBeInTheDocument()
    expect(footer.getByRole("button", { name: "Privacy Policy" })).toBeInTheDocument()
  })

  it("opens the Privacy Policy in a dialog from the footer when signed in", () => {
    render(() => <Layout>{null}</Layout>)
    const footer = within(screen.getByRole("contentinfo"))
    expect(footer.queryByRole("link", { name: "Privacy Policy" })).not.toBeInTheDocument()
    fireEvent.click(footer.getByRole("button", { name: "Privacy Policy" }))
    const dialog = within(screen.getByRole("dialog", { name: "Privacy Policy" }))
    expect(dialog.getByRole("heading", { name: /content moderation/i, level: 3 })).toBeInTheDocument()
  })

  it("states in the footer that the project is independent of Wizards of the Coast", () => {
    render(() => <Layout>{null}</Layout>)
    expect(within(screen.getByRole("contentinfo")).getByText(
      "TabulaPersonae is an independent project, not affiliated with or endorsed by Wizards of the Coast.",
    )).toBeInTheDocument()
  })

  it("opens the Attribution dialog from the footer", () => {
    render(() => <Layout>{null}</Layout>)
    fireEvent.click(within(screen.getByRole("contentinfo")).getByRole("button", { name: "Attribution" }))
    expect(screen.getByRole("dialog", { name: "Attribution" })).toBeInTheDocument()
  })

  it("shows the package.json version, linked to that version's GitHub release", () => {
    render(() => <Layout>{null}</Layout>)
    const link = screen.getByRole("link", { name: `v${pkg.version} release notes` })
    expect(link).toHaveTextContent(`v${pkg.version}`)
    expect(link).toHaveAttribute(
      "href",
      `https://github.com/michael-harding/TabulaPersonae/releases/tag/v${pkg.version}`,
    )
    expect(link).toHaveAttribute("target", "_blank")
    expect(link).toHaveAttribute("rel", "noopener noreferrer")
  })

  it("wraps children in SyncContext so descendants can read/set sync state", () => {
    render(() => (
      <Layout>
        <SyncConsumer />
      </Layout>
    ))
    expect(screen.getByTestId("sync-consumer")).toHaveTextContent("has-context:null")
  })

  it("renders without crashing alongside the OfflineIndicator it mounts", () => {
    render(() => <Layout>{null}</Layout>)
    // OfflineIndicator only shows its pill while offline/syncing; jsdom reports online by
    // default, so the component mounts and renders nothing visible without throwing.
    expect(screen.queryByTestId("offline-indicator")).not.toBeInTheDocument()
  })

  it("shows the email verification notice above the page, inside main", () => {
    mockUseAuth.mockReturnValue(createMockAuth({ user: () => createTestUser(), emailVerified: () => false }))
    render(() => <Layout>{null}</Layout>)

    expect(screen.getByRole("main")).toContainElement(screen.getByTestId("email-verification-notice"))
  })

  it("leaves the notice off the email link page, which may be verifying the address already", () => {
    setPathname("/auth/confirm")
    mockUseAuth.mockReturnValue(createMockAuth({ user: () => createTestUser(), emailVerified: () => false }))
    render(() => <Layout>{null}</Layout>)

    expect(screen.queryByTestId("email-verification-notice")).not.toBeInTheDocument()
  })

  it("moves focus to main when the notice goes away with it, rather than dropping it", async () => {
    const [verified, setVerified] = createSignal(false)
    mockUseAuth.mockReturnValue(createMockAuth({ user: () => createTestUser(), emailVerified: verified }))
    render(() => <Layout>{null}</Layout>)
    screen.getByTestId("email-verification-check").focus()

    setVerified(true)

    expect(screen.queryByTestId("email-verification-notice")).not.toBeInTheDocument()
    expect(screen.getByRole("main")).toHaveFocus()
  })

  it("leaves focus where it is when the notice goes away without it", () => {
    const [verified, setVerified] = createSignal(false)
    mockUseAuth.mockReturnValue(createMockAuth({ user: () => createTestUser(), emailVerified: verified }))
    render(() => <Layout><button data-test="page-button">Page</button></Layout>)
    screen.getByTestId("page-button").focus()

    setVerified(true)

    expect(screen.getByTestId("page-button")).toHaveFocus()
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => (
      <Layout>
        <div>Some page content</div>
      </Layout>
    ))
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
