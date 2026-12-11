vi.mock("firebase/auth", () => ({
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChanged: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
}))

import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type UserCredential,
} from "firebase/auth"

import { getFirebaseAuth } from "@/network/firebase"
import {
  createAccount,
  sendPasswordReset,
  signInWithPassword,
  signOutOfAccount,
  subscribeToAuthState,
} from "@/network/firebase-auth"

const auth = {}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getFirebaseAuth).mockReturnValue(auth as ReturnType<typeof getFirebaseAuth>)
})

describe("firebase-auth", () => {
  it("subscribes to auth state and returns the unsubscribe function", () => {
    const unsubscribe = vi.fn()
    vi.mocked(onAuthStateChanged).mockReturnValue(unsubscribe)
    const callback = vi.fn()

    expect(subscribeToAuthState(callback)).toBe(unsubscribe)
    expect(onAuthStateChanged).toHaveBeenCalledWith(auth, callback)
  })

  it("throws when Firebase failed to initialize", () => {
    vi.mocked(getFirebaseAuth).mockImplementation(() => { throw new Error("no firebase") })

    expect(() => subscribeToAuthState(vi.fn())).toThrow("no firebase")
  })

  it("signs in with email and password", async () => {
    await signInWithPassword("a@b.c", "secret")

    expect(signInWithEmailAndPassword).toHaveBeenCalledWith(auth, "a@b.c", "secret")
  })

  it("creates an account and resolves its uid", async () => {
    vi.mocked(createUserWithEmailAndPassword).mockResolvedValue({ user: { uid: "new-uid" } } as UserCredential)

    await expect(createAccount("a@b.c", "secret")).resolves.toBe("new-uid")
    expect(createUserWithEmailAndPassword).toHaveBeenCalledWith(auth, "a@b.c", "secret")
  })

  it("passes on a failure to create an account", async () => {
    const failure = new Error("auth/email-already-in-use")
    vi.mocked(createUserWithEmailAndPassword).mockRejectedValue(failure)

    await expect(createAccount("a@b.c", "secret")).rejects.toBe(failure)
  })

  it("signs out", async () => {
    await signOutOfAccount()

    expect(signOut).toHaveBeenCalledWith(auth)
  })

  it("sends a password reset email", async () => {
    await sendPasswordReset("a@b.c")

    expect(sendPasswordResetEmail).toHaveBeenCalledWith(auth, "a@b.c")
  })
})
