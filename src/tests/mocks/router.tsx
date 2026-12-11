import { onCleanup, splitProps, type JSX } from "solid-js"
import { vi } from "vitest"
import type { BeforeLeaveEventArgs, NavigateOptions } from "@solidjs/router"

// Stable navigate mock shared across tests. `setup.tsx` installs it as the return value of
// `useNavigate`; tests import it from here to assert on where a component navigated.
export const mockNavigate = vi.fn()

/**
 * Installed as `A`: an <a> with the link's own attributes (class, data-test, target, ...), so tests can
 * check them; only the router's own props are left off. Like the router's, it marks the current page,
 * which is always "/" here (see useLocation in setup.tsx).
 */
export function MockA(props: Record<string, unknown>) {
  const [, attributes] = splitProps(props, ["end", "activeClass", "inactiveClass", "noScroll", "replace", "state"])
  return <a {...(attributes as JSX.AnchorHTMLAttributes<HTMLAnchorElement>)} aria-current={props.href === "/" ? "page" : undefined} />
}

const beforeLeaveListeners = new Set<(event: BeforeLeaveEventArgs) => void>()

/** Installed as `useBeforeLeave`: the listener hears every `leaveTo` while its component lives. */
export function mockUseBeforeLeave(listener: (event: BeforeLeaveEventArgs) => void) {
  beforeLeaveListeners.add(listener)
  onCleanup(() => beforeLeaveListeners.delete(listener))
}

/**
 * A navigation to `to` (a link, the browser's Back), as the router makes one: each before-leave
 * listener hears it, and any can hold it back. Returns whether it went ahead. A listener's retry
 * makes it again with mockNavigate. `options` are the navigation's, as given to navigate.
 */
export function leaveTo(to: string, options?: Partial<NavigateOptions>): boolean {
  let defaultPrevented = false
  for (const listener of beforeLeaveListeners) {
    listener({
      to,
      options,
      from: { pathname: "/character/test-id", search: "", hash: "", state: null, key: "", query: {} },
      get defaultPrevented() { return defaultPrevented },
      preventDefault: () => { defaultPrevented = true },
      retry: () => mockNavigate(to),
    })
  }
  return !defaultPrevented
}
