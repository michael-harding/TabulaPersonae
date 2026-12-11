import { createSignal, onCleanup, type Accessor } from "solid-js"

export type AutosaveStatus = "idle" | "pending" | "saving" | "saved" | "error"

export interface Autosave {
  /** Call on every edit: saves once the edits pause for the delay. */
  schedule: () => void
  /** Saves a pending edit now. */
  flush: () => Promise<void>
  status: Accessor<AutosaveStatus>
}

export interface AutosaveOptions {
  /** Saves the current values, resolving whether they were saved. */
  save: () => Promise<boolean>
  delayMs?: number
}

const DEFAULT_DELAY_MS = 1500

/**
 * Saves after a pause in editing. A pending edit is also saved when the page is hidden or closed, when the
 * component goes away, and when the browser goes offline: Firestore then keeps it until the connection is back,
 * so it isn't lost when the page locks its editing.
 */
export function useAutosave(options: AutosaveOptions): Autosave {
  const delayMs = options.delayMs ?? DEFAULT_DELAY_MS
  const [status, setStatus] = createSignal<AutosaveStatus>("idle")
  let timer: ReturnType<typeof setTimeout> | null = null // null: no save scheduled
  let dirty = false
  let saving: Promise<void> | null = null // null: no save running

  const clearTimer = () => {
    if (timer != null) clearTimeout(timer)
    timer = null
  }

  const flush = async (): Promise<void> => {
    clearTimer()
    // One save at a time: edits made meanwhile are saved by the next
    if (saving != null) {
      await saving
      if (dirty) return flush()
      return
    }
    if (!dirty) return
    dirty = false
    setStatus("saving")
    saving = options.save()
      .catch((error: unknown) => { // unknown: a rejected promise can carry any value
        console.error("Autosave failed:", error)
        return false
      })
      .then((saved) => {
        saving = null
        if (dirty) setStatus("pending")
        else setStatus(saved ? "saved" : "error")
      })
    await saving
  }

  const schedule = () => {
    dirty = true
    setStatus("pending")
    clearTimer()
    timer = setTimeout(() => void flush(), delayMs)
  }

  const flushNow = () => void flush()
  window.addEventListener("pagehide", flushNow)
  window.addEventListener("offline", flushNow)
  onCleanup(() => {
    window.removeEventListener("pagehide", flushNow)
    window.removeEventListener("offline", flushNow)
    flushNow()
  })

  return { schedule, flush, status }
}
