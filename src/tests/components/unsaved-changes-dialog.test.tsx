import { axe } from "vitest-axe"

import { createUnsavedChangesGuard, UnsavedChangesProvider, type UnsavedChangesSource } from "@/lib/unsaved-changes-context"
import { UnsavedChangesDialog } from "@/components/unsaved-changes-dialog"

import { cleanup, cleanupPortals, fireEvent, render, screen, waitFor, within, finishModalClosing } from "../test-utils"

function makeSource(overrides: Partial<UnsavedChangesSource> = {}): UnsavedChangesSource {
  return { hasChanges: () => true, save: vi.fn(() => true), discard: vi.fn(), showWhyNotSaved: vi.fn(), ...overrides }
}

function setup(source: UnsavedChangesSource = makeSource()) {
  const guard = createUnsavedChangesGuard()
  guard.register(source)
  render(() => (
    <UnsavedChangesProvider value={guard}>
      <UnsavedChangesDialog />
    </UnsavedChangesProvider>
  ))
  return { guard, source }
}

afterEach(() => {
  cleanup()
  cleanupPortals()
})

describe("UnsavedChangesDialog", () => {
  it("shows nothing until the player is asked", () => {
    setup()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("asks whether to save, discard or cancel, with no accessibility violations", async () => {
    const { guard } = setup()
    guard.confirm(vi.fn())

    const dialog = await screen.findByRole("dialog", { name: "Unsaved Changes" })
    expect(dialog).toHaveAccessibleDescription(/changes on this tab that haven't been saved/i)
    expect(within(dialog).getByRole("button", { name: "Save Changes" })).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "Discard Changes" })).toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeInTheDocument()
    const results = await axe(dialog)
    expect(results.violations).toHaveLength(0)
  })

  it.each([
    ["Save Changes", "save"],
    ["Discard Changes", "discard"],
  ] as const)("on %s, does it and goes ahead once the dialog has closed", async (button, method) => {
    const { guard, source } = setup()
    const proceed = vi.fn()
    guard.confirm(proceed)
    const dialog = await screen.findByRole("dialog")

    fireEvent.click(within(dialog).getByRole("button", { name: button }))
    expect(source[method]).toHaveBeenCalledOnce()
    expect(proceed).not.toHaveBeenCalled()

    finishModalClosing(dialog)
    await waitFor(() => expect(proceed).toHaveBeenCalledOnce())
  })

  it.each([
    ["Cancel", (dialog: HTMLElement) => fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))],
    ["Escape", (dialog: HTMLElement) => fireEvent.keyDown(dialog, { key: "Escape" })],
    ["the close button", (dialog: HTMLElement) => fireEvent.click(within(dialog).getByTestId("modal-close"))],
  ])("does nothing with the changes, and does not go ahead, on %s", async (_, close) => {
    const { guard, source } = setup()
    const proceed = vi.fn()
    guard.confirm(proceed)
    const dialog = await screen.findByRole("dialog")

    close(dialog)
    finishModalClosing(dialog)
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(source.save).not.toHaveBeenCalled()
    expect(source.discard).not.toHaveBeenCalled()
    expect(proceed).not.toHaveBeenCalled()
  })
})
