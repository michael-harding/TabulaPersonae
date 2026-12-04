import { createEffect, onCleanup, type Accessor } from "solid-js"

export const APP_TITLE = "TabulaPersonae"

/** Restores the app name on unmount, so that a route that sets no title doesn't keep the old one. */
export function useDocumentTitle(name: Accessor<string | null | undefined>) {
  createEffect(() => {
    const value = name()
    document.title = value ? `${value} | ${APP_TITLE}` : APP_TITLE
  })
  onCleanup(() => {
    document.title = APP_TITLE
  })
}
