import { createContext, createSignal, onCleanup, useContext, type Accessor } from "solid-js"

/** Something on the page whose changes can be held back until the player saves them: a module's edit form. */
export interface UnsavedChangesSource {
  hasChanges: () => boolean
  save: () => void
  discard: () => void
}

export type UnsavedChangesChoice = "save" | "discard" | "cancel"

export interface UnsavedChangesGuard {
  /** Adds a source for as long as the calling component lives. */
  register: (source: UnsavedChangesSource) => void
  /**
   * Runs `proceed` at once if no source has changes. Otherwise asks the player first (see
   * `isAsking`), and runs it once they have saved or discarded the changes, not if they cancel.
   */
  confirm: (proceed: () => void) => void
  /** Whether the player is being asked what to do with their changes. */
  isAsking: Accessor<boolean>
  /** The player's answer: saves or discards every source's changes, or leaves them be. */
  answer: (choice: UnsavedChangesChoice) => void
  /**
   * Runs what was waiting on the answer, once the question has gone: focus goes back to where it
   * was when the player was asked, and only then can a step that opens a dialog take it from there.
   */
  finish: () => void
}

export function createUnsavedChangesGuard(): UnsavedChangesGuard {
  const sources = new Set<UnsavedChangesSource>()
  const [isAsking, setIsAsking] = createSignal(false)
  // What waits on the player's answer, and where focus was when they were asked. null: nothing waits.
  let waiting: { proceed: () => void; returnFocusTo: Element | null } | null = null
  let answered: UnsavedChangesChoice = "cancel"

  const changedSources = () => [...sources].filter((source) => source.hasChanges())

  return {
    register(source) {
      sources.add(source)
      onCleanup(() => sources.delete(source))
    },
    confirm(proceed) {
      const focused = document.activeElement
      // Some fields put what was typed into their form only when they lose focus (NumericInput), and
      // a mouse selects a tab on pointer down, before they have lost it: so they lose it here first
      if (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) focused.blur()
      if (changedSources().length === 0) {
        proceed()
        return
      }
      waiting = { proceed, returnFocusTo: focused }
      answered = "cancel"
      setIsAsking(true)
    },
    isAsking,
    answer(choice) {
      if (!isAsking()) return
      answered = choice
      // Saved one after another, each onto the character as the one before left it
      if (choice === "save") changedSources().forEach((source) => source.save())
      if (choice === "discard") changedSources().forEach((source) => source.discard())
      setIsAsking(false)
    },
    finish() {
      if (waiting == null) return
      const { proceed, returnFocusTo } = waiting
      waiting = null
      if (returnFocusTo instanceof HTMLElement && returnFocusTo.isConnected) returnFocusTo.focus()
      if (answered !== "cancel") proceed()
    },
  }
}

// Off a character sheet (the public sheet, a module rendered on its own) nothing is held back
const NO_GUARD: UnsavedChangesGuard = {
  register: () => {},
  confirm: (proceed) => proceed(),
  isAsking: () => false,
  answer: () => {},
  finish: () => {},
}

const UnsavedChangesContext = createContext<UnsavedChangesGuard>(NO_GUARD)

export const UnsavedChangesProvider = UnsavedChangesContext.Provider

export const useUnsavedChanges = (): UnsavedChangesGuard => useContext(UnsavedChangesContext)
