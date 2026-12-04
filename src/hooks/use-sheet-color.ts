import { createEffect, onCleanup, type Accessor } from "solid-js"

import { sheetColorAttributes } from "@/lib/sheet-color"

/** Set on <body>, so that the popups portaled there show it too. */
export function useSheetColor(hex: Accessor<string | undefined>) {
  createEffect(() => {
    const attrs = sheetColorAttributes(hex())
    if (attrs.style == null) return
    const body = document.body
    body.setAttribute("data-sheet-color", "")
    for (const [name, value] of Object.entries(attrs.style)) body.style.setProperty(name, value)
    onCleanup(() => {
      body.removeAttribute("data-sheet-color")
      for (const name of Object.keys(attrs.style!)) body.style.removeProperty(name)
    })
  })
}
