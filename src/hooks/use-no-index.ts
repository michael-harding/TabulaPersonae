import { onCleanup } from "solid-js"

/**
 * Asks search engines not to index or follow the page while it is shown, for pages holding users' own data
 * (a shared character, a campaign). netlify.toml sends the same as a header, for crawlers that don't run the app.
 */
export function useNoIndex() {
  const meta = document.createElement("meta")
  meta.name = "robots"
  meta.content = "noindex, nofollow"
  document.head.append(meta)
  onCleanup(() => meta.remove())
}
