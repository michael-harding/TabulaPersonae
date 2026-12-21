import type { JSX } from "solid-js"

import { cn } from "@/lib/utils"

interface PageHeaderProps {
  /** Decorative, drawn 256px square: the app logo, or an icon for what the page is about. */
  emblem: JSX.Element
  /** The page's heading, and what goes with it. */
  children: JSX.Element
  class?: string
}

/**
 * Put it at the very top of the page, with no padding above: the emblem hangs from the top edge. Beside the
 * heading from md; from 1600px it is fixed in the gutter left of the page's column, in the same place on every
 * page, which leaves room for a column up to 896px wide (max-w-4xl).
 */
export function PageHeader(props: PageHeaderProps) {
  return (
    <div data-sem="page-header" class={cn("flex flex-col items-center gap-4 md:flex-row md:gap-8 min-[1600px]:block", props.class)}>
      {/* Centred between the menu button (56px from the left) and a 896px column: (56px + (50% - 448px)) / 2 - 128px.
          Below md it stays 3rem clear of the button on each side. */}
      <div class="aspect-square w-64 max-w-[calc(100%-6rem)] shrink-0 md:max-w-none min-[1600px]:fixed min-[1600px]:left-[calc(25%-324px)] min-[1600px]:top-0 *:size-full">
        {props.emblem}
      </div>
      <div class="min-w-0 self-stretch md:self-auto">{props.children}</div>
    </div>
  )
}
