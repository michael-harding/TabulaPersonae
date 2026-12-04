import { toast } from "@/hooks/use-toast"

import type { Character } from "./character-types"

interface FailureMessage {
  title: string
  description: string
}

/**
 * Storage functions resolve `false` on failure instead of throwing, so each caller has to check the result
 * for the user to hear about it.
 * Do not await this before updating the screen or navigating: offline, the promise settles only once the
 * server has answered.
 */
export async function notifyIfFailed(result: Promise<boolean>, message: FailureMessage): Promise<boolean> {
  // unknown: a rejected promise can carry any value
  const succeeded = await result.catch((error: unknown) => {
    console.error(`${message.title}:`, error)
    return false
  })
  if (!succeeded) toast({ ...message, variant: "destructive" })
  return succeeded
}

interface ImportedCharacters {
  imported: Character[]
  /** Like notifyIfFailed, not to be awaited before navigating. */
  saved: Promise<boolean>
}

/**
 * Each gets a new id, so that importing never overwrites an existing character. They are given the most
 * recently saved first, so the last is saved first to keep that order.
 */
export function saveImportedCharacters(
  characters: Character[],
  saveCharacter: (character: Character) => Promise<boolean>,
): ImportedCharacters {
  const imported = characters.map((character) => ({ ...character, id: crypto.randomUUID() }))
  const allSaved = Promise.all([...imported].reverse().map((character) => saveCharacter(character)))
    .then((results) => results.every(Boolean))
  const description = imported.length === 1
    ? `${imported[0].name || "The imported character"} could not be saved.`
    : "One or more of the imported characters could not be saved."
  return { imported, saved: notifyIfFailed(allSaved, { title: "Import not saved", description }) }
}
