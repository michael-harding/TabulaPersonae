import { createContext, createSignal, onCleanup, useContext, type Accessor, type JSX } from "solid-js"

export interface UnsavedChangesSource {
  hasChanges: () => boolean
  /** False when the form's own checks stop the save: the player then stays, to fix what they found. */
  save: () => boolean
  discard: () => void
  /** Called after a refused save, once the question has closed and focus is free to move to the problems. */
  showWhyNotSaved: () => void
}

/** Text typed but not in its form yet, which saving puts into its form. */
export interface UnsavedPendingInput {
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
  registerPendingInput: (input: UnsavedPendingInput) => void
  /** Puts the typed text into its forms: for a form about to save itself. */
  savePendingInputs: () => void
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
  const pendingInputs = new Set<UnsavedPendingInput>()
  const [isAsking, setIsAsking] = createSignal(false)
  // Null: nothing is waiting on the player's answer
  let waiting: { proceed: () => void; returnFocusTo: Element | null } | null = null
  let answered: UnsavedChangesChoice = "cancel"
  let refusedToSave: UnsavedChangesSource[] = []

  const changedSources = () => [...sources].filter((source) => source.hasChanges())
  const changedInputs = () => [...pendingInputs].filter((input) => input.hasChanges())
  const savePendingInputs = () => changedInputs().forEach((input) => input.save())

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
    refusedToSave = []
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
    savePendingInputs,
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
        savePendingInputs()
        refusedToSave = changedSources().filter((source) => !source.save())
        if (refusedToSave.length > 0) answered = "cancel"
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
      const refused = refusedToSave
      refusedToSave = []
      if (refused.length > 0) {
        refused.forEach((source) => source.showWhyNotSaved())
        return
      }
      if (returnFocusTo instanceof HTMLElement && returnFocusTo.isConnected) returnFocusTo.focus()
      if (answered !== "cancel") proceed()
    },
  }
}

// Off a character sheet (the public sheet, a module rendered on its own) nothing is held back
const NO_GUARD: UnsavedChangesGuard = {
  register: () => {},
  registerPendingInput: () => {},
  savePendingInputs: () => {},
  confirm: (proceed) => proceed(),
  askIfChanged: () => false,
  isAsking: () => false,
  answer: () => {},
  finish: () => {},
}

const UnsavedChangesContext = createContext<UnsavedChangesGuard>(NO_GUARD)

export const UnsavedChangesProvider = UnsavedChangesContext.Provider

/**
 * For a modal's form, which the modal saves itself and the sheet's guard could not (see ModalContent). It holds
 * nothing back: its savePendingInputs is for the modal's own save, so that typed text isn't lost there.
 */
export function ModalUnsavedChangesGuard(props: { children?: JSX.Element }) {
  const pendingInputs = new Set<UnsavedPendingInput>()
  const guard: UnsavedChangesGuard = {
    ...NO_GUARD,
    registerPendingInput(input) {
      pendingInputs.add(input)
      onCleanup(() => pendingInputs.delete(input))
    },
    savePendingInputs() {
      for (const input of pendingInputs) if (input.hasChanges()) input.save()
    },
  }
  return <UnsavedChangesContext.Provider value={guard}>{props.children}</UnsavedChangesContext.Provider>
}

export const useUnsavedChanges = (): UnsavedChangesGuard => useContext(UnsavedChangesContext)
