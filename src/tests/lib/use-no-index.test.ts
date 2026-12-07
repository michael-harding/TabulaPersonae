import { createRoot } from "solid-js"

import { useNoIndex } from "@/hooks/use-no-index"

const robots = () => document.head.querySelectorAll('meta[name="robots"]')

describe("useNoIndex", () => {
  it("asks search engines not to index or follow the page while it is shown", () => {
    const dispose = createRoot((dispose) => {
      useNoIndex()
      return dispose
    })

    expect(robots()).toHaveLength(1)
    expect(robots()[0].getAttribute("content")).toBe("noindex, nofollow")

    dispose()
    expect(robots()).toHaveLength(0)
  })
})
