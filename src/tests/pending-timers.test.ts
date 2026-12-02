import { trackTimers } from "./pending-timers"

describe("trackTimers", () => {
  // A stand-in for the global object, so the timers of the test run itself are left alone. Built
  // after the fake timers are installed, so it holds those.
  const makeTimerHost = () => ({ setTimeout: globalThis.setTimeout, setInterval: globalThis.setInterval })

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("cancels timeouts and intervals that are still pending", () => {
    const host = makeTimerHost()
    const cancelPendingTimers = trackTimers(host)
    const onTimeout = vi.fn()
    const onInterval = vi.fn()
    host.setTimeout(onTimeout, 300)
    host.setInterval(onInterval, 300)

    cancelPendingTimers()
    vi.advanceTimersByTime(1000)

    expect(onTimeout).not.toHaveBeenCalled()
    expect(onInterval).not.toHaveBeenCalled()
  })

  it("leaves timers running as usual until then, passing their arguments", () => {
    const host = makeTimerHost()
    trackTimers(host)
    const onTimeout = vi.fn()
    host.setTimeout(onTimeout, 300, "a", "b")

    vi.advanceTimersByTime(299)
    expect(onTimeout).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onTimeout).toHaveBeenCalledExactlyOnceWith("a", "b")
  })

  it("returns an id that clearTimeout accepts", () => {
    const host = makeTimerHost()
    trackTimers(host)
    const onTimeout = vi.fn()

    clearTimeout(host.setTimeout(onTimeout, 300))
    vi.advanceTimersByTime(1000)

    expect(onTimeout).not.toHaveBeenCalled()
  })
})
