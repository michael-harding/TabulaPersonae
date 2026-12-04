import { createContext, createSignal, onCleanup, useContext, type Accessor, type JSX } from "solid-js"

export interface UnsavedChangesSource {
  hasChanges: () => boolean
  save: () => void
  discard: () => void
}

export type UnsavedChangesChoice = "save" | "discard" | "cancel"

export interface UnsavedChangesGuard {
  /** Lasts as long as the calling component. */
  register: (source: UnsavedChangesSource) => void
  /**
   * For text typed but not in its form yet (ChipListEditor's "+ Add" input). Saving puts it into its form
   * first, so that the form's save takes it along.
   */
  registerPendingInput: (input: UnsavedChangesSource) => void
  /** Runs `proceed` at once if nothing has changes, otherwise once the player has saved or discarded them. */
  confirm: (proceed: () => void) => void
  /**
   * Like `confirm`, but doesn't run `proceed` when nothing has changes: for a navigation already under way,
   * which goes on by itself. Returns whether the player was asked.
   */
  askIfChanged: (proceed: () => void) => boolean
  isAsking: Accessor<boolean>
  answer: (choice: UnsavedChangesChoice) => void
  /**
   * Call once the question has closed and handed focus back: only then can a step that opens a dialog take
   * focus from there.
   */
  finish: () => void
}

/**
 * Also has the browser ask before a reload or close. Browsers allow only their own prompt there, which can't
 * offer to save.
 */
export function createUnsavedChangesGuard(): UnsavedChangesGuard {
  const sources = new Set<UnsavedChangesSource>()
  const pendingInputs = new Set<UnsavedChangesSource>()
  const [isAsking, setIsAsking] = createSignal(false)
  // Null: nothing is waiting on the player's answer
  let waiting: { proceed: () => void; returnFocusTo: Element | null } | null = null
  let answered: UnsavedChangesChoice = "cancel"

  const changedSources = () => [...sources].filter((source) => source.hasChanges())
  const changedInputs = () => [...pendingInputs].filter((input) => input.hasChanges())

  const hasChanges = () => {
    const focused = document.activeElement
    // NumericInput puts what was typed into its form only on blur, and a mouse selects a tab on pointer
    // down, before that
    if (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) focused.blur()
    return changedInputs().length > 0 || changedSources().length > 0
  }

  const askIfChanged = (proceed: () => void): boolean => {
    // Already asking (the browser's Back pressed meanwhile): the question stands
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
      // Typed text goes into its form first, so that the form's save takes it along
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

/** For a modal's form, which the modal saves itself and the guard could not (see ModalContent). */
export const OutsideUnsavedChangesGuard = (props: { children?: JSX.Element }) => (
  <UnsavedChangesContext.Provider value={NO_GUARD}>{props.children}</UnsavedChangesContext.Provider>
)

export const useUnsavedChanges = (): UnsavedChangesGuard => useContext(UnsavedChangesContext)
