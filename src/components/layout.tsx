import { createSignal, createEffect, on } from 'solid-js'
import type { ParentProps } from 'solid-js'
import { useLocation } from '@solidjs/router'

import { SyncContext, type CharacterSyncState } from '@/lib/sync-context'

import { AttributionModal } from './attribution-modal'
import { OfflineIndicator } from './offline-indicator'
import { PageErrorBoundary } from './page-error-boundary'

const REPOSITORY_URL = 'https://github.com/michael-harding/TabulaPersonae'

export default function Layout(props: ParentProps) {
  const [syncState, setSyncState] = createSignal<CharacterSyncState>(null)
  const location = useLocation()
  let mainRef: HTMLElement | undefined

  // Tells screen reader users the page changed (ACCESSIBILITY.md §7). The first run is the initial load,
  // whose focus is left alone. preventScroll keeps the position the browser restores on Back.
  createEffect(on(() => location.pathname, (_path, prevPath) => {
    if (prevPath != null) mainRef?.focus({ preventScroll: true })
  }))

  return (
    <SyncContext.Provider value={{ syncState, setSyncState }}>
    <div data-sem="page-layout" class="flex min-h-dvh flex-col">
      <main ref={mainRef} tabIndex={-1} class="flex flex-1 flex-col focus:outline-none">
        <PageErrorBoundary>{props.children}</PageErrorBoundary>
      </main>
      <OfflineIndicator />
      {/* Every item is 44px tall, so that links on different rows don't overlap when the footer wraps */}
      <footer class="flex flex-wrap items-center justify-center border-t bg-card px-6 text-center text-sm text-muted-foreground *:inline-flex *:min-h-11 *:items-center">
        <span>© 2026 Michael Harding</span>
        <span class="mx-2">·</span>
        <AttributionModal />
        <span class="mx-2">·</span>
        <span>AGPLv3</span>
        <span class="mx-2">·</span>
        <a
          data-test="source-link"
          href={REPOSITORY_URL}
          target="_blank"
          rel="noopener noreferrer"
          class="underline-offset-4 hover:underline"
        >
          GitHub
        </a>
        <span class="mx-2">·</span>
        <a
          data-test="release-link"
          href={`${REPOSITORY_URL}/releases/tag/v${__APP_VERSION__}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`v${__APP_VERSION__} release notes`}
          class="underline-offset-4 hover:underline"
        >
          v{__APP_VERSION__}
        </a>
      </footer>
    </div>
    </SyncContext.Provider>
  )
}
