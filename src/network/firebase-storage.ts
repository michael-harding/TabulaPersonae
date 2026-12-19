import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDocs,
  getDocsFromCache,
  getDocsFromServer,
  getDoc,
  getDocFromCache,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  FieldPath,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  orderBy,
  Timestamp,
  waitForPendingWrites,
  writeBatch,
  type DocumentReference
} from 'firebase/firestore';

import { parseCampaignOpenedTimes, parseHiddenCampaignIds } from '@/lib/campaign-types';
import type { Character } from '@/lib/character-types';
import { migrateCharacter } from '@/lib/character-migrations';
import { parseTabConfig } from '@/lib/tab-config-types';
import type { UserTabConfig } from '@/lib/tab-config-types';
import { parseUserProfile } from '@/lib/user-profile-types';
import type { UserProfile } from '@/lib/user-profile-types';

import { getDb } from './firebase';

const CHARACTERS_COLLECTION = 'characters';

// The top-level fields each character's document held when this client last read or wrote it.
// A save uses it to tell a field the user has cleared since (delete it) from one this client has
// never seen — set by another device or a newer app version — which must be left alone.
const knownFields = new Map<string, Set<string>>();

// Written only by setCharacterCampaignLink, never by a save, which would put back what an older copy held
const SEPARATELY_WRITTEN_FIELDS = ['campaignIds'];

let lastUpdatedAt = 0

// Characters saved together (an import, a sign-in's upload) can share a millisecond, which would leave their
// order in the character list to chance
function nextUpdatedAt(): Timestamp {
  lastUpdatedAt = Math.max(Date.now(), lastUpdatedAt + 1)
  return Timestamp.fromMillis(lastUpdatedAt)
}

export async function saveCharacterToFirebase(character: Character, userId: string): Promise<boolean> {
  try {
    const rawData = { ...character, userId };
    // Firestore rejects undefined values, which the JSON round trip drops. updatedAt is set afterwards, as
    // the round trip would turn the Timestamp into a plain object.
    const characterData = JSON.parse(JSON.stringify(rawData));
    for (const field of SEPARATELY_WRITTEN_FIELDS) delete characterData[field];
    characterData.updatedAt = nextUpdatedAt();

    if (character.id) {
      const characterRef = doc(getDb(), CHARACTERS_COLLECTION, character.id);
      const written = Object.keys(characterData);
      const previous = knownFields.get(character.id) ?? new Set<string>();
      // The JSON round-trip above drops cleared (undefined) fields, so they have to be deleted
      // explicitly or their old values would stay in Firestore.
      const cleared = [...previous].filter((field) => !(field in characterData) && !SEPARATELY_WRITTEN_FIELDS.includes(field));
      for (const field of cleared) characterData[field] = deleteField();

      // Recorded before the write settles: offline it stays pending until the server answers,
      // and a save made meanwhile must already count these fields as present.
      knownFields.set(character.id, new Set(written));
      try {
        // A mask of top-level fields rather than `merge: true` or a plain overwrite: each listed
        // field is replaced whole (`merge` deep-merges nested maps, keeping keys removed from
        // them), and fields not listed are untouched (an overwrite would drop them). FieldPath
        // keeps a field name containing a dot from being read as a nested path.
        await setDoc(characterRef, characterData, {
          mergeFields: [...written, ...cleared].map((field) => new FieldPath(field)),
        });
      } catch (error) {
        // The deletes may not have been applied, so keep those fields on record to retry. The record is read
        // afresh, because a save made since may have added to it.
        const current = knownFields.get(character.id) ?? [];
        knownFields.set(character.id, new Set([...current, ...previous, ...written]));
        throw error;
      }
    } else {
      const newCharacterData = {
        ...characterData,
        id: '',
      };
      const docRef = await addDoc(collection(getDb(), CHARACTERS_COLLECTION), newCharacterData);
      character.id = docRef.id;
      knownFields.set(docRef.id, new Set(Object.keys(newCharacterData)));
    }

    return true;
  } catch (error) {
    console.error('Failed to save character to Firebase:', error);
    return false;
  }
}

export async function getCharactersFromFirebase(userId: string): Promise<Character[]> {
  try {
    const q = query(
      collection(getDb(), CHARACTERS_COLLECTION),
      where('userId', '==', userId),
      orderBy('updatedAt', 'desc')
    );

    const querySnapshot = navigator.onLine
      ? await getDocs(q)
      : await getDocsFromCache(q);
    const characters: Character[] = [];

    querySnapshot.forEach((doc) => {
      const data = doc.data();
      knownFields.set(doc.id, new Set(Object.keys(data)));
      characters.push(migrateCharacter({
        ...data,
        id: doc.id,
      }));
    });

    return characters;
  } catch (error) {
    console.error('Failed to get characters from Firebase:', error);
    return [];
  }
}

export async function getCharacterFromFirebase(id: string, userId: string): Promise<Character | null> {
  try {
    const characterRef = doc(getDb(), CHARACTERS_COLLECTION, id);
    const characterSnap = navigator.onLine
      ? await getDoc(characterRef)
      : await getDocFromCache(characterRef);

    if (characterSnap.exists()) {
      const data = characterSnap.data();

      if (data.userId !== userId) {
        return null;
      }

      knownFields.set(characterSnap.id, new Set(Object.keys(data)));
      return migrateCharacter({
        ...data,
        id: characterSnap.id,
      });
    }

    return null;
  } catch (error) {
    console.error('Failed to get character from Firebase:', error);
    return null;
  }
}

export type CharacterSyncSnapshot = {
  hasPendingWrites: boolean
  updatedAt: Date | null
}

const lastSyncedKey = (id: string) => `dnd-last-synced-${id}`

export function subscribeToCharacter(
  id: string,
  userId: string,
  callback: (snap: CharacterSyncSnapshot | null) => void
): () => void {
  // Seed from localStorage so confirmed sync time survives offline reloads
  const stored = localStorage.getItem(lastSyncedKey(id))
  let lastConfirmedAt: Date | null = stored ? new Date(stored) : null

  const characterRef = doc(getDb(), CHARACTERS_COLLECTION, id)
  return onSnapshot(
    characterRef,
    { includeMetadataChanges: true },
    (snap) => {
      if (!snap.exists() || snap.data().userId !== userId) {
        callback(null)
        return
      }
      const raw = snap.data().updatedAt
      let updatedAt: Date | null = null
      if (raw instanceof Timestamp) {
        updatedAt = raw.toDate()
      } else if (raw?.seconds != null) {
        // Legacy: JSON-serialised Timestamp stored as a plain { seconds, nanoseconds } map
        updatedAt = new Timestamp(raw.seconds, raw.nanoseconds ?? 0).toDate()
      }
      if (!snap.metadata.hasPendingWrites) {
        lastConfirmedAt = updatedAt
        if (lastConfirmedAt) {
          localStorage.setItem(lastSyncedKey(id), lastConfirmedAt.toISOString())
        }
      }
      callback({
        hasPendingWrites: snap.metadata.hasPendingWrites,
        updatedAt: lastConfirmedAt,
      })
    }
  )
}

export async function getPublicCharacterFromFirebase(id: string): Promise<Character | null> {
  // Dev-only: seed a public character via localStorage["dnd-public-char-{id}"] to skip Firebase.
  // Set to JSON.stringify(character) to return a character, or "null" to simulate not-found.
  if (import.meta.env.DEV) {
    const seed = localStorage.getItem(`dnd-public-char-${id}`)
    if (seed != null) {
      try {
        const parsed = JSON.parse(seed) as Character | null
        if (parsed && !parsed.isPublic) return null
        return parsed ? migrateCharacter(parsed) : null
      } catch { /* fall through */ }
    }
  }
  try {
    const characterRef = doc(getDb(), CHARACTERS_COLLECTION, id)
    const characterSnap = navigator.onLine
      ? await getDoc(characterRef)
      : await getDocFromCache(characterRef)
    if (!characterSnap.exists()) return null
    const data = characterSnap.data()
    if (!data.isPublic) return null
    return migrateCharacter({ ...data, id: characterSnap.id })
  } catch (error) {
    console.error('Failed to get public character:', error)
    return null
  }
}

/** Records whether the character has a card linked in the campaign. Only its owner can write it. */
export async function setCharacterCampaignLink(characterId: string, campaignId: string, linked: boolean): Promise<boolean> {
  try {
    const characterRef = doc(getDb(), CHARACTERS_COLLECTION, characterId);
    await updateDoc(characterRef, new FieldPath('campaignIds'), linked ? arrayUnion(campaignId) : arrayRemove(campaignId));
    return true;
  } catch (error) {
    console.error('Failed to record character campaign link:', characterId, campaignId, error);
    return false;
  }
}

export async function deleteCharacterFromFirebase(id: string): Promise<boolean> {
  try {
    const characterRef = doc(getDb(), CHARACTERS_COLLECTION, id);
    await deleteDoc(characterRef);
    knownFields.delete(id);
    return true;
  } catch (error) {
    console.error('Failed to delete character from Firebase:', error);
    return false;
  }
}

/** Firestore refuses a batch of more writes than this. */
const BATCH_LIMIT = 500;

async function deleteInBatches(refs: DocumentReference[]): Promise<void> {
  for (let start = 0; start < refs.length; start += BATCH_LIMIT) {
    const batch = writeBatch(getDb());
    refs.slice(start, start + BATCH_LIMIT).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

/**
 * Every character of the account, listed by the server so that none is missed because the cache lacks it, and
 * without an order, which would leave out any without `updatedAt`. A failure part way leaves the rest, which
 * calling it again deletes. Resolves whether all were deleted.
 */
export async function deleteAllCharactersFromFirebase(userId: string): Promise<boolean> {
  try {
    const snap = await getDocsFromServer(query(collection(getDb(), CHARACTERS_COLLECTION), where('userId', '==', userId)));
    await deleteInBatches(snap.docs.map((character) => character.ref));
    return true;
  } catch (error) {
    console.error('Failed to delete all characters from Firebase:', userId, error);
    return false;
  }
}

const USER_SETTINGS_COLLECTION = 'userSettings';

export async function saveTabConfigToFirebase(config: UserTabConfig, userId: string): Promise<boolean> {
  try {
    const settingsRef = doc(getDb(), USER_SETTINGS_COLLECTION, userId);
    await setDoc(settingsRef, { tabConfig: config }, { merge: true });
    return true;
  } catch (error) {
    console.error('Failed to save tab config to Firebase:', error);
    return false;
  }
}

export async function getTabConfigFromFirebase(userId: string): Promise<UserTabConfig | null> {
  try {
    const settingsRef = doc(getDb(), USER_SETTINGS_COLLECTION, userId);
    const snap = navigator.onLine
      ? await getDoc(settingsRef)
      : await getDocFromCache(settingsRef);
    if (!snap.exists()) return null;
    const data = snap.data();
    const raw = data?.tabConfig;
    return parseTabConfig(raw);
  } catch (error) {
    const fe = error as { code?: string; message?: string }
    // `unavailable` is an offline cache miss — expected, so there is no error to report.
    if (fe?.code !== 'unavailable') {
      console.error('Failed to get tab config from Firebase:', error)
    }
    return null;
  }
}

/**
 * Calls back with the ids of the campaigns the user has hidden, including this device's own changes before the
 * server has confirmed them. Returns the function that stops listening.
 */
export function subscribeToHiddenCampaignIds(userId: string, callback: (campaignIds: string[]) => void): () => void {
  try {
    const settingsRef = doc(getDb(), USER_SETTINGS_COLLECTION, userId);
    return onSnapshot(
      settingsRef,
      // An account that has never saved a setting has no document
      (snap) => callback(parseHiddenCampaignIds(snap.exists() ? snap.data().hiddenCampaignIds : null)),
      (error) => console.error('Failed to read hidden campaigns from Firebase:', error),
    );
  } catch (error) {
    console.error('Failed to read hidden campaigns from Firebase:', error);
    return () => {};
  }
}

/**
 * Resolves whether it was saved. Adds or removes only this id, so that a campaign hidden on another device in the
 * meantime stays hidden.
 */
export async function setCampaignHidden(campaignId: string, hidden: boolean, userId: string): Promise<boolean> {
  try {
    const settingsRef = doc(getDb(), USER_SETTINGS_COLLECTION, userId);
    const change = hidden ? arrayUnion(campaignId) : arrayRemove(campaignId);
    await setDoc(settingsRef, { hiddenCampaignIds: change }, { merge: true });
    return true;
  } catch (error) {
    console.error('Failed to save hidden campaigns to Firebase:', error);
    return false;
  }
}

/**
 * Calls back with when the user last opened each campaign, by id. Returns the function that stops listening.
 */
export function subscribeToCampaignOpenedTimes(userId: string, callback: (openedAt: Record<string, number>) => void): () => void {
  try {
    const settingsRef = doc(getDb(), USER_SETTINGS_COLLECTION, userId);
    return onSnapshot(
      settingsRef,
      // Until the server has set it, this device's own write has no time: the estimate puts it first at once
      (snap) => callback(parseCampaignOpenedTimes(snap.exists() ? snap.data({ serverTimestamps: 'estimate' }).campaignOpenedAt : null)),
      (error) => console.error('Failed to read opened campaigns from Firebase:', error),
    );
  } catch (error) {
    console.error('Failed to read opened campaigns from Firebase:', error);
    return () => {};
  }
}

/** Resolves whether it was saved. Sets only this campaign's time, keeping the others. */
export async function recordCampaignOpened(campaignId: string, userId: string): Promise<boolean> {
  try {
    const settingsRef = doc(getDb(), USER_SETTINGS_COLLECTION, userId);
    await setDoc(settingsRef, { campaignOpenedAt: { [campaignId]: serverTimestamp() } }, { merge: true });
    return true;
  } catch (error) {
    console.error('Failed to save opened campaign to Firebase:', error);
    return false;
  }
}

/** Resolves whether it was saved. Removes only this campaign's time, keeping the others. */
export async function forgetCampaignOpened(campaignId: string, userId: string): Promise<boolean> {
  try {
    const settingsRef = doc(getDb(), USER_SETTINGS_COLLECTION, userId);
    await setDoc(settingsRef, { campaignOpenedAt: { [campaignId]: deleteField() } }, { merge: true });
    return true;
  } catch (error) {
    console.error('Failed to forget opened campaign in Firebase:', error);
    return false;
  }
}

const USER_PROFILES_COLLECTION = 'userProfiles';

/** Writes only the fields given, leaving the others as they are. A null field is removed. */
export async function saveUserProfileToFirebase(changes: Partial<UserProfile>, userId: string): Promise<boolean> {
  try {
    const profileRef = doc(getDb(), USER_PROFILES_COLLECTION, userId);
    const data = Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, value ?? deleteField()]));
    await setDoc(profileRef, data, { merge: true });
    return true;
  } catch (error) {
    console.error('Failed to save user profile to Firebase:', error);
    return false;
  }
}

/** The account's profile and settings, together. Resolves whether they were deleted. */
export async function deleteUserDocumentsFromFirebase(userId: string): Promise<boolean> {
  try {
    const batch = writeBatch(getDb());
    batch.delete(doc(getDb(), USER_PROFILES_COLLECTION, userId));
    batch.delete(doc(getDb(), USER_SETTINGS_COLLECTION, userId));
    await batch.commit();
    return true;
  } catch (error) {
    console.error('Failed to delete user profile and settings from Firebase:', userId, error);
    return false;
  }
}

/**
 * Calls back with each version of the profile, including this device's own writes before the server has
 * confirmed them. `settled` is false only while the answer may still change: a cached "no profile" can be
 * followed by the server's profile. `fromServer` is false for a version read from this device's cache, which
 * may be out of date even when settled. `onError` is called if the profile can't be read at all. Returns the
 * function that stops listening.
 */
export function subscribeToUserProfile(
  userId: string,
  callback: (profile: UserProfile, settled: boolean, fromServer: boolean) => void,
  onError: () => void = () => {},
): () => void {
  try {
    const profileRef = doc(getDb(), USER_PROFILES_COLLECTION, userId);
    return onSnapshot(
      profileRef,
      // Otherwise a cached "no profile" that the server confirms brings no second snapshot, so it never settles
      { includeMetadataChanges: true },
      // An account that has never saved a profile has no document
      (snap) => callback(
        parseUserProfile(snap.exists() ? snap.data() : null),
        snap.exists() || !snap.metadata.fromCache,
        !snap.metadata.fromCache,
      ),
      (error) => {
        console.error('Failed to read user profile from Firebase:', error);
        onError();
      },
    );
  } catch (error) {
    console.error('Failed to read user profile from Firebase:', error);
    onError();
    return () => {};
  }
}

// How long to give writes that are already on their way to the server before calling them unsynced.
const PENDING_WRITES_GRACE_MS = 1500;
// With no connection nothing can arrive; this only leaves time for "there are none" to come back.
const PENDING_WRITES_OFFLINE_GRACE_MS = 100;

/** True when it can't be determined, so that the caller warns. */
export async function hasUnsyncedChanges(): Promise<boolean> {
  try {
    const graceMs = navigator.onLine ? PENDING_WRITES_GRACE_MS : PENDING_WRITES_OFFLINE_GRACE_MS;
    let timer: ReturnType<typeof setTimeout> | undefined; // undefined until the race below starts it
    const stillPending = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(true), graceMs);
    });
    // Resolves at once when nothing is waiting, otherwise when the server has confirmed everything.
    const confirmed = waitForPendingWrites(getDb()).then(() => false);
    return await Promise.race([confirmed, stillPending]).finally(() => clearTimeout(timer));
  } catch (error) {
    console.error('Failed to check for unsynced changes:', error);
    return true;
  }
}
