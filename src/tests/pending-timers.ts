type TimerHost = Pick<typeof globalThis, "setTimeout" | "setInterval">

/**
 * Records every timer started through `host` from now on. Returns a function that cancels those
 * still pending.
 */
export function trackTimers(host: TimerHost): () => void {
  const timers = new Set<ReturnType<typeof setTimeout>>()

  // A Proxy, so that everything else about the function (such as Node's promisify support) is kept.
  const track = <T extends TimerHost[keyof TimerHost]>(startTimer: T): T =>
    new Proxy(startTimer, {
      apply(target, thisArg, args) {
        const timer = Reflect.apply(target, thisArg, args) as ReturnType<typeof setTimeout>
        timers.add(timer)
        return timer
      },
    })

  host.setTimeout = track(host.setTimeout)
  host.setInterval = track(host.setInterval)

  return () => {
    // clearTimeout also cancels intervals, and ignores timers that have already fired
    timers.forEach((timer) => clearTimeout(timer))
    timers.clear()
  }
}
