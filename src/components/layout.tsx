import { createSignal, createEffect, on, Show, Suspense } from 'solid-js'
import type { ParentProps } from 'solid-js'
import { A, useLocation } from '@solidjs/router'

import { useAuth } from '@/lib/auth-context'
import { SyncContext, type CharacterSyncState } from '@/lib/sync-context'
import { REPOSITORY_URL } from '@/lib/utils'

import { AttributionModal } from './attribution-modal'
import { LoadingScreen } from './loading-screen'
import { PrivacyPolicyModal, TermsOfUseModal } from './legal/legal-modals'
import { OfflineIndicator } from './offline-indicator'
import { PageErrorBoundary } from './page-error-boundary'

export default function Layout(props: ParentProps) {
  const [syncState, setSyncState] = createSignal<CharacterSyncState>(null)
  const location = useLocation()
  const { user, skipAuth } = useAuth()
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
        <PageErrorBoundary>
          <Suspense fallback={<LoadingScreen message="Loading..." />}>{props.children}</Suspense>
        </PageErrorBoundary>
      </main>
      <OfflineIndicator />
      <footer class="border-t bg-card px-6 text-center text-sm text-muted-foreground">
        {/* Every item is 44px tall, so that links on different rows don't overlap when the footer wraps */}
        <div class="flex flex-wrap items-center justify-center *:inline-flex *:min-h-11 *:items-center">
          <span>© 2025-2026 Michael Harding</span>
          <span class="mx-2">·</span>
          <AttributionModal />
          <span class="mx-2">·</span>
          <span>AGPLv3</span>
          <span class="mx-2">·</span>
          {/* Past sign-in, a modal keeps the user on the page they were using; the pages' Back goes to sign-in */}
          <Show
            when={user() || skipAuth()}
            fallback={
              <>
                <A data-test="terms-link" href="/terms" class="underline-offset-4 hover:underline">
                  Terms of Use
                </A>
                <span class="mx-2">·</span>
                <A data-test="privacy-link" href="/privacy" class="underline-offset-4 hover:underline">
                  Privacy Policy
                </A>
              </>
            }
          >
            <TermsOfUseModal />
            <span class="mx-2">·</span>
            <PrivacyPolicyModal />
          </Show>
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
        </div>
        <p data-test="independence-notice" class="pb-3">
          TabulaPersonae is an independent project, not affiliated with or endorsed by Wizards of the Coast.
        </p>
      </footer>
    </div>
    </SyncContext.Provider>
  )
}
