import { createRoot } from "solid-js"

import { useOnline } from "@/hooks/use-online"

const setOnline = (online: boolean) => {
  Object.defineProperty(navigator, "onLine", { value: online, configurable: true })
  window.dispatchEvent(new Event(online ? "online" : "offline"))
}

describe("useOnline", () => {
  afterEach(() => setOnline(true))

  it("follows the browser's connection", async () => {
    Object.defineProperty(navigator, "onLine", { value: true, configurable: true })
    const { online, dispose } = createRoot((dispose) => ({ online: useOnline(), dispose }))
    expect(online()).toBe(true)

    setOnline(false)
    expect(online()).toBe(false)

    setOnline(true)
    await vi.waitFor(() => expect(online()).toBe(true))
    dispose()
  })

  it("starts offline when the browser is", () => {
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true })
    const { online, dispose } = createRoot((dispose) => ({ online: useOnline(), dispose }))

    expect(online()).toBe(false)
    dispose()
  })
})
