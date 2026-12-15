vi.mock("firebase/auth", () => ({
  deleteUser: vi.fn(),
  EmailAuthProvider: { credential: vi.fn((email: string, password: string) => ({ email, password })) },
  reauthenticateWithCredential: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChanged: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
}))

import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type UserCredential,
} from "firebase/auth"

import { getFirebaseAuth } from "@/network/firebase"
import {
  createAccount,
  deleteSignedInAccount,
  reauthenticateWithPassword,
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

  describe("for deleting the account", () => {
    const user = { uid: "u1", email: "a@b.c" }

    it("signs the account in again with its password", async () => {
      vi.mocked(getFirebaseAuth).mockReturnValue({ currentUser: user } as unknown as ReturnType<typeof getFirebaseAuth>) // unknown: only what the module reads of Auth

      await reauthenticateWithPassword("secret")

      expect(reauthenticateWithCredential).toHaveBeenCalledWith(user, { email: "a@b.c", password: "secret" })
    })

    it("passes on a wrong password", async () => {
      vi.mocked(getFirebaseAuth).mockReturnValue({ currentUser: user } as unknown as ReturnType<typeof getFirebaseAuth>) // unknown: see above
      const failure = Object.assign(new Error("wrong"), { code: "auth/invalid-credential" })
      vi.mocked(reauthenticateWithCredential).mockRejectedValue(failure)

      await expect(reauthenticateWithPassword("wrong")).rejects.toBe(failure)
    })

    it("refuses to sign in again when no account is signed in", async () => {
      vi.mocked(getFirebaseAuth).mockReturnValue({ currentUser: null } as unknown as ReturnType<typeof getFirebaseAuth>) // unknown: see above

      await expect(reauthenticateWithPassword("secret")).rejects.toThrow("No account")
      expect(reauthenticateWithCredential).not.toHaveBeenCalled()
    })

    it("deletes the signed-in account", async () => {
      vi.mocked(getFirebaseAuth).mockReturnValue({ currentUser: user } as unknown as ReturnType<typeof getFirebaseAuth>) // unknown: see above

      await deleteSignedInAccount()

      expect(deleteUser).toHaveBeenCalledWith(user)
    })

    it("refuses to delete when no account is signed in", async () => {
      vi.mocked(getFirebaseAuth).mockReturnValue({ currentUser: null } as unknown as ReturnType<typeof getFirebaseAuth>) // unknown: see above

      await expect(deleteSignedInAccount()).rejects.toThrow("No account")
      expect(deleteUser).not.toHaveBeenCalled()
    })
  })
})
