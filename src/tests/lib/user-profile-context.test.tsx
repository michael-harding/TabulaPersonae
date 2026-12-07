import { render } from "@solidjs/testing-library"
import { createSignal, type ParentProps } from "solid-js"

import { saveUserProfileToFirebase, subscribeToUserProfile } from "@/network/firebase-storage"
import { UserProfileProvider, useUserProfile } from "@/lib/user-profile-context"
import type { UserProfile } from "@/lib/user-profile-types"

vi.unmock("@/lib/user-profile-context")

// A real signal, so a test can sign in and out while the provider is mounted. null: signed out.
const [mockUser, setMockUser] = createSignal<{ uid: string } | null>(null)

vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: () => mockUser() }),
  AuthProvider: (props: ParentProps) => <>{props.children}</>,
  AuthContext: {},
}))

vi.mock("@/network/firebase-storage", () => ({
  saveUserProfileToFirebase: vi.fn(),
  subscribeToUserProfile: vi.fn(),
}))

const mockSave = vi.mocked(saveUserProfileToFirebase)
const mockSubscribe = vi.mocked(subscribeToUserProfile)

// The latest listener per user, and its unsubscribe, so a test can deliver profiles and check it stopped
const listeners = new Map<string, { deliver: (profile: UserProfile) => void; unsubscribe: ReturnType<typeof vi.fn> }>()

function renderProvider() {
  let captured!: ReturnType<typeof useUserProfile>
  const Consumer = () => {
    captured = useUserProfile()
    return null
  }
  const result = render(() => (
    <UserProfileProvider>
      <Consumer />
    </UserProfileProvider>
  ))
  return { profile: () => captured, unmount: result.unmount }
}

beforeEach(() => {
  vi.clearAllMocks()
  listeners.clear()
  setMockUser(null)
  mockSave.mockResolvedValue(true)
  mockSubscribe.mockImplementation((uid, callback) => {
    const unsubscribe = vi.fn()
    listeners.set(uid, { deliver: callback, unsubscribe })
    return unsubscribe
  })
})

describe("UserProfileProvider", () => {
  it("has no display name and does not listen while signed out", () => {
    const { profile } = renderProvider()

    expect(profile().displayName()).toBeNull()
    expect(mockSubscribe).not.toHaveBeenCalled()
  })

  it("follows the signed-in user's profile as it changes", () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()

    expect(mockSubscribe).toHaveBeenCalledWith("user-1", expect.any(Function))
    expect(profile().displayName()).toBeNull()

    listeners.get("user-1")!.deliver({ displayName: "Bilbo" })
    expect(profile().displayName()).toBe("Bilbo")

    listeners.get("user-1")!.deliver({ displayName: "Frodo" })
    expect(profile().displayName()).toBe("Frodo")
  })

  it("forgets the display name and stops listening on sign-out", () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()
    listeners.get("user-1")!.deliver({ displayName: "Bilbo" })

    setMockUser(null)

    expect(profile().displayName()).toBeNull()
    expect(listeners.get("user-1")!.unsubscribe).toHaveBeenCalledOnce()
  })

  it("never shows one account's display name for another", () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()
    listeners.get("user-1")!.deliver({ displayName: "Bilbo" })

    setMockUser({ uid: "user-2" })

    expect(profile().displayName()).toBeNull()
    expect(listeners.get("user-1")!.unsubscribe).toHaveBeenCalledOnce()
    expect(mockSubscribe).toHaveBeenLastCalledWith("user-2", expect.any(Function))
  })

  it("stops listening when unmounted", () => {
    setMockUser({ uid: "user-1" })
    const { unmount } = renderProvider()

    unmount()

    expect(listeners.get("user-1")!.unsubscribe).toHaveBeenCalledOnce()
  })

  it("saves a display name, trimmed, to the signed-in user's profile", async () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()

    expect(await profile().saveDisplayName("  Bilbo ")).toBe(true)
    expect(mockSave).toHaveBeenCalledExactlyOnceWith({ displayName: "Bilbo" }, "user-1")
  })

  it("removes the display name when given a blank one", async () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()

    expect(await profile().saveDisplayName("   ")).toBe(true)
    expect(mockSave).toHaveBeenCalledExactlyOnceWith({ displayName: null }, "user-1")
  })

  it("has no display name once one is removed", () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()
    listeners.get("user-1")!.deliver({ displayName: "Bilbo" })

    listeners.get("user-1")!.deliver({ displayName: null })

    expect(profile().displayName()).toBeNull()
  })

  it("reports a save that failed", async () => {
    mockSave.mockResolvedValue(false)
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()

    expect(await profile().saveDisplayName("Bilbo")).toBe(false)
  })

  it("saves nothing while signed out", async () => {
    const { profile } = renderProvider()

    expect(await profile().saveDisplayName("Bilbo")).toBe(false)
    expect(mockSave).not.toHaveBeenCalled()
  })
})

describe("useUserProfile", () => {
  it("throws when used outside a UserProfileProvider", () => {
    const Consumer = () => {
      useUserProfile()
      return null
    }
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    expect(() => render(() => <Consumer />)).toThrow("useUserProfile must be used within a UserProfileProvider")
    errorSpy.mockRestore()
  })
})
