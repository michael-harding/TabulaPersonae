vi.mock("@/network/firebase-auth", () => ({
  GOOGLE_PROVIDER: "google.com",
  PASSWORD_PROVIDER: "password",
  reauthenticateWithGoogle: vi.fn(),
  reauthenticateWithPassword: vi.fn(),
  deleteSignedInAccount: vi.fn(),
}))
vi.mock("@/network/firebase-storage", () => ({
  deleteAllCharactersFromFirebase: vi.fn(),
  deleteUserDocumentsFromFirebase: vi.fn(),
  forgetCampaignOpened: vi.fn(),
}))

import { campaignsDeletedWithAccount, deleteAccount, reauthenticationMethod } from "@/lib/account-deletion"
import { createCampaignCharacter, createDefaultCampaign, type Campaign } from "@/lib/campaign-types"
import { deleteCampaign, getMyCampaignsFromServer, removeMember, updateCampaign } from "@/network/campaign-storage"
import { clearFirestoreCache } from "@/network/firebase"
import { deleteSignedInAccount, reauthenticateWithGoogle, reauthenticateWithPassword } from "@/network/firebase-auth"
import { deleteAllCharactersFromFirebase, deleteUserDocumentsFromFirebase, forgetCampaignOpened } from "@/network/firebase-storage"

const USER = "u1"
const WITH_PASSWORD = { method: "password", password: "secret" } as const

/** A campaign the user owns, or one owned by someone else that the user has joined with a card of their own. */
function makeCampaign(owner: string, overrides: Partial<Campaign> = {}): Campaign {
  const campaign = createDefaultCampaign(owner, "Owner")
  if (owner === USER) return { ...campaign, ...overrides }
  const card = createCampaignCharacter(0, USER, { characterName: "Bilbo" })
  return {
    ...campaign,
    memberIds: [owner, USER],
    members: { ...campaign.members, [USER]: { displayName: "Bilbo", pronouns: "", joinedAt: null, contacts: [] } },
    characters: { [card.id]: card },
    ...overrides,
  }
}

// Records the order of the steps that can fail, so that a test can tell what happened before what
let steps: string[]

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, "error").mockImplementation(() => {})
  localStorage.clear()
  steps = []
  const step = <T,>(name: string, result: T) => () => {
    steps.push(name)
    return Promise.resolve(result)
  }
  vi.mocked(reauthenticateWithPassword).mockImplementation(step("reauthenticate", undefined))
  vi.mocked(reauthenticateWithGoogle).mockImplementation(step("reauthenticate with Google", undefined))
  vi.mocked(getMyCampaignsFromServer).mockImplementation(step("list campaigns", []))
  vi.mocked(deleteCampaign).mockImplementation(step("delete campaign", true))
  vi.mocked(updateCampaign).mockImplementation(step("remove cards", true))
  vi.mocked(removeMember).mockImplementation(step("leave campaign", true))
  vi.mocked(deleteAllCharactersFromFirebase).mockImplementation(step("delete characters", true))
  vi.mocked(deleteUserDocumentsFromFirebase).mockImplementation(step("delete profile and settings", true))
  vi.mocked(clearFirestoreCache).mockImplementation(step("clear cache", undefined))
  vi.mocked(deleteSignedInAccount).mockImplementation(step("delete account", undefined))
  vi.mocked(forgetCampaignOpened).mockImplementation(step("forget campaign opened", true))
})

describe("campaignsDeletedWithAccount", () => {
  it("is the campaigns the user owns, not those they have joined", () => {
    const owned = makeCampaign(USER)
    const joined = makeCampaign("u2")

    expect(campaignsDeletedWithAccount([joined, owned], USER)).toEqual([owned])
  })
})

describe("reauthenticationMethod", () => {
  it.each([
    [["password"], "password"],
    [["google.com"], "google"],
    [["password", "google.com"], "password"],
    [["google.com", "password"], "password"],
    [[], "password"],
  ])("confirms an account signing in with %j by its %s", (providers, method) => {
    expect(reauthenticationMethod(providers)).toBe(method)
  })
})

describe("deleteAccount", () => {
  it("confirms a Google account with Google, then deletes as for a password", async () => {
    await expect(deleteAccount(USER, { method: "google" })).resolves.toBe("deleted")

    expect(reauthenticateWithPassword).not.toHaveBeenCalled()
    expect(steps[0]).toBe("reauthenticate with Google")
    expect(steps.at(-1)).toBe("delete account")
  })

  it.each([
    ["auth/popup-closed-by-user", "cancelled"],
    ["auth/cancelled-popup-request", "cancelled"],
    ["auth/user-mismatch", "wrong-account"],
    ["auth/popup-blocked", "popup-blocked"],
    ["auth/network-request-failed", "reauth-failed"],
  ])("deletes nothing when Google can't confirm the account (%s)", async (code, result) => {
    vi.mocked(reauthenticateWithGoogle).mockRejectedValue(Object.assign(new Error(code), { code }))

    await expect(deleteAccount(USER, { method: "google" })).resolves.toBe(result)

    expect(steps).toEqual([])
    expect(console.error).toHaveBeenCalledWith("Failed to confirm the account with Google before deleting it:", expect.any(Error))
  })

  it("confirms the password, deletes the data, clears this device, then deletes the account", async () => {
    const owned = makeCampaign(USER)
    const joined = makeCampaign("u2")
    vi.mocked(getMyCampaignsFromServer).mockImplementation(() => {
      steps.push("list campaigns")
      return Promise.resolve([owned, joined])
    })
    localStorage.setItem("dnd-characters", "[]")
    localStorage.setItem("dnd-terms-accepted", "true")

    await expect(deleteAccount(USER, WITH_PASSWORD)).resolves.toBe("deleted")

    expect(reauthenticateWithPassword).toHaveBeenCalledWith("secret")
    expect(getMyCampaignsFromServer).toHaveBeenCalledWith(USER)
    expect(deleteCampaign).toHaveBeenCalledWith(owned.id)
    const [cardId] = Object.keys(joined.characters)
    expect(updateCampaign).toHaveBeenCalledWith(joined.id, [{ path: ["characters", cardId], remove: true }], { isPublic: false })
    expect(removeMember).toHaveBeenCalledWith(joined.id, USER)
    expect(deleteAllCharactersFromFirebase).toHaveBeenCalledWith(USER)
    expect(deleteUserDocumentsFromFirebase).toHaveBeenCalledWith(USER)
    expect(steps.indexOf("reauthenticate")).toBe(0)
    // Leaving or deleting a campaign queues a write to the settings, which must not recreate them once deleted
    expect(steps.lastIndexOf("forget campaign opened")).toBeLessThan(steps.indexOf("delete profile and settings"))
    expect(steps.slice(-4)).toEqual(["delete characters", "delete profile and settings", "clear cache", "delete account"])
    expect(localStorage.getItem("dnd-characters")).toBeNull()
    expect(localStorage.getItem("dnd-terms-accepted")).toBe("true")
  })

  it.each([
    ["auth/invalid-credential", "wrong-password"],
    ["auth/wrong-password", "wrong-password"],
    ["auth/too-many-requests", "too-many-attempts"],
    ["auth/network-request-failed", "reauth-failed"],
    ["auth/user-token-expired", "reauth-failed"],
  ])("deletes nothing when the password can't be confirmed (%s)", async (code, result) => {
    vi.mocked(reauthenticateWithPassword).mockRejectedValue(Object.assign(new Error(code), { code }))

    await expect(deleteAccount(USER, { method: "password", password: "wrong" })).resolves.toBe(result)

    expect(steps).toEqual([])
    expect(console.error).toHaveBeenCalled()
  })

  it("deletes nothing when the campaigns can't be listed", async () => {
    vi.mocked(getMyCampaignsFromServer).mockResolvedValue(null)

    await expect(deleteAccount(USER, WITH_PASSWORD)).resolves.toBe("failed")

    expect(steps).toEqual(["reauthenticate"])
  })

  it.each([
    ["a campaign it owns can't be deleted", () => {
      vi.mocked(getMyCampaignsFromServer).mockResolvedValue([makeCampaign(USER)])
      vi.mocked(deleteCampaign).mockResolvedValue(false)
    }],
    ["it can't leave a campaign", () => {
      vi.mocked(getMyCampaignsFromServer).mockResolvedValue([makeCampaign("u2")])
      vi.mocked(removeMember).mockResolvedValue(false)
    }],
    ["the characters can't be deleted", () => vi.mocked(deleteAllCharactersFromFirebase).mockResolvedValue(false)],
    ["the profile and settings can't be deleted", () => vi.mocked(deleteUserDocumentsFromFirebase).mockResolvedValue(false)],
  ])("keeps the account, signed in, when %s", async (_case, fail) => {
    fail()

    await expect(deleteAccount(USER, WITH_PASSWORD)).resolves.toBe("failed")

    expect(clearFirestoreCache).not.toHaveBeenCalled()
    expect(deleteSignedInAccount).not.toHaveBeenCalled()
  })

  it("stops before the characters when a campaign is left in place", async () => {
    vi.mocked(getMyCampaignsFromServer).mockResolvedValue([makeCampaign(USER)])
    vi.mocked(deleteCampaign).mockResolvedValue(false)

    await deleteAccount(USER, WITH_PASSWORD)

    expect(deleteAllCharactersFromFirebase).not.toHaveBeenCalled()
  })

  it.each([
    ["this device's cache can't be cleared", () => vi.mocked(clearFirestoreCache).mockRejectedValue(new Error("in use"))],
    ["Firebase refuses to delete the account", () => vi.mocked(deleteSignedInAccount).mockRejectedValue(new Error("auth/requires-recent-login"))],
  ])("reports a failure and logs it when %s", async (_case, fail) => {
    fail()

    await expect(deleteAccount(USER, WITH_PASSWORD)).resolves.toBe("failed")

    expect(console.error).toHaveBeenCalledWith("Failed to delete the account:", expect.any(Error))
  })
})
