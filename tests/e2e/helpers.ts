import { expect, type BrowserContext, type Locator, type Page } from "@playwright/test"

import { CONFIRM_GUARD_MS } from "../../src/components/ui/confirm-button"
import type { Character } from "../../src/lib/character-types"
import type { UserTabConfig } from "../../src/lib/tab-config-types"
import { expandedSectionsStorage } from "../sheet-storage"

// Marks that a test's localStorage has been seeded. Not under the app's `dnd-` prefix, so signing
// out (which clears every `dnd-` key) does not make the next page load seed it all over again.
const SEEDED_KEY = "e2e-seeded"

interface SeedOptions {
  /** A tab layout, as the Tab settings page would have stored it. */
  tabConfig?: UserTabConfig
  theme?: "light" | "dark"
  /** Opens every collapsible section on these characters' sheets. */
  expandSections?: boolean
  /** False seeds a visitor who has not chosen to continue without an account. */
  guest?: boolean
  /** Whether the Terms of Use have already been accepted on this device. */
  termsAccepted?: boolean
}

/**
 * Seeds this device's storage before the app first loads — once. An init script runs again on
 * every navigation and reload, so a plain one would put back whatever the test just changed or
 * deleted, and a reload could never show that a change was really saved.
 */
export async function seedDevice(page: Page, characters: Character[], options: SeedOptions = {}): Promise<void> {
  const sections = options.expandSections ? Object.assign({}, ...characters.map(({ id }) => expandedSectionsStorage(id))) as Record<string, string> : {}
  await page.addInitScript(({ characters, options, seededKey, sections }) => {
    if (localStorage.getItem(seededKey) != null) return
    localStorage.setItem(seededKey, "true")
    localStorage.setItem("dnd-characters", JSON.stringify(characters))
    if (options.guest !== false) localStorage.setItem("dnd-skip-auth", "true")
    if (options.termsAccepted) localStorage.setItem("dnd-terms-accepted", "true")
    if (options.tabConfig != null) localStorage.setItem("dnd-tab-config", JSON.stringify(options.tabConfig))
    if (options.theme != null) localStorage.setItem("theme", options.theme)
    for (const [key, value] of Object.entries(sections)) localStorage.setItem(key, value)
  }, { characters, options, seededKey: SEEDED_KEY, sections })
}

/** Seeds characters for a visitor using the app without an account. */
export function seedGuest(page: Page, characters: Character | Character[], options: Omit<SeedOptions, "guest"> = {}): Promise<void> {
  return seedDevice(page, Array.isArray(characters) ? characters : [characters], options)
}

// Pages are waited for by their content, never by "networkidle": signed in, Firestore keeps a
// connection open for as long as the page is, so the network is never idle.

/** Opens a character's sheet once it has loaded, optionally on a given tab. */
export async function openSheet(page: Page, id: string, tab?: string): Promise<void> {
  await page.goto(`/character/${id}`)
  await expect(page.getByRole("tab").first()).toBeVisible()
  if (tab != null) await page.getByRole("tab", { name: tab }).click()
}

/** Opens a character's Sheet Settings page once it has loaded. */
export async function openSheetSettings(page: Page, id: string): Promise<void> {
  await page.goto(`/character/${id}/settings`)
  await expect(page.getByRole("heading", { level: 1, name: "Sheet Settings" })).toBeVisible()
}

/** Reloads the page and waits for it to load, optionally returning to a tab of the sheet. */
export async function reload(page: Page, tab?: string): Promise<void> {
  await page.reload()
  // Every page has its level-one heading once it has loaded, and not while it is loading
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible()
  if (tab != null) await page.getByRole("tab", { name: tab }).click()
}

/** The characters stored on this device. */
export function storedCharacters(page: Page): Promise<Character[]> {
  return page.evaluate(() => JSON.parse(localStorage.getItem("dnd-characters") ?? "[]") as Character[])
}

/** One character stored on this device. */
export async function storedCharacter(page: Page, id: string): Promise<Character> {
  const character = (await storedCharacters(page)).find((c) => c.id === id)
  if (character == null) throw new Error(`Character ${id} is not stored on this device`)
  return character
}

/**
 * Confirms a destructive action guarded by a ConfirmButton: the first click arms it, and only a
 * deliberate second click — one that comes after the double-click guard — confirms.
 */
export async function confirmClick(button: Locator): Promise<void> {
  await button.click()
  await expect(button).toHaveAttribute("data-armed", "")
  await button.page().waitForTimeout(CONFIRM_GUARD_MS)
  await button.click()
}

/** Opens the sidebar menu: navigation, import and export, and the open character's settings. */
export async function openSidebar(page: Page): Promise<Locator> {
  await page.locator('[data-test="sidebar-menu-trigger"]').click()
  const sidebar = page.locator('[data-test="sidebar-menu"]')
  await expect(sidebar).toBeVisible()
  // Until it has slid in, a forced click (as a switch's hidden checkbox needs) can land off-screen
  await sidebar.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished.catch(() => {}))))
  return sidebar
}

/**
 * The account the sidebar menu names first — its display name, its email until one is set, or "Not Logged In" for
 * characters kept only on this device. Opens the menu to read it and closes it again.
 */
export async function expectAccount(page: Page, account: string): Promise<void> {
  await page.locator('[data-test="sidebar-menu-trigger"]').click()
  await expect(page.locator('[data-test="sidebar-menu-account"]')).toHaveText(account)
  await page.keyboard.press("Escape")
  await expect(page.locator('[data-test="sidebar-menu"]')).toHaveCount(0)
}

// ── Google sign-in through the Auth emulator ──────────────────────────────────────────────────────

/**
 * The emulator's stand-in for Google's sign-in window loads its fonts and styles from Google Fonts and unpkg. It works
 * without them, so they are answered empty here, ahead of the guard against Google's hosts (tests/e2e/test.ts), which
 * would otherwise fail the test for the fonts. Only that window asks for these; the app never does. (TESTING.md §5)
 */
async function stubGooglePopupAssets(context: BrowserContext): Promise<void> {
  await context.route(/^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|unpkg\.com)\//, (route) => route.fulfill({ status: 200, body: "" }))
}

/**
 * Completes the emulator's Google sign-in window that `open` opens, as the Google account with this email: added the
 * first time, chosen from the list after that.
 */
export async function chooseGoogleAccount(page: Page, open: () => Promise<void>, email: string): Promise<void> {
  await stubGooglePopupAssets(page.context())
  const popupOpened = page.waitForEvent("popup")
  await open()
  const popup = await popupOpened
  await popup.waitForLoadState()
  const closed = popup.waitForEvent("close")
  // The emulator's own page, so its own ids and classes: it has no data-test hooks
  const existing = popup.locator(".js-reuse-account", { hasText: email })
  if (await existing.count() > 0) {
    await existing.click()
  } else {
    await popup.locator("#add-account-button").click()
    await popup.locator("#email-input").fill(email)
    await popup.locator("#sign-in").click()
  }
  await closed
}

/**
 * Makes the next Google sign-ins on this page report the address as one Google doesn't vouch for, as Google does for
 * an address it doesn't host. Firebase then refuses to sign an account with that email in through Google
 * (auth/account-exists-with-different-credential). The emulator's window always vouches for it, so its answer is
 * changed on its way to the emulator.
 */
export async function asGoogleAccountGoogleDoesNotVouchFor(page: Page): Promise<void> {
  await page.route(/^http:\/\/127\.0\.0\.1:9099\/.*accounts:signInWithIdp/, (route) =>
    route.continue({ postData: (route.request().postData() ?? "").replace("%22email_verified%22%3Atrue", "%22email_verified%22%3Afalse") }))
}
