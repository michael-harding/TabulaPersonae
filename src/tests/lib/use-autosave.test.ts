import { createRoot } from "solid-js"

import { useAutosave, type AutosaveOptions } from "@/hooks/use-autosave"

function mount(save: AutosaveOptions["save"], delayMs = 1000) {
  return createRoot((dispose) => ({ ...useAutosave({ save, delayMs }), dispose }))
}

describe("useAutosave", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("saves once the edits pause for the delay", async () => {
    const save = vi.fn().mockResolvedValue(true)
    const autosave = mount(save)

    autosave.schedule()
    await vi.advanceTimersByTimeAsync(600)
    autosave.schedule()
    await vi.advanceTimersByTimeAsync(600)
    expect(save).not.toHaveBeenCalled()
    expect(autosave.status()).toBe("pending")

    await vi.advanceTimersByTimeAsync(400)
    expect(save).toHaveBeenCalledTimes(1)
    expect(autosave.status()).toBe("saved")
    autosave.dispose()
  })

  it("starts idle and does nothing on a flush with no edits", async () => {
    const save = vi.fn().mockResolvedValue(true)
    const autosave = mount(save)

    await autosave.flush()

    expect(autosave.status()).toBe("idle")
    expect(save).not.toHaveBeenCalled()
    autosave.dispose()
  })

  it("reports a failed save", async () => {
    const autosave = mount(vi.fn().mockResolvedValue(false))

    autosave.schedule()
    await autosave.flush()

    expect(autosave.status()).toBe("error")
    autosave.dispose()
  })

  it("reports and logs a save that throws", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {})
    const autosave = mount(vi.fn().mockRejectedValue(new Error("boom")))

    autosave.schedule()
    await autosave.flush()

    expect(autosave.status()).toBe("error")
    expect(consoleError).toHaveBeenCalled()
    consoleError.mockRestore()
    autosave.dispose()
  })

  it("saves edits made during a save with the next one", async () => {
    let finish: (saved: boolean) => void = () => {}
    const save = vi.fn()
      .mockImplementationOnce(() => new Promise<boolean>((resolve) => { finish = resolve }))
      .mockResolvedValue(true)
    const autosave = mount(save)

    autosave.schedule()
    const first = autosave.flush()
    autosave.schedule()
    finish(true)
    await first
    expect(autosave.status()).toBe("pending")

    await autosave.flush()
    expect(save).toHaveBeenCalledTimes(2)
    expect(autosave.status()).toBe("saved")
    autosave.dispose()
  })

  it.each(["pagehide", "offline"])("saves a pending edit at once on %s", async (event) => {
    const save = vi.fn().mockResolvedValue(true)
    const autosave = mount(save)

    autosave.schedule()
    window.dispatchEvent(new Event(event))
    await vi.advanceTimersByTimeAsync(0)

    expect(save).toHaveBeenCalledTimes(1)
    autosave.dispose()
  })

  it("saves a pending edit when the component goes away", async () => {
    const save = vi.fn().mockResolvedValue(true)
    const autosave = mount(save)

    autosave.schedule()
    autosave.dispose()
    await vi.advanceTimersByTimeAsync(0)

    expect(save).toHaveBeenCalledTimes(1)
  })

  it("stops listening once disposed", async () => {
    const save = vi.fn().mockResolvedValue(true)
    const autosave = mount(save)
    autosave.dispose()

    autosave.schedule()
    window.dispatchEvent(new Event("pagehide"))
    await vi.advanceTimersByTimeAsync(0)

    expect(save).not.toHaveBeenCalled()
  })
})
