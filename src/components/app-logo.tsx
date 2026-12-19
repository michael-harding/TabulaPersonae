import { cn } from "@/lib/utils"

interface AppLogoProps {
  /** Width and height in pixels. */
  size: number
  class?: string
  "data-test"?: string
}

// On the dark theme the logo's black outline disappears into the near-black page, so a 1px trace in
// the border colour keeps its silhouette.
const DARK_OUTLINE =
  "dark:[filter:drop-shadow(1px_0_0_var(--border))_drop-shadow(-1px_0_0_var(--border))_drop-shadow(0_1px_0_var(--border))_drop-shadow(0_-1px_0_var(--border))]"

/** The TabulaPersonae logo, as decoration: screen readers skip it, so it can't be where the app is named. */
export function AppLogo(props: AppLogoProps) {
  return (
    <img
      data-sem="app-logo"
      data-test={props["data-test"]}
      src="/logo.svg"
      alt=""
      width={props.size}
      height={props.size}
      class={cn(DARK_OUTLINE, props.class)}
    />
  )
}
