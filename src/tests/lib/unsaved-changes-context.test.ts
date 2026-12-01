import { createRoot } from "solid-js"

import { createUnsavedChangesGuard, useUnsavedChanges, type UnsavedChangesSource } from "@/lib/unsaved-changes-context"

function makeSource(overrides: Partial<UnsavedChangesSource> = {}): UnsavedChangesSource {
  return { hasChanges: () => false, save: vi.fn(), discard: vi.fn(), ...overrides }
}

function setup(...sources: UnsavedChangesSource[]) {
  let dispose = () => {}
  const guard = createRoot((d) => {
    dispose = d
    const created = createUnsavedChangesGuard()
    sources.forEach((source) => created.register(source))
    return created
  })
  return { guard, dispose }
}

describe("createUnsavedChangesGuard", () => {
  it("goes ahead at once, without asking, when nothing has unsaved changes", () => {
    const { guard, dispose } = setup(makeSource(), makeSource())
    const proceed = vi.fn()
    guard.confirm(proceed)
    expect(proceed).toHaveBeenCalledOnce()
    expect(guard.isAsking()).toBe(false)
    dispose()
  })

  it("asks first, and waits for the answer, when something has unsaved changes", () => {
    const { guard, dispose } = setup(makeSource({ hasChanges: () => true }))
    const proceed = vi.fn()
    guard.confirm(proceed)
    expect(guard.isAsking()).toBe(true)
    expect(proceed).not.toHaveBeenCalled()
    dispose()
  })

  it.each([
    ["save", "save"],
    ["discard", "discard"],
  ] as const)("on %s, does it to each source with changes, then goes ahead once the question has gone", (choice, method) => {
    const changed = makeSource({ hasChanges: () => true })
    const unchanged = makeSource()
    const { guard, dispose } = setup(changed, unchanged)
    const proceed = vi.fn()
    guard.confirm(proceed)

    guard.answer(choice)
    expect(changed[method]).toHaveBeenCalledOnce()
    expect(unchanged[method]).not.toHaveBeenCalled()
    expect(guard.isAsking()).toBe(false)
    // The dialog asking has not gone yet: a dialog opened now would have focus taken from it
    expect(proceed).not.toHaveBeenCalled()

    guard.finish()
    expect(proceed).toHaveBeenCalledOnce()
    dispose()
  })

  it("on cancel, leaves the changes be and does not go ahead", () => {
    const changed = makeSource({ hasChanges: () => true })
    const { guard, dispose } = setup(changed)
    const proceed = vi.fn()
    guard.confirm(proceed)

    guard.answer("cancel")
    guard.finish()
    expect(changed.save).not.toHaveBeenCalled()
    expect(changed.discard).not.toHaveBeenCalled()
    expect(proceed).not.toHaveBeenCalled()
    dispose()
  })

  it("goes ahead only once, however often the question is finished", () => {
    const { guard, dispose } = setup(makeSource({ hasChanges: () => true }))
    const proceed = vi.fn()
    guard.confirm(proceed)
    guard.answer("discard")
    guard.finish()
    guard.finish()
    expect(proceed).toHaveBeenCalledOnce()
    dispose()
  })

  it("gives focus back to where it was when the player was asked, before going ahead", () => {
    const button = document.createElement("button")
    document.body.append(button)
    button.focus()
    const { guard, dispose } = setup(makeSource({ hasChanges: () => true }))
    let focusedOnProceed: Element | null = null
    guard.confirm(() => { focusedOnProceed = document.activeElement })

    button.blur()
    guard.answer("save")
    guard.finish()
    expect(focusedOnProceed).toBe(button)
    button.remove()
    dispose()
  })

  it("stops asking a source once the component that registered it is gone", () => {
    const guard = createRoot(() => createUnsavedChangesGuard())
    const source = makeSource({ hasChanges: () => true })
    const disposeModule = createRoot((d) => { guard.register(source); return d })

    disposeModule()
    const proceed = vi.fn()
    guard.confirm(proceed)
    expect(proceed).toHaveBeenCalledOnce()
    expect(guard.isAsking()).toBe(false)
  })
})

describe("useUnsavedChanges", () => {
  // The public sheet, or a module rendered on its own, has no guard: nothing is held back
  it("goes ahead at once off a character sheet", () => {
    const guard = createRoot(() => useUnsavedChanges())
    guard.register(makeSource({ hasChanges: () => true }))
    const proceed = vi.fn()
    guard.confirm(proceed)
    expect(proceed).toHaveBeenCalledOnce()
    expect(guard.isAsking()).toBe(false)
  })
})

describe("createUnsavedChangesGuard with a field still being typed in", () => {
  // NumericInput puts the number into its form on blur, and a mouse selects a tab on pointer down
  it("has the focused field let go of what was typed before checking for changes", () => {
    const input = document.createElement("input")
    document.body.append(input)
    let changed = false
    input.addEventListener("blur", () => { changed = true })
    input.focus()
    const { guard, dispose } = setup(makeSource({ hasChanges: () => changed }))
    const proceed = vi.fn()

    guard.confirm(proceed)
    expect(guard.isAsking()).toBe(true)
    expect(proceed).not.toHaveBeenCalled()

    guard.answer("cancel")
    guard.finish()
    expect(input).toHaveFocus()
    input.remove()
    dispose()
  })
})

// For a navigation already under way, which goes on unless held back
describe("createUnsavedChangesGuard askIfChanged", () => {
  it("does not ask, or run what waits, when nothing has unsaved changes", () => {
    const { guard, dispose } = setup(makeSource())
    const proceed = vi.fn()
    expect(guard.askIfChanged(proceed)).toBe(false)
    expect(proceed).not.toHaveBeenCalled()
    expect(guard.isAsking()).toBe(false)
    dispose()
  })

  it("asks when something has unsaved changes, and runs what waits once they are saved", () => {
    const { guard, dispose } = setup(makeSource({ hasChanges: () => true }))
    const proceed = vi.fn()
    expect(guard.askIfChanged(proceed)).toBe(true)
    expect(guard.isAsking()).toBe(true)
    guard.answer("save")
    guard.finish()
    expect(proceed).toHaveBeenCalledOnce()
    dispose()
  })

  // e.g. the browser's Back pressed while the dialog is open: held back, the first question stands
  it("holds back a second step while asking, keeping the first one waiting", () => {
    const { guard, dispose } = setup(makeSource({ hasChanges: () => true }))
    const first = vi.fn()
    const second = vi.fn()
    guard.askIfChanged(first)
    expect(guard.askIfChanged(second)).toBe(true)
    guard.answer("discard")
    guard.finish()
    expect(first).toHaveBeenCalledOnce()
    expect(second).not.toHaveBeenCalled()
    dispose()
  })
})

// ChipListEditor's "+ Add" input: text typed there is not in its form until it is added
describe("createUnsavedChangesGuard with typed text not yet in its form", () => {
  function setupWithInput(source: UnsavedChangesSource, input: UnsavedChangesSource) {
    let dispose = () => {}
    const guard = createRoot((d) => {
      dispose = d
      const created = createUnsavedChangesGuard()
      created.register(source)
      created.registerPendingInput(input)
      return created
    })
    return { guard, dispose }
  }

  it("asks about it, though no form has changes", () => {
    const { guard, dispose } = setupWithInput(makeSource(), makeSource({ hasChanges: () => true }))
    const proceed = vi.fn()
    guard.confirm(proceed)
    expect(guard.isAsking()).toBe(true)
    expect(proceed).not.toHaveBeenCalled()
    dispose()
  })

  it("puts it into its form before saving the forms, so the form's save takes it along", () => {
    let added = false
    const calls: string[] = []
    const input = makeSource({ hasChanges: () => !added, save: () => { added = true; calls.push("input") } })
    const source = makeSource({ hasChanges: () => added, save: () => calls.push("form") })
    const { guard, dispose } = setupWithInput(source, input)
    guard.confirm(vi.fn())
    guard.answer("save")
    expect(calls).toEqual(["input", "form"])
    dispose()
  })

  it("clears it on Discard", () => {
    const input = makeSource({ hasChanges: () => true })
    const { guard, dispose } = setupWithInput(makeSource(), input)
    guard.confirm(vi.fn())
    guard.answer("discard")
    expect(input.discard).toHaveBeenCalledOnce()
    expect(input.save).not.toHaveBeenCalled()
    dispose()
  })

  it("has the browser ask before the page is left with it", () => {
    const { dispose } = setupWithInput(makeSource(), makeSource({ hasChanges: () => true }))
    const event = new Event("beforeunload", { cancelable: true })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    dispose()
  })
})

describe("createUnsavedChangesGuard on leaving the page", () => {
  const unload = () => {
    const event = new Event("beforeunload", { cancelable: true })
    window.dispatchEvent(event)
    return event
  }

  it("has the browser ask before the page is left with unsaved changes", () => {
    const { dispose } = setup(makeSource({ hasChanges: () => true }))
    expect(unload().defaultPrevented).toBe(true)
    dispose()
  })

  it("lets the page go without asking when nothing has unsaved changes", () => {
    const { dispose } = setup(makeSource())
    expect(unload().defaultPrevented).toBe(false)
    dispose()
  })

  it("counts a number still being typed", () => {
    const input = document.createElement("input")
    document.body.append(input)
    let changed = false
    input.addEventListener("blur", () => { changed = true })
    input.focus()
    const { dispose } = setup(makeSource({ hasChanges: () => changed }))
    expect(unload().defaultPrevented).toBe(true)
    input.remove()
    dispose()
  })

  it("stops once the sheet has gone", () => {
    const { dispose } = setup(makeSource({ hasChanges: () => true }))
    dispose()
    expect(unload().defaultPrevented).toBe(false)
  })
})
