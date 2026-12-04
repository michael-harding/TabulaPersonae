import { type Page } from "@playwright/test"

import { SCENES } from "./contrast-audit"
import { finishAnimations, test, expect } from "./test"

// WCAG 1.4.10: nothing may need sideways scrolling at 320px. On a phone it breaks more than the page
// itself: the browser widens its layout to fit content that overflows, and a modal opened over that
// page is then sized and centred on the wider layout, with its edges and buttons off the screen.

const WIDTH = 320

/** What reaches past the right edge of the screen, or of the popup the scene is about. */
function sidewaysOverflow(page: Page, within?: string): Promise<string[]> {
  return page.evaluate(({ width, within }) => {
    const describe = (el: Element) =>
      el.getAttribute("data-test") ?? el.getAttribute("aria-label") ?? `${el.tagName.toLowerCase()}:${(el.textContent ?? "").trim().slice(0, 30)}`
    // A strip that scrolls on its own, such as the tabs, doesn't widen what is around it
    const isContained = (el: Element, root: Element) => {
      for (let e = el.parentElement; e != null && e !== root; e = e.parentElement) {
        if (getComputedStyle(e).overflowX !== "visible") return true
      }
      return false
    }
    const reaching = (root: Element, edge: number) => Array.from(root.querySelectorAll("*"))
      .filter((el) => el.getBoundingClientRect().right > edge + 0.5 && !isContained(el, root))
      .map((el) => `${describe(el)} reaches ${Math.round(el.getBoundingClientRect().right)}px of ${Math.round(edge)}px`)

    const overflow: string[] = []
    const page = document.documentElement
    if (page.scrollWidth > width) overflow.push(`the page is ${page.scrollWidth}px wide`, ...reaching(document.body, width))
    if (within != null) {
      const popup = document.querySelector(within)
      if (popup == null) throw new Error(`Nothing to check: ${within} is not on the page`)
      const box = popup.getBoundingClientRect()
      if (box.left < 0 || box.right > width || box.top < 0 || box.bottom > visualViewport!.height) {
        overflow.push(`the popup is off the screen: ${JSON.stringify(box)}`)
      }
      if (popup.scrollWidth > popup.clientWidth) overflow.push(`the popup scrolls sideways`, ...reaching(popup, box.right))
    }
    return overflow
  }, { width: WIDTH, within })
}

test.describe("Reflow on a narrow phone", () => {
  test.use({ viewport: { width: WIDTH, height: 568 }, isMobile: true, hasTouch: true })

  for (const scene of SCENES) {
    test(`${scene.name} fits the screen's width`, async ({ page }, testInfo) => {
      await scene.open(page, testInfo)
      await finishAnimations(page)
      expect(await sidewaysOverflow(page, scene.within)).toEqual([])
    })
  }
})
