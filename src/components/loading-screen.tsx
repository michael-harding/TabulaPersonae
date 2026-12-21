import { AppLogo } from "@/components/app-logo"

interface LoadingScreenProps {
  /** Says what is loading, e.g. "Loading character...". */
  message: string
  /** The route's own, as on the page it stands in for. */
  "data-sem"?: string
  "data-test"?: string
}

/** In place of a page while it loads. No heading: a page has its level-one heading only once it has loaded. */
export function LoadingScreen(props: LoadingScreenProps) {
  return (
    <div data-sem={props["data-sem"]} data-test={props["data-test"]} class="flex flex-1 items-center justify-center bg-background p-4">
      <div data-sem="loading-screen" class="text-center">
        <AppLogo data-test={props["data-test"] && `${props["data-test"]}-logo`} size={48} class="mx-auto mb-4 animate-pulse" />
        <p role="status" class="text-muted-foreground">{props.message}</p>
      </div>
    </div>
  )
}
