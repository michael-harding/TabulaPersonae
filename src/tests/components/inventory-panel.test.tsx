import { axe } from "vitest-axe"
import type { ComponentProps } from "solid-js"

import { InventoryPanel, type Coins } from "@/components/inventory-panel"
import type { Equipment } from "@/lib/character-types"

import { render, screen, fireEvent, within, cleanupPortals, confirmClick } from "../test-utils"

const NO_COINS: Coins = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }

function makeItem(overrides: Partial<Equipment> = {}): Equipment {
  return { id: "rope", name: "Rope", quantity: 2, weight: 10, description: "", equipped: false, type: "other", ...overrides }
}

const ring = makeItem({
  id: "ring", name: "Ring of Protection", weight: 0, quantity: 1, magic: true, requiresAttunement: true,
  modifiers: { armorClass: 1 },
})

function renderPanel(overrides: Partial<ComponentProps<typeof InventoryPanel>> = {}) {
  const props = {
    onSaveItem: vi.fn(),
    onDeleteItem: vi.fn(),
    onPatchItem: vi.fn(),
    onCoinsChange: vi.fn(),
  }
  const result = render(() => (
    <InventoryPanel title="Party Inventory" equipment={[makeItem(), ring]} coins={{ ...NO_COINS, gp: 3 }} spells={[]}
      partyMode {...props} {...overrides} />
  ))
  return { ...result, ...props }
}

describe("InventoryPanel", () => {
  beforeEach(() => {
    cleanupPortals()
  })

  it("shows the title", () => {
    renderPanel()

    expect(screen.getByText("Party Inventory")).toBeInTheDocument()
  })

  describe("in party mode", () => {
    it("has no Currently Equipped section, even for an item stored as equipped", () => {
      renderPanel({ equipment: [makeItem({ equipped: true })] })

      expect(screen.queryByText("Currently Equipped")).not.toBeInTheDocument()
    })

    it("shows item names as headings instead of equip and attune toggles", () => {
      renderPanel()

      expect(screen.getByTestId("equipment-item-name-rope")).toHaveTextContent("Rope")
      expect(screen.queryByTestId("equipment-toggle-equipped-rope")).not.toBeInTheDocument()
      expect(screen.queryByTestId("magic-item-toggle-equipped-ring")).not.toBeInTheDocument()
      expect(screen.queryByTestId("magic-item-toggle-attuned-ring")).not.toBeInTheDocument()
    })

    it("lists what an item does without saying it is inactive", () => {
      renderPanel()

      expect(screen.getByTestId("magic-items-section")).toHaveTextContent("AC +1")
      expect(screen.queryByText("(inactive)")).not.toBeInTheDocument()
      expect(screen.queryByText(/equip to activate/)).not.toBeInTheDocument()
    })

    it("leaves equipped, attuned and granted spells out of the item form", () => {
      renderPanel()

      fireEvent.click(screen.getByTestId("magic-item-edit-ring"))
      const modal = screen.getByRole("dialog")

      expect(within(modal).queryByTestId("equipped")).not.toBeInTheDocument()
      expect(within(modal).queryByTestId("item-attuned")).not.toBeInTheDocument()
      expect(within(modal).queryByTestId("modifier-group-granted-spells")).not.toBeInTheDocument()
    })

    it("has no accessibility violations", async () => {
      const { container } = renderPanel()

      const results = await axe(container)
      expect(results.violations).toHaveLength(0)
    })
  })

  describe("passing edits up", () => {
    it("passes a new item as new", () => {
      const { onSaveItem } = renderPanel()

      fireEvent.click(screen.getByTestId("add-equipment-button"))
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Shield" } })
      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))

      expect(onSaveItem).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: "Shield" }), true)
    })

    it("passes an edited item as not new", () => {
      const { onSaveItem } = renderPanel()

      fireEvent.click(screen.getByTestId("equipment-edit-rope"))
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Silk Rope" } })
      fireEvent.click(within(modal).getByRole("button", { name: /update item/i }))

      expect(onSaveItem).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "rope", name: "Silk Rope" }), false)
    })

    it("passes a deleted item's id", () => {
      const { onDeleteItem } = renderPanel()

      confirmClick(screen.getByTestId("equipment-delete-rope"))

      expect(onDeleteItem).toHaveBeenCalledExactlyOnceWith("rope")
    })

    it("passes only the fields that changed", () => {
      const { onPatchItem } = renderPanel()

      fireEvent.click(screen.getByTestId("equipment-quantity-rope-increase"))

      expect(onPatchItem).toHaveBeenCalledExactlyOnceWith("rope", { quantity: 3 })
    })

    it("passes only the denominations that changed", () => {
      const { onCoinsChange } = renderPanel()

      fireEvent.click(screen.getByTestId("currency-gp-decrease"))

      expect(onCoinsChange).toHaveBeenCalledExactlyOnceWith({ gp: 2 })
    })
  })

  it("shows the rows it is given", () => {
    renderPanel({
      capacityRow: <div data-test="capacity">capacity</div>,
      attunementRow: <div data-test="attunement">attunement</div>,
    })

    expect(screen.getByTestId("capacity")).toBeInTheDocument()
    expect(within(screen.getByTestId("magic-items-section")).getByTestId("attunement")).toBeInTheDocument()
  })
})
