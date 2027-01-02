// Tests the real module, which setup.tsx mocks for everything else
vi.unmock("@/network/campaign-storage")

vi.mock("firebase/firestore", () => ({
  arrayRemove: (...values: string[]) => ({ arrayRemove: values }),
  arrayUnion: (...values: string[]) => ({ arrayUnion: values }),
  collection: vi.fn((...segments: unknown[]) => ({ path: segments.slice(1).join("/") })),
  deleteDoc: vi.fn(),
  deleteField: () => "__delete__",
  getDoc: vi.fn(),
  getDocFromCache: vi.fn(),
  doc: vi.fn((parent: { path?: string }, ...segments: string[]) => ({ path: [parent.path, ...segments].filter(Boolean).join("/") })),
  FieldPath: class MockFieldPath {
    segments: string[]
    constructor(...segments: string[]) { this.segments = segments }
  },
  getDocs: vi.fn(),
  getDocsFromServer: vi.fn(),
  onSnapshot: vi.fn(),
  query: vi.fn((ref: object) => ref),
  runTransaction: vi.fn(),
  serverTimestamp: () => "__now__",
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
  where: vi.fn(),
  writeBatch: vi.fn(),
}))

import {
  deleteDoc,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type FirestoreError,
  type SnapshotListenOptions,
  type WriteBatch,
} from "firebase/firestore"

import { CAMPAIGN_SCHEMA_VERSION, createCampaignCharacter, createDefaultCampaign, PUBLIC_CAMPAIGN_FIELDS } from "@/lib/campaign-types"
import {
  createCampaign,
  createSession,
  deleteCampaign,
  deleteSession,
  getPublicCampaign,
  joinCampaign,
  renewExpiredInvite,
  renewInvite,
  removeMember,
  renameMember,
  saveMigratedCampaign,
  setMemberPronouns,
  saveSession,
  changeSessionList,
  subscribeToCampaign,
  subscribeToMyCampaigns,
  getMyCampaigns,
  getMyCampaignsFromServer,
  publicCopyChanges,
  setCampaignPublic,
  subscribeToSessions,
  syncPublicCopy,
  updateCampaign,
  type CampaignSnapshot,
} from "@/network/campaign-storage"
import { getDb } from "@/network/firebase"

const mockUpdateDoc = vi.mocked(updateDoc)
const mockSetDoc = vi.mocked(setDoc)

// onSnapshot is heavily overloaded and the module only passes it a reference, a listener and an error
// handler; the fakes stand in for the snapshot classes, whose constructors are SDK-internal.
type Listen = (ref: object, onNext: (snap: object) => void, onError: (error: Partial<FirestoreError>) => void) => () => void
const mockOnSnapshot = vi.mocked(onSnapshot as unknown as Listen) // unknown: see above
// A single campaign is listened to with options too
type DocumentListen = (ref: object, options: SnapshotListenOptions, onNext: (snap: object) => void, onError: (error: Partial<FirestoreError>) => void) => () => void
const mockDocumentListen = vi.mocked(onSnapshot as unknown as DocumentListen) // unknown: see above

const fieldUpdates = () => mockUpdateDoc.mock.calls[0].slice(1)
const segmentsOf = (path: unknown) => (path as { segments: string[] }).segments // unknown: a mocked FieldPath

const docSnap = (id: string, data: object | null, fromCache = false) => ({
  id,
  exists: () => data != null,
  data: () => data,
  metadata: { fromCache },
})
const queryDoc = (item: { id: string; data: object }) => ({ id: item.id, data: () => item.data, ref: { path: item.id } })
const querySnap = (docs: { id: string; data: object }[]) => ({
  docs: docs.map(queryDoc),
  forEach: (callback: (item: ReturnType<typeof queryDoc>) => void) => docs.map(queryDoc).forEach((item) => callback(item)),
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, "error").mockImplementation(() => {})
  mockUpdateDoc.mockResolvedValue(undefined)
  mockSetDoc.mockResolvedValue(undefined)
})

describe("createCampaign", () => {
  it("writes the campaign under its own id, without the id as a field", async () => {
    const campaign = createDefaultCampaign("owner", "Ann")

    await expect(createCampaign(campaign)).resolves.toBe(true)

    const [ref, data] = mockSetDoc.mock.calls[0]
    expect(ref).toEqual({ path: `campaigns/${campaign.id}` })
    expect(data).not.toHaveProperty("id")
    expect(data).toMatchObject({ ownerId: "owner", memberIds: ["owner"], characters: {}, createdAt: "__now__", updatedAt: "__now__" })
  })

  it("stamps each member's join time on the server", async () => {
    await createCampaign(createDefaultCampaign("owner", "Ann"))

    expect(mockSetDoc.mock.calls[0][1]).toMatchObject({ members: { owner: { displayName: "Ann", joinedAt: "__now__" } } })
  })

  it("stamps the invite's time on the server", async () => {
    const campaign = createDefaultCampaign("owner", "Ann")

    await createCampaign(campaign)

    expect(mockSetDoc.mock.calls[0][1]).toMatchObject({ invite: { token: campaign.invite.token, createdAt: "__now__" } })
  })

  it("reports a failure", async () => {
    mockSetDoc.mockRejectedValue(new Error("offline"))

    await expect(createCampaign(createDefaultCampaign("owner", "Ann"))).resolves.toBe(false)
    expect(console.error).toHaveBeenCalled()
  })
})

describe("updateCampaign", () => {
  const PRIVATE = { isPublic: false }

  it("writes each change at its own field path, with the update time", async () => {
    await expect(updateCampaign("c1", [
      { path: ["npcs", "n1"], value: { id: "n1", order: 0, title: "Sildar", description: "", url: "" } },
      { path: ["name"], value: "Phandelver" },
    ], PRIVATE)).resolves.toBe(true)

    const [path0, value0, path1, value1, path2, value2] = fieldUpdates()
    expect(segmentsOf(path0)).toEqual(["updatedAt"])
    expect(value0).toBe("__now__")
    expect(segmentsOf(path1)).toEqual(["npcs", "n1"])
    expect(value1).toMatchObject({ title: "Sildar" })
    expect(segmentsOf(path2)).toEqual(["name"])
    expect(value2).toBe("Phandelver")
  })

  it("drops undefined fields, which Firestore refuses", async () => {
    await updateCampaign("c1", [{ path: ["inventory", "equipment", "i1"], value: { name: "Rope", attuned: undefined } }], PRIVATE)

    expect(fieldUpdates()[3]).toEqual({ name: "Rope" })
  })

  it("removes a field", async () => {
    await updateCampaign("c1", [{ path: ["links", "l1"], remove: true }], PRIVATE)

    expect(fieldUpdates()[3]).toBe("__delete__")
  })

  it("adds to and removes from a list without rewriting it", async () => {
    await updateCampaign("c1", [
      { path: ["initiative", "savedNames"], addToList: ["Goblin"] },
      { path: ["initiative", "savedNames"], removeFromList: ["Orc"] },
    ], PRIVATE)

    expect(fieldUpdates()[3]).toEqual({ arrayUnion: ["Goblin"] })
    expect(fieldUpdates()[5]).toEqual({ arrayRemove: ["Orc"] })
  })

  it("reports a failure", async () => {
    mockUpdateDoc.mockRejectedValue(new Error("denied"))

    await expect(updateCampaign("c1", [{ path: ["name"], value: "X" }], PRIVATE)).resolves.toBe(false)
    expect(console.error).toHaveBeenCalled()
  })
})

describe("publicCopyChanges", () => {
  it("leaves out the membership and the invite", () => {
    expect(publicCopyChanges({ path: ["members", "u1", "displayName"], value: "Ann" })).toEqual([])
    expect(publicCopyChanges({ path: ["invite"], value: { token: "t" } })).toEqual([])
    expect(publicCopyChanges({ path: ["isPublic"], value: true })).toEqual([])
  })

  it("passes on the content as it is", () => {
    const change = { path: ["npcs", "n1", "title"], value: "Sildar" }
    expect(publicCopyChanges(change)).toEqual([change])
    expect(publicCopyChanges({ path: ["characters", "p1"], remove: true })).toEqual([{ path: ["characters", "p1"], remove: true }])
  })

  it("leaves out whose each character card is, and who plays it", () => {
    const card = createCampaignCharacter(0, "u1", { characterName: "Mira", playerName: "Dee" })
    const [changed] = publicCopyChanges({ path: ["characters", card.id], value: card })
    expect(changed).toEqual({ path: ["characters", card.id], value: expect.objectContaining({ characterName: "Mira" }) })
    expect((changed as { value: object }).value).not.toHaveProperty("userId")
    expect((changed as { value: object }).value).not.toHaveProperty("playerName")
    expect(publicCopyChanges({ path: ["characters", card.id, "userId"], value: "u2" })).toEqual([])
    expect(publicCopyChanges({ path: ["characters", card.id, "playerName"], value: "Eve" })).toEqual([])
    expect(publicCopyChanges({ path: ["characters", card.id, "level"], value: 3 })).toEqual([{ path: ["characters", card.id, "level"], value: 3 }])
  })

  it("leaves it out of a whole map of cards", () => {
    const card = createCampaignCharacter(0, "u1", { playerName: "Dee" })
    const [changed] = publicCopyChanges({ path: ["characters"], value: { [card.id]: card } })
    expect((changed as { value: Record<string, object> }).value[card.id]).not.toHaveProperty("userId")
    expect((changed as { value: Record<string, object> }).value[card.id]).not.toHaveProperty("playerName")
  })
})

describe("updateCampaign while shared", () => {
  const batch = { update: vi.fn(), commit: vi.fn() }
  const SHARED = { isPublic: true }

  beforeEach(() => {
    batch.update.mockReset()
    batch.commit.mockReset().mockResolvedValue(undefined)
    vi.mocked(writeBatch).mockReturnValue(batch as unknown as WriteBatch) // unknown: a stand-in for the SDK class
  })

  it("writes the same changes to the public copy in the same batch", async () => {
    const card = createCampaignCharacter(0, "u1", { characterName: "Mira" })
    await expect(updateCampaign("c1", [
      { path: ["name"], value: "Phandelver" },
      { path: ["characters", card.id], value: card },
    ], SHARED)).resolves.toBe(true)

    expect(batch.update.mock.calls.map(([ref]) => ref)).toEqual([{ path: "campaigns/c1" }, { path: "publicCampaigns/c1" }])
    const copy = batch.update.mock.calls[1].slice(1)
    expect(segmentsOf(copy[2])).toEqual(["name"])
    expect(segmentsOf(copy[4])).toEqual(["characters", card.id])
    expect(copy[5]).not.toHaveProperty("userId")
    expect(batch.update.mock.calls[0][6]).toHaveProperty("userId", "u1")
    expect(mockUpdateDoc).not.toHaveBeenCalled()
  })

  it("writes only the campaign when nothing changed is in the copy", async () => {
    await updateCampaign("c1", [{ path: ["members", "u1", "displayName"], value: "Ann" }], SHARED)

    expect(writeBatch).not.toHaveBeenCalled()
    expect(mockUpdateDoc).toHaveBeenCalledTimes(1)
  })

  it("still saves the campaign when the copy is refused, as once the owner has stopped sharing", async () => {
    batch.commit.mockRejectedValue({ code: "not-found" })

    await expect(updateCampaign("c1", [{ path: ["name"], value: "X" }], SHARED)).resolves.toBe(true)

    expect(mockUpdateDoc.mock.calls[0][0]).toEqual({ path: "campaigns/c1" })
  })

  it("reports any other failure", async () => {
    batch.commit.mockRejectedValue(new Error("unavailable"))

    await expect(updateCampaign("c1", [{ path: ["name"], value: "X" }], SHARED)).resolves.toBe(false)
    expect(mockUpdateDoc).not.toHaveBeenCalled()
    expect(console.error).toHaveBeenCalled()
  })
})

describe("setCampaignPublic", () => {
  const batch = { update: vi.fn(), set: vi.fn(), delete: vi.fn(), commit: vi.fn() }

  beforeEach(() => {
    for (const fn of Object.values(batch)) fn.mockReset()
    batch.commit.mockResolvedValue(undefined)
    vi.mocked(writeBatch).mockReturnValue(batch as unknown as WriteBatch) // unknown: a stand-in for the SDK class
  })

  it("shares the campaign with a copy holding neither its members, its invite nor whose each card is", async () => {
    const card = createCampaignCharacter(0, "owner", { characterName: "Mira" })
    const campaign = { ...createDefaultCampaign("owner", "Ann"), id: "c1", characters: { [card.id]: card } }

    await expect(setCampaignPublic(campaign, true)).resolves.toBe(true)

    const [ref, field, value] = batch.update.mock.calls[0]
    expect(ref).toEqual({ path: "campaigns/c1" })
    expect(segmentsOf(field)).toEqual(["isPublic"])
    expect(value).toBe(true)
    const [copyRef, copy] = batch.set.mock.calls[0] as [object, Record<string, unknown>]
    expect(copyRef).toEqual({ path: "publicCampaigns/c1" })
    expect(Object.keys(copy).sort()).toEqual([
      "characters", "groups", "highlightImageUrl", "initiative", "inventory", "links", "locations", "name", "npcs",
      "schemaVersion", "setting", "sheetBackground", "sheetColor", "tabConfig", "updatedAt",
    ])
    expect((copy.characters as Record<string, object>)[card.id]).not.toHaveProperty("userId")
    expect(batch.commit).toHaveBeenCalledTimes(1)
  })

  it("stops sharing by deleting the copy", async () => {
    await setCampaignPublic({ ...createDefaultCampaign("owner", "Ann"), id: "c1", isPublic: true }, false)

    expect(batch.update.mock.calls[0][2]).toBe(false)
    expect(batch.delete).toHaveBeenCalledWith({ path: "publicCampaigns/c1" })
    expect(batch.set).not.toHaveBeenCalled()
  })

  it("reports a failure", async () => {
    batch.commit.mockRejectedValue(new Error("denied"))

    await expect(setCampaignPublic(createDefaultCampaign("owner", "Ann"), true)).resolves.toBe(false)
    expect(console.error).toHaveBeenCalled()
  })
})

describe("syncPublicCopy", () => {
  const transaction = { get: vi.fn(), set: vi.fn() }

  beforeEach(() => {
    transaction.get.mockReset()
    transaction.set.mockReset()
    vi.mocked(runTransaction).mockImplementation((_db, update) => update(transaction as never))
  })

  it("rewrites the public copy from the server's campaign", async () => {
    const campaign = { ...createDefaultCampaign("owner", "Owner"), id: "c1", isPublic: true, name: "Lost Mine" }
    transaction.get.mockResolvedValue(docSnap("c1", { ...campaign, invite: { token: campaign.invite.token, createdAt: { toMillis: () => 0 } } }))

    await expect(syncPublicCopy("c1")).resolves.toBe(true)

    const [ref, data] = transaction.set.mock.calls[0]
    expect(ref).toEqual({ path: "publicCampaigns/c1" })
    expect(data).toMatchObject({ name: "Lost Mine", updatedAt: "__now__" })
    expect(data).not.toHaveProperty("members")
    expect(data).not.toHaveProperty("invite")
  })

  it.each([
    ["isn't shared", { ...createDefaultCampaign("owner", "Owner"), invite: { token: "t".repeat(32), createdAt: { toMillis: () => 0 } } }],
    ["has been deleted", null],
    [
      "was saved by a newer app, whose fields the copy would lose",
      { ...createDefaultCampaign("owner", "Owner"), isPublic: true, schemaVersion: "99.0.0", invite: { token: "t".repeat(32), createdAt: { toMillis: () => 0 } } },
    ],
  ])("writes nothing when the campaign %s", async (_label, data) => {
    transaction.get.mockResolvedValue(docSnap("c1", data))

    await expect(syncPublicCopy("c1")).resolves.toBe(true)
    expect(transaction.set).not.toHaveBeenCalled()
  })

  it("reports a refusal without logging it", async () => {
    vi.mocked(runTransaction).mockRejectedValue({ code: "permission-denied" })

    await expect(syncPublicCopy("c1")).resolves.toBe(false)
    expect(console.error).not.toHaveBeenCalled()
  })

  it("logs any other failure", async () => {
    vi.mocked(runTransaction).mockRejectedValue({ code: "unavailable" })

    await expect(syncPublicCopy("c1")).resolves.toBe(false)
    expect(console.error).toHaveBeenCalled()
  })
})

describe("saveMigratedCampaign", () => {
  const transaction = { get: vi.fn(), update: vi.fn(), set: vi.fn() }
  const OLD_TABS = { tabs: [{ id: "notes", label: "Notes", modules: ["session-notes"] }] }
  const storedCampaign = (overrides: Record<string, unknown> = {}) => ({
    ...createDefaultCampaign("owner", "Owner"),
    invite: { token: "t".repeat(32), createdAt: { toMillis: () => 0 } },
    schemaVersion: undefined,
    tabConfig: OLD_TABS,
    ...overrides,
  })
  const fieldsOf = (call: unknown[]) => {
    const [ref, ...pairs] = call
    const fields: Record<string, unknown> = {}
    for (let i = 0; i < pairs.length; i += 2) fields[segmentsOf(pairs[i]).join(".")] = pairs[i + 1]
    return { ref, fields }
  }

  beforeEach(() => {
    transaction.get.mockReset()
    transaction.update.mockReset()
    transaction.set.mockReset()
    vi.mocked(runTransaction).mockImplementation((_db, update) => update(transaction as never))
  })

  it("saves the migrated fields of a campaign from before versions, with the version", async () => {
    transaction.get.mockResolvedValue(docSnap("c1", storedCampaign()))

    await expect(saveMigratedCampaign("c1")).resolves.toBe(true)

    expect(transaction.update).toHaveBeenCalledTimes(1)
    const { ref, fields } = fieldsOf(transaction.update.mock.calls[0])
    expect(ref).toEqual({ path: "campaigns/c1" })
    expect(fields).toEqual({
      updatedAt: "__now__",
      schemaVersion: CAMPAIGN_SCHEMA_VERSION,
      tabConfig: { tabs: [{ id: "notes", label: "Notes", modules: ["search", "session-notes"] }] },
    })
  })

  // Whole, so that a copy that is missing, as after a share that failed part way, doesn't fail the migration
  it("writes the public copy whole from the migrated campaign while it is shared", async () => {
    transaction.get.mockResolvedValue(docSnap("c1", storedCampaign({ isPublic: true, name: "Phandelver" })))

    await expect(saveMigratedCampaign("c1")).resolves.toBe(true)

    expect(transaction.set).toHaveBeenCalledOnce()
    const [ref, data] = transaction.set.mock.calls[0]
    expect(ref).toEqual({ path: "publicCampaigns/c1" })
    expect(data).toMatchObject({
      name: "Phandelver",
      schemaVersion: CAMPAIGN_SCHEMA_VERSION,
      tabConfig: { tabs: [{ id: "notes", label: "Notes", modules: ["search", "session-notes"] }] },
      updatedAt: "__now__",
    })
    expect(Object.keys(data as object).sort()).toEqual([...PUBLIC_CAMPAIGN_FIELDS, "updatedAt"].sort())
  })

  it.each([
    ["is already up to date, as after another member saved it", { schemaVersion: CAMPAIGN_SCHEMA_VERSION }],
    ["was saved by a newer app", { schemaVersion: "99.0.0" }],
  ])("writes nothing when the server's campaign %s", async (_label, overrides) => {
    transaction.get.mockResolvedValue(docSnap("c1", storedCampaign(overrides)))

    await expect(saveMigratedCampaign("c1")).resolves.toBe(true)
    expect(transaction.update).not.toHaveBeenCalled()
    expect(transaction.set).not.toHaveBeenCalled()
  })

  it("writes nothing for a deleted campaign", async () => {
    transaction.get.mockResolvedValue(docSnap("c1", null))

    await expect(saveMigratedCampaign("c1")).resolves.toBe(true)
    expect(transaction.update).not.toHaveBeenCalled()
    expect(transaction.set).not.toHaveBeenCalled()
  })

  it("reports a refusal without logging it", async () => {
    vi.mocked(runTransaction).mockRejectedValue({ code: "permission-denied" })

    await expect(saveMigratedCampaign("c1")).resolves.toBe(false)
    expect(console.error).not.toHaveBeenCalled()
  })

  it("logs any other failure", async () => {
    vi.mocked(runTransaction).mockRejectedValue({ code: "unavailable" })

    await expect(saveMigratedCampaign("c1")).resolves.toBe(false)
    expect(console.error).toHaveBeenCalled()
  })
})

describe("getPublicCampaign", () => {
  const snap = (exists: boolean, data: object = {}) =>
    ({ exists: () => exists, id: "c1", data: () => data }) as unknown as Awaited<ReturnType<typeof getDoc>> // unknown: a stand-in for the SDK class

  it("reads the copy as a campaign with nobody in it", async () => {
    vi.mocked(getDoc).mockResolvedValue(snap(true, { name: "Lost Mine", npcs: { n1: { title: "Sildar", order: 0 } } }))

    const campaign = await getPublicCampaign("c1")

    expect(vi.mocked(getDoc).mock.calls[0][0]).toEqual({ path: "publicCampaigns/c1" })
    expect(campaign).toMatchObject({ id: "c1", name: "Lost Mine", isPublic: true, memberIds: [], members: {}, ownerId: "" })
    expect(campaign?.npcs.n1.title).toBe("Sildar")
  })

  it("is null when the campaign isn't shared", async () => {
    vi.mocked(getDoc).mockResolvedValue(snap(false))

    await expect(getPublicCampaign("c1")).resolves.toBeNull()
  })

  it("reads from the cache offline", async () => {
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
    vi.mocked(getDocFromCache).mockResolvedValue(snap(true, { name: "Lost Mine" }))

    await expect(getPublicCampaign("c1")).resolves.toMatchObject({ name: "Lost Mine" })
    expect(getDoc).not.toHaveBeenCalled()
    onLine.mockRestore()
  })

  it("is null when it can't be read", async () => {
    vi.mocked(getDoc).mockRejectedValue(new Error("unavailable"))

    await expect(getPublicCampaign("c1")).resolves.toBeNull()
    expect(console.error).toHaveBeenCalled()
  })
})

describe("subscribeToCampaign", () => {
  const listen = (id = "c1") => {
    const callback = vi.fn<(snapshot: CampaignSnapshot) => void>()
    const unsubscribe = subscribeToCampaign(id, callback)
    const [, options, onNext, onError] = mockDocumentListen.mock.calls[0]
    return { callback, unsubscribe, options, onNext, onError }
  }

  // Without them, Firestore says nothing when the server agrees with a cached "missing", which would then be
  // taken for offline for good
  it("hears from the server even when it only confirms the cache", () => {
    const { options } = listen()

    expect(options).toEqual({ includeMetadataChanges: true })
  })

  it("reports the campaign and whether it came from the cache", () => {
    const { callback, onNext } = listen()

    onNext(docSnap("c1", { ownerId: "owner", memberIds: ["owner"], name: "Phandelver" }, true))

    expect(callback).toHaveBeenCalledWith(expect.objectContaining({
      status: "loaded",
      fromCache: true,
      campaign: expect.objectContaining({ id: "c1", name: "Phandelver" }),
    }))
  })

  it("reports a missing campaign", () => {
    const { callback, onNext } = listen()

    onNext(docSnap("c1", null, true))

    expect(callback).toHaveBeenCalledWith({ status: "missing", fromCache: true })
  })

  it("reports data that isn't a campaign as missing", () => {
    const { callback, onNext } = listen()

    onNext(docSnap("c1", { name: "no owner" }))

    expect(callback).toHaveBeenCalledWith({ status: "missing", fromCache: false })
  })

  it("reports a refusal without logging it, since it is how a non-member sees a campaign", () => {
    const { callback, onError } = listen()

    onError({ code: "permission-denied" })

    expect(callback).toHaveBeenCalledWith({ status: "denied" })
    expect(console.error).not.toHaveBeenCalled()
  })

  describe("a campaign this device has just created", () => {
    // The create goes to the server apart from the listen, so the server can refuse the listen before the
    // campaign exists there
    const createSlowly = (id: string) => {
      let finish!: (ok: boolean) => void
      mockSetDoc.mockReturnValueOnce(new Promise<void>((resolve, reject) => {
        finish = (ok) => (ok ? resolve() : reject(new Error("refused")))
      }))
      void createCampaign({ ...createDefaultCampaign("owner", "Ann"), id })
      return finish
    }
    const flush = () => new Promise((resolve) => setTimeout(resolve))

    it("listens again once the server has it, instead of reporting a refusal", async () => {
      const finish = createSlowly("new1")
      const { callback, onError } = listen("new1")

      onError({ code: "permission-denied" })
      expect(callback).not.toHaveBeenCalled()
      finish(true)
      await flush()

      const [, , onNext] = mockDocumentListen.mock.calls[1]
      onNext(docSnap("new1", { ownerId: "owner", memberIds: ["owner"], name: "Phandelver" }))
      expect(callback).toHaveBeenCalledWith(expect.objectContaining({ status: "loaded", fromCache: false }))
    })

    it("reports the refusal when the campaign couldn't be created", async () => {
      const finish = createSlowly("new2")
      const { callback, onError } = listen("new2")

      onError({ code: "permission-denied" })
      finish(false)
      await flush()

      expect(callback).toHaveBeenCalledWith({ status: "denied" })
      expect(mockDocumentListen).toHaveBeenCalledTimes(1)
    })

    it("reports a second refusal, once it has listened again", async () => {
      const finish = createSlowly("new3")
      const { callback, onError } = listen("new3")

      onError({ code: "permission-denied" })
      finish(true)
      await flush()
      const [, , , onErrorAgain] = mockDocumentListen.mock.calls[1]
      onErrorAgain({ code: "permission-denied" })

      expect(callback).toHaveBeenCalledWith({ status: "denied" })
    })

    it("doesn't listen again once it has been stopped", async () => {
      const finish = createSlowly("new4")
      mockDocumentListen.mockReturnValueOnce(vi.fn())
      const { unsubscribe, onError } = listen("new4")

      onError({ code: "permission-denied" })
      unsubscribe()
      finish(true)
      await flush()

      expect(mockDocumentListen).toHaveBeenCalledTimes(1)
    })

    it("stops the second listener too", async () => {
      const stopSecond = vi.fn()
      const finish = createSlowly("new5")
      mockDocumentListen.mockReturnValueOnce(vi.fn()).mockReturnValueOnce(stopSecond)
      const { unsubscribe, onError } = listen("new5")

      onError({ code: "permission-denied" })
      finish(true)
      await flush()
      unsubscribe()

      expect(stopSecond).toHaveBeenCalled()
    })
  })

  it("reports and logs any other error", () => {
    const { callback, onError } = listen()

    onError({ code: "unavailable" })

    expect(callback).toHaveBeenCalledWith({ status: "error" })
    expect(console.error).toHaveBeenCalled()
  })

  it("reports an error when Firebase is unavailable", () => {
    vi.mocked(getDb).mockImplementationOnce(() => { throw new Error("no firebase") })
    const callback = vi.fn()

    const unsubscribe = subscribeToCampaign("c1", callback)

    expect(callback).toHaveBeenCalledWith({ status: "error" })
    expect(unsubscribe).not.toThrow()
  })
})

describe("getMyCampaigns", () => {
  it("reads the campaigns the user is a member of once", async () => {
    vi.mocked(getDocs).mockResolvedValue(querySnap([
      { id: "c1", data: { ownerId: "u1", memberIds: ["u1"], name: "A" } },
      { id: "c2", data: { name: "not a campaign" } },
    ]) as unknown as Awaited<ReturnType<typeof getDocs>>) // unknown: only what the module reads of a query snapshot

    expect(await getMyCampaigns("u1")).toEqual([expect.objectContaining({ id: "c1", name: "A" })])
    expect(where).toHaveBeenCalledWith("memberIds", "array-contains", "u1")
  })

  it("is empty when they can't be read", async () => {
    vi.mocked(getDocs).mockRejectedValue(new Error("offline"))

    expect(await getMyCampaigns("u1")).toEqual([])
    expect(console.error).toHaveBeenCalled()
  })
})

describe("getMyCampaignsFromServer", () => {
  it("reads the campaigns the user is a member of from the server", async () => {
    vi.mocked(getDocsFromServer).mockResolvedValue(querySnap([
      { id: "c1", data: { ownerId: "u1", memberIds: ["u1"], name: "A" } },
      { id: "c2", data: { name: "not a campaign" } },
    ]) as unknown as Awaited<ReturnType<typeof getDocsFromServer>>) // unknown: only what the module reads of a query snapshot

    expect(await getMyCampaignsFromServer("u1")).toEqual([expect.objectContaining({ id: "c1", name: "A" })])
    expect(where).toHaveBeenCalledWith("memberIds", "array-contains", "u1")
    expect(getDocs).not.toHaveBeenCalled()
  })

  it("is null, not empty, when they can't be read", async () => {
    vi.mocked(getDocsFromServer).mockRejectedValue(new Error("unavailable"))

    expect(await getMyCampaignsFromServer("u1")).toBeNull()
    expect(console.error).toHaveBeenCalled()
  })
})

describe("subscribeToMyCampaigns", () => {
  it("lists the campaigns the user is a member of", () => {
    const callback = vi.fn()
    subscribeToMyCampaigns("u1", callback)
    const [, onNext] = mockOnSnapshot.mock.calls[0]

    onNext(querySnap([
      { id: "c1", data: { ownerId: "u1", memberIds: ["u1"], name: "A" } },
      { id: "c2", data: { name: "not a campaign" } },
    ]))

    expect(where).toHaveBeenCalledWith("memberIds", "array-contains", "u1")
    expect(callback).toHaveBeenCalledWith([expect.objectContaining({ id: "c1", name: "A" })])
  })

  it("logs a failure to list them", () => {
    subscribeToMyCampaigns("u1", vi.fn())
    const [, , onError] = mockOnSnapshot.mock.calls[0]

    onError({ code: "unavailable" })

    expect(console.error).toHaveBeenCalled()
  })

  it("does nothing when Firebase is unavailable", () => {
    vi.mocked(getDb).mockImplementationOnce(() => { throw new Error("no firebase") })

    expect(subscribeToMyCampaigns("u1", vi.fn())).not.toThrow()
  })
})

describe("joinCampaign", () => {
  it("adds the user to the members with their display name and the invite's token", async () => {
    await expect(joinCampaign("c1", "u2", "Bo", "token-1")).resolves.toBe("joined")

    const updates = fieldUpdates()
    expect(segmentsOf(updates[0])).toEqual(["memberIds"])
    expect(updates[1]).toEqual({ arrayUnion: ["u2"] })
    expect(segmentsOf(updates[2])).toEqual(["members", "u2"])
    expect(updates[3]).toEqual({ displayName: "Bo", joinedAt: "__now__", inviteToken: "token-1" })
  })

  it.each(["permission-denied", "not-found"])("reports %s as refused, without logging it", async (code) => {
    mockUpdateDoc.mockRejectedValue({ code })

    await expect(joinCampaign("c1", "u2", "Bo", "token-1")).resolves.toBe("refused")
    expect(console.error).not.toHaveBeenCalled()
  })

  it("reports any other error as failed", async () => {
    mockUpdateDoc.mockRejectedValue({ code: "unavailable" })

    await expect(joinCampaign("c1", "u2", "Bo", "token-1")).resolves.toBe("failed")
    expect(console.error).toHaveBeenCalled()
  })
})

describe("renewInvite", () => {
  it("writes the new token, its time stamped on the server", async () => {
    await expect(renewInvite("c1", { token: "token-2", createdAt: null })).resolves.toBe(true)

    const updates = fieldUpdates()
    expect(segmentsOf(updates[0])).toEqual(["invite"])
    expect(updates[1]).toEqual({ token: "token-2", createdAt: "__now__" })
  })

  it("is quietly false when refused, as when another member renewed it first", async () => {
    mockUpdateDoc.mockRejectedValue({ code: "permission-denied" })

    await expect(renewInvite("c1", { token: "token-2", createdAt: null })).resolves.toBe(false)
    expect(console.error).not.toHaveBeenCalled()
  })

  it("logs any other error", async () => {
    mockUpdateDoc.mockRejectedValue({ code: "unavailable" })

    await expect(renewInvite("c1", { token: "token-2", createdAt: null })).resolves.toBe(false)
    expect(console.error).toHaveBeenCalled()
  })
})

describe("removeMember", () => {
  it("removes the user from the members", async () => {
    await expect(removeMember("c1", "u2")).resolves.toBe(true)

    const updates = fieldUpdates()
    expect(updates[1]).toEqual({ arrayRemove: ["u2"] })
    expect(segmentsOf(updates[2])).toEqual(["members", "u2"])
    expect(updates[3]).toBe("__delete__")
  })

  it("reports a failure", async () => {
    mockUpdateDoc.mockRejectedValue(new Error("denied"))

    await expect(removeMember("c1", "u2")).resolves.toBe(false)
  })
})

describe("renameMember", () => {
  it("changes only the member's display name", async () => {
    await renameMember("c1", "u2", "Bobby")

    expect(segmentsOf(fieldUpdates()[2])).toEqual(["members", "u2", "displayName"])
    expect(fieldUpdates()[3]).toBe("Bobby")
  })
})

describe("setMemberPronouns", () => {
  it("changes only the member's pronouns", async () => {
    await setMemberPronouns("c1", "u2", "they/them")

    expect(segmentsOf(fieldUpdates()[2])).toEqual(["members", "u2", "pronouns"])
    expect(fieldUpdates()[3]).toBe("they/them")
  })

  it("removes the member's pronouns when given none", async () => {
    await setMemberPronouns("c1", "u2", null)

    expect(segmentsOf(fieldUpdates()[2])).toEqual(["members", "u2", "pronouns"])
    expect(fieldUpdates()[3]).toBe("__delete__")
  })
})

describe("renewExpiredInvite", () => {
  const DAY = 24 * 60 * 60 * 1000
  const transaction = { get: vi.fn(), update: vi.fn() }
  const stored = (token: string, createdAt: number) =>
    docSnap("c1", { ownerId: "owner", memberIds: ["owner"], invite: { token, createdAt: { toMillis: () => createdAt } } })

  beforeEach(() => {
    vi.useFakeTimers({ now: 100 * DAY })
    transaction.get.mockReset()
    transaction.update.mockReset()
    vi.mocked(runTransaction).mockImplementation((_db, update) => update(transaction as never))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("replaces the expired invite, its time stamped on the server", async () => {
    transaction.get.mockResolvedValue(stored("old", Date.now() - 15 * DAY))

    await expect(renewExpiredInvite("c1", "old", { token: "new", createdAt: null })).resolves.toBe(true)

    const [ref, ...updates] = transaction.update.mock.calls[0]
    expect(ref).toEqual({ path: "campaigns/c1" })
    expect(segmentsOf(updates[0])).toEqual(["invite"])
    expect(updates[1]).toEqual({ token: "new", createdAt: "__now__" })
  })

  it("leaves an invite another member has just made, as the rules would let the owner replace it", async () => {
    transaction.get.mockResolvedValue(stored("theirs", Date.now()))

    await expect(renewExpiredInvite("c1", "old", { token: "new", createdAt: null })).resolves.toBe(true)
    expect(transaction.update).not.toHaveBeenCalled()
  })

  it("leaves an invite that hasn't expired yet, and says so to be tried again", async () => {
    transaction.get.mockResolvedValue(stored("old", Date.now() - DAY))

    await expect(renewExpiredInvite("c1", "old", { token: "new", createdAt: null })).resolves.toBe(false)
    expect(transaction.update).not.toHaveBeenCalled()
  })

  it("has nothing to replace in a deleted campaign", async () => {
    transaction.get.mockResolvedValue(docSnap("c1", null))

    await expect(renewExpiredInvite("c1", "old", { token: "new", createdAt: null })).resolves.toBe(true)
    expect(transaction.update).not.toHaveBeenCalled()
  })

  it("reports a refusal without logging it", async () => {
    vi.mocked(runTransaction).mockRejectedValue({ code: "permission-denied" })

    await expect(renewExpiredInvite("c1", "old", { token: "new", createdAt: null })).resolves.toBe(false)
    expect(console.error).not.toHaveBeenCalled()
  })

  it("logs any other failure", async () => {
    vi.mocked(runTransaction).mockRejectedValue({ code: "unavailable" })

    await expect(renewExpiredInvite("c1", "old", { token: "new", createdAt: null })).resolves.toBe(false)
    expect(console.error).toHaveBeenCalled()
  })
})

describe("deleteCampaign", () => {
  const batch = { delete: vi.fn(), commit: vi.fn() }

  beforeEach(() => {
    batch.delete.mockReset()
    batch.commit.mockReset().mockResolvedValue(undefined)
    vi.mocked(writeBatch).mockReturnValue(batch as unknown as WriteBatch) // unknown: a stand-in for the SDK class
  })

  it("deletes the sessions, any public copy and the campaign together", async () => {
    vi.mocked(getDocs).mockResolvedValue(querySnap([{ id: "s1", data: {} }, { id: "s2", data: {} }]) as unknown as Awaited<ReturnType<typeof getDocs>>) // unknown: see above

    await expect(deleteCampaign("c1")).resolves.toBe(true)

    expect(batch.delete.mock.calls.map(([ref]) => ref)).toEqual([{ path: "s1" }, { path: "s2" }, { path: "publicCampaigns/c1" }, { path: "campaigns/c1" }])
    expect(batch.commit).toHaveBeenCalledTimes(1)
  })

  it("deletes more sessions than a batch holds in several, the campaign in the last", async () => {
    const sessions = Array.from({ length: 520 }, (_, i) => ({ id: `s${i}`, data: {} }))
    vi.mocked(getDocs).mockResolvedValue(querySnap(sessions) as unknown as Awaited<ReturnType<typeof getDocs>>) // unknown: see above
    const committed: number[] = []
    batch.commit.mockImplementation(() => {
      committed.push(batch.delete.mock.calls.length)
      return Promise.resolve()
    })

    await expect(deleteCampaign("c1")).resolves.toBe(true)

    expect(committed).toEqual([500, 520, 522])
    expect(batch.delete.mock.calls.slice(-2).map(([ref]) => ref)).toEqual([{ path: "publicCampaigns/c1" }, { path: "campaigns/c1" }])
  })

  it("keeps the public copy in the campaign's batch when the sessions only just overflow it", async () => {
    const sessions = Array.from({ length: 499 }, (_, i) => ({ id: `s${i}`, data: {} }))
    vi.mocked(getDocs).mockResolvedValue(querySnap(sessions) as unknown as Awaited<ReturnType<typeof getDocs>>) // unknown: see above
    batch.commit.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("unavailable"))

    await expect(deleteCampaign("c1")).resolves.toBe(false)

    expect(batch.commit).toHaveBeenCalledTimes(2)
    expect(batch.delete.mock.calls.slice(0, 499).map(([ref]) => ref)).not.toContainEqual({ path: "publicCampaigns/c1" })
    expect(batch.delete.mock.calls.slice(499).map(([ref]) => ref)).toEqual([{ path: "publicCampaigns/c1" }, { path: "campaigns/c1" }])
  })

  it("leaves the campaign when a batch of its sessions fails", async () => {
    const sessions = Array.from({ length: 520 }, (_, i) => ({ id: `s${i}`, data: {} }))
    vi.mocked(getDocs).mockResolvedValue(querySnap(sessions) as unknown as Awaited<ReturnType<typeof getDocs>>) // unknown: see above
    batch.commit.mockRejectedValueOnce(new Error("unavailable"))

    await expect(deleteCampaign("c1")).resolves.toBe(false)

    expect(batch.commit).toHaveBeenCalledTimes(1)
    expect(batch.delete.mock.calls.map(([ref]) => ref)).not.toContainEqual({ path: "campaigns/c1" })
  })

  it("reports a failure", async () => {
    vi.mocked(getDocs).mockRejectedValue(new Error("denied"))

    await expect(deleteCampaign("c1")).resolves.toBe(false)
    expect(batch.commit).not.toHaveBeenCalled()
  })
})

describe("sessions", () => {
  const createdAt = (ms: number) => ({ toMillis: () => ms })

  it("lists sessions newest first, by date then by when each was added", () => {
    const callback = vi.fn()
    subscribeToSessions("c1", callback)
    const [, onNext] = mockOnSnapshot.mock.calls[0]

    onNext(querySnap([
      { id: "s9", data: { title: "Session 9", date: "2026-11-01", createdAt: createdAt(9) } },
      { id: "s11", data: { title: "Session 11", date: "2026-11-15", createdAt: createdAt(11) } },
      { id: "s10", data: { title: "Session 10", date: "2026-11-01", createdAt: createdAt(10) } },
      { id: "old", data: { title: "Session 1", date: "2026-11-01" } },
    ]))

    expect(callback.mock.calls[0][0].map((session: { id: string }) => session.id)).toEqual(["s11", "s10", "s9", "old"])
  })

  it("logs a failure to read them", () => {
    subscribeToSessions("c1", vi.fn())
    const [, , onError] = mockOnSnapshot.mock.calls[0]

    onError({ code: "permission-denied" })

    expect(console.error).toHaveBeenCalled()
  })

  it("does nothing when Firebase is unavailable", () => {
    vi.mocked(getDb).mockImplementationOnce(() => { throw new Error("no firebase") })

    expect(subscribeToSessions("c1", vi.fn())).not.toThrow()
  })

  it("adds a session, its time stamped on the server", async () => {
    const session = { id: "s1", title: "Session 1", date: "2026-11-01", body: "", npcIds: [], locationIds: [], groupIds: [], tags: [] }

    await expect(createSession("c1", session)).resolves.toBe(true)

    const [ref, data] = mockSetDoc.mock.calls[0]
    expect(ref).toEqual({ path: "campaigns/c1/sessions/s1" })
    expect(data).toEqual({ title: "Session 1", date: "2026-11-01", body: "", npcIds: [], locationIds: [], groupIds: [], tags: [], createdAt: "__now__", updatedAt: "__now__" })
  })

  it("reports a failure to add a session", async () => {
    mockSetDoc.mockRejectedValue(new Error("denied"))

    await expect(createSession("c1", { id: "s1", title: "", date: "", body: "", npcIds: [], locationIds: [], groupIds: [], tags: [] })).resolves.toBe(false)
  })

  it("saves only the fields given, as an update", async () => {
    await expect(saveSession("c1", "s1", { body: "Notes", title: undefined })).resolves.toBe(true)

    const [ref, data] = mockUpdateDoc.mock.calls[0]
    expect(ref).toEqual({ path: "campaigns/c1/sessions/s1" })
    expect(data).toEqual({ body: "Notes", updatedAt: "__now__" })
    expect(mockSetDoc).not.toHaveBeenCalled()
  })

  it("reports a failure to save", async () => {
    mockUpdateDoc.mockRejectedValue(new Error("denied"))

    await expect(saveSession("c1", "s1", { body: "Notes" })).resolves.toBe(false)
    expect(console.error).toHaveBeenCalled()
  })

  it.each([
    [{ addToList: ["Heist"] }, { arrayUnion: ["Heist"] }],
    [{ removeFromList: ["Heist"] }, { arrayRemove: ["Heist"] }],
  ])("changes only the values given in a session's list: %o", async (change, stored) => {
    await expect(changeSessionList("c1", "s1", "tags", change)).resolves.toBe(true)

    const [ref, data] = mockUpdateDoc.mock.calls[0]
    expect(ref).toEqual({ path: "campaigns/c1/sessions/s1" })
    expect(data).toEqual({ tags: stored, updatedAt: "__now__" })
  })

  it("refuses to change a deleted session's list without logging it", async () => {
    mockUpdateDoc.mockRejectedValue({ code: "not-found" })

    await expect(changeSessionList("c1", "s1", "npcIds", { addToList: ["gundren"] })).resolves.toBe(false)
    expect(console.error).not.toHaveBeenCalled()
  })

  it("refuses to save a deleted session without logging it", async () => {
    mockUpdateDoc.mockRejectedValue({ code: "not-found" })

    await expect(saveSession("c1", "s1", { body: "Notes" })).resolves.toBe(false)
    expect(console.error).not.toHaveBeenCalled()
  })

  it("deletes a session", async () => {
    await expect(deleteSession("c1", "s1")).resolves.toBe(true)

    expect(deleteDoc).toHaveBeenCalledWith({ path: "campaigns/c1/sessions/s1" })
  })

  it("reports a failure to delete", async () => {
    vi.mocked(deleteDoc).mockRejectedValue(new Error("denied"))

    await expect(deleteSession("c1", "s1")).resolves.toBe(false)
  })
})
