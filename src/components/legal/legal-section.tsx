import type { ParentProps } from "solid-js"
import { Dynamic } from "solid-js/web"

/** Where a policy is shown. On its own page the h1 is the policy's name; in a modal the title is an h2. */
export type LegalContext = "page" | "modal"

export function LegalSection(props: ParentProps<{ context: LegalContext; title: string }>) {
  return (
    <section class="space-y-2">
      <Dynamic component={props.context === "page" ? "h2" : "h3"} class="font-semibold text-base">
        {props.title}
      </Dynamic>
      {props.children}
    </section>
  )
}
