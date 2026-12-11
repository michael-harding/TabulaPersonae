import { axe } from "vitest-axe"
import { createSignal, type ComponentProps } from "solid-js"

import { EditableModule } from "@/components/editable-module"
import { ReadOnlyProvider } from "@/lib/read-only-context"

import { render, screen, fireEvent } from "../test-utils"

const icon = <span>icon</span>

function renderView(overrides: Partial<ComponentProps<typeof EditableModule>> = {}) {
  return render(() => (
    <EditableModule data-test="test-module"
      icon={icon}
      title="Test Section"
      isEditing={false}
      onEdit={vi.fn()}
      onSave={vi.fn()}
      onSaveKeepEditing={vi.fn()}
      onCancel={vi.fn()}
      {...overrides}
    />
  ))
}

describe("EditableModule", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe("view mode (isEditing=false)", () => {
    it("renders the title", () => {
      renderView()
      expect(screen.getByText("Test Section")).toBeInTheDocument()
    })

    it("renders children", () => {
      render(() => (
        <EditableModule data-test="test-module" icon={icon} title="S" isEditing={false} onEdit={vi.fn()} onSave={vi.fn()} onSaveKeepEditing={vi.fn()} onCancel={vi.fn()}>
          <span>child content</span>
        </EditableModule>
      ))
      expect(screen.getByText("child content")).toBeInTheDocument()
    })

    it("renders only the Edit button", () => {
      renderView()
      expect(screen.getByRole("button", { name: /edit/i })).toBeInTheDocument()
      expect(screen.queryByRole("button", { name: /save changes/i })).not.toBeInTheDocument()
      expect(screen.queryByRole("button", { name: /cancel/i })).not.toBeInTheDocument()
    })

    it("calls onEdit when the edit button is clicked", () => {
      const onEdit = vi.fn()
      renderView({ onEdit })
      fireEvent.click(screen.getByRole("button", { name: /edit/i }))
      expect(onEdit).toHaveBeenCalledTimes(1)
    })

    it("renders headerExtra when not editing", () => {
      renderView({ headerExtra: <span>extra content</span> })
      expect(screen.getByText("extra content")).toBeInTheDocument()
    })

    it("does not render headerExtra when editing", () => {
      render(() => (
        <EditableModule data-test="test-module"
          icon={icon}
          title="S"
          isEditing={true}
          onEdit={vi.fn()}
          onSave={vi.fn()}
          onSaveKeepEditing={vi.fn()}
          onCancel={vi.fn()}
          headerExtra={<span>extra content</span>}
        />
      ))
      expect(screen.queryByText("extra content")).not.toBeInTheDocument()
    })

    it("renders the banner above the title and the Edit button", () => {
      renderView({ banner: <img data-test="banner" src="https://images.example.com/a.png" alt="" /> })
      const banner = screen.getByTestId("banner")
      for (const below of [screen.getByText("Test Section"), screen.getByTestId("test-module-edit")]) {
        expect(banner.compareDocumentPosition(below) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      }
    })

  })

  describe("edit mode (isEditing=true)", () => {
    function renderEdit(overrides: Partial<ComponentProps<typeof EditableModule>> = {}) {
      return render(() => (
        <EditableModule data-test="test-module"
          icon={icon}
          title="Test Section"
          isEditing={true}
          onEdit={vi.fn()}
          onSave={vi.fn()}
          onSaveKeepEditing={vi.fn()}
          onCancel={vi.fn()}
          {...overrides}
        />
      ))
    }

    it("renders Save and Cancel buttons", () => {
      renderEdit()
      expect(screen.getByRole("button", { name: /save changes/i })).toBeInTheDocument()
      expect(screen.getByRole("button", { name: /cancel/i })).toBeInTheDocument()
    })

    it("does not render the Edit button", () => {
      renderEdit()
      expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument()
    })

    it("calls onSave when Save button is clicked", () => {
      const onSave = vi.fn()
      renderEdit({ onSave })
      fireEvent.click(screen.getByRole("button", { name: /save changes/i }))
      expect(onSave).toHaveBeenCalledTimes(1)
    })

    it("calls onCancel when Cancel button is clicked", () => {
      const onCancel = vi.fn()
      renderEdit({ onCancel })
      fireEvent.click(screen.getByRole("button", { name: /cancel/i }))
      expect(onCancel).toHaveBeenCalledTimes(1)
    })

    it("applies contentClass to the card content", () => {
      renderEdit({ contentClass: "my-custom-class" })
      expect(screen.getByTestId("test-module-content")).toHaveClass("my-custom-class")
    })

    it("calls onSaveKeepEditing (not onSave) on Ctrl+S", () => {
      const onSave = vi.fn()
      const onSaveKeepEditing = vi.fn()
      renderEdit({ onSave, onSaveKeepEditing })
      fireEvent.keyDown(screen.getByTestId("test-module"), { key: "s", ctrlKey: true })
      expect(onSaveKeepEditing).toHaveBeenCalledTimes(1)
      expect(onSave).not.toHaveBeenCalled()
    })

    it("calls onSaveKeepEditing (not onSave) on Cmd+S", () => {
      const onSave = vi.fn()
      const onSaveKeepEditing = vi.fn()
      renderEdit({ onSave, onSaveKeepEditing })
      fireEvent.keyDown(screen.getByTestId("test-module"), { key: "s", metaKey: true })
      expect(onSaveKeepEditing).toHaveBeenCalledTimes(1)
      expect(onSave).not.toHaveBeenCalled()
    })

    it("calls onSave (not onSaveKeepEditing) on Ctrl+Enter", () => {
      const onSave = vi.fn()
      const onSaveKeepEditing = vi.fn()
      renderEdit({ onSave, onSaveKeepEditing })
      fireEvent.keyDown(screen.getByTestId("test-module"), { key: "Enter", ctrlKey: true })
      expect(onSave).toHaveBeenCalledTimes(1)
      expect(onSaveKeepEditing).not.toHaveBeenCalled()
    })

    it("does not save on plain 's' or 'Enter' without a modifier key", () => {
      const onSave = vi.fn()
      const onSaveKeepEditing = vi.fn()
      renderEdit({ onSave, onSaveKeepEditing })
      const card = screen.getByTestId("test-module")
      fireEvent.keyDown(card, { key: "s" })
      fireEvent.keyDown(card, { key: "Enter" })
      expect(onSave).not.toHaveBeenCalled()
      expect(onSaveKeepEditing).not.toHaveBeenCalled()
    })

    it("ignores Ctrl+S / Ctrl+Enter when not editing", () => {
      const onSave = vi.fn()
      const onSaveKeepEditing = vi.fn()
      renderView({ onSave, onSaveKeepEditing })
      const card = screen.getByTestId("test-module")
      fireEvent.keyDown(card, { key: "s", ctrlKey: true })
      fireEvent.keyDown(card, { key: "Enter", ctrlKey: true })
      expect(onSave).not.toHaveBeenCalled()
      expect(onSaveKeepEditing).not.toHaveBeenCalled()
    })
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => (
      <EditableModule data-test="test-module" icon={icon} title="Test Section" isEditing={false} onEdit={vi.fn()} onSave={vi.fn()} onSaveKeepEditing={vi.fn()} onCancel={vi.fn()} />
    ))
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  describe("readOnly mode", () => {
    function renderReadOnly(overrides: Partial<ComponentProps<typeof EditableModule>> = {}) {
      return render(() => (
        <ReadOnlyProvider value={() => true}>
          <EditableModule data-test="test-module"
            icon={icon}
            title="Test Section"
            isEditing={false}
            onEdit={vi.fn()}
            onSave={vi.fn()}
            onSaveKeepEditing={vi.fn()}
            onCancel={vi.fn()}
            {...overrides}
          />
        </ReadOnlyProvider>
      ))
    }

    it("does not render the Edit button", () => {
      renderReadOnly()
      expect(screen.queryByRole("button", { name: /edit/i })).not.toBeInTheDocument()
    })

    it("still renders the title", () => {
      renderReadOnly()
      expect(screen.getByText("Test Section")).toBeInTheDocument()
    })

    it("still renders children content", () => {
      render(() => (
        <ReadOnlyProvider value={() => true}>
          <EditableModule data-test="test-module" icon={icon} title="S" isEditing={false} onEdit={vi.fn()} onSave={vi.fn()} onSaveKeepEditing={vi.fn()} onCancel={vi.fn()}>
            <span>display content</span>
          </EditableModule>
        </ReadOnlyProvider>
      ))
      expect(screen.getByText("display content")).toBeInTheDocument()
    })
  })

  // A campaign locks its modules while offline, which can happen with a form open
  describe("becoming read-only while editing", () => {
    function renderLocking() {
      const [readOnly, setReadOnly] = createSignal(false)
      const onSave = vi.fn()
      const onSaveKeepEditing = vi.fn()
      const onCancel = vi.fn()
      const result = render(() => (
        <ReadOnlyProvider value={readOnly}>
          <EditableModule data-test="test-module" icon={icon} title="S" isEditing={true}
            headerActions={<button data-test="level-up">Level Up</button>}
            onEdit={vi.fn()} onSave={onSave} onSaveKeepEditing={onSaveKeepEditing} onCancel={onCancel} />
        </ReadOnlyProvider>
      ))
      setReadOnly(true)
      return { ...result, onSave, onSaveKeepEditing, onCancel }
    }

    it("keeps Cancel, so the form isn't stranded", () => {
      const { onCancel } = renderLocking()

      fireEvent.click(screen.getByTestId("test-module-cancel"))

      expect(onCancel).toHaveBeenCalled()
    })

    it("disables Save and says why", () => {
      renderLocking()

      expect(screen.getByTestId("test-module-save")).toBeDisabled()
      expect(screen.getByTestId("test-module-reconnect")).toHaveTextContent("Reconnect to save")
    })

    it("ignores the save shortcuts", () => {
      const { onSave, onSaveKeepEditing } = renderLocking()

      fireEvent.keyDown(screen.getByTestId("test-module"), { key: "s", ctrlKey: true })
      fireEvent.keyDown(screen.getByTestId("test-module"), { key: "Enter", ctrlKey: true })

      expect(onSaveKeepEditing).not.toHaveBeenCalled()
      expect(onSave).not.toHaveBeenCalled()
    })

    it("hides the header actions", () => {
      renderLocking()

      expect(screen.queryByTestId("level-up")).not.toBeInTheDocument()
    })

    it("has no accessibility violations", async () => {
      const { container } = renderLocking()

      const results = await axe(container)
      expect(results.violations).toHaveLength(0)
    })
  })
})
