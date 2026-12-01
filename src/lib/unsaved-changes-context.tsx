import { createContext, createSignal, onCleanup, useContext, type Accessor, type JSX } from "solid-js"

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
   * Adds a field holding typed text that is not in its form yet (ChipListEditor's "+ Add" input),
   * for as long as the calling component lives. Saving first puts the text into its form, so the
   * form's save takes it along; discarding clears it.
   */
  registerPendingInput: (input: UnsavedChangesSource) => void
  /**
   * Runs `proceed` at once if no source has changes. Otherwise asks the player first (see
   * `isAsking`), and runs it once they have saved or discarded the changes, not if they cancel.
   */
  confirm: (proceed: () => void) => void
  /**
   * Asks the player first, as `confirm` does, if any source has changes, and says whether it did.
   * With none, it does not run `proceed`: for a step already under way (a navigation), which goes
   * on by itself unless it is held back.
   */
  askIfChanged: (proceed: () => void) => boolean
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

/**
 * The sheet's guard over its modules' unsaved changes. While it lives, it also has the browser ask
 * before the page is reloaded, closed or left for another site with changes unsaved: the browser
 * allows only its own prompt there, which can't offer to save them.
 */
export function createUnsavedChangesGuard(): UnsavedChangesGuard {
  const sources = new Set<UnsavedChangesSource>()
  const pendingInputs = new Set<UnsavedChangesSource>()
  const [isAsking, setIsAsking] = createSignal(false)
  // What waits on the player's answer, and where focus was when they were asked. null: nothing waits.
  let waiting: { proceed: () => void; returnFocusTo: Element | null } | null = null
  let answered: UnsavedChangesChoice = "cancel"

  const changedSources = () => [...sources].filter((source) => source.hasChanges())
  const changedInputs = () => [...pendingInputs].filter((input) => input.hasChanges())

  /** Whether any source has changes, once the field being typed in (if any) has let go of them. */
  const hasChanges = () => {
    const focused = document.activeElement
    // Some fields put what was typed into their form only when they lose focus (NumericInput), and
    // a mouse selects a tab on pointer down, before they have lost it: so they lose it here first
    if (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) focused.blur()
    return changedInputs().length > 0 || changedSources().length > 0
  }

  const askIfChanged = (proceed: () => void): boolean => {
    // Already asking (the browser's Back pressed meanwhile): held back, and the question stands
    if (isAsking()) return true
    const focused = document.activeElement
    if (!hasChanges()) return false
    waiting = { proceed, returnFocusTo: focused }
    answered = "cancel"
    setIsAsking(true)
    return true
  }

  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    if (hasChanges()) event.preventDefault()
  }
  window.addEventListener("beforeunload", onBeforeUnload)
  onCleanup(() => window.removeEventListener("beforeunload", onBeforeUnload))

  return {
    register(source) {
      sources.add(source)
      onCleanup(() => sources.delete(source))
    },
    registerPendingInput(input) {
      pendingInputs.add(input)
      onCleanup(() => pendingInputs.delete(input))
    },
    confirm(proceed) {
      if (!askIfChanged(proceed)) proceed()
    },
    askIfChanged,
    isAsking,
    answer(choice) {
      if (!isAsking()) return
      answered = choice
      // Typed text goes into its form first, then the forms are saved one after another, each onto
      // the character as the one before left it
      if (choice === "save") {
        changedInputs().forEach((input) => input.save())
        changedSources().forEach((source) => source.save())
      }
      if (choice === "discard") {
        changedInputs().forEach((input) => input.discard())
        changedSources().forEach((source) => source.discard())
      }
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
  registerPendingInput: () => {},
  confirm: (proceed) => proceed(),
  askIfChanged: () => false,
  isAsking: () => false,
  answer: () => {},
  finish: () => {},
}

const UnsavedChangesContext = createContext<UnsavedChangesGuard>(NO_GUARD)

export const UnsavedChangesProvider = UnsavedChangesContext.Provider

/**
 * Takes what it holds out of the sheet's guard: a modal's form, which the modal saves itself, and
 * which the guard could not save (see ModalContent).
 */
export const OutsideUnsavedChangesGuard = (props: { children?: JSX.Element }) => (
  <UnsavedChangesContext.Provider value={NO_GUARD}>{props.children}</UnsavedChangesContext.Provider>
)

export const useUnsavedChanges = (): UnsavedChangesGuard => useContext(UnsavedChangesContext)
