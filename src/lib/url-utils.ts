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
