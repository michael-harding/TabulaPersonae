import { randomUUID } from "node:crypto"

import type { TestInfo } from "@playwright/test"

import {
  batchAs,
  createDocAs,
  createUser,
  deleteDocAs,
  deleteDocsAs,
  listCollectionAs,
  queryArrayContainsAs,
  readDoc,
  readDocAs,
  seedDoc,
  signInWithPassword,
  Timestamp,
  updateDocAs,
  writeDocAs,
  type FieldChange,
} from "./emulator"
import { test, expect } from "./test"

// firestore.rules for campaigns, checked by requests made straight to the emulator as each user. The app's own
// requests are covered in campaigns.spec.ts; these try the changes the app never makes.

interface Member {
  uid: string
  idToken: string
}

async function member(testInfo: TestInfo, label: string, { verified = true } = {}): Promise<Member> {
  const user = await createUser(testInfo, label, { verified })
  const { idToken } = await signInWithPassword(user.email, user.password)
  return { uid: user.uid, idToken }
}

const TOKEN = "11111111-1111-4111-8111-111111111111"
const NEW_TOKEN = "22222222-2222-4222-8222-222222222222"
const DAY_MS = 24 * 60 * 60 * 1000

/** An invite made this many days ago. Invites last 14. */
const inviteMadeDaysAgo = (days: number) => ({ token: TOKEN, createdAt: new Timestamp(new Date(Date.now() - days * DAY_MS)) })

/** Stores a campaign as an administrator, with these members, the first being the owner, and a day-old invite. */
async function seedCampaign(members: Member[], extra: Record<string, unknown> = {}): Promise<string> {
  const id = randomUUID()
  const joinedAt = new Timestamp(new Date())
  await seedDoc(`campaigns/${id}`, {
    ownerId: members[0].uid,
    memberIds: members.map((m) => m.uid),
    members: Object.fromEntries(members.map((m, index) => [m.uid, { displayName: `Player ${index}`, joinedAt }])),
    invite: inviteMadeDaysAgo(1),
    name: "Lost Mine",
    characters: {},
    npcs: {},
    ...extra,
  })
  return id
}

const join = (user: Member, displayName = "Newcomer", token: string | null = TOKEN): FieldChange[] => [
  { path: ["memberIds"], append: [user.uid] },
  { path: ["members", user.uid, "displayName"], value: displayName },
  { path: ["members", user.uid, "joinedAt"], serverTime: true },
  ...(token == null ? [] : [{ path: ["members", user.uid, "inviteToken"], value: token }]),
  { path: ["updatedAt"], serverTime: true },
]

const renew = (token = NEW_TOKEN): FieldChange[] => [
  { path: ["invite", "token"], value: token },
  { path: ["invite", "createdAt"], serverTime: true },
  { path: ["updatedAt"], serverTime: true },
]

const leave = (user: Member): FieldChange[] => [
  { path: ["memberIds"], removeItems: [user.uid] },
  { path: ["members", user.uid], remove: true },
  { path: ["updatedAt"], serverTime: true },
]

test.describe("Campaign storage rules", () => {
  // Requests made straight to the emulator: no page is opened, so there is nothing to scan
  test.use({ axeAfterEach: false })

  test("let anyone signed in with a verified email create a campaign that they own and are the only member of", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const unverified = await member(testInfo, "unverified", { verified: false })
    const other = await member(testInfo, "other")
    const defaults = (members: Member[]): FieldChange[] => [
      { path: ["ownerId"], value: owner.uid },
      { path: ["memberIds"], value: members.map((m) => m.uid) },
      ...members.flatMap((m): FieldChange[] => [
        { path: ["members", m.uid, "displayName"], value: "Ann" },
        { path: ["members", m.uid, "joinedAt"], serverTime: true },
      ]),
      { path: ["name"], value: "Lost Mine" },
      { path: ["characters"], value: {} },
      { path: ["invite", "token"], value: TOKEN },
      { path: ["invite", "createdAt"], serverTime: true },
      { path: ["createdAt"], serverTime: true },
    ]
    // A change replaces the default for its path: a transform would otherwise apply after it
    const create = (changes: FieldChange[] = [], members: Member[] = [owner]) => createDocAs(owner.idToken, `campaigns/${randomUUID()}`, [
      ...defaults(members).filter((base) => !changes.some((change) => change.path.join(".") === base.path.join("."))),
      ...changes,
    ])

    expect(await create()).toBe(200)
    // An invite that would last longer than its 14 days, or a token easy to guess
    expect(await create([{ path: ["invite", "createdAt"], value: new Timestamp(new Date(Date.now() + DAY_MS)) }])).toBe(403)
    expect(await create([{ path: ["invite", "token"], value: "short" }])).toBe(403)
    expect(await create([{ path: ["ownerId"], value: other.uid }])).toBe(403)
    expect(await create([], [owner, other])).toBe(403)
    expect(await create([{ path: ["name"], value: "x".repeat(101) }])).toBe(403)
    const createAsUnverified = createDocAs(unverified.idToken, `campaigns/${randomUUID()}`, [
      ...defaults([unverified]).filter((change) => change.path[0] !== "ownerId"),
      { path: ["ownerId"], value: unverified.uid },
    ])
    expect(await createAsUnverified).toBe(403)
  })

  test("let members read and list a campaign, and nobody else", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const player = await member(testInfo, "player")
    const stranger = await member(testInfo, "stranger")
    const id = await seedCampaign([owner, player])

    expect(await readDocAs(owner.idToken, `campaigns/${id}`)).toBe(200)
    expect(await readDocAs(player.idToken, `campaigns/${id}`)).toBe(200)
    expect(await readDocAs(stranger.idToken, `campaigns/${id}`)).toBe(403)
    expect(await queryArrayContainsAs(player.idToken, "campaigns", "memberIds", player.uid)).toBe(200)
    // Listing by anyone else's membership would reveal their campaigns
    expect(await queryArrayContainsAs(stranger.idToken, "campaigns", "memberIds", player.uid)).toBe(403)
  })

  test("let any member edit the content, but not the membership or ownership", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const player = await member(testInfo, "player")
    const stranger = await member(testInfo, "stranger")
    const id = await seedCampaign([owner, player])
    const path = `campaigns/${id}`

    expect(await updateDocAs(player.idToken, path, [{ path: ["npcs", "n1"], value: { title: "Sildar", order: 0 } }])).toBe(200)
    expect(await updateDocAs(stranger.idToken, path, [{ path: ["npcs", "n2"], value: { title: "Glasstaff" } }])).toBe(403)
    expect(await updateDocAs(player.idToken, path, [{ path: ["ownerId"], value: player.uid }])).toBe(403)
    expect(await updateDocAs(player.idToken, path, [{ path: ["name"], value: "x".repeat(101) }])).toBe(403)
    // Bringing it up to a newer data model, as a member's app does on opening an older campaign
    expect(await updateDocAs(player.idToken, path, [{ path: ["schemaVersion"], value: "1.0.0" }])).toBe(200)
    expect(await updateDocAs(player.idToken, path, [{ path: ["schemaVersion"], value: 1 }])).toBe(403)
    expect(await updateDocAs(player.idToken, path, [{ path: ["members", owner.uid, "displayName"], value: "Renamed" }])).toBe(403)
    // Adding someone else: inviting means sharing the invite link, never writing them in
    expect(await updateDocAs(player.idToken, path, join(stranger))).toBe(403)
    // Replacing an invite along with the content
    expect(await updateDocAs(player.idToken, path, [{ path: ["invite", "token"], value: NEW_TOKEN }])).toBe(403)

    expect(await readDoc(path)).toMatchObject({ name: "Lost Mine", ownerId: owner.uid, npcs: { n1: { title: "Sildar" } } })
  })

  test("let anyone signed in with a verified email and the current invite token join, adding only themselves", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const newcomer = await member(testInfo, "newcomer")
    const unverified = await member(testInfo, "unverified", { verified: false })
    const other = await member(testInfo, "other")
    const id = await seedCampaign([owner])
    const path = `campaigns/${id}`

    expect(await updateDocAs(unverified.idToken, path, join(unverified))).toBe(403)
    // Writing anything else while joining
    expect(await updateDocAs(newcomer.idToken, path, [...join(newcomer), { path: ["characters", "p1"], value: { userId: newcomer.uid, characterName: "Sildar" } }])).toBe(403)
    // A join time that isn't the server's
    expect(await updateDocAs(newcomer.idToken, path, [
      { path: ["memberIds"], append: [newcomer.uid] },
      { path: ["members", newcomer.uid], value: { displayName: "Bo", joinedAt: new Timestamp(new Date(0)) } },
    ])).toBe(403)
    // Joining with no name
    expect(await updateDocAs(newcomer.idToken, path, join(newcomer, "  "))).toBe(403)
    // Joining as someone else
    expect(await updateDocAs(newcomer.idToken, path, join(other))).toBe(403)
    // Knowing only the campaign's id, or an old token
    expect(await updateDocAs(newcomer.idToken, path, join(newcomer, "Bo", null))).toBe(403)
    expect(await updateDocAs(newcomer.idToken, path, join(newcomer, "Bo", NEW_TOKEN))).toBe(403)

    expect(await updateDocAs(newcomer.idToken, path, join(newcomer, "Bo"))).toBe(200)
    expect(await readDocAs(newcomer.idToken, path)).toBe(200)
    expect(await readDoc(path)).toMatchObject({
      memberIds: [owner.uid, newcomer.uid],
      members: { [newcomer.uid]: { displayName: "Bo" } },
    })
    // Already a member
    expect(await updateDocAs(newcomer.idToken, path, join(newcomer, "Bo"))).toBe(403)
  })

  test("refuse a join with an expired invite", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const newcomer = await member(testInfo, "newcomer")
    const id = await seedCampaign([owner], { invite: inviteMadeDaysAgo(14) })

    expect(await updateDocAs(newcomer.idToken, `campaigns/${id}`, join(newcomer))).toBe(403)
  })

  test("let a player replace an invite only once it has expired", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const player = await member(testInfo, "player")
    const other = await member(testInfo, "other")
    const stranger = await member(testInfo, "stranger")
    const current = await seedCampaign([owner, player, other])
    const expired = await seedCampaign([owner, player, other], { invite: inviteMadeDaysAgo(15) })

    // Cutting short a link the others may have shared
    expect(await updateDocAs(player.idToken, `campaigns/${current}`, renew())).toBe(403)
    expect(await updateDocAs(stranger.idToken, `campaigns/${expired}`, renew())).toBe(403)
    expect(await updateDocAs(player.idToken, `campaigns/${expired}`, renew(TOKEN))).toBe(403)
    expect(await updateDocAs(player.idToken, `campaigns/${expired}`, [
      { path: ["invite", "token"], value: NEW_TOKEN },
      { path: ["invite", "createdAt"], value: new Timestamp(new Date(Date.now() + 30 * DAY_MS)) },
    ])).toBe(403)
    expect(await updateDocAs(player.idToken, `campaigns/${expired}`, [...renew(), { path: ["name"], value: "Renamed" }])).toBe(403)

    expect(await updateDocAs(player.idToken, `campaigns/${expired}`, renew())).toBe(200)
    expect(await readDoc(`campaigns/${expired}`)).toMatchObject({ invite: { token: NEW_TOKEN } })
    // The other member's renewal, a moment later, finds it valid again
    expect(await updateDocAs(other.idToken, `campaigns/${expired}`, renew(TOKEN.replace(/1/g, "3")))).toBe(403)
  })

  test("let the owner replace a valid invite, so the old one no longer lets anyone join", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const newcomer = await member(testInfo, "newcomer")
    const id = await seedCampaign([owner])

    expect(await updateDocAs(owner.idToken, `campaigns/${id}`, renew(TOKEN))).toBe(403)
    expect(await updateDocAs(owner.idToken, `campaigns/${id}`, [...renew(), { path: ["name"], value: "Renamed" }])).toBe(403)

    expect(await updateDocAs(owner.idToken, `campaigns/${id}`, renew())).toBe(200)
    expect(await updateDocAs(newcomer.idToken, `campaigns/${id}`, join(newcomer))).toBe(403)
    expect(await updateDocAs(newcomer.idToken, `campaigns/${id}`, join(newcomer, "Newcomer", NEW_TOKEN))).toBe(200)
  })

  test("refuse a join to a campaign that doesn't exist", async ({}, testInfo) => {
    const newcomer = await member(testInfo, "newcomer")

    // The client maps both to the same "not found, or full" message
    expect([403, 404]).toContain(await updateDocAs(newcomer.idToken, `campaigns/${randomUUID()}`, join(newcomer)))
  })

  test("refuse a 21st member", async ({}, testInfo) => {
    const members = await Promise.all(Array.from({ length: 20 }, (_, index) => member(testInfo, `member${index}`)))
    const latecomer = await member(testInfo, "latecomer")
    const id = await seedCampaign(members)

    expect(await updateDocAs(latecomer.idToken, `campaigns/${id}`, join(latecomer))).toBe(403)
    expect(((await readDoc(`campaigns/${id}`))?.memberIds as string[]).length).toBe(20)
  })

  test("let a member leave, but never the owner", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const player = await member(testInfo, "player")
    const other = await member(testInfo, "other")
    const id = await seedCampaign([owner, player, other])
    const path = `campaigns/${id}`

    expect(await updateDocAs(owner.idToken, path, leave(owner))).toBe(403)
    // A member removing someone else
    expect(await updateDocAs(player.idToken, path, leave(other))).toBe(403)
    expect(await updateDocAs(player.idToken, path, leave(player))).toBe(200)
    expect(await readDocAs(player.idToken, path)).toBe(403)
    expect((await readDoc(path))?.memberIds).toEqual([owner.uid, other.uid])
  })

  test("let the owner remove other members, but not themselves", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const player = await member(testInfo, "player")
    const id = await seedCampaign([owner, player])
    const path = `campaigns/${id}`

    expect(await updateDocAs(owner.idToken, path, leave(owner))).toBe(403)
    expect(await updateDocAs(owner.idToken, path, leave(player))).toBe(200)
    expect(await readDoc(path)).toMatchObject({ memberIds: [owner.uid], members: { [owner.uid]: { displayName: "Player 0" } } })
  })

  test("let a member change only their own display name", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const player = await member(testInfo, "player")
    const id = await seedCampaign([owner, player])
    const path = `campaigns/${id}`

    expect(await updateDocAs(player.idToken, path, [{ path: ["members", player.uid, "displayName"], value: "x".repeat(41) }])).toBe(403)
    expect(await updateDocAs(player.idToken, path, [{ path: ["members", player.uid, "joinedAt"], serverTime: true }])).toBe(403)
    expect(await updateDocAs(player.idToken, path, [{ path: ["members", player.uid, "displayName"], value: "Bobby" }])).toBe(200)
    expect(await readDoc(path)).toMatchObject({ members: { [player.uid]: { displayName: "Bobby" } } })
  })

  test("let a member set and remove only their own pronouns, of 1 to 40 characters", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const player = await member(testInfo, "player")
    const id = await seedCampaign([owner, player])
    const path = `campaigns/${id}`
    const pronouns = (uid: string) => ["members", uid, "pronouns"]

    expect(await updateDocAs(player.idToken, path, [{ path: pronouns(owner.uid), value: "she/her" }])).toBe(403)
    for (const refused of ["x".repeat(41), "   ", 42]) {
      expect(await updateDocAs(player.idToken, path, [{ path: pronouns(player.uid), value: refused }]), JSON.stringify(refused)).toBe(403)
    }
    expect(await updateDocAs(player.idToken, path, [{ path: pronouns(player.uid), value: "x".repeat(40) }])).toBe(200)
    expect(await readDoc(path)).toMatchObject({ members: { [player.uid]: { pronouns: "x".repeat(40) } } })

    expect(await updateDocAs(player.idToken, path, [{ path: pronouns(player.uid), remove: true }])).toBe(200)
    expect((await readDoc(path) as { members: Record<string, object> }).members[player.uid]).not.toHaveProperty("pronouns")
  })

  test("let a member change only their own contacts, up to 10", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const player = await member(testInfo, "player")
    const id = await seedCampaign([owner, player])
    const path = `campaigns/${id}`
    const contacts = (count: number) => Array.from({ length: count }, (_, index) => ({ label: "Discord", value: `bo#${index}` }))

    expect(await updateDocAs(player.idToken, path, [{ path: ["members", owner.uid, "contacts"], value: contacts(1) }])).toBe(403)
    expect(await updateDocAs(player.idToken, path, [{ path: ["members", player.uid, "contacts"], value: contacts(11) }])).toBe(403)
    expect(await updateDocAs(player.idToken, path, [{ path: ["members", player.uid, "contacts"], value: "bo#1" }])).toBe(403)
    expect(await updateDocAs(player.idToken, path, [{ path: ["members", player.uid, "contacts"], value: contacts(10) }])).toBe(200)
    expect(await readDoc(path)).toMatchObject({ members: { [player.uid]: { contacts: contacts(10) } } })
  })

  test("let any member add players without an account, up to 20", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const player = await member(testInfo, "player")
    const players = Object.fromEntries(Array.from({ length: 19 }, (_, index) => [`pl${index}`, { name: `P${index}`, contacts: [] }]))
    const id = await seedCampaign([owner, player], { players })
    const path = `campaigns/${id}`

    expect(await updateDocAs(player.idToken, path, [{ path: ["players", "pl19"], value: { name: "Cleo", contacts: [] } }])).toBe(200)
    expect(await updateDocAs(player.idToken, path, [{ path: ["players", "pl20"], value: { name: "One too many", contacts: [] } }])).toBe(403)
    expect(await updateDocAs(player.idToken, path, [{ path: ["players", "pl0", "name"], value: "Renamed" }])).toBe(200)
    expect(await updateDocAs(player.idToken, path, [{ path: ["players"], value: "none" }])).toBe(403)
  })

  test("limit a campaign to 40 character cards", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const characters = Object.fromEntries(Array.from({ length: 40 }, (_, index) => [`p${index}`, { userId: owner.uid, characterName: `C${index}` }]))
    const id = await seedCampaign([owner], { characters })

    expect(await updateDocAs(owner.idToken, `campaigns/${id}`, [{ path: ["characters", "p40"], value: { userId: owner.uid, characterName: "One too many" } }])).toBe(403)
    expect(await updateDocAs(owner.idToken, `campaigns/${id}`, [{ path: ["characters", "p0", "characterName"], value: "Renamed" }])).toBe(200)
  })

  test("let only the owner delete a campaign", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const player = await member(testInfo, "player")
    const id = await seedCampaign([owner, player])

    expect(await deleteDocAs(player.idToken, `campaigns/${id}`)).toBe(403)
    expect(await deleteDocAs(owner.idToken, `campaigns/${id}`)).toBe(200)
    expect(await readDoc(`campaigns/${id}`)).toBeNull()
  })

  // Each session's rule reads the campaign, and a batch may read only so many documents
  test("let the owner delete a campaign with many sessions in one batch", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const id = await seedCampaign([owner])
    const sessions = Array.from({ length: 30 }, (_, index) => `campaigns/${id}/sessions/s${index}`)
    await Promise.all(sessions.map((path) => seedDoc(path, { title: "Session" })))

    expect(await deleteDocsAs(owner.idToken, [...sessions, `campaigns/${id}`])).toBe(200)
    expect(await readDoc(`campaigns/${id}`)).toBeNull()
    expect(await readDoc(sessions[29])).toBeNull()
  })

  test("let members, and nobody else, read and write session notes", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const player = await member(testInfo, "player")
    const stranger = await member(testInfo, "stranger")
    const id = await seedCampaign([owner, player])
    const session = `campaigns/${id}/sessions/s1`

    expect(await writeDocAs(player.idToken, session, { title: "Session 1", date: "2026-12-01", body: "Met Sildar", npcIds: ["n1"], locationIds: [], groupIds: ["g1"] })).toBe(200)
    expect(await readDocAs(owner.idToken, session)).toBe(200)
    expect(await readDocAs(stranger.idToken, session)).toBe(403)
    expect(await writeDocAs(stranger.idToken, `campaigns/${id}/sessions/s2`, { title: "Intruder" })).toBe(403)
    expect(await writeDocAs(player.idToken, session, { title: "Session 1", secret: true })).toBe(403)
    expect(await writeDocAs(player.idToken, session, { title: "x".repeat(201) })).toBe(403)
    expect(await writeDocAs(player.idToken, session, { groupIds: "g1" })).toBe(403)
    expect(await writeDocAs(player.idToken, session, { groupIds: Array.from({ length: 201 }, (_, i) => `g${i}`) })).toBe(403)
    expect(await writeDocAs(player.idToken, session, { tags: Array.from({ length: 20 }, (_, i) => `Tag ${i}`) })).toBe(200)
    expect(await writeDocAs(player.idToken, session, { tags: Array.from({ length: 21 }, (_, i) => `Tag ${i}`) })).toBe(403)
    expect(await writeDocAs(player.idToken, session, { tags: "Merchant" })).toBe(403)
    expect(await deleteDocAs(stranger.idToken, session)).toBe(403)
    expect(await deleteDocAs(player.idToken, session)).toBe(200)
  })
})

test.describe("Shared campaign rules", () => {
  test.use({ axeAfterEach: false })

  const copyOf = (name = "Lost Mine"): FieldChange[] => [
    { path: ["name"], value: name },
    { path: ["characters"], value: {} },
    { path: ["updatedAt"], serverTime: true },
  ]

  test("let only the owner share a campaign or stop", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const player = await member(testInfo, "player")
    const id = await seedCampaign([owner, player])
    const path = `campaigns/${id}`

    expect(await updateDocAs(player.idToken, path, [{ path: ["isPublic"], value: true }])).toBe(403)
    expect(await updateDocAs(owner.idToken, path, [{ path: ["isPublic"], value: "yes" }])).toBe(403)
    expect(await updateDocAs(owner.idToken, path, [{ path: ["isPublic"], value: true }])).toBe(200)
    // Editing the content of a shared campaign is unchanged
    expect(await updateDocAs(player.idToken, path, [{ path: ["name"], value: "Renamed" }])).toBe(200)
    expect(await updateDocAs(player.idToken, path, [{ path: ["isPublic"], value: false }])).toBe(403)
  })

  test("let an owner whose email isn't verified keep a campaign shared, or stop, but not start sharing it", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner", { verified: false })
    const player = await member(testInfo, "player", { verified: false })
    const unshared = `campaigns/${await seedCampaign([owner, player])}`
    const shared = `campaigns/${await seedCampaign([owner, player], { isPublic: true })}`

    expect(await updateDocAs(owner.idToken, unshared, [{ path: ["isPublic"], value: true }])).toBe(403)
    expect(await updateDocAs(player.idToken, unshared, [{ path: ["name"], value: "Renamed" }])).toBe(200)
    expect(await updateDocAs(player.idToken, shared, [{ path: ["name"], value: "Renamed" }])).toBe(200)
    expect(await updateDocAs(owner.idToken, shared, [{ path: ["isPublic"], value: false }])).toBe(200)
  })

  test("let the owner share with a public copy, and members keep the copy in step", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const player = await member(testInfo, "player")
    const stranger = await member(testInfo, "stranger")
    const id = await seedCampaign([owner, player])
    const campaign = `campaigns/${id}`
    const copy = `publicCampaigns/${id}`

    // A copy of a campaign that isn't shared
    expect(await batchAs(player.idToken, [{ path: copy, changes: copyOf(), mode: "create" }])).toBe(403)
    expect(await batchAs(owner.idToken, [
      { path: campaign, changes: [{ path: ["isPublic"], value: true }, { path: ["updatedAt"], serverTime: true }], mode: "update" },
      { path: copy, changes: copyOf(), mode: "create" },
    ])).toBe(200)

    expect(await batchAs(player.idToken, [
      { path: campaign, changes: [{ path: ["name"], value: "Phandelver" }], mode: "update" },
      { path: copy, changes: [{ path: ["name"], value: "Phandelver" }], mode: "update" },
    ])).toBe(200)
    expect(await readDoc(copy)).toMatchObject({ name: "Phandelver" })
    expect(await updateDocAs(stranger.idToken, copy, [{ path: ["name"], value: "Defaced" }])).toBe(403)
    // Who is in the campaign, how to reach them, and how to join it, stay with the members
    expect(await updateDocAs(player.idToken, copy, [{ path: ["members"], value: { [player.uid]: { displayName: "Bo" } } }])).toBe(403)
    expect(await updateDocAs(player.idToken, copy, [{ path: ["players", "pl1"], value: { name: "Cleo", contacts: [] } }])).toBe(403)
    expect(await updateDocAs(player.idToken, copy, [{ path: ["memberIds"], value: [player.uid] }])).toBe(403)
    expect(await updateDocAs(player.idToken, copy, [{ path: ["invite"], value: { token: TOKEN } }])).toBe(403)

    // Only the owner stops sharing
    expect(await deleteDocAs(player.idToken, copy)).toBe(403)
    expect(await batchAs(owner.idToken, [
      { path: campaign, changes: [{ path: ["isPublic"], value: false }, { path: ["updatedAt"], serverTime: true }], mode: "update" },
      { path: copy, delete: true },
    ])).toBe(200)
    expect(await readDoc(copy)).toBeNull()
    // A member who hadn't heard yet
    expect(await updateDocAs(player.idToken, copy, [{ path: ["name"], value: "Late" }])).not.toBe(200)
  })

  test("let anyone read a public copy by its id, but nobody list them or read the campaign", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const stranger = await member(testInfo, "stranger")
    const id = await seedCampaign([owner], { isPublic: true })
    await seedDoc(`publicCampaigns/${id}`, { name: "Lost Mine", characters: {} })

    expect(await readDocAs(null, `publicCampaigns/${id}`)).toBe(200)
    expect(await readDocAs(stranger.idToken, `publicCampaigns/${id}`)).toBe(200)
    expect(await listCollectionAs(null, "publicCampaigns")).toBe(403)
    expect(await listCollectionAs(stranger.idToken, "publicCampaigns")).toBe(403)
    expect(await readDocAs(null, `campaigns/${id}`)).toBe(403)
    expect(await readDocAs(stranger.idToken, `campaigns/${id}`)).toBe(403)
  })

  test("keep when a session was added as the server stamped it, and never bring back a deleted one", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const id = await seedCampaign([owner])
    const session = `campaigns/${id}/sessions/s1`
    const lastWeek = new Timestamp(new Date(Date.now() - 7 * DAY_MS))

    expect(await createDocAs(owner.idToken, `campaigns/${id}/sessions/s0`, [{ path: ["title"], value: "Backdated" }, { path: ["createdAt"], value: lastWeek }])).toBe(403)
    expect(await createDocAs(owner.idToken, session, [{ path: ["title"], value: "Session 1" }, { path: ["createdAt"], serverTime: true }])).toBe(200)
    expect(await updateDocAs(owner.idToken, session, [{ path: ["createdAt"], value: lastWeek }])).toBe(403)
    expect(await updateDocAs(owner.idToken, session, [{ path: ["createdAt"], remove: true }])).toBe(403)
    expect(await updateDocAs(owner.idToken, session, [{ path: ["body"], value: "Met Sildar" }, { path: ["updatedAt"], serverTime: true }])).toBe(200)
    expect(await deleteDocAs(owner.idToken, session)).toBe(200)
    expect(await updateDocAs(owner.idToken, session, [{ path: ["body"], value: "Late save" }, { path: ["updatedAt"], serverTime: true }])).toBe(404)
    expect(await readDoc(session)).toBeNull()
  })

  test("let any member, and nobody else, rewrite a shared campaign's public copy", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const player = await member(testInfo, "player")
    const stranger = await member(testInfo, "stranger")
    const shared = await seedCampaign([owner, player], { isPublic: true })
    const unshared = await seedCampaign([owner, player])
    const copy: FieldChange[] = [
      { path: ["schemaVersion"], value: "1.0.0" }, { path: ["name"], value: "Lost Mine" }, { path: ["characters"], value: {} },
      { path: ["updatedAt"], serverTime: true },
    ]

    expect(await createDocAs(stranger.idToken, `publicCampaigns/${shared}`, copy)).toBe(403)
    expect(await createDocAs(player.idToken, `publicCampaigns/${unshared}`, copy)).toBe(403)
    expect(await createDocAs(player.idToken, `publicCampaigns/${shared}`, copy)).toBe(200)
  })

  test("let anyone read a shared campaign's session notes, and only members write them", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const stranger = await member(testInfo, "stranger")
    const shared = await seedCampaign([owner], { isPublic: true })
    const unshared = await seedCampaign([owner])
    await seedDoc(`campaigns/${shared}/sessions/s1`, { title: "Session 1" })
    await seedDoc(`campaigns/${unshared}/sessions/s1`, { title: "Session 1" })

    expect(await readDocAs(null, `campaigns/${shared}/sessions/s1`)).toBe(200)
    expect(await listCollectionAs(null, `campaigns/${shared}/sessions`)).toBe(200)
    expect(await writeDocAs(stranger.idToken, `campaigns/${shared}/sessions/s1`, { title: "Defaced" })).toBe(403)
    expect(await deleteDocAs(stranger.idToken, `campaigns/${shared}/sessions/s1`)).toBe(403)
    expect(await readDocAs(null, `campaigns/${unshared}/sessions/s1`)).toBe(403)
    expect(await listCollectionAs(stranger.idToken, `campaigns/${unshared}/sessions`)).toBe(403)
  })

  test("let the owner delete a shared campaign with its public copy", async ({}, testInfo) => {
    const owner = await member(testInfo, "owner")
    const player = await member(testInfo, "player")
    const id = await seedCampaign([owner, player], { isPublic: true })
    await seedDoc(`publicCampaigns/${id}`, { name: "Lost Mine" })

    expect(await deleteDocsAs(player.idToken, [`publicCampaigns/${id}`, `campaigns/${id}`])).toBe(403)
    expect(await deleteDocsAs(owner.idToken, [`publicCampaigns/${id}`, `campaigns/${id}`])).toBe(200)
    expect(await readDoc(`publicCampaigns/${id}`)).toBeNull()
    expect(await readDoc(`campaigns/${id}`)).toBeNull()
  })
})
