import { onCleanup, onMount } from "solid-js"

import { preloadMarkdownEditor } from "@/components/ui/markdown-editor"

/**
 * For a page whose Markdown fields can be edited: loads the editor once the page is idle. Otherwise the first field
 * opened shows its text without taking typing or formatting until the editor has downloaded.
 */
export function usePreloadMarkdownEditor() {
  onMount(() => {
    // Not every browser has requestIdleCallback
    if ("requestIdleCallback" in window) {
      const handle = requestIdleCallback(() => void preloadMarkdownEditor())
      onCleanup(() => cancelIdleCallback(handle))
    } else {
      const handle = setTimeout(() => void preloadMarkdownEditor())
      onCleanup(() => clearTimeout(handle))
    }
  })
}
