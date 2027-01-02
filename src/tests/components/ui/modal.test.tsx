import { createSignal } from "solid-js"
import { axe } from "vitest-axe"

import { ChipListEditor } from "@/components/ui/chip-list-editor"
import {
  Modal,
  ModalTrigger,
  ModalContent,
  ModalHeader,
  ModalFooter,
  ModalForm,
  ModalTitle,
  ModalDescription,
} from "@/components/ui/modal"

import { render, screen, fireEvent, waitFor, within, cleanupPortals, finishModalClosing } from "../../test-utils"

// Wrap Modal with an external trigger so Kobalte's Portal initializes correctly — matches the
// pattern used in src/tests/components/rest-modal.test.tsx for the same underlying primitive.
function ExampleModal(props: { onOpenChange?: (open: boolean) => void; onConfirm?: () => void }) {
  const [open, setOpen] = createSignal(false)
  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    props.onOpenChange?.(next)
  }
  return (
    <Modal open={open()} onOpenChange={handleOpenChange}>
      <ModalTrigger>Open modal</ModalTrigger>
      <ModalContent>
        <ModalHeader>
          <ModalTitle>Confirm action</ModalTitle>
          <ModalDescription>Are you sure you want to continue?</ModalDescription>
        </ModalHeader>
        <ModalFooter>
          <button
            type="button"
            onClick={() => {
              props.onConfirm?.()
              handleOpenChange(false)
            }}
          >
            Confirm
          </button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}

describe("Modal", () => {
  beforeEach(() => {
    cleanupPortals()
  })

  const openModal = (props: { onOpenChange?: (open: boolean) => void; onConfirm?: () => void } = {}) => {
    render(() => <ExampleModal {...props} />)
    fireEvent.click(screen.getByRole("button", { name: "Open modal" }))
    return screen.getByRole("dialog")
  }

  it("does not render dialog content until opened", () => {
    render(() => <ExampleModal />)
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("renders the title and description when opened via its trigger", () => {
    const dialog = openModal()
    expect(within(dialog).getByText("Confirm action")).toBeInTheDocument()
    expect(within(dialog).getByText("Are you sure you want to continue?")).toBeInTheDocument()
  })

  it("labels the dialog via aria-labelledby/aria-describedby pointing at the title/description", () => {
    const dialog = openModal()
    const titleId = dialog.getAttribute("aria-labelledby")
    const descriptionId = dialog.getAttribute("aria-describedby")
    expect(titleId).toBeTruthy()
    expect(descriptionId).toBeTruthy()
    expect(document.getElementById(titleId!)).toHaveTextContent("Confirm action")
    expect(document.getElementById(descriptionId!)).toHaveTextContent("Are you sure you want to continue?")
  })

  it("calls onOpenChange(false) and closes when the built-in close button is clicked", () => {
    const onOpenChange = vi.fn()
    const dialog = openModal({ onOpenChange })
    fireEvent.click(within(dialog).getByRole("button", { name: "Dismiss" }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("gives the built-in close button a 44×44 touch target", () => {
    const dialog = openModal()
    expect(within(dialog).getByRole("button", { name: "Dismiss" })).toHaveClass("h-11", "w-11")
  })

  it("calls onOpenChange(false) when a footer action closes the modal", () => {
    const onOpenChange = vi.fn()
    const onConfirm = vi.fn()
    const dialog = openModal({ onOpenChange, onConfirm })
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  // jsdom does no layout, so these pin the classes the sticky footer depends on; the phone
  // baselines in tests/visual/modals.spec.ts show it in place over a scrolled form.
  it("sticks the footer to the bottom of the modal's scroll container, across its padding", () => {
    const dialog = openModal()
    const footer = within(dialog).getByTestId("modal-footer")
    expect(footer).toContainElement(within(dialog).getByRole("button", { name: "Confirm" }))
    expect(footer).toHaveClass("modal-footer", "sticky", "bottom-0", "bg-background", "-mx-6", "px-6", "pb-6")
    // The footer's pb-6 replaces the scroll container's bottom padding, which would otherwise offset
    // the stuck footer from the modal's bottom edge
    expect(dialog).toHaveClass("overflow-y-auto", "p-6", "has-[.modal-footer]:pb-0")
  })

  it("leaves room for the sticky footer when a focused field is scrolled into view", () => {
    expect(openModal()).toHaveClass("scroll-pb-24")
  })

  it("closes on Escape key down", () => {
    const onOpenChange = vi.fn()
    const dialog = openModal({ onOpenChange })
    fireEvent.keyDown(dialog, { key: "Escape" })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("closes when clicking outside the dialog content (backdrop)", async () => {
    const onOpenChange = vi.fn()
    openModal({ onOpenChange })
    // Kobalte registers its outside-pointerdown listener in a `setTimeout(0)` (to avoid
    // reacting to the same pointerdown that opened the dialog), so a real macrotask must
    // elapse before firing the outside pointerdown or it is dispatched to no listener at all.
    await new Promise((resolve) => setTimeout(resolve, 0))
    fireEvent.pointerDown(document.body)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  describe("opened by its open prop, with no ModalTrigger", () => {
    function openFromButton(onCloseAutoFocus?: (e: Event) => void) {
      const [open, setOpen] = createSignal(false)
      render(() => (
        <>
          <button type="button" onClick={() => setOpen(true)}>Edit</button>
          <input aria-label="Elsewhere" />
          <Modal open={open()} onOpenChange={setOpen}>
            <ModalContent onCloseAutoFocus={onCloseAutoFocus}><ModalTitle>Edit it</ModalTitle></ModalContent>
          </Modal>
        </>
      ))
      const button = screen.getByRole("button", { name: "Edit" })
      button.focus()
      fireEvent.click(button)
      return { button, dialog: screen.getByRole("dialog") }
    }

    it("returns focus to what opened it, before its own close handler runs", async () => {
      let focusedAtClose: Element | null = null
      const { button, dialog } = openFromButton(() => { focusedAtClose = document.activeElement })
      await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement))
      fireEvent.keyDown(dialog, { key: "Escape" })
      finishModalClosing(dialog)
      await waitFor(() => expect(button).toHaveFocus())
      expect(focusedAtClose).toBe(button)
    })

    it("leaves focus alone once it has moved elsewhere on the page", async () => {
      const { dialog } = openFromButton()
      await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement))
      fireEvent.keyDown(dialog, { key: "Escape" })
      screen.getByLabelText("Elsewhere").focus()
      finishModalClosing(dialog)
      await waitFor(() => expect(dialog).not.toBeInTheDocument())
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(screen.getByLabelText("Elsewhere")).toHaveFocus()
    })
  })

  it("has no accessibility violations when open", async () => {
    openModal()
    // The dialog (overlay + content) is portaled to document.body, outside the render container.
    const results = await axe(document.body)
    expect(results.violations).toHaveLength(0)
  })
})

describe("ModalForm", () => {
  function renderForm() {
    const onSubmit = vi.fn()
    render(() => (
      <ModalForm onSubmit={onSubmit}>
        <input aria-label="Name" />
        <textarea aria-label="Notes" />
        <button type="submit">Save</button>
      </ModalForm>
    ))
    return onSubmit
  }

  // jsdom has no implicit submission: a browser submits the form on an Enter keydown that isn't prevented
  it("isn't submitted by Enter in a text field", () => {
    const onSubmit = renderForm()

    expect(fireEvent.keyDown(screen.getByLabelText("Name"), { key: "Enter" })).toBe(false)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("leaves Enter in a text area to start a new line", () => {
    renderForm()

    expect(fireEvent.keyDown(screen.getByLabelText("Notes"), { key: "Enter" })).toBe(true)
  })

  it("is submitted by its submit button", () => {
    const onSubmit = renderForm()

    fireEvent.click(screen.getByRole("button", { name: "Save" }))

    expect(onSubmit).toHaveBeenCalledOnce()
  })

  it("adds text typed in a chip list but not added yet before it is submitted", () => {
    const [tags, setTags] = createSignal(["Guide"])
    const onSubmit = vi.fn()
    render(() => (
      <Modal open>
        <ModalContent>
          <ModalTitle>Edit NPC</ModalTitle>
          <ModalForm onSubmit={() => onSubmit(tags())}>
            <ChipListEditor data-test="tags" label="Tags" itemLabel="tag" values={tags()} onChange={setTags} />
            <button type="submit">Save</button>
          </ModalForm>
        </ModalContent>
      </Modal>
    ))

    fireEvent.input(screen.getByTestId("tags-input"), { target: { value: "Merchant" } })
    fireEvent.click(screen.getByRole("button", { name: "Save" }))

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(["Guide", "Merchant"])
    expect(screen.getByTestId("tags-input")).toHaveValue("")
  })
})
