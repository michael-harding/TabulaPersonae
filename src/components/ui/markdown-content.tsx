import { createEffect, createMemo, onCleanup, type Component } from "solid-js"
import DOMPurify from "dompurify"
import { marked, Renderer } from "marked"

import { cn } from "@/lib/utils"

marked.use({
  breaks: true,
  gfm: true,
  renderer: {
    // The wrapper scrolls a table too wide for its container. Scrolling the table itself would need
    // display: block, which loses its table semantics in some browsers
    table(token) {
      return `<div class="markdown-table">${Renderer.prototype.table.call(this, token)}</div>`
    },
    tablecell(token) {
      return Renderer.prototype.tablecell.call(this, token).replace(/^<th/, '<th scope="col"')
    },
  },
})

/** Only a table that scrolls is a tab stop: the others have nothing to do from the keyboard. */
function updateTabStop(wrapper: HTMLElement) {
  if (wrapper.scrollWidth > wrapper.clientWidth) {
    wrapper.tabIndex = 0
    wrapper.setAttribute("role", "group")
    wrapper.setAttribute("aria-label", "Scrollable table")
  } else {
    for (const attribute of ["tabindex", "role", "aria-label"]) wrapper.removeAttribute(attribute)
  }
}

interface MarkdownContentProps {
  text: string
  class?: string
  /** For a preview that cuts the text short, where a link or table past the cut would be an unseen tab stop. */
  inert?: boolean
  /** For a view of its own, rather than a card whose title it sits under. */
  centered?: boolean
  /** On wide screens, for a long text: it flows into two columns, each as wide as one would be. */
  twoColumns?: boolean
  "data-test"?: string
}

export const MarkdownContent: Component<MarkdownContentProps> = (props) => {
  // Security review (CONSTITUTION.md §10.3): `innerHTML` is required here to render
  // parsed Markdown as HTML. The output is passed through DOMPurify.sanitize() before
  // being set, which strips script tags, event handler attributes, and other XSS
  // vectors, so untrusted `props.text` cannot execute script in the rendered output.
  const html = createMemo(() => DOMPurify.sanitize(marked.parse(props.text) as string))
  let root!: HTMLDivElement

  createEffect(() => {
    // Read so this runs again once new text has replaced the tables
    html()
    const wrappers = root.querySelectorAll<HTMLElement>(".markdown-table")
    // jsdom has no ResizeObserver
    if (wrappers.length === 0 || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver((entries) => entries.forEach((entry) => updateTabStop(entry.target as HTMLElement)))
    wrappers.forEach((wrapper) => observer.observe(wrapper))
    onCleanup(() => observer.disconnect())
  })

  return (
    <div
      ref={root}
      data-sem="markdown-content"
      data-test={props["data-test"]}
      inert={props.inert}
      // Lines any longer than 35rem get hard to follow from one to the next
      class={cn(
        "markdown-content max-w-[35rem] text-sm",
        props.centered && "mx-auto",
        props.twoColumns && "lg:max-w-[72rem] lg:columns-2 lg:gap-8",
        props.class
      )}
      // eslint-disable-next-line solid/no-innerhtml -- sanitized via DOMPurify.sanitize() above; approved exception per CONSTITUTION.md §10.3
      innerHTML={html()}
    />
  )
}
