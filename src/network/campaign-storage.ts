import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  FieldPath,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type FirestoreError,
  type QuerySnapshot,
} from 'firebase/firestore'

import { isFromNewerApp, migrateCampaign, migratedFields, needsMigration } from '@/lib/campaign-migrations'
import {
  inviteExpired,
  isPrivateCardField,
  millis,
  parseCampaign,
  parseCampaignSession,
  parsePublicCampaign,
  PUBLIC_CAMPAIGN_FIELDS,
  publicCampaignCharacter,
  publicCampaignData,
  type Campaign,
  type CampaignCharacter,
  type CampaignInvite,
  type CampaignSession,
} from '@/lib/campaign-types'

import { getDb } from './firebase'

const CAMPAIGNS_COLLECTION = 'campaigns'
const SESSIONS_COLLECTION = 'sessions'
const PUBLIC_CAMPAIGNS_COLLECTION = 'publicCampaigns'

/** A value stored in a campaign document. Never `undefined`, which Firestore refuses. */
export type CampaignValue = string | number | boolean | null | object

/**
 * One change to a campaign, at a path of map keys such as `['npcs', id]`. Collections are maps keyed by id, so
 * that two players changing different items each write only their own item.
 */
export type CampaignChange =
  | { path: string[]; value: CampaignValue }
  | { path: string[]; remove: true }
  | { path: string[]; addToList: string[] }
  | { path: string[]; removeFromList: string[] }

export type CampaignSnapshot =
  | { status: 'loaded'; campaign: Campaign; fromCache: boolean }
  /** Only from the cache: offline, with nothing cached for it. The server refuses a missing campaign instead. */
  | { status: 'missing'; fromCache: boolean }
  /** Not a member, or no such campaign: the rules make the two look the same. */
  | { status: 'denied' }
  | { status: 'error' }

/** What the server said to a request to join. */
export type JoinResult = 'joined' | 'refused' | 'failed'

const campaignRef = (id: string) => doc(getDb(), CAMPAIGNS_COLLECTION, id)
const sessionsRef = (campaignId: string) => collection(getDb(), CAMPAIGNS_COLLECTION, campaignId, SESSIONS_COLLECTION)
const publicCampaignRef = (id: string) => doc(getDb(), PUBLIC_CAMPAIGNS_COLLECTION, id)

/**
 * Firestore refuses `undefined` anywhere in a value, and forms can leave optional fields undefined (the item
 * modal does). A JSON round trip drops them, as saving a character does.
 */
function storable(value: CampaignValue): CampaignValue {
  return value != null && typeof value === 'object' ? JSON.parse(JSON.stringify(value)) as CampaignValue : value
}

// unknown: the second element of each pair is whatever Firestore stores at that path, sentinels included
function toFieldUpdate(change: CampaignChange): [FieldPath, unknown] {
  const path = new FieldPath(...change.path)
  if ('remove' in change) return [path, deleteField()]
  if ('addToList' in change) return [path, arrayUnion(...change.addToList)]
  if ('removeFromList' in change) return [path, arrayRemove(...change.removeFromList)]
  return [path, storable(change.value)]
}

function isRefusal(error: unknown): boolean { // unknown: a rejected promise can carry any value
  const code = (error as { code?: unknown } | null)?.code // unknown: see above
  return code === 'permission-denied' || code === 'not-found'
}

/** The id is the document's own, not a field. */
function documentData(campaign: Campaign) {
  const fields = Object.entries(storable(campaign) as object).filter(([key]) => !['id', 'members', 'invite'].includes(key))
  const members = Object.entries(campaign.members)
    .map(([uid, member]) => [uid, { displayName: member.displayName, joinedAt: serverTimestamp() }])
  return {
    ...Object.fromEntries(fields),
    members: Object.fromEntries(members),
    invite: { token: campaign.invite.token, createdAt: serverTimestamp() },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }
}

/** Whether each campaign created on this device has reached the server, by id. */
const createdHere = new Map<string, Promise<boolean>>()

export function createCampaign(campaign: Campaign): Promise<boolean> {
  const created = setDoc(campaignRef(campaign.id), documentData(campaign)).then(
    () => true,
    (error: unknown) => {
      console.error('Failed to create campaign:', campaign.id, error)
      return false
    },
  )
  createdHere.set(campaign.id, created)
  return created
}

/**
 * Calls back with each version of the campaign, including this device's own writes before the server has
 * confirmed them. Once refused, Firestore stops listening for good, so a member who has just joined must
 * subscribe again. Returns the function that stops listening.
 */
export function subscribeToCampaign(id: string, callback: (snapshot: CampaignSnapshot) => void): () => void {
  let stopListening = () => {}
  let stopped = false
  const listen = (retryOnRefusal: boolean) => {
    stopListening = listenToCampaign(id, (snapshot) => {
      const created = createdHere.get(id)
      if (snapshot.status !== 'denied' || !retryOnRefusal || created == null) {
        callback(snapshot)
        return
      }
      // The create and the listen reach the server apart, so it can refuse the listen before the campaign
      // exists there. Its creator would be offered to join their own campaign, which the server refuses too.
      void created.then((ok) => {
        if (stopped) return
        if (ok) listen(false)
        else callback(snapshot)
      })
    })
  }
  listen(true)
  return () => {
    stopped = true
    stopListening()
  }
}

function listenToCampaign(id: string, callback: (snapshot: CampaignSnapshot) => void): () => void {
  try {
    return onSnapshot(
      campaignRef(id),
      // Otherwise a cached "missing" that the server confirms brings no second snapshot, and would read as
      // offline for good
      { includeMetadataChanges: true },
      (snap) => {
        const fromCache = snap.metadata.fromCache
        const campaign = snap.exists() ? parseCampaign(snap.id, snap.data()) : null
        callback(campaign != null ? { status: 'loaded', campaign, fromCache } : { status: 'missing', fromCache })
      },
      (error: FirestoreError) => {
        if (error.code === 'permission-denied') {
          callback({ status: 'denied' })
          return
        }
        console.error('Failed to read campaign:', id, error)
        callback({ status: 'error' })
      },
    )
  } catch (error) {
    console.error('Failed to read campaign:', id, error)
    callback({ status: 'error' })
    return () => {}
  }
}

// No orderBy: with array-contains it would need a composite index, so callers sort instead
const myCampaignsQuery = (userId: string) =>
  query(collection(getDb(), CAMPAIGNS_COLLECTION), where('memberIds', 'array-contains', userId))

function parseCampaigns(snap: QuerySnapshot): Campaign[] {
  const campaigns: Campaign[] = []
  snap.forEach((item) => {
    const campaign = parseCampaign(item.id, item.data())
    if (campaign != null) campaigns.push(campaign)
  })
  return campaigns
}

/** The campaigns the user is a member of, in no particular order. */
export function subscribeToMyCampaigns(userId: string, callback: (campaigns: Campaign[]) => void): () => void {
  try {
    return onSnapshot(
      myCampaignsQuery(userId),
      (snap) => callback(parseCampaigns(snap)),
      (error) => console.error('Failed to list campaigns:', error),
    )
  } catch (error) {
    console.error('Failed to list campaigns:', error)
    return () => {}
  }
}

/** The campaigns the user is a member of, read once. Empty if they couldn't be read. */
export async function getMyCampaigns(userId: string): Promise<Campaign[]> {
  try {
    return parseCampaigns(await getDocs(myCampaignsQuery(userId)))
  } catch (error) {
    console.error('Failed to list campaigns:', error)
    return []
  }
}

/**
 * The campaigns the user is a member of, from the server alone, so that none is missed because the cache lacks it.
 * Null if they couldn't be read, which an empty list can't be told apart from.
 */
export async function getMyCampaignsFromServer(userId: string): Promise<Campaign[] | null> {
  try {
    return parseCampaigns(await getDocsFromServer(myCampaignsQuery(userId)))
  } catch (error) {
    console.error('Failed to list campaigns from the server:', error)
    return null
  }
}

const PUBLIC_FIELDS: ReadonlySet<string> = new Set(PUBLIC_CAMPAIGN_FIELDS)

const publicCard = (value: CampaignValue) => publicCampaignCharacter(value as CampaignCharacter)

/** The same change to the public copy, which holds neither the membership nor who each character card belongs to or is played by. */
export function publicCopyChanges(change: CampaignChange): CampaignChange[] {
  const [field, cardId, cardField] = change.path
  if (!PUBLIC_FIELDS.has(field)) return []
  if (field !== 'characters') return [change]
  if (cardField != null && isPrivateCardField(cardField)) return []
  if (cardField != null || !('value' in change) || change.value == null || typeof change.value !== 'object') return [change]
  const value = cardId == null
    ? Object.fromEntries(Object.entries(change.value).map(([id, card]) => [id, publicCard(card as CampaignValue)]))
    : publicCard(change.value)
  return [{ path: change.path, value }]
}

export interface UpdateOptions {
  /** As the caller last saw it. While on, the public copy gets the same changes. */
  isPublic: boolean
}

/**
 * Applies every change at once, so that none is saved without the others, to the public copy too while the
 * campaign is shared.
 */
export async function updateCampaign(id: string, changes: CampaignChange[], options: UpdateOptions): Promise<boolean> {
  const fields = changes.flatMap(toFieldUpdate)
  const updateCampaignOnly = () => updateDoc(campaignRef(id), new FieldPath('updatedAt'), serverTimestamp(), ...fields)
  try {
    const copyFields = options.isPublic ? changes.flatMap(publicCopyChanges).flatMap(toFieldUpdate) : []
    if (copyFields.length === 0) {
      await updateCampaignOnly()
      return true
    }
    const batch = writeBatch(getDb())
    batch.update(campaignRef(id), new FieldPath('updatedAt'), serverTimestamp(), ...fields)
    batch.update(publicCampaignRef(id), new FieldPath('updatedAt'), serverTimestamp(), ...copyFields)
    try {
      await batch.commit()
    } catch (error) {
      // The owner may have stopped sharing since this device heard: the copy is gone, and writing it is refused
      if (!isRefusal(error)) throw error
      await updateCampaignOnly()
    }
    return true
  } catch (error) {
    console.error('Failed to update campaign:', id, changes, error)
    return false
  }
}

/**
 * The owner sharing the campaign, which writes a public copy of it as this device has it, or stopping, which
 * deletes the copy. Resolves only once the server has answered.
 */
export async function setCampaignPublic(campaign: Campaign, isPublic: boolean): Promise<boolean> {
  try {
    const batch = writeBatch(getDb())
    batch.update(campaignRef(campaign.id), new FieldPath('isPublic'), isPublic, new FieldPath('updatedAt'), serverTimestamp())
    if (isPublic) {
      batch.set(publicCampaignRef(campaign.id), { ...storable(publicCampaignData(campaign)) as object, updatedAt: serverTimestamp() })
    } else {
      batch.delete(publicCampaignRef(campaign.id))
    }
    await batch.commit()
    return true
  } catch (error) {
    console.error('Failed to change campaign sharing:', campaign.id, error)
    return false
  }
}

/**
 * Rewrites a shared campaign's public copy from the server's campaign, for any member. Edits made while a member
 * hadn't yet heard that sharing was on reach only the campaign, and this is what brings them to the copy. Does
 * nothing for a campaign that isn't shared. Resolves only once the server has answered.
 */
export async function syncPublicCopy(id: string): Promise<boolean> {
  try {
    await runTransaction(getDb(), async (transaction) => {
      const snap = await transaction.get(campaignRef(id))
      const campaign = snap.exists() ? parseCampaign(snap.id, snap.data()) : null
      // A newer app's campaign holds what this one can't read, and its copy would lose it
      if (campaign?.isPublic !== true || isFromNewerApp(campaign)) return
      transaction.set(publicCampaignRef(id), { ...storable(publicCampaignData(campaign)) as object, updatedAt: serverTimestamp() })
    })
    return true
  } catch (error) {
    if (!isRefusal(error)) console.error('Failed to sync public campaign:', id, error)
    return false
  }
}

/**
 * Saves the server's campaign as this version of the app has it, with its public copy while it is shared, for any
 * member. Checked against the server's copy in a transaction, so that it never undoes what another member saved
 * after migrating it themselves. Does nothing for a campaign already up to date. False when it couldn't be saved.
 */
export async function saveMigratedCampaign(id: string): Promise<boolean> {
  try {
    await runTransaction(getDb(), async (transaction) => {
      const snap = await transaction.get(campaignRef(id))
      const stored = snap.exists() ? parseCampaign(snap.id, snap.data()) : null
      if (stored == null || !needsMigration(stored)) return
      const migrated = migrateCampaign(stored)
      const changes: CampaignChange[] = migratedFields(stored, migrated).map((field) => ({ path: [field], value: migrated[field] }))
      transaction.update(campaignRef(id), new FieldPath('updatedAt'), serverTimestamp(), ...changes.flatMap(toFieldUpdate))
      // Written whole, as syncPublicCopy writes it: an update would fail, and the migration with it, for a shared
      // campaign whose copy is missing
      if (stored.isPublic) {
        transaction.set(publicCampaignRef(id), { ...storable(publicCampaignData(migrated)) as object, updatedAt: serverTimestamp() })
      }
    })
    return true
  } catch (error) {
    if (!isRefusal(error)) console.error('Failed to save migrated campaign:', id, error)
    return false
  }
}

/** A shared campaign's public copy, for anyone. Null when it isn't shared, or couldn't be read. */
export async function getPublicCampaign(id: string): Promise<Campaign | null> {
  try {
    const ref = publicCampaignRef(id)
    const snap = navigator.onLine ? await getDoc(ref) : await getDocFromCache(ref)
    return snap.exists() ? parsePublicCampaign(snap.id, snap.data()) : null
  } catch (error) {
    console.error('Failed to read public campaign:', id, error)
    return null
  }
}

/**
 * Written without reading the campaign first, since only members can read it. Refused when there is no such
 * campaign, when the token isn't its current one or has expired, when it is full, or when the user is already a
 * member. Resolves only once the server has answered, so it needs a connection.
 */
export async function joinCampaign(id: string, userId: string, displayName: string, inviteToken: string): Promise<JoinResult> {
  try {
    await updateDoc(
      campaignRef(id),
      new FieldPath('memberIds'), arrayUnion(userId),
      // The rules can see the token only in what is written
      new FieldPath('members', userId), { displayName, joinedAt: serverTimestamp(), inviteToken },
      new FieldPath('updatedAt'), serverTimestamp(),
    )
    return 'joined'
  } catch (error) {
    if (isRefusal(error)) return 'refused'
    console.error('Failed to join campaign:', id, error)
    return 'failed'
  }
}

/**
 * The owner's Refresh: replaces the invite even while it is valid, as the rules let only the owner do. False when
 * refused.
 */
export async function renewInvite(id: string, invite: CampaignInvite): Promise<boolean> {
  try {
    await updateDoc(
      campaignRef(id),
      new FieldPath('invite'), { token: invite.token, createdAt: serverTimestamp() },
      new FieldPath('updatedAt'), serverTimestamp(),
    )
    return true
  } catch (error) {
    if (!isRefusal(error)) console.error('Failed to renew campaign invite:', id, error)
    return false
  }
}

/**
 * Replaces the invite with the given token once it has expired, for any member. Checked against the server's copy
 * in a transaction, so that it never replaces an invite another member has just made: the rules would refuse that
 * for a member, but not for the owner. True once that token has been replaced, whoever replaced it. False when it
 * hasn't, as when this device's clock is ahead of the server's, so that the caller tries again later.
 */
export async function renewExpiredInvite(id: string, expiredToken: string, invite: CampaignInvite): Promise<boolean> {
  try {
    return await runTransaction(getDb(), async (transaction) => {
      const snap = await transaction.get(campaignRef(id))
      const current = snap.exists() ? parseCampaign(snap.id, snap.data()) : null
      // null: deleted, so there is nothing to replace
      if (current == null || current.invite.token !== expiredToken) return true
      if (!inviteExpired(current.invite, Date.now())) return false
      transaction.update(
        campaignRef(id),
        new FieldPath('invite'), { token: invite.token, createdAt: serverTimestamp() },
        new FieldPath('updatedAt'), serverTimestamp(),
      )
      return true
    })
  } catch (error) {
    if (!isRefusal(error)) console.error('Failed to renew campaign invite:', id, error)
    return false
  }
}

/** A member leaving, or the owner removing them. Resolves only once the server has answered. */
export async function removeMember(id: string, userId: string): Promise<boolean> {
  try {
    await updateDoc(
      campaignRef(id),
      new FieldPath('memberIds'), arrayRemove(userId),
      new FieldPath('members', userId), deleteField(),
      new FieldPath('updatedAt'), serverTimestamp(),
    )
    return true
  } catch (error) {
    console.error('Failed to remove campaign member:', id, userId, error)
    return false
  }
}

/** Only a member's own name, copied from their display name: the rules refuse a change to anyone else's. */
export async function renameMember(id: string, userId: string, displayName: string): Promise<boolean> {
  // The public copy has no members
  return updateCampaign(id, [{ path: ['members', userId, 'displayName'], value: displayName }], { isPublic: false })
}

/**
 * Only a member's own pronouns, copied from their profile: the rules refuse a change to anyone else's. Null removes
 * them.
 */
export async function setMemberPronouns(id: string, userId: string, pronouns: string | null): Promise<boolean> {
  const path = ['members', userId, 'pronouns']
  // The public copy has no members
  return updateCampaign(id, [pronouns == null ? { path, remove: true } : { path, value: pronouns }], { isPublic: false })
}

/** Firestore refuses a batch of more writes than this. */
const BATCH_LIMIT = 500

/**
 * Deletes the sessions and any public copy with the campaign, the campaign last: once it is gone, the rules let nobody
 * delete what is left. The public copy always goes in the campaign's batch, so that a shared campaign never outlives
 * its copy. When the sessions fit in that batch too, a failure leaves everything in place. More go in batches before
 * it, and a failure part way leaves the campaign, so that deleting it again finishes the job.
 */
export async function deleteCampaign(id: string): Promise<boolean> {
  try {
    const sessions = (await getDocs(sessionsRef(id))).docs.map((session) => session.ref)
    const last = [publicCampaignRef(id), campaignRef(id)]
    const batches = []
    if (sessions.length + last.length <= BATCH_LIMIT) {
      batches.push([...sessions, ...last])
    } else {
      for (let start = 0; start < sessions.length; start += BATCH_LIMIT) batches.push(sessions.slice(start, start + BATCH_LIMIT))
      batches.push(last)
    }
    for (const refs of batches) {
      const batch = writeBatch(getDb())
      refs.forEach((ref) => batch.delete(ref))
      await batch.commit()
    }
    return true
  } catch (error) {
    console.error('Failed to delete campaign:', id, error)
    return false
  }
}

/** Newest first: by date, then by when each was added, those from before that was kept first. */
export function subscribeToSessions(campaignId: string, callback: (sessions: CampaignSession[]) => void): () => void {
  try {
    return onSnapshot(
      sessionsRef(campaignId),
      (snap) => {
        const sessions: { session: CampaignSession; createdAt: number }[] = []
        snap.forEach((item) => {
          // estimate: a session just added here has no server time yet, and would otherwise sort as the oldest
          const data = item.data({ serverTimestamps: 'estimate' })
          sessions.push({ session: parseCampaignSession(item.id, data), createdAt: millis(data.createdAt) ?? 0 })
        })
        sessions.sort((a, b) => b.session.date.localeCompare(a.session.date) || b.createdAt - a.createdAt)
        callback(sessions.map(({ session }) => session))
      },
      (error) => console.error('Failed to read session notes:', campaignId, error),
    )
  } catch (error) {
    console.error('Failed to read session notes:', campaignId, error)
    return () => {}
  }
}

export async function createSession(campaignId: string, session: CampaignSession): Promise<boolean> {
  try {
    const fields = Object.entries(storable(session) as object).filter(([key]) => key !== 'id')
    await setDoc(doc(sessionsRef(campaignId), session.id), {
      ...Object.fromEntries(fields),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return true
  } catch (error) {
    console.error('Failed to add session notes:', campaignId, session.id, error)
    return false
  }
}

/**
 * Fields left out keep their saved values. Refused once the session has been deleted, so that an edit saved late,
 * as when another player deletes it mid-edit, never brings it back.
 */
export async function saveSession(
  campaignId: string,
  sessionId: string,
  fields: Partial<Omit<CampaignSession, 'id'>>,
): Promise<boolean> {
  return updateSession(campaignId, sessionId, storable(fields) as object)
}

/** A session's lists of plain values. */
export type SessionListField = 'tags' | 'npcIds' | 'locationIds' | 'groupIds'

export type SessionListChange = { addToList: string[] } | { removeFromList: string[] }

/**
 * Adds values to one of a session's lists, or takes them from it, leaving the rest of the list as saved: two
 * players changing it at once both keep their changes. Refused, as saveSession is, once the session is deleted.
 */
export async function changeSessionList(
  campaignId: string,
  sessionId: string,
  field: SessionListField,
  change: SessionListChange,
): Promise<boolean> {
  const value = 'addToList' in change ? arrayUnion(...change.addToList) : arrayRemove(...change.removeFromList)
  return updateSession(campaignId, sessionId, { [field]: value })
}

async function updateSession(campaignId: string, sessionId: string, data: object): Promise<boolean> {
  try {
    await updateDoc(doc(sessionsRef(campaignId), sessionId), { ...data, updatedAt: serverTimestamp() })
    return true
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code !== 'not-found') { // unknown: a rejected promise can carry any value
      console.error('Failed to save session notes:', campaignId, sessionId, error)
    }
    return false
  }
}

export async function deleteSession(campaignId: string, sessionId: string): Promise<boolean> {
  try {
    await deleteDoc(doc(sessionsRef(campaignId), sessionId))
    return true
  } catch (error) {
    console.error('Failed to delete session notes:', campaignId, sessionId, error)
    return false
  }
}
