import { randomUUID } from "node:crypto"

import { expect, type Page, type TestInfo } from "@playwright/test"

import type { Character } from "../../src/lib/character-types"

// The Firebase Local Emulator Suite the e2e dev server is pointed at (see firebase.json and
// `pnpm dev:e2e`). A demo- project never touches a real one.
export const PROJECT_ID = "demo-tabulapersonae"
const AUTH_URL = "http://127.0.0.1:9099"
const FIRESTORE_URL = "http://127.0.0.1:8080"
const API_KEY = "demo-api-key"
const DOCUMENTS = `${FIRESTORE_URL}/v1/projects/${PROJECT_ID}/databases/(default)/documents`
// The emulator's administrator token: requests made with it skip firestore.rules. Only test setup
// and assertions use it; the app always goes through the rules.
const OWNER = { Authorization: "Bearer owner" }

// ── Firestore's typed JSON ───────────────────────────────────────────────────────────────────────

type FirestoreValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } }

/** A timestamp field, which plain JSON cannot express. */
export class Timestamp {
  constructor(readonly date: Date) {}
}

// unknown: any JSON-like value a test wants to store
function toFirestoreValue(value: unknown): FirestoreValue {
  if (value == null) return { nullValue: null }
  if (value instanceof Timestamp) return { timestampValue: value.date.toISOString() }
  if (typeof value === "boolean") return { booleanValue: value }
  if (typeof value === "number") return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value }
  if (typeof value === "string") return { stringValue: value }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } }
  if (typeof value === "object") return { mapValue: { fields: toFirestoreFields(value as Record<string, unknown>) } }
  throw new TypeError(`Cannot store a ${typeof value} in Firestore`)
}

function toFirestoreFields(data: Record<string, unknown>): Record<string, FirestoreValue> {
  // Firestore has no undefined: the app strips such fields before saving, and so does this.
  return Object.fromEntries(Object.entries(data).filter(([, v]) => typeof v !== "undefined").map(([k, v]) => [k, toFirestoreValue(v)]))
}

function fromFirestoreValue(value: FirestoreValue): unknown {
  if ("nullValue" in value) return null
  if ("booleanValue" in value) return value.booleanValue
  if ("integerValue" in value) return Number(value.integerValue)
  if ("doubleValue" in value) return value.doubleValue
  if ("stringValue" in value) return value.stringValue
  if ("timestampValue" in value) return new Timestamp(new Date(value.timestampValue))
  if ("arrayValue" in value) return (value.arrayValue.values ?? []).map(fromFirestoreValue)
  return fromFirestoreFields(value.mapValue.fields ?? {})
}

function fromFirestoreFields(fields: Record<string, FirestoreValue>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, fromFirestoreValue(v)]))
}

// ── Documents ───────────────────────────────────────────────────────────────────────────────────

/** Writes a document as an administrator (firestore.rules do not apply), replacing any already there. */
export async function seedDoc(path: string, data: Record<string, unknown>): Promise<void> {
  const response = await fetch(`${DOCUMENTS}/${path}`, {
    method: "PATCH",
    headers: { ...OWNER, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: toFirestoreFields(data) }),
  })
  if (!response.ok) throw new Error(`Seeding ${path} failed: ${response.status} ${await response.text()}`)
}

/** Reads a document as an administrator, or null when there is none. */
export async function readDoc(path: string): Promise<Record<string, unknown> | null> {
  const response = await fetch(`${DOCUMENTS}/${path}`, { headers: OWNER })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Reading ${path} failed: ${response.status} ${await response.text()}`)
  const body = await response.json() as { fields?: Record<string, FirestoreValue> }
  return fromFirestoreFields(body.fields ?? {})
}

/**
 * Stores a character in the account of `uid`, as the app would have. `updatedAt` is always set:
 * the app lists an account's characters ordered by it, and Firestore leaves out documents without it.
 */
export async function seedCharacter(uid: string, character: Character, updatedAt = new Date()): Promise<void> {
  // JSON round trip, as saveCharacterToFirebase does: drops undefined fields at every depth
  const data = JSON.parse(JSON.stringify(character)) as Record<string, unknown>
  await seedDoc(`characters/${character.id}`, { ...data, userId: uid, updatedAt: new Timestamp(updatedAt) })
}

/** A stored character, or null when there is none. */
export async function readCharacter(id: string): Promise<(Character & { userId: string }) | null> {
  return await readDoc(`characters/${id}`) as (Character & { userId: string }) | null
}

// ── Users ───────────────────────────────────────────────────────────────────────────────────────

export interface TestUser {
  uid: string
  email: string
  password: string
}

/**
 * An email no other test uses. All workers share one emulator and nothing is cleared between
 * tests, so each test works under its own users instead; every character query and settings
 * document is keyed by the user, so they never see each other's data.
 */
export function uniqueEmail(testInfo: TestInfo, label = "user"): string {
  return `${label}-${testInfo.workerIndex}-${randomUUID().slice(0, 8)}@e2e.test`
}

// The emulator's Identity Toolkit API, as an app calls it with its API key
const IDENTITY_TOOLKIT = `${AUTH_URL}/identitytoolkit.googleapis.com/v1`
// The same API as an administrator calls it, for the whole project
const ADMIN_ACCOUNTS = `${IDENTITY_TOOLKIT}/projects/${PROJECT_ID}/accounts`

// unknown: any JSON a request takes or gives back
async function postJson(url: string, body: unknown, headers: Record<string, string> = {}): Promise<unknown> {
  const response = await fetch(url, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body) })
  if (!response.ok) throw new Error(`${url} failed: ${response.status} ${await response.text()}`)
  return response.json()
}

/**
 * Creates an account in the Auth emulator, with a unique email address unless `email` is given. The address is
 * verified unless `verified` is false, as the rules let only a verified account share or use campaigns.
 */
export async function createUser(
  testInfo: TestInfo,
  label?: string,
  { verified = true, email = uniqueEmail(testInfo, label) }: { verified?: boolean; email?: string } = {},
): Promise<TestUser> {
  const password = "correct-horse-battery"
  const { localId } = await postJson(`${IDENTITY_TOOLKIT}/accounts:signUp?key=${API_KEY}`, { email, password, returnSecureToken: true }) as { localId: string }
  if (verified) await setEmailVerified(localId, true)
  return { uid: localId, email, password }
}

/** Marks an account's email address verified or not, as an administrator. */
export async function setEmailVerified(uid: string, emailVerified: boolean): Promise<void> {
  await postJson(`${ADMIN_ACCOUNTS}:update`, { localId: uid, emailVerified }, OWNER)
}

/** What the Auth emulator holds about an account, or null when there is none. */
export async function lookUpAccount(uid: string): Promise<{ email: string; emailVerified: boolean; providers: string[] } | null> {
  const { users } = await postJson(`${ADMIN_ACCOUNTS}:lookup`, { localId: [uid] }, OWNER) as {
    users?: { email: string; emailVerified?: boolean; providerUserInfo?: { providerId: string }[] }[]
  }
  const [user] = users ?? []
  if (user == null) return null
  return { email: user.email, emailVerified: user.emailVerified ?? false, providers: (user.providerUserInfo ?? []).map(({ providerId }) => providerId) }
}

/**
 * Deletes the account with this email address, if there is one, as an administrator. For a test that needs the same
 * address on every run, as a screenshot that shows it does: a retry would otherwise find it taken.
 */
export async function deleteAccountWithEmail(email: string): Promise<void> {
  const uid = await uidForEmail(email)
  if (uid != null) await postJson(`${ADMIN_ACCOUNTS}:delete`, { localId: uid }, OWNER)
}

/** The account with this email address, as an administrator finds it. */
export async function uidForEmail(email: string): Promise<string | null> {
  const { users } = await postJson(`${ADMIN_ACCOUNTS}:lookup`, { email: [email] }, OWNER) as { users?: { localId: string }[] }
  return users?.[0]?.localId ?? null
}

// ── Emails ──────────────────────────────────────────────────────────────────────────────────────

/** The kinds of email the Auth emulator "sends", which it keeps instead as codes a test can read. */
export type OobRequestType = "VERIFY_EMAIL" | "PASSWORD_RESET" | "RECOVER_EMAIL" | "VERIFY_AND_CHANGE_EMAIL"

export interface OobCode {
  email: string
  requestType: OobRequestType
  oobCode: string
  /** The link the email would hold, to the emulator's own handler, with the app's continue URL. */
  oobLink: string
}

/** The emails sent to an address so far, oldest first. */
export async function emailsSentTo(email: string): Promise<OobCode[]> {
  const response = await fetch(`${AUTH_URL}/emulator/v1/projects/${PROJECT_ID}/oobCodes`)
  if (!response.ok) throw new Error(`Reading the emulator's emails failed: ${response.status} ${await response.text()}`)
  const { oobCodes } = await response.json() as { oobCodes: OobCode[] }
  return oobCodes.filter((code) => code.email === email)
}

/** The latest email of this kind sent to an address, waiting for it to arrive. */
export async function latestEmail(email: string, requestType: OobRequestType): Promise<OobCode> {
  let found: OobCode | undefined
  await expect.poll(async () => {
    found = (await emailsSentTo(email)).filter((code) => code.requestType === requestType).at(-1)
    return found != null
  }, { message: `a ${requestType} email to ${email}` }).toBe(true)
  return found!
}

/**
 * The app's own page for an email's link, as the project's action URL makes it in production: the emulator links to
 * its own handler instead, with the same parameters.
 */
export function emailActionPath(email: OobCode): string {
  const link = new URL(email.oobLink)
  const params = new URLSearchParams({ mode: link.searchParams.get("mode") ?? "", oobCode: email.oobCode })
  const continueUrl = link.searchParams.get("continueUrl")
  if (continueUrl != null) params.set("continueUrl", continueUrl)
  return `/auth/confirm?${params}`
}

/** Sends the email for a password reset to an address, as Forgot password? does. */
export async function sendPasswordResetEmail(email: string): Promise<void> {
  await postJson(`${IDENTITY_TOOLKIT}/accounts:sendOobCode?key=${API_KEY}`, { requestType: "PASSWORD_RESET", email })
}

/** Sends the email that verifies the address of the account the token belongs to, as the app does at sign-up. */
export async function sendVerificationEmailAs(idToken: string): Promise<void> {
  await postJson(`${IDENTITY_TOOLKIT}/accounts:sendOobCode?key=${API_KEY}`, { requestType: "VERIFY_EMAIL", idToken })
}

/** Changes the address of the account the token belongs to, which sends its old address the email that undoes it. */
export async function changeEmailAs(idToken: string, newEmail: string): Promise<void> {
  await postJson(`${IDENTITY_TOOLKIT}/accounts:update?key=${API_KEY}`, { idToken, email: newEmail, returnSecureToken: true })
}

/** Sends the email that verifies a new address before the account changes to it. */
export async function sendVerifyAndChangeEmail(idToken: string, newEmail: string): Promise<void> {
  await postJson(`${IDENTITY_TOOLKIT}/accounts:sendOobCode?key=${API_KEY}`, { requestType: "VERIFY_AND_CHANGE_EMAIL", idToken, newEmail })
}

/** Signs in through the Auth emulator, for requests that must go through firestore.rules as that user. */
export async function signInWithPassword(email: string, password: string): Promise<{ uid: string; idToken: string }> {
  const { localId, idToken } = await postJson(`${IDENTITY_TOOLKIT}/accounts:signInWithPassword?key=${API_KEY}`, { email, password, returnSecureToken: true }) as { localId: string; idToken: string }
  return { uid: localId, idToken }
}

/**
 * Signs in with Google through the Auth emulator, creating the account the first time, for requests that must go
 * through firestore.rules as that user. The emulator takes unsigned claims for Google's ID token.
 */
export async function signInWithGoogleAs(email: string): Promise<{ uid: string; idToken: string }> {
  const claims = { sub: `google-${email}`, email, email_verified: true }
  const { localId, idToken } = await postJson(`${IDENTITY_TOOLKIT}/accounts:signInWithIdp?key=${API_KEY}`, {
    postBody: `id_token=${encodeURIComponent(JSON.stringify(claims))}&providerId=google.com`,
    requestUri: "http://localhost",
    returnSecureToken: true,
  }) as { localId: string; idToken: string }
  return { uid: localId, idToken }
}

/** Writes a document as the user the token belongs to, so firestore.rules apply. Resolves with the HTTP status. */
export async function writeDocAs(idToken: string, path: string, data: Record<string, unknown>): Promise<number> {
  const response = await fetch(`${DOCUMENTS}/${path}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: toFirestoreFields(data) }),
  })
  return response.status
}

// null: signed out
const authorization = (idToken: string | null): Record<string, string> => (idToken == null ? {} : { Authorization: `Bearer ${idToken}` })

/**
 * Reads a document as the user the token belongs to, or signed out for null, so firestore.rules apply. Resolves with
 * the HTTP status.
 */
export async function readDocAs(idToken: string | null, path: string): Promise<number> {
  const response = await fetch(`${DOCUMENTS}/${path}`, { headers: authorization(idToken) })
  return response.status
}

/**
 * Lists every document of a collection, at a path such as `campaigns/{id}/sessions`, as the user the token belongs
 * to, or signed out for null. Resolves with the HTTP status.
 */
export async function listCollectionAs(idToken: string | null, collectionPath: string): Promise<number> {
  const segments = collectionPath.split("/")
  const parent = [DOCUMENTS, ...segments.slice(0, -1)].join("/")
  const response = await fetch(`${parent}:runQuery`, {
    method: "POST",
    headers: { ...authorization(idToken), "Content-Type": "application/json" },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: segments.at(-1) }] } }),
  })
  return response.status
}

/**
 * One change in an `updateDocAs` request, at a path of field names or map keys. `value` sets the field,
 * `remove` deletes it, `serverTime` sets it to the request time, and `append`/`removeItems` change a list the
 * way arrayUnion/arrayRemove do.
 */
export type FieldChange =
  | { path: string[]; value: unknown } // unknown: any JSON-like value a test wants to store
  | { path: string[]; remove: true }
  | { path: string[]; serverTime: true }
  | { path: string[]; append: unknown[] } // unknown: see above
  | { path: string[]; removeItems: unknown[] } // unknown: see above

// A segment that isn't a plain identifier (a uid can start with a digit, an id can hold a hyphen) is quoted
const fieldPath = (path: string[]) =>
  path.map((segment) => /^[A-Za-z_][A-Za-z_0-9]*$/.test(segment) ? segment : `\`${segment.replace(/[`\\]/g, "\\$&")}\``).join(".")

function setNested(fields: Record<string, FirestoreValue>, path: string[], value: FirestoreValue) {
  const [head, ...rest] = path
  if (rest.length === 0) {
    fields[head] = value
    return
  }
  const existing = fields[head]
  const map = existing != null && "mapValue" in existing ? existing : { mapValue: { fields: {} } }
  fields[head] = map
  setNested(map.mapValue.fields ??= {}, rest, value)
}

/**
 * Changes only the named fields of an existing document as the user the token belongs to, so firestore.rules
 * apply, as the app's updateDoc does. Resolves with the HTTP status: 404 when there is no such document and
 * the rules would otherwise have let the change through.
 */
export function updateDocAs(idToken: string, path: string, changes: FieldChange[]): Promise<number> {
  return commitAs(idToken, path, changes, "update")
}

/** Creates a document from these changes as the user the token belongs to, so firestore.rules apply. */
export function createDocAs(idToken: string, path: string, changes: FieldChange[]): Promise<number> {
  return commitAs(idToken, path, changes, "create")
}

/** One write in a `batchAs` request: changes to a document, as updateDocAs or createDocAs make, or its deletion. */
export type BatchWrite =
  | { path: string; changes: FieldChange[]; mode: "update" | "create" }
  | { path: string; delete: true }

// unknown: Firestore's write JSON
function toWrite(write: BatchWrite): Record<string, unknown> {
  const name = `projects/${PROJECT_ID}/databases/(default)/documents/${write.path}`
  if ("delete" in write) return { delete: name }
  const fields: Record<string, FirestoreValue> = {}
  const mask: string[] = []
  const transforms: Record<string, unknown>[] = [] // unknown: Firestore's transform JSON
  for (const change of write.changes) {
    const fieldName = fieldPath(change.path)
    if ("value" in change) {
      setNested(fields, change.path, toFirestoreValue(change.value))
      mask.push(fieldName)
    } else if ("remove" in change) {
      mask.push(fieldName)
    } else if ("serverTime" in change) {
      transforms.push({ fieldPath: fieldName, setToServerValue: "REQUEST_TIME" })
    } else if ("append" in change) {
      transforms.push({ fieldPath: fieldName, appendMissingElements: { values: change.append.map(toFirestoreValue) } })
    } else {
      transforms.push({ fieldPath: fieldName, removeAllFromArray: { values: change.removeItems.map(toFirestoreValue) } })
    }
  }
  return {
    update: { name, fields },
    ...(write.mode === "update" ? { updateMask: { fieldPaths: mask } } : {}),
    updateTransforms: transforms,
    currentDocument: { exists: write.mode === "update" },
  }
}

/**
 * Applies the writes together as the user the token belongs to, so firestore.rules apply, as the app's writeBatch
 * does: all or none. Resolves with the HTTP status.
 */
export async function batchAs(idToken: string, writes: BatchWrite[]): Promise<number> {
  const response = await fetch(`${DOCUMENTS}:commit`, {
    method: "POST",
    headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ writes: writes.map(toWrite) }),
  })
  return response.status
}

function commitAs(idToken: string, path: string, changes: FieldChange[], mode: "update" | "create"): Promise<number> {
  return batchAs(idToken, [{ path, changes, mode }])
}

/** Lists the documents of a collection whose list field contains `item`, as the user the token belongs to. */
export async function queryArrayContainsAs(idToken: string, collectionId: string, field: string, item: string): Promise<number> {
  const response = await fetch(`${DOCUMENTS}:runQuery`, {
    method: "POST",
    headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: { fieldFilter: { field: { fieldPath: field }, op: "ARRAY_CONTAINS", value: toFirestoreValue(item) } },
      },
    }),
  })
  return response.status
}

/** Deletes these documents in one batch as the user the token belongs to, so firestore.rules apply. */
export async function deleteDocsAs(idToken: string, paths: string[]): Promise<number> {
  const response = await fetch(`${DOCUMENTS}:commit`, {
    method: "POST",
    headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ writes: paths.map((path) => ({ delete: `projects/${PROJECT_ID}/databases/(default)/documents/${path}` })) }),
  })
  return response.status
}

/** Deletes a document as the user the token belongs to, so firestore.rules apply. Resolves with the HTTP status. */
export async function deleteDocAs(idToken: string, path: string): Promise<number> {
  const response = await fetch(`${DOCUMENTS}/${path}`, { method: "DELETE", headers: { Authorization: `Bearer ${idToken}` } })
  return response.status
}

/**
 * Gives a character, and everything in it that is looked up by id, ids no other test uses.
 * Characters are stored in one shared collection, so two tests seeding the same fixture would
 * otherwise write to the same document.
 */
export function withUniqueId<T extends { id: string }>(character: T): T {
  return { ...character, id: `${character.id}-${randomUUID().slice(0, 8)}` }
}

/** Signs in through the real sign-in form and waits for the character list. */
export async function signIn(page: Page, user: TestUser): Promise<void> {
  await page.goto("/auth")
  await page.locator('[data-test="auth-email-input"]').fill(user.email)
  await page.locator('[data-test="auth-password-input"]').fill(user.password)
  await page.locator('[data-test="auth-submit-button"]').click()
  await expect(page).toHaveURL("/")
  await expect(page.locator('[data-test="sidebar-menu-trigger"]')).toBeVisible()
}

// ── Whole emulator ──────────────────────────────────────────────────────────────────────────────

/** Resolves once both emulators answer, or rejects after `timeoutMs`. */
export async function waitForEmulators(timeoutMs = 60_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  for (const url of [`${FIRESTORE_URL}/`, `${AUTH_URL}/`]) {
    for (;;) {
      try {
        if ((await fetch(url)).ok) break
      } catch {
        // not listening yet
      }
      if (Date.now() > deadline) throw new Error(`The Firebase emulator at ${url} did not start within ${timeoutMs / 1000}s`)
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
  }
}

/** Deletes every document and every account. Run once per test run (see global-setup.ts). */
export async function clearEmulators(): Promise<void> {
  const responses = await Promise.all([
    fetch(`${FIRESTORE_URL}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: "DELETE" }),
    fetch(`${AUTH_URL}/emulator/v1/projects/${PROJECT_ID}/accounts`, { method: "DELETE" }),
  ])
  for (const response of responses) {
    if (!response.ok) throw new Error(`Clearing the emulators failed: ${response.status} ${await response.text()}`)
  }
}

/**
 * Cuts the page off from Firestore only. Writes then wait on this device, as they would with no
 * connection, while the app itself — and the reload that follows signing out — still loads.
 */
export const blockFirestore = (page: Page) => page.route(/^http:\/\/127\.0\.0\.1:8080\//, (route) => route.abort("internetdisconnected"))
