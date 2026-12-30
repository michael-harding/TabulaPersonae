import { type Browser, type Page, type TestInfo } from "@playwright/test"

import { testCharacter } from "../visual/fixtures"
import { blankCharacter, inviteToken, openCampaign, seedCampaign } from "./campaign-fixtures"
import {
  createUser, readCharacter, readDoc, seedCharacter, seedDoc, signIn, signInWithPassword, Timestamp, updateDocAs, withUniqueId, type TestUser,
} from "./emulator"
import { confirmClick, openSheet, openSidebar, reload } from "./helpers"
import { axeBuilder, finishAnimations, guardAgainstFirebase, test, expect } from "./test"

// Campaigns shared between players, against the Firebase emulators, so firestore.rules decide every read
// and write here as they do in production. Each player has a browser of their own.

/** Another player, signed in in a browser of their own. */
async function secondPlayer(browser: Browser, testInfo: TestInfo, user: TestUser) {
  const context = await browser.newContext({ ...testInfo.project.use, baseURL: testInfo.project.use.baseURL })
  const reached = await guardAgainstFirebase(context)
  const page = await context.newPage()
  await signIn(page, user)
  return { page, context, reached, close: () => context.close() }
}

async function expectNoViolations(page: Page) {
  await finishAnimations(page)
  expect((await axeBuilder(page).analyze()).violations).toEqual([])
}

test.describe("Campaigns", () => {
  test("@mobile a player creates a campaign, and another joins it with the invite link", async ({ page, browser }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const player = await createUser(testInfo, "player")
    await signIn(page, owner)

    await page.locator('[data-test="new-campaign-button"]').click()
    // The account has no display name, so the other players would have none to see
    await page.locator('[data-test="member-display-name-input"]').fill("Ann")
    await page.locator('[data-test="new-campaign-name-input"]').fill("Lost Mine")
    await page.locator('[data-test="new-campaign-create"]').click()
    await expect(page.getByRole("heading", { level: 1, name: "Lost Mine" })).toBeVisible()
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow")
    const campaignId = new URL(page.url()).pathname.split("/").pop()!
    await expect.poll(async () => (await readDoc(`userProfiles/${owner.uid}`))?.displayName).toBe("Ann")

    await page.getByRole("tab", { name: "Players" }).click()
    const inviteUrl = await page.locator('[data-test="campaign-invite-url-input"]').inputValue()
    expect(inviteUrl).toMatch(new RegExp(`^${new URL(page.url()).origin}/campaign/${campaignId}\\?invite=[\\w-]{36}$`))

    // Signed out, the link goes by the sign-in page and back
    const context = await browser.newContext({ ...testInfo.project.use, baseURL: testInfo.project.use.baseURL })
    const reached = await guardAgainstFirebase(context)
    const playerPage = await context.newPage()
    await playerPage.goto(inviteUrl)
    await expect(playerPage).toHaveURL(/\/auth\?redirect=/)
    await playerPage.locator('[data-test="auth-email-input"]').fill(player.email)
    await playerPage.locator('[data-test="auth-password-input"]').fill(player.password)
    await playerPage.locator('[data-test="auth-submit-button"]').click()
    await expect(playerPage).toHaveURL(new URL(inviteUrl).pathname + new URL(inviteUrl).search)

    await playerPage.locator('[data-test="member-display-name-input"]').fill("Bo")
    await expectNoViolations(playerPage)
    await playerPage.locator('[data-test="join-campaign-button"]').click()
    await expect(playerPage.getByRole("heading", { level: 1, name: "Lost Mine" })).toBeVisible()
    // A member's address doesn't keep the token
    await expect(playerPage).toHaveURL(`/campaign/${campaignId}`)
    await playerPage.getByRole("tab", { name: "Players" }).click()
    await expect(playerPage.locator('[data-test="players-module"]')).toContainText("Bo")
    await expectNoViolations(playerPage)

    await expect(page.locator('[data-test="players-module"]')).toContainText("Bo")
    expect(reached).toEqual([])
    await context.close()
  })

  // A page load reads the account's missing profile from the cache first, and the server only confirms it
  test("a signed-in player with no display name can join from a link opened later", async ({ page }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const player = await createUser(testInfo, "player")
    const id = await seedCampaign([{ user: owner, name: "Ann" }])
    await signIn(page, player)

    await page.goto(`/campaign/${id}?invite=${inviteToken(id)}`)
    await page.locator('[data-test="member-display-name-input"]').fill("Bo")
    await page.locator('[data-test="join-campaign-button"]').click()

    await expect(page.getByRole("heading", { level: 1, name: "Lost Mine" })).toBeVisible()
  })

  test("the campaign's address alone doesn't let anyone join", async ({ page }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const stranger = await createUser(testInfo, "stranger")
    const id = await seedCampaign([{ user: owner, name: "Ann" }])
    await signIn(page, stranger)

    await page.goto(`/campaign/${id}`)

    await expect(page.locator('[data-test="campaign-denied"]')).toBeVisible()
    await expect(page.locator('[data-test="join-campaign-button"]')).toHaveCount(0)
    await expectNoViolations(page)
  })

  test("an expired invite link can't be joined with, and is replaced when a member opens the campaign", async ({ page, browser }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const latecomer = await createUser(testInfo, "latecomer")
    const expiredToken = "expired-token-000000000000000000000000"
    const fifteenDaysAgo = new Timestamp(new Date(Date.now() - 15 * 24 * 60 * 60 * 1000))
    const id = await seedCampaign([{ user: owner, name: "Ann" }], { invite: { token: expiredToken, createdAt: fifteenDaysAgo } })

    const late = await secondPlayer(browser, testInfo, latecomer)
    await late.page.goto(`/campaign/${id}?invite=${expiredToken}`)
    await late.page.locator('[data-test="member-display-name-input"]').fill("Bo")
    await late.page.locator('[data-test="join-campaign-button"]').click()
    await expect(late.page.locator('[data-test="join-campaign-error"]')).toContainText("expired")

    await signIn(page, owner)
    await openCampaign(page, id, "players")
    await expect.poll(async () => ((await readDoc(`campaigns/${id}`))?.invite as { token: string }).token).not.toBe(expiredToken)
    const renewedUrl = await page.locator('[data-test="campaign-invite-url-input"]').inputValue()
    expect(renewedUrl).not.toContain(expiredToken)

    await late.page.goto(new URL(renewedUrl).pathname + new URL(renewedUrl).search)
    // A name is kept for the account only once a join succeeds
    await late.page.locator('[data-test="member-display-name-input"]').fill("Bo")
    await late.page.locator('[data-test="join-campaign-button"]').click()
    await expect(late.page.getByRole("heading", { level: 1, name: "Lost Mine" })).toBeVisible()
    expect(late.reached).toEqual([])
    await late.close()
  })

  test("two players adding NPCs at once both keep theirs", async ({ page, browser }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const player = await createUser(testInfo, "player")
    const id = await seedCampaign([{ user: owner, name: "Ann" }, { user: player, name: "Bo" }])
    await signIn(page, owner)
    const other = await secondPlayer(browser, testInfo, player)
    await openCampaign(page, id)
    await openCampaign(other.page, id)

    const addNpc = async (p: Page, title: string) => {
      await p.locator('[data-test="npcs-add"]').click()
      await p.locator('[data-test="entry-title-input"]').fill(title)
      await p.locator('[data-test="entry-form-submit"]').click()
    }
    await Promise.all([addNpc(page, "Gundren"), addNpc(other.page, "Sildar")])

    for (const p of [page, other.page]) {
      await expect(p.locator('[data-test="npcs-module"]')).toContainText("Gundren")
      await expect(p.locator('[data-test="npcs-module"]')).toContainText("Sildar")
    }
    expect(other.reached).toEqual([])
    await other.close()
  })

  test("@mobile resetting initiative adds each player's character", async ({ page }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const id = await seedCampaign([{ user: owner, name: "Ann" }], {
      characters: { p1: { ...blankCharacter, id: "p1", order: 0, userId: owner.uid, characterName: "Tordek" } },
      initiative: { entries: { old: { id: "old", order: 0, name: "Goblin", initiative: 12, campaignCharacterId: null } }, savedNames: ["Goblin"] },
    })
    await signIn(page, owner)
    await openCampaign(page, id, "players")

    await confirmClick(page.locator('[data-test="initiative-reset"]'))

    await expect(page.locator('[data-test="initiative-rows"]')).toHaveText(/Tordek/)
    await expect(page.locator('[data-test="initiative-rows"]')).not.toHaveText(/Goblin/)
    // Saved names stay, to add again
    await page.locator('[data-test="initiative-new-name"]').fill("Gob")
    await page.getByRole("option", { name: "Goblin" }).click()
    await expect(page.locator('[data-test="initiative-new-name"]')).toHaveValue("Goblin")
    await page.locator('[data-test="initiative-add"]').click()
    await expect(page.locator('[data-test="initiative-rows"]')).toHaveText(/Goblin/)
  })

  test("@mobile session notes save as they are typed, and are there after a reload", async ({ page }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const id = await seedCampaign([{ user: owner, name: "Ann" }])
    await signIn(page, owner)
    await openCampaign(page, id, "session-notes")

    await page.locator('[data-test="session-add"]').click()
    const body = page.locator('[data-test^="session-body-input-"]').getByRole("textbox")
    await body.fill("The party met Sildar on the road.")
    await expect(page.locator('[data-test^="session-save-status-"]')).toHaveText("Saved")

    await reload(page)
    await expect(page.locator('[data-test^="session-notes-view-"]')).toContainText("The party met Sildar on the road.")
  })

  test("@mobile a player tags an NPC and a session, and finds everything with the tag from the NPC's card", async ({ page }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const id = await seedCampaign([{ user: owner, name: "Ann" }], {
      npcs: { toblen: { id: "toblen", order: 0, title: "Toblen", description: "", url: "", tags: [] } },
    })
    await seedDoc(`campaigns/${id}/sessions/s1`, { title: "At the inn", date: "2026-12-01", body: "", tags: [], updatedAt: new Timestamp(new Date()) })
    await signIn(page, owner)
    await openCampaign(page, id)

    await page.locator('[data-test="npcs-edit-toblen"]').click()
    await page.locator('[data-test="entry-tags-input"]').fill("Merchant")
    await page.locator('[data-test="entry-tags-input"]').press("Enter")
    await page.locator('[data-test="entry-form-submit"]').click()
    await expect(page.locator('[data-test="npcs-toblen-tag-merchant"]')).toBeVisible()

    await openCampaign(page, id, "session-notes")
    await page.locator('[data-test="session-toggle-s1"]').click()
    await page.locator('[data-test="session-s1-tag-editor-add"]').click()
    await page.locator('[data-test="session-s1-tag-editor-input"]').fill("mer")
    await page.getByRole("option", { name: "Merchant" }).click()
    await expect(page.locator('[data-test="session-s1-tag-editor-remove-Merchant"]')).toBeVisible()

    await openCampaign(page, id)
    await page.locator('[data-test="npcs-toblen-tag-merchant"]').click()
    const tagged = page.locator('[data-test="tag-search-dialog"]')
    await expect(tagged.getByRole("link")).toHaveText(["Toblen", "At the inn"])
    await expectNoViolations(page)
    await tagged.getByRole("link", { name: "At the inn" }).click()
    await expect(tagged).toHaveCount(0)
    await expect(page).toHaveURL(/tab=session-notes#session-notes-s1$/)
    await expect(page.locator('[data-test="session-s1"]')).toBeInViewport()
  })

  test("@mobile a player searches the whole campaign and follows a result to where it is", async ({ page }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const id = await seedCampaign([{ user: owner, name: "Ann" }], {
      setting: "Goblins raid the High Road.",
      inventory: {
        equipment: { rope: { id: "rope", order: 0, name: "Goblin rope", quantity: 1, weight: 10, description: "", equipped: false, type: "other" } },
        coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
      },
    })
    await signIn(page, owner)
    await openCampaign(page, id, "session-notes")

    await page.locator('[data-test="campaign-search"]').fill("goblin")
    const results = page.locator('[data-test="search-module"]')
    await expect(results.getByRole("link")).toHaveText(["Campaign Setting", "Goblin rope"])
    await expectNoViolations(page)

    await results.getByRole("link", { name: "Goblin rope" }).click()
    await expect(page).toHaveURL(/tab=inventory#party-item-rope$/)
    await expect(page.locator('[data-test="equipment-item-name-rope"]')).toBeInViewport()
  })

  test("Search is added once to a campaign from before it existed, and stays out once a member takes it away", async ({ page }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const oldTabs = { tabs: [{ id: "notes", label: "Notes", modules: ["session-notes"] }] }
    const id = await seedCampaign([{ user: owner, name: "Ann" }], { schemaVersion: undefined, tabConfig: oldTabs })
    await signIn(page, owner)

    await openCampaign(page, id)
    await expect(page.locator('[data-test="search-module"]')).toBeVisible()
    await expect.poll(async () => (await readDoc(`campaigns/${id}`))?.schemaVersion).toBe("1.0.0")
    expect((await readDoc(`campaigns/${id}`))?.tabConfig).toEqual({ tabs: [{ id: "notes", label: "Notes", modules: ["search", "session-notes"] }] })

    // As saving the tab layout without Search does
    const { idToken } = await signInWithPassword(owner.email, owner.password)
    expect(await updateDocAs(idToken, `campaigns/${id}`, [{ path: ["tabConfig"], value: oldTabs }])).toBe(200)
    await reload(page)
    await expect(page.locator('[data-test="session-notes-module"]')).toBeVisible()
    await expect(page.locator('[data-test="search-module"]')).toHaveCount(0)
  })

  test("offline, the campaign can't be edited until the connection is back", async ({ page, context }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const id = await seedCampaign([{ user: owner, name: "Ann" }])
    await signIn(page, owner)
    await openCampaign(page, id)
    await expect(page.locator('[data-test="npcs-add"]')).toBeVisible()

    await context.setOffline(true)
    await expect(page.locator('[data-test="campaign-offline-banner"]')).toBeVisible()
    await expect(page.locator('[data-test="npcs-add"]')).toHaveCount(0)
    await expect(page.locator('[data-test="campaign-setting-module-edit"]')).toHaveCount(0)

    await context.setOffline(false)
    await expect(page.locator('[data-test="campaign-offline-banner"]')).toHaveCount(0)
    await expect(page.locator('[data-test="npcs-add"]')).toBeVisible()
  })

  // The dev server has no service worker to have downloaded the page's code beforehand, as a visit to the app does
  test("offline, a page not yet downloaded says so instead of showing nothing", async ({ page, context }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const id = await seedCampaign([{ user: owner, name: "Ann" }])
    await signIn(page, owner)
    await openCampaign(page, id)

    await context.setOffline(true)
    await (await openSidebar(page)).locator('[data-test="sidebar-campaign-settings-link"]').click()
    await expect(page.getByRole("alert")).toContainText("Offline: this page can't be opened")
    await expect(page.locator('[data-test="page-error-reload-button"]')).toHaveCount(0)

    await context.setOffline(false)
    await page.locator('[data-test="page-error-reload-button"]').click()
    await expect(page.getByRole("heading", { level: 1, name: "Campaign Settings" })).toBeVisible()
  })

  test("a player leaves, and the owner removes another", async ({ page, browser }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const leaver = await createUser(testInfo, "leaver")
    const removed = await createUser(testInfo, "removed")
    const id = await seedCampaign([{ user: owner, name: "Ann" }, { user: leaver, name: "Bo" }, { user: removed, name: "Cy" }], {
      characters: { bo: { ...blankCharacter, id: "bo", order: 0, userId: leaver.uid, characterName: "Sildar" } },
    })
    const leaving = await secondPlayer(browser, testInfo, leaver)
    const removing = await secondPlayer(browser, testInfo, removed)
    await openCampaign(removing.page, id)

    await leaving.page.goto(`/campaign/${id}/settings`)
    await confirmClick(leaving.page.locator('[data-test="leave-campaign-button"]'))
    await expect(leaving.page).toHaveURL("/")
    await expect.poll(async () => (await readDoc(`campaigns/${id}`))?.memberIds).toEqual([owner.uid, removed.uid])
    // Their card goes with them
    expect((await readDoc(`campaigns/${id}`))?.characters).toEqual({})

    await signIn(page, owner)
    await openCampaign(page, id, "players")
    await confirmClick(page.locator(`[data-test="campaign-member-remove-${removed.uid}"]`))
    await expect.poll(async () => (await readDoc(`campaigns/${id}`))?.memberIds).toEqual([owner.uid])

    // Removed, the campaign can only be joined again with an invite link
    await expect(removing.page.locator('[data-test="campaign-denied"]')).toBeVisible()
    await expectNoViolations(removing.page)
    await leaving.close()
    await removing.close()
  })

  test("a character's Campaigns module links to its campaigns' tabs, in a new tab", async ({ page }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const character = withUniqueId({ ...testCharacter, isPublic: true })
    await seedCharacter(owner.uid, character)
    const id = await seedCampaign([{ user: owner, name: "Ann" }], {
      characters: { p1: { ...blankCharacter, id: "p1", order: 0, userId: owner.uid, characterId: character.id, characterName: "Old name" } },
    })
    await signIn(page, owner)
    await openSheet(page, character.id, "Character")

    const link = page.locator(`[data-test="character-campaign-tab-${id}-players"]`)
    await expect(link).toHaveAttribute("href", `/campaign/${id}?tab=players`)
    await expect(link).toHaveAttribute("target", "_blank")
    // Opening the sheet brought the card's copy of the character up to date
    await expect.poll(async () => ((await readDoc(`campaigns/${id}`))?.characters as Record<string, { characterName: string }>).p1.characterName)
      .toBe(character.name)

    const [campaignPage] = await Promise.all([page.context().waitForEvent("page"), link.click()])
    await expect(campaignPage.getByRole("tab", { name: "Players" })).toHaveAttribute("aria-selected", "true")
    await expect(campaignPage.locator('[data-test="campaign-character-sheet-link-p1"]')).toHaveAttribute("href", `/share/${character.id}`)
    await campaignPage.close()

    await page.goto(`/share/${character.id}`)
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow")
  })

  test("the owner shares a campaign, anyone can read it without its players, and a shared sheet links to it", async ({ page, browser }, testInfo) => {
    const owner = await createUser(testInfo, "owner")
    const player = await createUser(testInfo, "player")
    const character = withUniqueId({ ...testCharacter, isPublic: true })
    await seedCharacter(owner.uid, character)
    const id = await seedCampaign([{ user: owner, name: "Ann" }, { user: player, name: "Bo" }], {
      characters: {
        p1: {
          ...blankCharacter, id: "p1", order: 0, userId: owner.uid, characterId: character.id,
          characterName: character.name, className: character.class, subclass: character.subclass ?? "", level: character.level,
          background: character.background, characterIsPublic: true,
        },
      },
    })
    await seedDoc(`campaigns/${id}/sessions/s1`, { title: "Goblin Arrows", date: "2026-12-01", body: "", updatedAt: new Timestamp(new Date()) })
    await signIn(page, owner)

    // Opening the sheet records the campaign on the character, for its shared sheet
    await openSheet(page, character.id, "Character")
    await expect.poll(async () => (await readCharacter(character.id))?.campaignIds).toEqual([id])

    await page.goto(`/campaign/${id}/settings`)
    const sharing = page.locator('[data-test="campaign-sharing-section"]')
    await sharing.locator("label", { hasText: "On" }).click()
    await expect(page.locator('[data-test="campaign-share-url-input"]')).toHaveValue(new RegExp(`/share/campaign/${id}$`))
    await expect.poll(async () => (await readDoc(`publicCampaigns/${id}`))?.name).toBe("Lost Mine")
    const copy = (await readDoc(`publicCampaigns/${id}`))!
    for (const field of ["ownerId", "memberIds", "members", "invite"]) expect(copy).not.toHaveProperty(field)
    expect((copy.characters as Record<string, object>).p1).not.toHaveProperty("userId")

    // A member's edit reaches the copy too
    await openCampaign(page, id)
    await page.locator('[data-test="npcs-add"]').click()
    await page.locator('[data-test="entry-title-input"]').fill("Sildar")
    await page.locator('[data-test="entry-form-submit"]').click()
    await expect.poll(async () => Object.values((await readDoc(`publicCampaigns/${id}`))?.npcs as Record<string, { title: string }>).map((n) => n.title))
      .toEqual(["Sildar"])

    // Signed out, in a browser of its own
    const visitorContext = await browser.newContext({ ...testInfo.project.use, baseURL: testInfo.project.use.baseURL })
    const reached = await guardAgainstFirebase(visitorContext)
    const visitor = await visitorContext.newPage()
    await visitor.goto(`/share/${character.id}?tab=default-character`)
    const link = visitor.locator(`[data-test="character-campaign-tab-${id}-players"]`)
    await expect(link).toHaveAttribute("href", `/share/campaign/${id}?tab=players`)

    await visitor.goto(`/share/campaign/${id}?tab=players`)
    await expect(visitor.getByRole("heading", { level: 1, name: "Lost Mine" })).toBeVisible()
    await expect(visitor.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow")
    await expect(visitor.locator('[data-test="characters-module"]')).toContainText(character.name)
    await expect(visitor.locator('[data-test="players-module"]')).toHaveCount(0)
    await expect(visitor.locator('[data-test="characters-add"]')).toHaveCount(0)
    await expectNoViolations(visitor)
    await visitor.getByRole("tab", { name: "Session Notes" }).click()
    await expect(visitor.locator('[data-test="session-notes-module"]')).toContainText("Goblin Arrows")

    // Stopping sharing takes the copy away
    await page.goto(`/campaign/${id}/settings`)
    await sharing.locator("label", { hasText: "Off" }).click()
    await expect.poll(async () => readDoc(`publicCampaigns/${id}`)).toBeNull()
    await visitor.reload()
    await expect(visitor.getByRole("heading", { name: "Campaign not found or not shared publicly." })).toBeVisible()
    expect(reached).toEqual([])
    await visitorContext.close()
  })
})
