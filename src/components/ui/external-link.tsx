import { Show, type ParentProps } from "solid-js"
import SquareArrowOutUpRight from "lucide-solid/icons/square-arrow-out-up-right"

import { cn, INLINE_LINK_TARGET } from "@/lib/utils"
import { isAppPath, isHttpsUrl } from "@/lib/url-utils"

export interface ExternalLinkProps extends ParentProps {
  /** An https link, or a path within this app. Anything else is shown as plain text. */
  href: string
  class?: string
  "data-test": string
}

/**
 * Opens in a new tab, so that the page it is on stays where it was. The link is checked as it is shown, not
 * only when it is entered: a shared campaign's links can be written by any of its players.
 */
export function ExternalLink(props: ExternalLinkProps) {
  const linkable = () => isHttpsUrl(props.href) || isAppPath(props.href)

  return (
    <Show
      when={linkable()}
      fallback={<span data-sem="external-link" data-test={props["data-test"]} class={props.class}>{props.children}</span>}
    >
      <a
        data-sem="external-link"
        data-test={props["data-test"]}
        href={props.href}
        target="_blank"
        rel="noopener noreferrer"
        class={cn(INLINE_LINK_TARGET, "gap-1 text-primary underline underline-offset-4 hover:no-underline [overflow-wrap:anywhere]", props.class)}
      >
        {props.children}
        <SquareArrowOutUpRight class="h-4 w-4 shrink-0" aria-hidden="true" />
        <span class="sr-only">(opens in a new tab)</span>
      </a>
    </Show>
  )
}

export default ExternalLink
