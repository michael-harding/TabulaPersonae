import { expect, type Page } from "@playwright/test"

// Tests never reach a real image host (TESTING.md §5): these links are answered by stubImages.
const HOST = "https://images.example.test"
export const HIGHLIGHT_URL = `${HOST}/highlight.svg`
export const PORTRAIT_URL = `${HOST}/portrait.svg`
/** A location's map, shown as its card's thumbnail. Answered with the portrait. */
export const MAP_URL = `${HOST}/map.svg`

// Taller than wide, with a band at the top and bottom, so a baseline shows that the portrait is
// cropped to its shape rather than squeezed into it.
const PORTRAIT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400" viewBox="0 0 300 400">
  <rect width="300" height="400" fill="#4a6fa5"/>
  <rect width="300" height="60" fill="#c2410c"/>
  <rect y="340" width="300" height="60" fill="#c2410c"/>
  <circle cx="150" cy="170" r="60" fill="#f4d3b0"/>
  <rect x="70" y="240" width="160" height="100" rx="40" fill="#1e3a5f"/>
</svg>`

const HIGHLIGHT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400" viewBox="0 0 1200 400">
  <rect width="1200" height="400" fill="#87a9d6"/>
  <circle cx="950" cy="110" r="60" fill="#fde68a"/>
  <polygon points="0,400 300,150 600,400" fill="#3f5f3a"/>
  <polygon points="400,400 750,120 1100,400" fill="#2f4a2b"/>
  <rect y="360" width="1200" height="40" fill="#5b4636"/>
</svg>`

export async function stubImages(page: Page) {
  await page.route(`${HOST}/**`, (route) => {
    const body = route.request().url() === HIGHLIGHT_URL ? HIGHLIGHT_SVG : PORTRAIT_SVG
    return route.fulfill({ contentType: "image/svg+xml", body })
  })
}

export async function waitForImages(page: Page) {
  // Only images with a source: the Markdown editor's CodeMirror places a src-less <img class="cm-widgetBuffer"> beside
  // each widget, which never has a natural width
  await expect.poll(() => page.evaluate(() =>
    Array.from(document.images).filter((image) => image.hasAttribute("src")).every((image) => image.complete && image.naturalWidth > 0),
  )).toBe(true)
}
