vi.mock("firebase/auth", () => ({
  applyActionCode: vi.fn(),
  checkActionCode: vi.fn(),
  confirmPasswordReset: vi.fn(),
  getAdditionalUserInfo: vi.fn(),
  // A class, as the SDK's is: the module creates a provider for every popup
  GoogleAuthProvider: class GoogleAuthProvider {},
  reauthenticateWithPopup: vi.fn(),
  sendEmailVerification: vi.fn(),
  signInWithPopup: vi.fn(),
  verifyPasswordResetCode: vi.fn(),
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
  applyActionCode,
  checkActionCode,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  deleteUser,
  getAdditionalUserInfo,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  verifyPasswordResetCode,
  type ActionCodeInfo,
  type AdditionalUserInfo,
  type UserCredential,
} from "firebase/auth"

import { getFirebaseAuth } from "@/network/firebase"
import {
  applyEmailActionCode,
  checkEmailActionCode,
  checkPasswordResetCode,
  createAccount,
  deleteSignedInAccount,
  reauthenticateWithGoogle,
  reauthenticateWithPassword,
  refreshSignedInUser,
  sendPasswordReset,
  sendVerificationEmail,
  setPasswordWithResetCode,
  signInWithGoogle,
  signInWithPassword,
  signOutOfAccount,
  subscribeToAuthState,
} from "@/network/firebase-auth"

const auth = {}

// unknown: only what the module reads of Auth
const signedInAs = (currentUser: object | null) =>
  vi.mocked(getFirebaseAuth).mockReturnValue({ currentUser } as unknown as ReturnType<typeof getFirebaseAuth>)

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

  describe("Google sign-in", () => {
    it("signs in with Google in a popup and says whether the account is new", async () => {
      const credential = { user: { uid: "g-uid" } } as UserCredential
      vi.mocked(signInWithPopup).mockResolvedValue(credential)
      vi.mocked(getAdditionalUserInfo).mockReturnValue({ isNewUser: true } as AdditionalUserInfo)

      await expect(signInWithGoogle()).resolves.toEqual({ uid: "g-uid", isNewUser: true })
      expect(signInWithPopup).toHaveBeenCalledWith(auth, expect.any(GoogleAuthProvider))
      expect(getAdditionalUserInfo).toHaveBeenCalledWith(credential)
    })

    it("takes an account as returning when Firebase says nothing about it", async () => {
      vi.mocked(signInWithPopup).mockResolvedValue({ user: { uid: "g-uid" } } as UserCredential)
      vi.mocked(getAdditionalUserInfo).mockReturnValue(null)

      await expect(signInWithGoogle()).resolves.toEqual({ uid: "g-uid", isNewUser: false })
    })

    it("passes on a closed popup", async () => {
      const failure = Object.assign(new Error("closed"), { code: "auth/popup-closed-by-user" })
      vi.mocked(signInWithPopup).mockRejectedValue(failure)

      await expect(signInWithGoogle()).rejects.toBe(failure)
    })
  })

  describe("email verification", () => {
    it("sends the verification email with the address to continue to", async () => {
      const user = { uid: "u1" }
      signedInAs(user)

      await sendVerificationEmail("https://example.test/")

      expect(sendEmailVerification).toHaveBeenCalledWith(user, { url: "https://example.test/" })
    })

    it("refuses to send one when no account is signed in", async () => {
      signedInAs(null)

      await expect(sendVerificationEmail("https://example.test/")).rejects.toThrow("No account")
      expect(sendEmailVerification).not.toHaveBeenCalled()
    })

    it("reloads the account, then forces a new ID token, and resolves whether it is verified", async () => {
      const calls: string[] = []
      const user = {
        emailVerified: false,
        reload: vi.fn(async () => { calls.push("reload"); user.emailVerified = true }),
        getIdToken: vi.fn(async () => { calls.push("token"); return "t" }),
      }
      signedInAs(user)

      await expect(refreshSignedInUser()).resolves.toBe(true)
      expect(calls).toEqual(["reload", "token"])
      expect(user.getIdToken).toHaveBeenCalledWith(true)
    })

    it("refuses to refresh when no account is signed in", async () => {
      signedInAs(null)

      await expect(refreshSignedInUser()).rejects.toThrow("No account")
    })
  })

  describe("email links", () => {
    it("reads a link's code, with the addresses it names", async () => {
      vi.mocked(checkActionCode).mockResolvedValue({
        operation: "RECOVER_EMAIL",
        data: { email: "old@b.c", previousEmail: "new@b.c" },
      } as ActionCodeInfo)

      await expect(checkEmailActionCode("code")).resolves.toEqual({ operation: "RECOVER_EMAIL", email: "old@b.c", previousEmail: "new@b.c" })
      expect(checkActionCode).toHaveBeenCalledWith(auth, "code")
    })

    it("gives null for an address the code names none of", async () => {
      vi.mocked(checkActionCode).mockResolvedValue({ operation: "VERIFY_EMAIL", data: { email: "a@b.c" } } as ActionCodeInfo)

      await expect(checkEmailActionCode("code")).resolves.toEqual({ operation: "VERIFY_EMAIL", email: "a@b.c", previousEmail: null })
    })

    it("applies a link's code", async () => {
      await applyEmailActionCode("code")

      expect(applyActionCode).toHaveBeenCalledWith(auth, "code")
    })

    it("passes on an expired code", async () => {
      const failure = Object.assign(new Error("expired"), { code: "auth/expired-action-code" })
      vi.mocked(applyActionCode).mockRejectedValue(failure)

      await expect(applyEmailActionCode("code")).rejects.toBe(failure)
    })

    it("checks a password reset code, resolving the account's email", async () => {
      vi.mocked(verifyPasswordResetCode).mockResolvedValue("a@b.c")

      await expect(checkPasswordResetCode("code")).resolves.toBe("a@b.c")
      expect(verifyPasswordResetCode).toHaveBeenCalledWith(auth, "code")
    })

    it("sets a new password with a reset code", async () => {
      await setPasswordWithResetCode("code", "new-secret")

      expect(confirmPasswordReset).toHaveBeenCalledWith(auth, "code", "new-secret")
    })
  })

  describe("reauthenticating with Google", () => {
    it("signs the account in again with Google in a popup", async () => {
      const user = { uid: "u1" }
      signedInAs(user)

      await reauthenticateWithGoogle()

      expect(reauthenticateWithPopup).toHaveBeenCalledWith(user, expect.any(GoogleAuthProvider))
    })

    it("passes on the choice of another Google account", async () => {
      signedInAs({ uid: "u1" })
      const failure = Object.assign(new Error("mismatch"), { code: "auth/user-mismatch" })
      vi.mocked(reauthenticateWithPopup).mockRejectedValue(failure)

      await expect(reauthenticateWithGoogle()).rejects.toBe(failure)
    })

    it("refuses when no account is signed in", async () => {
      signedInAs(null)

      await expect(reauthenticateWithGoogle()).rejects.toThrow("No account")
      expect(reauthenticateWithPopup).not.toHaveBeenCalled()
    })
  })
})
