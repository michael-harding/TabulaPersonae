import { ComponentProps, createEffect, on, onCleanup, onMount, splitProps } from "solid-js"

import { cn } from "@/lib/utils"

/**
 * Fits its height to its text, so that a long text scrolls the modal or page around it instead. `rows` and
 * the minimum height are the smallest it gets. It has no drag handle, since the next edit would undo it.
 */
export function Textarea(props: ComponentProps<"textarea">) {
  const [local, others] = splitProps(props, ["class", "ref"])
  let el!: HTMLTextAreaElement
  // Measuring forces layout, and a typed key arrives twice (the input event, then the value back through
  // props), so a value already fitted is not fitted again
  let fittedValue: string | undefined

  const fit = () => {
    fittedValue = el.value
    // Collapsing the field to measure it can clamp the scroll position of a container around it. Each is put
    // back, or typing near the bottom of a long modal would throw it upwards.
    const scrolled: [Element, number][] = []
    for (let node = el.parentElement; node; node = node.parentElement) {
      if (node.scrollTop > 0) scrolled.push([node, node.scrollTop])
    }
    el.style.height = "auto"
    const border = el.offsetHeight - el.clientHeight
    el.style.height = `${el.scrollHeight + border}px`
    for (const [node, top] of scrolled) node.scrollTop = top
  }
  const fitIfChanged = () => {
    if (el.value !== fittedValue) fit()
  }

  onMount(() => {
    fit()
    el.addEventListener("input", fitIfChanged)
    onCleanup(() => el.removeEventListener("input", fitIfChanged))

    // Width only, since fit() itself changes the height. A field mounted hidden has no width, and is fitted
    // once it is shown.
    if (typeof ResizeObserver !== "undefined") {
      let width = el.clientWidth
      const observer = new ResizeObserver(() => {
        if (el.clientWidth === width) return
        width = el.clientWidth
        fit()
      })
      observer.observe(el)
      onCleanup(() => observer.disconnect())
    }
  })

  createEffect(on(() => props.value, fitIfChanged, { defer: true }))

  return (
    <textarea
      data-sem="textarea"
      ref={(node) => {
        el = node
        const forward = local.ref
        if (typeof forward === "function") forward(node)
      }}
      class={cn(
        "flex min-h-[80px] w-full resize-none overflow-hidden rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive md:text-sm",
        local.class
      )}
      {...others}
    />
  )
}
