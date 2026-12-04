import { createEffect, onCleanup, type Accessor } from "solid-js"

import { sheetBackground } from "@/lib/sheet-background"
import { setSheetTone } from "@/lib/theme"

/** Set on <body>, so that the popups portaled there show it too. */
export function useSheetBackground(hex: Accessor<string | undefined>) {
  createEffect(() => {
    const background = sheetBackground(hex())
    if (background == null) return
    const body = document.body
    for (const [name, value] of Object.entries(background.style)) body.style.setProperty(name, value)
    setSheetTone(background.tone)
    onCleanup(() => {
      for (const name of Object.keys(background.style)) body.style.removeProperty(name)
      setSheetTone(null)
    })
  })
}
