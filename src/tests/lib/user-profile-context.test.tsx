import { render } from "@solidjs/testing-library"
import { createSignal, type ParentProps } from "solid-js"

import { saveUserProfileToFirebase, subscribeToUserProfile } from "@/network/firebase-storage"
import { UserProfileProvider, useUserProfile } from "@/lib/user-profile-context"
import type { UserProfile } from "@/lib/user-profile-types"

import { makeUserProfile } from "../mocks/user-profile"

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

const online = { value: true }
vi.mock("@/hooks/use-online", () => ({ useOnline: () => () => online.value }))

const mockSave = vi.mocked(saveUserProfileToFirebase)
const mockSubscribe = vi.mocked(subscribeToUserProfile)

// The latest listener per user, and its unsubscribe, so a test can deliver profiles and check it stopped
const listeners = new Map<string, {
  deliver: (profile: UserProfile, settled?: boolean, fromServer?: boolean) => void
  fail: () => void
  unsubscribe: ReturnType<typeof vi.fn>
}>()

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
  online.value = true
  mockSave.mockResolvedValue(true)
  mockSubscribe.mockImplementation((uid, callback, onError) => {
    const unsubscribe = vi.fn()
    listeners.set(uid, { deliver: (profile, settled = true, fromServer = settled) => callback(profile, settled, fromServer), fail: () => onError?.(), unsubscribe })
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

    expect(mockSubscribe).toHaveBeenCalledWith("user-1", expect.any(Function), expect.any(Function))
    expect(profile().displayName()).toBeNull()

    listeners.get("user-1")!.deliver(makeUserProfile({ displayName: "Bilbo" }))
    expect(profile().displayName()).toBe("Bilbo")

    listeners.get("user-1")!.deliver(makeUserProfile({ displayName: "Frodo" }))
    expect(profile().displayName()).toBe("Frodo")
  })

  it("forgets the display name and stops listening on sign-out", () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()
    listeners.get("user-1")!.deliver(makeUserProfile({ displayName: "Bilbo" }))

    setMockUser(null)

    expect(profile().displayName()).toBeNull()
    expect(listeners.get("user-1")!.unsubscribe).toHaveBeenCalledOnce()
  })

  it("never shows one account's display name for another", () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()
    listeners.get("user-1")!.deliver(makeUserProfile({ displayName: "Bilbo" }))

    setMockUser({ uid: "user-2" })

    expect(profile().displayName()).toBeNull()
    expect(listeners.get("user-1")!.unsubscribe).toHaveBeenCalledOnce()
    expect(mockSubscribe).toHaveBeenLastCalledWith("user-2", expect.any(Function), expect.any(Function))
  })

  it("stops listening when unmounted", () => {
    setMockUser({ uid: "user-1" })
    const { unmount } = renderProvider()

    unmount()

    expect(listeners.get("user-1")!.unsubscribe).toHaveBeenCalledOnce()
  })

  it("saves only the fields given, trimmed, to the signed-in user's profile", async () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()

    expect(await profile().saveProfile({ displayName: "  Bilbo ", pronouns: " he/him" })).toBe(true)
    expect(mockSave).toHaveBeenCalledExactlyOnceWith({ displayName: "Bilbo", pronouns: "he/him" }, "user-1")
  })

  it("removes a field when given blank text", async () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()

    expect(await profile().saveProfile({ displayName: "   ", discordName: "" })).toBe(true)
    expect(mockSave).toHaveBeenCalledExactlyOnceWith({ displayName: null, discordName: null }, "user-1")
  })

  it("offers the whole profile only once it has loaded", () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()
    expect(profile().profile()).toBeNull()

    listeners.get("user-1")!.deliver(makeUserProfile({ pronouns: "he/him" }), false)
    expect(profile().profile()).toBeNull()

    listeners.get("user-1")!.deliver(makeUserProfile({ displayName: "Bilbo", pronouns: "he/him", discordName: "bilbo" }))
    expect(profile().profile()).toEqual({ displayName: "Bilbo", pronouns: "he/him", discordName: "bilbo" })
  })

  it("offers the profile for copying only once the server has sent it, not a settled one from the cache", () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()

    listeners.get("user-1")!.deliver(makeUserProfile({ pronouns: "he/him" }), true, false)
    expect(profile().profile()).toEqual(makeUserProfile({ pronouns: "he/him" }))
    expect(profile().confirmedProfile()).toBeNull()

    listeners.get("user-1")!.deliver(makeUserProfile({ pronouns: "they/them" }), true, true)
    expect(profile().confirmedProfile()).toEqual(makeUserProfile({ pronouns: "they/them" }))

    // Once the server has answered, the listener's cache is up to date
    listeners.get("user-1")!.deliver(makeUserProfile({ pronouns: "she/her" }), true, false)
    expect(profile().confirmedProfile()).toEqual(makeUserProfile({ pronouns: "she/her" }))
  })

  it("offers no profile for copying until the next account's profile comes from the server", () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()
    listeners.get("user-1")!.deliver(makeUserProfile({ displayName: "Bilbo" }))

    setMockUser({ uid: "user-2" })

    expect(profile().confirmedProfile()).toBeNull()
  })

  it("offers no profile when it can't be read, rather than one with every field cleared", () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()

    listeners.get("user-1")!.fail()

    expect(profile().profileLoaded()).toBe(true)
    expect(profile().profile()).toBeNull()
  })

  it("has no display name once one is removed", () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()
    listeners.get("user-1")!.deliver(makeUserProfile({ displayName: "Bilbo" }))

    listeners.get("user-1")!.deliver(makeUserProfile({ displayName: null }))

    expect(profile().displayName()).toBeNull()
  })

  it("reports a save that failed", async () => {
    mockSave.mockResolvedValue(false)
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()

    expect(await profile().saveProfile({ displayName: "Bilbo" })).toBe(false)
  })

  it("is not loaded while signed out", () => {
    const { profile } = renderProvider()

    expect(profile().profileLoaded()).toBe(false)
  })

  it("is loaded once the server has answered, and not from a cached 'no profile' before that", () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()
    expect(profile().profileLoaded()).toBe(false)

    listeners.get("user-1")!.deliver(makeUserProfile({ displayName: null }), false)
    expect(profile().profileLoaded()).toBe(false)

    listeners.get("user-1")!.deliver(makeUserProfile({ displayName: "Bilbo" }), true)
    expect(profile().profileLoaded()).toBe(true)
  })

  it("is loaded offline once this device's copy has been read, even one that says there is no profile", () => {
    online.value = false
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()
    expect(profile().profileLoaded()).toBe(false)

    listeners.get("user-1")!.deliver(makeUserProfile(), false, false)

    expect(profile().profileLoaded()).toBe(true)
    expect(profile().profile()).toEqual(makeUserProfile())
  })

  it("counts as loaded when the profile can't be read, so nothing waits on it forever", () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()

    listeners.get("user-1")!.fail()

    expect(profile().profileLoaded()).toBe(true)
    expect(profile().displayName()).toBeNull()
  })

  it("is not loaded again until the next account's profile arrives", () => {
    setMockUser({ uid: "user-1" })
    const { profile } = renderProvider()
    listeners.get("user-1")!.deliver(makeUserProfile({ displayName: "Bilbo" }))

    setMockUser({ uid: "user-2" })

    expect(profile().profileLoaded()).toBe(false)
  })

  it("saves nothing while signed out", async () => {
    const { profile } = renderProvider()

    expect(await profile().saveProfile({ displayName: "Bilbo" })).toBe(false)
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
