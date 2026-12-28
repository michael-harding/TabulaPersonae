import { randomUUID } from "node:crypto"

import { createUser, seedDoc, signInWithGoogleAs, signInWithPassword, uniqueEmail, writeDocAs } from "./emulator"
import { test, expect } from "./test"

// What firestore.rules let an account do before its email address is verified, checked by requests made straight to
// the emulator. Only what others can see waits for it: starting to share a character here, and creating, joining and
// starting to share a campaign in campaign-rules.spec.ts. What was shared before it was asked for stays shared.

test.describe("firestore.rules for an account whose email isn't verified", () => {
  test.use({ axeAfterEach: false })

  test("let it save private characters, its profile and its settings", async ({}, testInfo) => {
    const user = await createUser(testInfo, "unverified", { verified: false })
    const { idToken } = await signInWithPassword(user.email, user.password)

    expect(await writeDocAs(idToken, `characters/${randomUUID()}`, { userId: user.uid, name: "Bilbo" })).toBe(200)
    expect(await writeDocAs(idToken, `characters/${randomUUID()}`, { userId: user.uid, name: "Bilbo", isPublic: false })).toBe(200)
    expect(await writeDocAs(idToken, `userProfiles/${user.uid}`, { displayName: "Ann" })).toBe(200)
    expect(await writeDocAs(idToken, `userSettings/${user.uid}`, { hiddenCampaignIds: [] })).toBe(200)
  })

  test("refuse it sharing a character, whether new or saved", async ({}, testInfo) => {
    const user = await createUser(testInfo, "unverified", { verified: false })
    const { idToken } = await signInWithPassword(user.email, user.password)
    const saved = `characters/${randomUUID()}`
    await seedDoc(saved, { userId: user.uid, name: "Bilbo" })

    expect(await writeDocAs(idToken, `characters/${randomUUID()}`, { userId: user.uid, name: "Bilbo", isPublic: true })).toBe(403)
    expect(await writeDocAs(idToken, saved, { userId: user.uid, name: "Bilbo", isPublic: true })).toBe(403)
  })

  test("let it go on saving a character it shared before, and stop sharing it", async ({}, testInfo) => {
    const user = await createUser(testInfo, "unverified", { verified: false })
    const { idToken } = await signInWithPassword(user.email, user.password)
    const shared = `characters/${randomUUID()}`
    await seedDoc(shared, { userId: user.uid, name: "Bilbo", isPublic: true })

    expect(await writeDocAs(idToken, shared, { userId: user.uid, name: "Bilbo Baggins", isPublic: true })).toBe(200)
    expect(await writeDocAs(idToken, shared, { userId: user.uid, name: "Bilbo Baggins", isPublic: false })).toBe(200)
  })

  test("let it share once the address is verified, and at once for an account that signs in with Google", async ({}, testInfo) => {
    const user = await createUser(testInfo, "verified")
    const { idToken } = await signInWithPassword(user.email, user.password)
    const google = await signInWithGoogleAs(uniqueEmail(testInfo, "google"))

    expect(await writeDocAs(idToken, `characters/${randomUUID()}`, { userId: user.uid, name: "Bilbo", isPublic: true })).toBe(200)
    expect(await writeDocAs(google.idToken, `characters/${randomUUID()}`, { userId: google.uid, name: "Frodo", isPublic: true })).toBe(200)
  })
})
