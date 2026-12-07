import { createEffect, createMemo, createSignal, on, untrack, type Accessor } from "solid-js"

import type { Character } from "@/lib/character-types"
import { applyChanges, isSameFormValue, pickFields } from "@/lib/changes"
import { useUnsavedChanges } from "@/lib/unsaved-changes-context"
import { useFormValidation, type ValidationIssue } from "@/hooks/use-form-validation"

/** What a module edits: a character, or a campaign. */
export interface Editable {
  id: string
}

export interface UseModuleEditArgs<D extends Partial<T>, T extends Editable = Character> {
  source: Accessor<T>
  /** The fields the form shows, with defaults filled in. */
  toDraft: (source: T) => D
  /** What Save writes for the draft. Defaults to the draft itself. */
  resolve?: (draft: D) => Partial<T>
  /**
   * The draft's problems, in the order of their fields (see useFormValidation). Every save checks them first,
   * the one the unsaved-changes question makes too.
   */
  check?: (draft: D) => (ValidationIssue | undefined | false | null)[]
  /** Given the whole of what was edited, with the changes applied. */
  onUpdate: (source: T) => void
}

// A store's objects are live and would show later changes. The data is plain JSON, so a round trip copies
// all of it.
const snapshot = <F extends object>(fields: F): F => JSON.parse(JSON.stringify(fields)) as F

/**
 * The character (or campaign) can change while a form is open: other forms, a rest, controls that save at
 * once, other players. So Save writes only the values that differ from when editing began, field by field,
 * onto it as it is now.
 * The form has unsaved changes only when the draft differs both from when editing began and from the
 * character as it is now: a change made in both places isn't lost by leaving.
 */
export function useModuleEdit<D extends Partial<T>, T extends Editable = Character>(args: UseModuleEditArgs<D, T>) {
  const resolve = args.resolve ?? ((draft: D) => draft)
  const [isEditing, setIsEditing] = createSignal(false)
  const [draft, setDraft] = createSignal<D>(untrack(() => args.toDraft(args.source())))
  // What Save compares against: the stored values when editing began, or as last saved
  let saved: Partial<T> = {}
  // What the unsaved-changes check compares against. A copy, because toDraft can hand out the store's own
  // live objects.
  let unchangedDraft: D = snapshot(untrack(draft))

  const validation = useFormValidation(() => args.check?.(draft()) ?? [])

  const merged = createMemo((): T => (isEditing() ? { ...args.source(), ...draft() } : args.source()))

  const reset = () => untrack(() => {
    const source = args.source()
    const next = args.toDraft(source)
    setDraft(() => next)
    unchangedDraft = snapshot(next)
    saved = snapshot(pickFields(source, Object.keys(next) as (keyof T)[]))
    validation.reset()
  })

  // The sheet swaps characters in place, so in-progress edits must not carry over to the next one
  createEffect(on(() => args.source().id, reset, { defer: true }))

  const start = () => { reset(); setIsEditing(true) }

  /** Returns whether it saved. */
  const commit = (): boolean => untrack(() => {
    if (!validation.validate()) return false
    const next = resolve(draft())
    args.onUpdate(applyChanges(args.source(), saved, next))
    saved = snapshot(next)
    unchangedDraft = snapshot(draft())
    return true
  })

  const save = () => { if (commit()) setIsEditing(false) }

  const cancel = () => { setIsEditing(false); reset() }

  const hasChanges = () => untrack(() =>
    isEditing()
    && !isSameFormValue(draft(), unchangedDraft)
    && !isSameFormValue(draft(), args.toDraft(args.source())))

  /** For values saved some other way (a level up), so that they don't count as unsaved changes. */
  const showSaved = (fields: Partial<D>) => untrack(() => {
    setDraft((prev) => ({ ...prev, ...fields }))
    unchangedDraft = { ...unchangedDraft, ...snapshot(fields) }
    saved = { ...saved, ...snapshot(pickFields(args.source(), Object.keys(fields) as (keyof T)[])) }
  })

  useUnsavedChanges().register({
    hasChanges,
    // Checked without showing the errors: the question is still open, and would keep focus from them
    save: () => {
      if (!untrack(validation.valid)) return false
      save()
      return true
    },
    discard: cancel,
    showWhyNotSaved: () => { validation.validate() },
  })

  return { isEditing, draft, setDraft, merged, validation, start, commit, save, cancel, hasChanges, showSaved }
}
