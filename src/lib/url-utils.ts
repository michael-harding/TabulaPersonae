/**
 * Https only: a link stored by any player is only ever opened or loaded over https, never as `javascript:`,
 * `data:` or plain http.
 */
// undefined: a field saved before it existed has no link
export function isHttpsUrl(value: string | undefined): value is string {
  if (!value?.trim()) return false
  try {
    const url = new URL(value.trim())
    return url.protocol === "https:" && url.hostname !== ""
  } catch {
    return false
  }
}

/** A path within this app, such as `/share/abc`. Not `//host` or `/\host`, which browsers read as another site. */
export function isAppPath(value: string): boolean {
  if (!value.startsWith("/")) return false
  try {
    return new URL(value, window.location.origin).origin === window.location.origin
  } catch {
    return false
  }
}

/**
 * Where to go after signing in: the page that sent the user to sign in, if it is one of this app's, otherwise
 * the home page. Never another site, so that a link can't use sign-in to send someone elsewhere.
 */
// unknown: a query parameter can be missing, repeated or anything at all
export function redirectAfterSignIn(raw: unknown): string {
  if (typeof raw !== "string" || !isAppPath(raw)) return "/"
  const url = new URL(raw, window.location.origin)
  return `${url.pathname}${url.search}${url.hash}`
}

/** The element id a URL hash such as `#npcs-n1` names. A malformed escape, which decoding refuses, is taken as typed. */
export function hashTargetId(hash: string): string {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}
