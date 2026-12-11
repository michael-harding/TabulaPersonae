import { createEffect, ErrorBoundary, on, Show, type ParentProps } from "solid-js"
import { useLocation } from "@solidjs/router"
import TriangleAlert from "lucide-solid/icons/triangle-alert"
import WifiOff from "lucide-solid/icons/wifi-off"

import { useOnline } from "@/hooks/use-online"
import { Button } from "@/components/ui/button"

const ICON = "mx-auto h-12 w-12"

function PageError(props: { reset: () => void }) {
  const location = useLocation()
  const online = useOnline()
  // The page left behind is shown again from scratch, as one loaded earlier still can be
  createEffect(on(() => location.pathname, () => props.reset(), { defer: true }))

  return (
    <div data-sem="page-error" data-test="page-error" role="alert" class="flex flex-1 items-center justify-center bg-background p-4">
      <div class="max-w-md space-y-3 text-center">
        <Show
          when={online()}
          fallback={
            <>
              <WifiOff class={`${ICON} text-muted-foreground`} aria-hidden="true" />
              <h1 class="text-lg font-semibold">Offline: this page can't be opened</h1>
              <p class="text-sm text-muted-foreground">It hasn't been downloaded to this device yet. Reload it once you're back online.</p>
            </>
          }
        >
          <TriangleAlert class={`${ICON} text-destructive`} aria-hidden="true" />
          <h1 class="text-lg font-semibold">This page couldn't be shown</h1>
        </Show>
        <div class="flex flex-wrap justify-center gap-2">
          <Button data-test="page-error-back-button" variant="outline" onClick={() => window.history.back()}>Go back</Button>
          {/* A page whose code failed to download fails again until the whole app is loaded afresh */}
          <Show when={online()}>
            <Button data-test="page-error-reload-button" onClick={() => window.location.reload()}>Reload</Button>
          </Show>
        </div>
      </div>
    </div>
  )
}

/**
 * Says why a page couldn't be shown instead of leaving it blank, as when its code was never downloaded and the device
 * is offline. Going to another page shows that one as usual.
 */
export function PageErrorBoundary(props: ParentProps) {
  return (
    <ErrorBoundary
      fallback={(error: unknown, reset) => { // unknown: anything can be thrown
        console.error("Page failed to show:", error)
        return <PageError reset={reset} />
      }}
    >
      {props.children}
    </ErrorBoundary>
  )
}
