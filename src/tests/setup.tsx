import "@testing-library/jest-dom"
import { configure } from "@testing-library/dom"
import { vi } from "vitest"
import { splitProps, type JSX, type ParentProps } from "solid-js"

import { trackTimers } from "./pending-timers"

// TESTING.md §6: tests select elements via the `data-test` attribute, not the
// Testing Library default of `data-testid`. This repoints getByTestId/findByTestId
// at the attribute this codebase actually uses.
configure({ testIdAttribute: "data-test" })

// A browser cancels a page's timers when the page closes. Here `window` is Node's global object, so
// they would outlive jsdom, and one that then fires and reads `window` fails the whole run with an
// unhandled error. Kobalte's tooltip leaves such a timer for 300ms after every close, even once
// unmounted. Cancelled after the file, not after each test: Kobalte keeps the timer's id in a module
// variable that only the timer resets, so cancelling it would change how later tooltips open.
afterAll(trackTimers(globalThis))

// Mock Firebase to prevent initialization errors. vi.fn so a test can make an accessor throw, the
// way the real ones do when Firebase failed to initialize.
vi.mock("@/network/firebase", () => ({
  getFirebaseAuth: vi.fn(() => ({})),
  getDb: vi.fn(() => ({})),
  clearFirestoreCache: vi.fn(() => Promise.resolve()),
}))

// Campaigns are read and written only through this module. A test that checks those calls mocks it itself.
vi.mock("@/network/campaign-storage", () => ({
  createCampaign: vi.fn(() => Promise.resolve(true)),
  subscribeToCampaign: vi.fn(() => () => {}),
  subscribeToMyCampaigns: vi.fn(() => () => {}),
  getMyCampaigns: vi.fn(() => Promise.resolve([])),
  updateCampaign: vi.fn(() => Promise.resolve(true)),
  joinCampaign: vi.fn(() => Promise.resolve("joined")),
  renewInvite: vi.fn(() => Promise.resolve(true)),
  renewExpiredInvite: vi.fn(() => Promise.resolve(true)),
  removeMember: vi.fn(() => Promise.resolve(true)),
  renameMember: vi.fn(() => Promise.resolve(true)),
  deleteCampaign: vi.fn(() => Promise.resolve(true)),
  setCampaignPublic: vi.fn(() => Promise.resolve(true)),
  syncPublicCopy: vi.fn(() => Promise.resolve(true)),
  getPublicCampaign: vi.fn(() => Promise.resolve(null)),
  subscribeToSessions: vi.fn(() => () => {}),
  createSession: vi.fn(() => Promise.resolve(true)),
  saveSession: vi.fn(() => Promise.resolve(true)),
  deleteSession: vi.fn(() => Promise.resolve(true)),
}))

// Mock auth-context with signal-compatible values
vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({
    user: () => ({ uid: "test-user" }),
    loading: () => false,
    skipAuth: () => false,
    signIn: () => Promise.resolve(),
    signUp: () => Promise.resolve(),
    logout: () => Promise.resolve(),
    resetPassword: () => Promise.resolve(),
    leaveGuestMode: () => {},
  }),
  AuthProvider: (props: ParentProps) => <>{props.children}</>,
  AuthContext: {},
}))

// useUserProfile is a vi.fn() so a test can supply a display name with .mockReturnValue()
vi.mock("@/lib/user-profile-context", async () => {
  const { createMockUserProfile } = await import("./mocks/user-profile")
  return {
    useUserProfile: vi.fn(() => createMockUserProfile()),
    UserProfileProvider: (props: ParentProps) => <>{props.children}</>,
  }
})

// Stable storage-manager mock shared across tests (see mocks/storage-manager.ts)
vi.mock("@/lib/storage-manager", async () => {
  const { mockStorageManager } = await import("./mocks/storage-manager")
  return { useStorageManager: () => () => mockStorageManager }
})

// Mock tab-config-context so components that call useTabConfig() don't need a real provider.
// useTabConfig is a vi.fn() so individual tests can call .mockReturnValue() to supply a
// custom config without touching any other test files.
vi.mock("@/lib/tab-config-context", async () => {
  const { DEFAULT_TAB_CONFIG } = await import("@/lib/tab-config-types")
  return {
    useTabConfig: vi.fn(() => ({
      tabConfig: () => DEFAULT_TAB_CONFIG,
      saveTabConfig: vi.fn().mockResolvedValue(undefined),
    })),
    TabConfigProvider: (props: ParentProps) => <>{props.children}</>,
  }
})

// Mock @solidjs/router for tests. useNavigate returns a stable mock (see mocks/router.ts)
vi.mock("@solidjs/router", async () => {
  const { mockNavigate, mockUseBeforeLeave } = await import("./mocks/router")
  return {
    useNavigate: () => mockNavigate,
    useBeforeLeave: mockUseBeforeLeave,
    useParams: vi.fn(() => ({ id: "test-id" })),
    useSearchParams: vi.fn(() => [{}, vi.fn()]),
    useLocation: () => ({ pathname: "/", search: "", hash: "", state: null, key: "" }),
    // An <a> with the link's own attributes (class, data-test, target, ...), so tests can check
    // them; only the router's own props are left off. Like the router's, it marks the current page,
    // which is always "/" here (see useLocation above).
    A: (props: Record<string, unknown>) => {
      const [, attributes] = splitProps(props, ["end", "activeClass", "inactiveClass", "noScroll", "replace", "state"])
      return <a {...(attributes as JSX.AnchorHTMLAttributes<HTMLAnchorElement>)} aria-current={props.href === "/" ? "page" : undefined} />
    },
    Router: (props: ParentProps) => <>{props.children}</>,
    Route: () => null,
  }
})

// Mock crypto.randomUUID
Object.defineProperty(globalThis, "crypto", {
  value: { randomUUID: vi.fn(() => "test-uuid-" + Math.random().toString(36).slice(2, 9)) },
  configurable: true,
})
