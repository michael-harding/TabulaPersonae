import { axe } from "vitest-axe"
import userEvent from "@testing-library/user-event"

import { EquipmentInventoryModule } from "@/components/equipment-inventory-module"
import { createDefaultCharacter } from "@/lib/character-types"
import type { Character, Equipment } from "@/lib/character-types"
import { ReadOnlyProvider } from "@/lib/read-only-context"

import { render, screen, fireEvent, within, waitFor, cleanupPortals, confirmClick } from "../test-utils"

function makeItem(overrides: Partial<Equipment> = {}): Equipment {
  return {
    id: "item-1",
    name: "Rope",
    quantity: 1,
    weight: 2,
    description: "",
    equipped: false,
    type: "other",
    ...overrides,
  }
}

function makeMagicItem(overrides: Partial<Equipment> = {}): Equipment {
  return {
    id: "magic-1",
    name: "Ring of Protection",
    quantity: 1,
    weight: 0,
    description: "",
    equipped: false,
    type: "other",
    magic: true,
    requiresAttunement: true,
    attuned: false,
    ...overrides,
  }
}

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return { ...createDefaultCharacter(), ...overrides }
}

describe("EquipmentInventoryModule", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
  })

  describe("empty inventory", () => {
    it("renders the Equipment & Inventory heading", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("Equipment & Inventory")).toBeInTheDocument()
    })

    it("shows 0 lbs total weight badge", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("0 lbs")).toBeInTheDocument()
    })

    it("renders the Add Item button", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByRole("button", { name: /add item/i })).toBeInTheDocument()
    })

    it("shows the empty state message", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("No equipment added yet.")).toBeInTheDocument()
    })

    it("renders the search input", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByPlaceholderText("Search equipment...")).toBeInTheDocument()
    })
  })

  describe("with items", () => {
    it("renders the item name", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [makeItem({ name: "Torch" })] })} onUpdate={vi.fn()} />)
      expect(screen.getByText("Torch")).toBeInTheDocument()
    })

    it("calculates total weight correctly (weight × quantity)", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ weight: 5, quantity: 2 })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText("10 lbs")).toBeInTheDocument()
    })

    // Regression: 0.1 + 0.2 === 0.30000000000000004 in floating point — the total weight
    // badge must show a rounded value, not the raw accumulated sum.
    it("rounds total weight to one decimal place despite floating-point drift", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({
            equipment: [makeItem({ id: "a", weight: 0.1, quantity: 1 }), makeItem({ id: "b", weight: 0.2, quantity: 1 })],
          })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText("0.3 lbs")).toBeInTheDocument()
    })

    it("shows 'Currently Equipped' section when items are equipped", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ equipped: true })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText("Currently Equipped")).toBeInTheDocument()
    })

    it("does not show 'Currently Equipped' section when no items are equipped", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ equipped: false })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.queryByText("Currently Equipped")).not.toBeInTheDocument()
    })

    it("shows 'Equipped' badge on equipped items", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ equipped: true })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getAllByText("Equipped").length).toBeGreaterThanOrEqual(1)
    })

    it("shows item description when present", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ description: "50 feet of rope" })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText("50 feet of rope")).toBeInTheDocument()
    })

    it("shows item quantity", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ quantity: 3 })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(within(screen.getByText("Qty:").parentElement!).getByText("3")).toBeInTheDocument()
    })

    it("shows weight display when weight > 0", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ weight: 5, quantity: 1 })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText(/Weight:/)).toBeInTheDocument()
    })

    // Regression: 0.1 * 3 === 0.30000000000000004 in floating point — displayed weight
    // must be rounded, not the raw product.
    it("rounds a floating-point-prone per-item weight to one decimal place", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ weight: 0.1, quantity: 3 })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText(/Weight: 0\.3 lbs/)).toBeInTheDocument()
    })
  })

  describe("search filter", () => {
    it("filters items by name", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({
            equipment: [
              makeItem({ id: "i1", name: "Rope" }),
              makeItem({ id: "i2", name: "Torch" }),
            ],
          })}
          onUpdate={vi.fn()}
        />
      ))
      fireEvent.input(screen.getByPlaceholderText("Search equipment..."), {
        target: { value: "rope" },
      })
      expect(screen.getByText("Rope")).toBeInTheDocument()
      expect(screen.queryByText("Torch")).not.toBeInTheDocument()
    })

    it("shows 'No items match your search.' when no results", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ name: "Rope" })] })}
          onUpdate={vi.fn()}
        />
      ))
      fireEvent.input(screen.getByPlaceholderText("Search equipment..."), {
        target: { value: "xyz" },
      })
      expect(screen.getByText("No items match your search.")).toBeInTheDocument()
    })

    describe("with magic items", () => {
      const search = (value: string) => fireEvent.input(screen.getByTestId("equipment-search-input"), { target: { value } })
      const magicSection = () => within(screen.getByTestId("magic-items-section"))

      beforeEach(() => {
        render(() => (
          <EquipmentInventoryModule
            character={makeCharacter({
              equipment: [
                makeItem({ id: "i1", name: "Rope" }),
                makeMagicItem({ id: "m1", name: "Ring of Protection", attuned: true }),
                makeMagicItem({ id: "m2", name: "Bag of Holding", description: "Bigger on the inside" }),
              ],
            })}
            onUpdate={vi.fn()}
          />
        ))
      })

      it.each([
        ["name", "BAG"],
        ["description", "bigger"],
      ])("filters magic items by %s", (_field, term) => {
        search(term)
        expect(magicSection().getByText("Bag of Holding")).toBeInTheDocument()
        expect(screen.queryByText("Ring of Protection")).not.toBeInTheDocument()
      })

      it("does not say nothing matches when only a magic item does", () => {
        search("bag")
        expect(screen.queryByText("Rope")).not.toBeInTheDocument()
        expect(screen.queryByText("No items match your search.")).not.toBeInTheDocument()
      })

      it("shows every item again once the search is cleared", () => {
        search("bag")
        fireEvent.click(screen.getByTestId("equipment-search-input-clear"))
        for (const name of ["Rope", "Ring of Protection", "Bag of Holding"]) expect(screen.getByText(name)).toBeInTheDocument()
      })

      it("says nothing matches when neither list has a match", () => {
        search("xyz")
        expect(screen.queryByText("Bag of Holding")).not.toBeInTheDocument()
        expect(screen.getByText("No items match your search.")).toBeInTheDocument()
      })

      it("still counts attuned items the search hides", () => {
        search("rope")
        expect(screen.queryByText("Ring of Protection")).not.toBeInTheDocument()
        expect(magicSection().getByText("1/")).toBeInTheDocument()
      })
    })
  })

  it("puts the search and Currently Equipped above Magic Items", () => {
    render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [makeItem({ equipped: true })] })} onUpdate={vi.fn()} />)
    const magicItems = screen.getByTestId("magic-items-section")
    for (const element of [screen.getByTestId("equipment-search-input"), screen.getByText("Currently Equipped")]) {
      expect(element.compareDocumentPosition(magicItems) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
  })

  describe("quantity adjustment", () => {
    it("calls onUpdate with quantity + 1 when + is clicked", () => {
      const onUpdate = vi.fn()
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ quantity: 2 })] })}
          onUpdate={onUpdate}
        />
      ))
      fireEvent.click(screen.getByRole("button", { name: /^increase .* quantity$/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ quantity: 3 })]),
        })
      )
    })

    it("calls onUpdate with quantity - 1 when - is clicked (qty > 1)", () => {
      const onUpdate = vi.fn()
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ quantity: 3 })] })}
          onUpdate={onUpdate}
        />
      ))
      fireEvent.click(screen.getByRole("button", { name: /^decrease .* quantity$/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ quantity: 2 })]),
        })
      )
    })

    it("the - button is disabled when quantity is 1", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ quantity: 1 })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByRole("button", { name: /^decrease .* quantity$/i })).toBeDisabled()
    })
  })

  describe("toggle equipped", () => {
    it("calls onUpdate with toggled equipped state", () => {
      const onUpdate = vi.fn()
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ equipped: false })] })}
          onUpdate={onUpdate}
        />
      ))
      fireEvent.click(screen.getByLabelText(/^Toggle equipped/))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ equipped: true })]),
        })
      )
    })

    // Regression: this checkbox+name pair used to be wrapped in a single native <label>. A real
    // click on the visible (styled) checkbox square triggered both Kobalte's own toggle and the
    // browser's native label→control click forwarding (since the square is a plain <div>, not
    // the labelable element itself), and the two toggles canceled out — the checkbox looked
    // unresponsive to real clicks even though synthetic fireEvent.click on the input worked fine.
    // Fixed by giving the checkbox its own aria-label instead of relying on hand-rolled <label>
    // wrapping. The name is now the shared Checkbox's own `label` (inside the card's heading),
    // which toggles exactly once. This test locks in that clicking the name still toggles equipped.
    it("also toggles equipped when the item name is clicked", () => {
      const onUpdate = vi.fn()
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ name: "Torch", equipped: false })] })}
          onUpdate={onUpdate}
        />
      ))
      fireEvent.click(screen.getByText("Torch"))
      expect(onUpdate).toHaveBeenCalledTimes(1)
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ equipped: true })]),
        })
      )
    })

    it("shows the item name as the card's heading and the checkbox's label, not a button", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [makeItem({ name: "Torch" })] })} onUpdate={vi.fn()} />)
      const name = screen.getByText("Torch")
      expect(name.tagName).toBe("LABEL")
      expect(screen.getByRole("heading", { name: "Torch" })).toContainElement(name)
      expect(screen.queryByRole("button", { name: "Torch" })).not.toBeInTheDocument()
    })
  })

  describe("Add Item modal", () => {
    it("opens the Add New Item modal when Add Item is clicked", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /add item/i }))
      expect(screen.getByText("Add New Item")).toBeInTheDocument()
    })

    it("closes the modal when Cancel is clicked", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("button", { name: /cancel/i }))
      expect(screen.getByRole("dialog")).toHaveAttribute("data-closed")
    })

    it("does not call onUpdate when name is empty", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))
      expect(onUpdate).not.toHaveBeenCalled()
    })

    it("calls onUpdate with the new item on valid submit", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Shield" } })
      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ name: "Shield" })]),
        })
      )
    })

    it("sets type to 'other' for new items added via modal", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Shield" } })
      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ type: "other" })]),
        })
      )
    })
  })

  describe("Edit Item modal", () => {
    it("opens the Edit Item modal when the edit icon button is clicked", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ name: "Torch" })] })}
          onUpdate={vi.fn()}
        />
      ))
      fireEvent.click(screen.getByRole("button", { name: /edit torch/i }))
      expect(screen.getByText("Edit Item")).toBeInTheDocument()
    })

    it("pre-fills the form with existing item data", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ name: "Torch", quantity: 5 })] })}
          onUpdate={vi.fn()}
        />
      ))
      fireEvent.click(screen.getByRole("button", { name: /edit torch/i }))
      expect(screen.getByLabelText(/item name/i)).toHaveValue("Torch")
    })

    it("calls onUpdate with updated item data on save", () => {
      const onUpdate = vi.fn()
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ name: "Torch" })] })}
          onUpdate={onUpdate}
        />
      ))
      fireEvent.click(screen.getByRole("button", { name: /edit torch/i }))
      const nameInput = screen.getByLabelText(/item name/i)
      fireEvent.input(nameInput, { target: { value: "Lantern" } })
      fireEvent.click(screen.getByRole("button", { name: /update item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ name: "Lantern" })]),
        })
      )
    })

    // Regression: the "This is a Magic Item" checkbox's <label for> was pointed at a
    // non-labelable wrapper element, so clicking the label text (the natural way a user
    // toggles a labelled checkbox) never checked the box — the Magic Item Details section,
    // including all Tier 2 grant fields, could never be reached when editing an existing item.
    it("reveals Magic Item Details and promotes the item when its label is clicked", () => {
      const onUpdate = vi.fn()
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ name: "Torch" })] })}
          onUpdate={onUpdate}
        />
      ))
      fireEvent.click(screen.getByRole("button", { name: /edit torch/i }))
      expect(screen.queryByText("Magic Item Details")).not.toBeInTheDocument()

      fireEvent.click(screen.getByText("This is a Magic Item"))
      expect(screen.getByText("Magic Item Details")).toBeInTheDocument()

      fireEvent.click(screen.getByRole("button", { name: /update item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ name: "Torch", magic: true })]),
        })
      )
    })
  })

  describe("Delete item", () => {
    it("calls onUpdate with item removed when delete is clicked", () => {
      const onUpdate = vi.fn()
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ name: "Rope" })] })}
          onUpdate={onUpdate}
        />
      ))
      confirmClick(screen.getByRole("button", { name: /delete rope/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ equipment: [] })
      )
    })
  })

  describe("Action Kind (Used As)", () => {
    it("saves actionKind on the created item when a 'Used As' option is selected", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Potion of Healing" } })
      const usedAsSection = within(modal).getByText("Used As Action").closest("div")!
      fireEvent.click(within(usedAsSection).getByRole("combobox"))
      fireEvent.click(screen.getByRole("option", { name: "Bonus Action" }))
      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([
            expect.objectContaining({ name: "Potion of Healing", actionKind: "bonus-action" }),
          ]),
        })
      )
    })

    it("omits actionKind when 'Used As' is left at None", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Rope" } })
      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([
            expect.objectContaining({ name: "Rope", actionKind: undefined }),
          ]),
        })
      )
    })

    it("shows the action kind badge on a general item card", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ name: "Potion of Healing", actionKind: "bonus-action" })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByText("Bonus Action")).toBeInTheDocument()
    })

    it("does not show an action kind badge when actionKind is not set", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ name: "Rope" })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.queryByText("Bonus Action")).not.toBeInTheDocument()
      expect(screen.queryByText("Action")).not.toBeInTheDocument()
    })

    it("pre-fills the Used As select and preserves actionKind when editing an existing item", () => {
      const onUpdate = vi.fn()
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeItem({ name: "Scroll of Fireball", actionKind: "action" })] })}
          onUpdate={onUpdate}
        />
      ))
      fireEvent.click(screen.getByRole("button", { name: /edit scroll of fireball/i }))
      const modal = screen.getByRole("dialog")
      const usedAsSection = within(modal).getByText("Used As Action").closest("div")!
      expect(within(usedAsSection).getByText("Action")).toBeInTheDocument()
      fireEvent.click(within(modal).getByRole("button", { name: /update item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([
            expect.objectContaining({ name: "Scroll of Fireball", actionKind: "action" }),
          ]),
        })
      )
    })
  })

  describe("Coins", () => {
    it("renders CP, SP, EP, GP, PP labels", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      expect(screen.getByText("CP")).toBeInTheDocument()
      expect(screen.getByText("SP")).toBeInTheDocument()
      expect(screen.getByText("EP")).toBeInTheDocument()
      expect(screen.getByText("GP")).toBeInTheDocument()
      expect(screen.getByText("PP")).toBeInTheDocument()
    })

    it("shows 0 for all coin denominations by default", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      const spinbuttons = screen.getAllByRole("spinbutton")
      // First 5 spinbuttons are coin fields (CP SP EP GP PP)
      spinbuttons.slice(0, 5).forEach((input) => {
        expect(input).toHaveValue(0)
      })
    })

    it("calls onUpdate with updated GP when GP field changes", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      const spinbuttons = screen.getAllByRole("spinbutton")
      // GP is the 4th coin field (index 3)
      fireEvent.input(spinbuttons[3], { target: { value: "50" } })
      fireEvent.blur(spinbuttons[3])
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ coins: expect.objectContaining({ gp: 50 }) })
      )
    })

    describe("decreasing a denomination", () => {
      const noCoins = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }

      function decrease(denom: keyof typeof noCoins, coins: Partial<typeof noCoins> | undefined) {
        const onUpdate = vi.fn()
        const character = makeCharacter({ coins: coins ? { ...noCoins, ...coins } : undefined })
        render(() => <EquipmentInventoryModule character={character} onUpdate={onUpdate} />)
        fireEvent.click(screen.getByTestId(`currency-${denom}-decrease`))
        return onUpdate
      }

      it("takes one coin when the denomination has any", () => {
        const onUpdate = decrease("gp", { gp: 3, sp: 4 })
        expect(onUpdate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ coins: { ...noCoins, gp: 2, sp: 4 } }))
      })

      it("breaks one coin of the next larger denomination that has any when it is empty", () => {
        const onUpdate = decrease("sp", { gp: 2 })
        expect(onUpdate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ coins: { ...noCoins, sp: 9, gp: 1 } }))
      })

      it("changes nothing when it is empty and no larger coin can be broken", () => {
        const onUpdate = decrease("gp", { cp: 500, sp: 50 })
        expect(onUpdate).not.toHaveBeenCalled()
      })

      it("changes nothing for a character with no coins recorded at all", () => {
        const onUpdate = decrease("cp", undefined)
        expect(onUpdate).not.toHaveBeenCalled()
      })
    })
  })

  describe("Magic Items section", () => {
    it("renders the Magic Items section heading for both editions", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter({ edition: "2024" })} onUpdate={vi.fn()} />)
      expect(screen.getByText("Magic Items")).toBeInTheDocument()
    })

    it("renders the Magic Items section in 2014 mode too", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter({ edition: "2014" })} onUpdate={vi.fn()} />)
      expect(screen.getByText("Magic Items")).toBeInTheDocument()
    })

    it("renders magic item names", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [makeMagicItem({ name: "Ring of Protection" })] })} onUpdate={vi.fn()} />)
      const section = screen.getByTestId("magic-items-section")
      expect(within(section).getByText("Ring of Protection")).toBeInTheDocument()
    })

    it("shows the action kind badge on a magic item card", () => {
      const item = makeMagicItem({ name: "Wand of Magic Missiles", actionKind: "action" })
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={vi.fn()} />)
      const section = screen.getByTestId("magic-items-section")
      expect(within(section).getByText("Action")).toBeInTheDocument()
    })

    // Magic items are still equipment first — a magic weapon/armor keeps the same
    // type badge and stat line mundane equipment shows, not just the magic-specific info.
    it("shows the Weapon type badge and damage stats for a magic weapon", () => {
      const item = makeMagicItem({
        name: "Flame Tongue",
        type: "weapon",
        weaponStats: { damage: "1d8", damageType: "slashing", weaponRange: "5 ft", attackAbility: "str", proficient: true },
      })
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={vi.fn()} />)
      const section = screen.getByTestId("magic-items-section")
      expect(within(section).getByText("weapon")).toBeInTheDocument()
      expect(within(section).getByText(/1d8 slashing.*5 ft/)).toBeInTheDocument()
    })

    it("shows the Armor type badge and AC stats for a magic armor item", () => {
      const item = makeMagicItem({
        name: "Adamantine Plate",
        type: "armor",
        armorStats: { baseAC: 18, armorType: "heavy" },
      })
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={vi.fn()} />)
      const section = screen.getByTestId("magic-items-section")
      expect(within(section).getByText("armor")).toBeInTheDocument()
      expect(within(section).getByText(/AC 18.*heavy/)).toBeInTheDocument()
    })

    it("shows 'Attuned' badge when item is attuned", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [makeMagicItem({ name: "Staff of Power", attuned: true })] })} onUpdate={vi.fn()} />)
      expect(screen.getByText("Attuned")).toBeInTheDocument()
    })

    it("does not show 'Attuned' badge when item is not attuned", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [makeMagicItem({ name: "Bag of Holding", attuned: false })] })} onUpdate={vi.fn()} />)
      expect(screen.queryByText("Attuned")).not.toBeInTheDocument()
    })

    it("shows attuned count vs the (calculated) attunement limit in the heading", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [makeMagicItem({ name: "Staff", attuned: true })] })} onUpdate={vi.fn()} />)
      expect(screen.getByText("1/")).toBeInTheDocument()
      expect(screen.getByText("attuned")).toBeInTheDocument()
      expect(screen.getByTestId("attunement-limit-row")).toHaveTextContent("3")
    })

    it("does not show an over-limit warning when at or below the attunement limit", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({
            equipment: [makeMagicItem({ id: "1", attuned: true }), makeMagicItem({ id: "2", attuned: true }), makeMagicItem({ id: "3", attuned: true })],
          })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.queryByLabelText(/over attunement limit/i)).not.toBeInTheDocument()
    })

    it("shows an over-limit warning when attuned count exceeds the attunement limit", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({
            equipment: [
              makeMagicItem({ id: "1", attuned: true }),
              makeMagicItem({ id: "2", attuned: true }),
              makeMagicItem({ id: "3", attuned: true }),
              makeMagicItem({ id: "4", attuned: true }),
            ],
          })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getByLabelText(/over attunement limit/i)).toBeInTheDocument()
    })

    it("calls onUpdate when deleting a magic item", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [makeMagicItem({ name: "Ring" })] })} onUpdate={onUpdate} />)
      confirmClick(screen.getAllByRole("button", { name: /delete ring/i })[0])
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ equipment: [] }))
    })

    it("creates a magic item via the general Add Item button by checking 'This is a Magic Item'", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /^add item$/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Wand of Magic Missiles" } })
      fireEvent.click(within(modal).getByText("This is a Magic Item"))
      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ name: "Wand of Magic Missiles", magic: true })]),
        })
      )
    })

    // Each checkbox names its item, as the equipped ones do; "Toggle attuned" alone could be any of them
    it("names the item each attunement checkbox belongs to", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [
        makeMagicItem({ id: "a", name: "Ring of Protection", requiresAttunement: true }),
        makeMagicItem({ id: "b", name: "Cloak of Elvenkind", requiresAttunement: true }),
      ] })} onUpdate={vi.fn()} />)
      expect(screen.getByRole("checkbox", { name: "Toggle attuned: Ring of Protection" })).toBeInTheDocument()
      expect(screen.getByRole("checkbox", { name: "Toggle attuned: Cloak of Elvenkind" })).toBeInTheDocument()
      expect(screen.queryByRole("checkbox", { name: "Toggle attuned" })).not.toBeInTheDocument()
    })

    it("toggles attunement from the Magic Items list", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [makeMagicItem({ name: "Ring", attuned: false })] })} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByLabelText("Toggle attuned: Ring"))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ attuned: true })]),
        })
      )
    })

    // Magic items also appear in the general equipment list below, which already has its own
    // "Toggle equipped" checkbox — this covers the same toggle now offered directly in the
    // Magic Items list itself, so items don't need to be found twice to be equipped.
    it("allows equipping a magic item directly from the Magic Items list", () => {
      const onUpdate = vi.fn()
      render(() => (
        <EquipmentInventoryModule character={makeCharacter({ equipment: [makeMagicItem({ name: "Ring", equipped: false })] })} onUpdate={onUpdate} />
      ))
      const section = screen.getByTestId("magic-items-section")
      fireEvent.click(within(section).getByLabelText(/^Toggle equipped/))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ equipped: true })]),
        })
      )
    })

    it("also toggles equipped when a magic item's name is clicked in the Magic Items list", () => {
      const onUpdate = vi.fn()
      render(() => (
        <EquipmentInventoryModule character={makeCharacter({ equipment: [makeMagicItem({ name: "Ring", equipped: false })] })} onUpdate={onUpdate} />
      ))
      const section = screen.getByTestId("magic-items-section")
      fireEvent.click(within(section).getByText("Ring"))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ equipped: true })]),
        })
      )
    })

    it("shows an 'Equipped' badge on an equipped magic item in the Magic Items list", () => {
      render(() => (
        <EquipmentInventoryModule character={makeCharacter({ equipment: [makeMagicItem({ name: "Cloak", equipped: true })] })} onUpdate={vi.fn()} />
      ))
      const section = screen.getByTestId("magic-items-section")
      expect(within(section).getByText("Equipped")).toBeInTheDocument()
    })

    it("does not render an equip checkbox for magic items in readOnly mode", () => {
      render(() => (
        <ReadOnlyProvider value={() => true}>
          <EquipmentInventoryModule character={makeCharacter({ equipment: [makeMagicItem({ name: "Ring" })] })} onUpdate={vi.fn()} />
        </ReadOnlyProvider>
      ))
      const section = screen.getByTestId("magic-items-section")
      expect(within(section).queryByLabelText(/^Toggle equipped/)).not.toBeInTheDocument()
      expect(within(section).getByText("Ring")).toBeInTheDocument()
    })

    // Regression: the "Toggle attuned" checkbox previously relied solely on `title` for its
    // accessible name, which axe flags as a "label-title-only" violation (titles aren't a
    // reliable name source for all assistive tech). The default axe test elsewhere in this
    // file renders no magic items, so it never exercised this checkbox.
    it("has no accessibility violations with an attunement-requiring magic item present", async () => {
      const { container } = render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeMagicItem({ name: "Ring", requiresAttunement: true, attuned: false })] })}
          onUpdate={vi.fn()}
        />
      ))
      const results = await axe(container)
      expect(results.violations).toHaveLength(0)
    })

    it("marks each available charge with a backpack", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeMagicItem({ name: "Wand", spentCharges: 0, maxUses: 3, rechargeOn: "long-rest" })] })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getAllByLabelText("Charge available (click to use)")[0].querySelector(".lucide-backpack")).not.toBeNull()
    })

    it("shows charge pips and spends a charge when clicked", () => {
      const onUpdate = vi.fn()
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({ equipment: [makeMagicItem({ name: "Wand", spentCharges: 0, maxUses: 3, rechargeOn: "long-rest" })] })}
          onUpdate={onUpdate}
        />
      ))
      fireEvent.click(screen.getAllByLabelText("Charge available (click to use)")[0])
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ spentCharges: 1 })]),
        })
      )
    })
  })

  describe("Item modifier bonuses", () => {
    function setNumericValue(input: HTMLElement, value: string) {
      fireEvent.input(input, { target: { value } })
      fireEvent.blur(input)
    }

    it("shows the Bonuses section when adding a magic item", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /^add item$/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByText("This is a Magic Item"))
      expect(within(modal).getByText("Magic Item Details")).toBeInTheDocument()
      expect(within(modal).getByText("Combat Bonuses")).toBeInTheDocument()
    })

    it("submits nonzero AC, saving throw, and ability score bonuses as Equipment.modifiers", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /^add item$/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Ring of Protection" } })
      fireEvent.click(within(modal).getByText("This is a Magic Item"))
      fireEvent.click(within(modal).getByText("Combat Bonuses"))
      setNumericValue(screen.getByTestId("modifier-ac"), "1")
      fireEvent.click(within(modal).getByText("Saving Throws"))
      setNumericValue(screen.getByTestId("modifier-save-wisdom"), "2")
      fireEvent.click(within(modal).getByText("Ability Scores"))
      setNumericValue(screen.getByTestId("modifier-ability-strength"), "3")
      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([
            expect.objectContaining({
              name: "Ring of Protection",
              modifiers: { armorClass: 1, savingThrows: { wisdom: 2 }, abilityScores: { strength: 3 } },
            }),
          ]),
        })
      )
    })

    it("omits modifiers entirely when all bonus fields are left at zero", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /^add item$/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Bag of Holding" } })
      fireEvent.click(within(modal).getByText("This is a Magic Item"))
      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ name: "Bag of Holding", modifiers: undefined })]),
        })
      )
    })

    it("sets rechargeOn on the created item when Max Charges > 0 and a recharge option is selected", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /^add item$/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Wand of Magic Missiles" } })
      fireEvent.click(within(modal).getByText("This is a Magic Item"))
      fireEvent.click(within(modal).getByText("Charges"))
      setNumericValue(screen.getByTestId("item-max-uses"), "3")
      // The Recharge On select's trigger has no accessible name (its placeholder text
      // isn't exposed to the accessibility tree), so scope by its label's wrapping div.
      const rechargeSection = within(modal).getByText("Recharge On").closest("div")!
      fireEvent.click(within(rechargeSection).getByRole("combobox"))
      fireEvent.click(screen.getByRole("option", { name: "Long Rest" }))
      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([
            expect.objectContaining({ name: "Wand of Magic Missiles", maxUses: 3, rechargeOn: "long-rest" }),
          ]),
        })
      )
    })

    // Regression: rechargeOn lives in form state independently of maxUses. The Recharge On
    // select is only shown while Max Charges > 0, but resetting Max Charges back to 0
    // doesn't clear a previously-picked rechargeOn — the save logic must strip it.
    it("clears rechargeOn on save when Max Charges is reset to 0 after a recharge option was selected", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /^add item$/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Wand of Magic Missiles" } })
      fireEvent.click(within(modal).getByText("This is a Magic Item"))
      fireEvent.click(within(modal).getByText("Charges"))
      setNumericValue(screen.getByTestId("item-max-uses"), "3")
      // The Recharge On select's trigger has no accessible name (its placeholder text
      // isn't exposed to the accessibility tree), so scope by its label's wrapping div.
      const rechargeSection = within(modal).getByText("Recharge On").closest("div")!
      fireEvent.click(within(rechargeSection).getByRole("combobox"))
      fireEvent.click(screen.getByRole("option", { name: "Long Rest" }))
      setNumericValue(screen.getByTestId("item-max-uses"), "0")
      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([
            expect.objectContaining({ name: "Wand of Magic Missiles", maxUses: undefined, rechargeOn: undefined }),
          ]),
        })
      )
    })

    // Regression: editing Max Charges on an item that already has spent charges used to
    // hard-reset `uses` to 0 regardless of direction, silently "recharging" the item as a
    // side effect of an unrelated edit (e.g. correcting the max). It must clamp instead.
    it("clamps charges (not reset to 0) when Max Charges is edited on an item with spent charges", () => {
      const item = makeMagicItem({ name: "Wand", spentCharges: 2, maxUses: 3 })
      const onUpdate = vi.fn()
      render(() => (
        <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={onUpdate} />
      ))
      fireEvent.click(screen.getAllByRole("button", { name: /edit wand/i })[0])
      setNumericValue(screen.getByTestId("item-max-uses"), "4")
      expect((screen.getByTestId("item-uses-charges") as HTMLInputElement).value).toBe("2")
      fireEvent.click(screen.getByRole("button", { name: /update item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ name: "Wand", spentCharges: 2, maxUses: 4 })]),
        })
      )
    })

    it("clamps charges down when Max Charges is edited below the current spent-charges count", () => {
      const item = makeMagicItem({ name: "Wand", spentCharges: 2, maxUses: 3 })
      const onUpdate = vi.fn()
      render(() => (
        <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={onUpdate} />
      ))
      fireEvent.click(screen.getAllByRole("button", { name: /edit wand/i })[0])
      setNumericValue(screen.getByTestId("item-max-uses"), "1")
      expect((screen.getByTestId("item-uses-charges") as HTMLInputElement).value).toBe("1")
      fireEvent.click(screen.getByRole("button", { name: /update item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ name: "Wand", spentCharges: 1, maxUses: 1 })]),
        })
      )
    })

    it("pre-fills bonus inputs when editing an item with existing modifiers", () => {
      const item = makeMagicItem({
        name: "Cloak of Protection",
        modifiers: { armorClass: 1, savingThrows: { wisdom: 2 }, abilityScores: { strength: 3 } },
      })
      render(() => (
        <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={vi.fn()} />
      ))
      fireEvent.click(screen.getAllByRole("button", { name: /edit cloak of protection/i })[0])
      expect((screen.getByTestId("modifier-ac") as HTMLInputElement).value).toBe("1")
      expect((screen.getByTestId("modifier-save-wisdom") as HTMLInputElement).value).toBe("2")
      expect((screen.getByTestId("modifier-ability-strength") as HTMLInputElement).value).toBe("3")
    })

    it("keeps all modifier groups collapsed by default when adding a new magic item", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /^add item$/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByText("This is a Magic Item"))
      expect(screen.queryByTestId("modifier-save-wisdom")).not.toBeInTheDocument()
      expect(screen.queryByTestId("modifier-ability-strength")).not.toBeInTheDocument()
      expect(screen.queryByTestId("modifier-sense-darkvision")).not.toBeInTheDocument()
    })

    it("only auto-expands modifier groups that already have values when editing", () => {
      const item = makeMagicItem({
        name: "Boots of the Winterlands",
        modifiers: { senses: { darkvision: 60 } },
      })
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getAllByRole("button", { name: /edit boots of the winterlands/i })[0])
      // Senses has a value, so it auto-expands...
      expect((screen.getByTestId("modifier-sense-darkvision") as HTMLInputElement).value).toBe("60")
      // ...but unrelated groups with no values stay collapsed.
      expect(screen.queryByTestId("modifier-save-wisdom")).not.toBeInTheDocument()
      expect(screen.queryByTestId("modifier-fly-speed")).not.toBeInTheDocument()
    })

    it("shows an active bonus summary in the Magic Items list", () => {
      const item = makeMagicItem({ name: "Ring of Protection", equipped: true, attuned: true, modifiers: { armorClass: 1 } })
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={vi.fn()} />)
      expect(screen.getByText("AC +1")).toBeInTheDocument()
      expect(screen.queryByText("(inactive)")).not.toBeInTheDocument()
    })

    it("marks the bonus summary inactive when the item requires attunement and is not attuned", () => {
      const item = makeMagicItem({ name: "Ring of Protection", equipped: true, requiresAttunement: true, attuned: false, modifiers: { armorClass: 1 } })
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={vi.fn()} />)
      expect(screen.getByText("AC +1")).toBeInTheDocument()
      expect(screen.getByText("(inactive)")).toBeInTheDocument()
    })
  })

  describe("Item modifier bonuses — Tier 2 fields", () => {
    function setNumericValue(input: HTMLElement, value: string) {
      fireEvent.input(input, { target: { value } })
      fireEvent.blur(input)
    }

    it("submits senses, movement, carrying capacity, ability floors, and granted languages/proficiencies", async () => {
      const user = userEvent.setup()
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /^add item$/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Winged Boots" } })
      fireEvent.click(within(modal).getByText("This is a Magic Item"))

      fireEvent.click(within(modal).getByText("Senses"))
      setNumericValue(screen.getByTestId("modifier-sense-darkvision"), "60")

      fireEvent.click(within(modal).getByText("Movement & Weight"))
      setNumericValue(screen.getByTestId("modifier-fly-speed"), "30")
      setNumericValue(screen.getByTestId("modifier-capacity-bonus"), "20")

      fireEvent.click(within(modal).getByText("Ability Scores"))
      setNumericValue(screen.getByTestId("modifier-floor-strength"), "19")

      // Damage resistance picker (fixed-vocabulary dropdown)
      fireEvent.click(within(modal).getByText("Resistances & Immunities"))
      await user.click(within(modal).getByLabelText("Add damage resistance"))
      await waitFor(() => expect(screen.getByRole("menuitem", { name: "Fire" })).toBeInTheDocument())
      await user.click(screen.getByRole("menuitem", { name: "Fire" }))

      // Languages granted (free-text add)
      fireEvent.click(within(modal).getByText("Languages & Proficiencies"))
      const languageInput = within(modal).getByLabelText(/new language/i)
      fireEvent.input(languageInput, { target: { value: "Auran" } })
      fireEvent.keyDown(languageInput, { key: "Enter" })

      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))

      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([
            expect.objectContaining({
              name: "Winged Boots",
              modifiers: expect.objectContaining({
                senses: { darkvision: 60 },
                flySpeed: 30,
                carryingCapacityBonus: 20,
                abilityScoreFloors: { strength: 19 },
                resistances: ["Fire"],
                languages: ["Auran"],
              }),
            }),
          ]),
        })
      )
    })

    it("shows Tier 2 tags in the Magic Items list summary", () => {
      const item = makeMagicItem({
        name: "Winged Boots",
        equipped: true,
        attuned: true,
        modifiers: { flySpeed: 30, resistances: ["Fire"], senses: { darkvision: 60 } },
      })
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={vi.fn()} />)
      expect(screen.getByText("Fly 30 ft")).toBeInTheDocument()
      expect(screen.getByText("Resist: Fire")).toBeInTheDocument()
      expect(screen.getByText("Darkvision +60 ft")).toBeInTheDocument()
    })

    it("pre-fills Tier 2 bonus inputs when editing an item with existing modifiers", () => {
      const item = makeMagicItem({
        name: "Boots of Striding",
        modifiers: { speed: 10, abilityScoreFloors: { strength: 19 } },
      })
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getAllByRole("button", { name: /edit boots of striding/i })[0])
      // Movement & Weight and Ability Scores both have values, so both auto-expand without a click.
      expect((screen.getByTestId("modifier-speed") as HTMLInputElement).value).toBe("10")
      expect((screen.getByTestId("modifier-floor-strength") as HTMLInputElement).value).toBe("19")
    })
  })

  describe("Skill Effects (advantage/disadvantage)", () => {
    // Regression: unlike every other ItemModifiers field, skill advantage/disadvantage must work
    // on a mundane item — the "Skill Effects" section must not be gated behind "This is a Magic Item".
    it("submits a skill disadvantage grant on a non-magic item", async () => {
      const user = userEvent.setup()
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /^add item$/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Chainmail" } })
      fireEvent.click(within(modal).getByText("Advantage/Disadvantage"))

      await user.click(within(modal).getByLabelText("Add disadvantage"))
      await waitFor(() => expect(screen.getByRole("menuitem", { name: "Stealth" })).toBeInTheDocument())
      await user.click(screen.getByRole("menuitem", { name: "Stealth" }))

      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))

      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([
            expect.objectContaining({
              name: "Chainmail",
              modifiers: { skillDisadvantage: ["stealth"] },
            }),
          ]),
        })
      )
    })

    it("submits a skill advantage grant when the item is also marked as a magic item", async () => {
      const user = userEvent.setup()
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /^add item$/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Cloak of Elvenkind" } })
      fireEvent.click(within(modal).getByText("This is a Magic Item"))
      fireEvent.click(within(modal).getByText("Advantage/Disadvantage"))

      await user.click(within(modal).getByLabelText("Add advantage"))
      await waitFor(() => expect(screen.getByRole("menuitem", { name: "Stealth" })).toBeInTheDocument())
      await user.click(screen.getByRole("menuitem", { name: "Stealth" }))

      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))

      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([
            expect.objectContaining({
              name: "Cloak of Elvenkind",
              modifiers: { skillAdvantage: ["stealth"] },
            }),
          ]),
        })
      )
    })

    it("excludes a skill already granted advantage from the Grants Disadvantage On options, and vice versa", async () => {
      const user = userEvent.setup()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: /^add item$/i }))
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByText("Advantage/Disadvantage"))

      await user.click(within(modal).getByLabelText("Add advantage"))
      await waitFor(() => expect(screen.getByRole("menuitem", { name: "Stealth" })).toBeInTheDocument())
      await user.click(screen.getByRole("menuitem", { name: "Stealth" }))

      // The options are looked up by the disadvantage menu's own ids: jsdom never finishes the
      // advantage menu's closing animation, so that menu's items are still in the document.
      await user.click(within(modal).getByLabelText("Add disadvantage"))
      await waitFor(() => expect(screen.getByTestId("modifier-disadvantage-option-perception")).toBeInTheDocument())
      expect(screen.queryByTestId("modifier-disadvantage-option-stealth")).not.toBeInTheDocument()
    })

    it("pre-fills the Skill Effects pickers when editing an item with existing skill grants", () => {
      const item = makeItem({ name: "Chainmail", modifiers: { skillDisadvantage: ["stealth"] } })
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getAllByRole("button", { name: /edit chainmail/i })[0])
      const modal = screen.getByRole("dialog")
      expect(within(modal).getByText("Stealth")).toBeInTheDocument()
    })

    it("shows a skill-effect summary line for an equipped, non-magic item (not tagged inactive)", () => {
      const item = makeItem({ name: "Chainmail", equipped: true, modifiers: { skillDisadvantage: ["stealth"] } })
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={vi.fn()} />)
      expect(screen.getByText("Disadvantage: Stealth")).toBeInTheDocument()
      expect(screen.queryByText("(inactive)")).not.toBeInTheDocument()
    })

    it("lists rolls with skills while both apply", () => {
      const item = makeItem({ name: "Sentinel Shield", equipped: true, modifiers: { rollAdvantage: ["initiative"], skillAdvantage: ["perception"] } })
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={vi.fn()} />)
      expect(screen.getByText("Advantage: Initiative, Perception")).toBeInTheDocument()
    })

    it("says an equipped item's rolls need it attuned, apart from its skills, which don't", () => {
      const item = makeItem({
        id: "warning", name: "Weapon of Warning", equipped: true, magic: true, requiresAttunement: true, attuned: false,
        modifiers: { rollAdvantage: ["initiative"], skillAdvantage: ["perception"] },
      })
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={vi.fn()} />)
      expect(screen.getByTestId("item-advantage-warning")).toHaveTextContent(/^Advantage: Perception$/)
      expect(screen.getByTestId("item-advantage-warning-needs-attunement")).toHaveTextContent("Advantage: Initiative(attune to activate)")
    })

    it("flags the skill-effect summary as inactive when the granting item is not equipped", () => {
      const item = makeItem({ name: "Chainmail", equipped: false, modifiers: { skillDisadvantage: ["stealth"] } })
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={vi.fn()} />)
      expect(screen.getByText("Disadvantage: Stealth")).toBeInTheDocument()
      expect(screen.getByText("(equip to activate)")).toBeInTheDocument()
    })
  })

  describe("Carrying Capacity", () => {
    it("shows carrying capacity computed from STR score x 15", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter({ abilityScores: { ...createDefaultCharacter().abilityScores, strength: 16 } })} onUpdate={vi.fn()} />)
      expect(screen.getAllByText(/carrying capacity/i).length).toBeGreaterThan(0)
      expect(screen.getByTestId("carrying-capacity-row")).toHaveTextContent("240")
    })

    it("switches to a custom carrying capacity from the toggle, starting from the value that was showing", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)

      fireEvent.click(screen.getByRole("button", { name: "Use custom Carrying Capacity" }))

      // STR 10 x 15 = 150 was on screen, so that becomes the custom value rather than a stale stored one
      expect(onUpdate).toHaveBeenNthCalledWith(1, expect.objectContaining({ carryingCapacity: 150 }))
      expect(onUpdate).toHaveBeenNthCalledWith(2, expect.objectContaining({ useCalculatedCarryingCapacity: false }))
      expect(onUpdate).toHaveBeenCalledTimes(2)
    })

    it("switches back to the calculated carrying capacity from the toggle", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter({ useCalculatedCarryingCapacity: false, carryingCapacity: 300 })} onUpdate={onUpdate} />)

      fireEvent.click(screen.getByRole("button", { name: "Use calculated Carrying Capacity" }))

      expect(onUpdate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ useCalculatedCarryingCapacity: true }))
    })

    it("shows the custom value instead of STR x 15, and saves an edit to it", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter({ useCalculatedCarryingCapacity: false, carryingCapacity: 300 })} onUpdate={onUpdate} />)
      const input = screen.getByRole("spinbutton", { name: "Carrying Capacity" })
      expect(input).toHaveValue(300)

      fireEvent.input(input, { target: { value: "250" } })
      fireEvent.blur(input)

      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ carryingCapacity: 250 }))
    })

    // STR 10 carries 150 lb
    it.each([
      { weight: 150, over: false },
      { weight: 151, over: true },
    ])("warns that the character is over capacity: $over when carrying $weight lb of 150", ({ weight, over }) => {
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [makeItem({ weight })] })} onUpdate={vi.fn()} />)

      expect(screen.queryAllByLabelText("Over carrying capacity").length > 0).toBe(over)
    })
  })

  describe("what a magic item's summary says it does", () => {
    it.each<[string, Equipment["modifiers"], string]>([
      ["an AC bonus", { armorClass: 1 }, "AC +1"],
      ["an initiative bonus", { initiative: 2 }, "Init +2"],
      ["a weapon attack and damage bonus", { weaponBonus: 1 }, "Atk & Dmg +1"],
      ["a saving throw bonus", { savingThrows: { wisdom: 1 } }, "WIS Save +1"],
      ["an ability score bonus", { abilityScores: { strength: 2 } }, "STR +2"],
      ["an ability score floor", { abilityScoreFloors: { constitution: 19 } }, "CON floor 19"],
      ["an ability score cap", { abilityScoreMaxCaps: { strength: 22 } }, "STR max 22"],
      ["resistances", { resistances: ["Fire", "Cold"] }, "Resist: Fire, Cold"],
      ["immunities", { immunities: ["Poison"] }, "Immune: Poison"],
      ["vulnerabilities", { vulnerabilities: ["Radiant"] }, "Vulnerable: Radiant"],
      ["condition immunities", { conditionImmunities: ["Charmed"] }, "Condition Immune: Charmed"],
      ["a speed bonus", { speed: 10 }, "Speed +10 ft"],
      ["a fly speed", { flySpeed: 60 }, "Fly 60 ft"],
    ])("lists %s", (_label, modifiers, text) => {
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [makeMagicItem({ modifiers })] })} onUpdate={vi.fn()} />)

      expect(screen.getByText(text)).toBeInTheDocument()
    })

    it("lists its rarity and a short description", () => {
      const item = makeMagicItem({ rarity: "very-rare", description: "Glows faintly near orcs." })
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={vi.fn()} />)

      expect(screen.getByText("very rare")).toBeInTheDocument()
      expect(screen.getByText("Glows faintly near orcs.")).toBeInTheDocument()
    })

    it.each([
      ["a magic item", () => makeMagicItem({ equipped: true, modifiers: { skillAdvantage: ["stealth"], skillDisadvantage: ["perception"] } })],
      ["an ordinary item", () => makeItem({ equipped: true, modifiers: { skillAdvantage: ["stealth"], skillDisadvantage: ["perception"] } })],
    ])("lists skill advantage and disadvantage for %s", (_label, makeIt) => {
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [makeIt()] })} onUpdate={vi.fn()} />)

      expect(screen.getByText("Advantage: Stealth")).toBeInTheDocument()
      expect(screen.getByText("Disadvantage: Perception")).toBeInTheDocument()
    })
  })

  describe("uses of an item with more than five", () => {
    it("tracks a magic item's charges with a stepper of what remains, and saves a change", () => {
      const onUpdate = vi.fn()
      const item = makeMagicItem({ id: "wand-1", name: "Wand", maxUses: 7, spentCharges: 2 })
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={onUpdate} />)
      // 7 charges with 2 spent leaves 5
      expect(screen.getByRole("spinbutton", { name: "Wand uses remaining" })).toHaveValue(5)

      fireEvent.click(screen.getByTestId("magic-item-uses-stepper-wand-1-decrease"))

      expect(onUpdate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        equipment: [expect.objectContaining({ id: "wand-1", spentCharges: 3 })],
      }))
    })

    it("tracks a consumable's quantity with a stepper of what remains, and saves a change", () => {
      const onUpdate = vi.fn()
      const item = makeItem({ id: "arrows-1", name: "Arrows", type: "consumable", quantity: 20, consumedUses: 4 })
      render(() => <EquipmentInventoryModule character={makeCharacter({ equipment: [item] })} onUpdate={onUpdate} />)
      expect(screen.getByRole("spinbutton", { name: "Arrows uses remaining" })).toHaveValue(16)

      fireEvent.click(screen.getByTestId("equipment-uses-stepper-arrows-1-decrease"))

      expect(onUpdate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        equipment: [expect.objectContaining({ id: "arrows-1", consumedUses: 5 })],
      }))
    })
  })

  describe("Equipment form type and weapon/armor stats", () => {
    it("saves type correctly when adding an item", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /add item/i }))
      fireEvent.input(screen.getByPlaceholderText("Enter item name"), { target: { value: "Torch" } })
      fireEvent.click(screen.getByRole("button", { name: /add item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ equipment: expect.arrayContaining([expect.objectContaining({ name: "Torch", type: "other" })]) })
      )
    })
  })

  describe("consumable uses tracking", () => {
    function setNumericValue(input: HTMLElement, value: string) {
      fireEvent.input(input, { target: { value } })
      fireEvent.blur(input)
    }

    const selectConsumableType = (modal: HTMLElement) => {
      fireEvent.click(within(modal).getByRole("combobox", { name: "Item Type" }))
      fireEvent.click(screen.getByRole("option", { name: "Consumable" }))
    }

    const selectUsedAsAction = (modal: HTMLElement) => {
      fireEvent.click(within(modal).getByRole("combobox", { name: "Used As Action" }))
      fireEvent.click(screen.getByRole("option", { name: "Action" }))
    }

    it("hides Quantity Consumed for a Consumable item with no action kind selected", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      selectConsumableType(modal)
      expect(within(modal).queryByLabelText(/quantity consumed/i)).not.toBeInTheDocument()
    })

    it("shows Quantity Consumed, but hides Max Charges and Reconcile On, when a Consumable item is also Used As an action", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      selectConsumableType(modal)
      selectUsedAsAction(modal)
      expect(within(modal).getByLabelText(/quantity consumed/i)).toBeInTheDocument()
      expect(within(modal).queryByText("Reconcile On")).not.toBeInTheDocument()
      expect(within(modal).queryByLabelText(/max charges/i)).not.toBeInTheDocument()
      expect(within(modal).queryByText("Recharge On")).not.toBeInTheDocument()
    })

    it("shows uses tracking for a Consumable item without checking 'This is a Magic Item'", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      selectConsumableType(modal)
      selectUsedAsAction(modal)
      expect(within(modal).queryByText("Magic Item Details")).not.toBeInTheDocument()
      expect(within(modal).getByLabelText(/quantity consumed/i)).toBeInTheDocument()
    })

    // A magic Consumable (e.g. a Potion stored as a magic item) still has its own charges
    // independent of the Quantity Consumed tracking above, so the Charges group inside Magic
    // Item Details is no longer hidden for consumables.
    it("shows the Charges section for a Consumable item when 'This is a Magic Item' is checked", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      selectConsumableType(modal)
      fireEvent.click(within(modal).getByText("This is a Magic Item"))
      expect(within(modal).getByText("Charges")).toBeInTheDocument()
      fireEvent.click(within(modal).getByText("Charges"))
      expect(within(modal).getByLabelText(/max charges/i)).toBeInTheDocument()
    })

    it("persists Max Charges and Recharge On for a Consumable item that is also a Magic Item", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Potion of Healing" } })
      selectConsumableType(modal)
      fireEvent.click(within(modal).getByText("This is a Magic Item"))
      fireEvent.click(within(modal).getByText("Charges"))
      setNumericValue(within(modal).getByLabelText(/max charges/i), "3")
      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([
            expect.objectContaining({ name: "Potion of Healing", type: "consumable", maxUses: 3 }),
          ]),
        })
      )
    })

    it("saves uses spent for a Consumable item with no rechargeOn (reconciles on rest)", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Potion of Healing" } })
      selectConsumableType(modal)
      selectUsedAsAction(modal)
      setNumericValue(screen.getByTestId("item-uses-consumed"), "1")
      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([
            expect.objectContaining({ name: "Potion of Healing", type: "consumable", rechargeOn: undefined, consumedUses: 1 }),
          ]),
        })
      )
    })

    it("does not persist maxUses for a saved consumable item", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Potion of Healing" } })
      selectConsumableType(modal)
      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ name: "Potion of Healing", maxUses: undefined })]),
        })
      )
    })

    it("shows a pip tracker in the equipment list bound to quantity for a consumable item", () => {
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({
            equipment: [makeItem({ name: "Potion of Healing", type: "consumable", quantity: 3, consumedUses: 1, rechargeOn: "short-rest" })],
          })}
          onUpdate={vi.fn()}
        />
      ))
      expect(screen.getAllByLabelText("Available (click to use)")).toHaveLength(2)
      expect(screen.getAllByLabelText("Used (click to restore)")).toHaveLength(1)
    })

    it("clamps uses down when quantity is manually reduced below the current spent-uses count", () => {
      const onUpdate = vi.fn()
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({
            equipment: [makeItem({ id: "pot-1", name: "Potion of Healing", type: "consumable", quantity: 2, consumedUses: 2, rechargeOn: "short-rest" })],
          })}
          onUpdate={onUpdate}
        />
      ))
      fireEvent.click(screen.getByRole("button", { name: /^decrease .* quantity$/i }))
      const updated = onUpdate.mock.calls[0][0]
      expect(updated.equipment[0].quantity).toBe(1)
      expect(updated.equipment[0].consumedUses).toBe(1)
    })
  })

  describe("weapon sub-form", () => {
    it("selecting weapon type reveals weapon stats fields", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      // Item Type select trigger shows current value "other"
      fireEvent.click(within(modal).getByRole("combobox", { name: "Item Type" }))
      fireEvent.click(screen.getByRole("option", { name: "Weapon" }))
      expect(within(modal).getByText("Weapon Stats")).toBeInTheDocument()
      expect(within(modal).getByLabelText(/damage dice/i)).toBeInTheDocument()
      expect(within(modal).getByLabelText(/range/i)).toBeInTheDocument()
      // Kobalte Checkbox renders a <div role="checkbox"> root — use getByText for the label
      expect(within(modal).getByText(/proficient with this weapon/i)).toBeInTheDocument()
    })

    it("saving a weapon item includes weaponStats with type weapon in onUpdate", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Longsword" } })
      fireEvent.click(within(modal).getByRole("combobox", { name: "Item Type" }))
      fireEvent.click(screen.getByRole("option", { name: "Weapon" }))
      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([
            expect.objectContaining({
              name: "Longsword",
              type: "weapon",
              weaponStats: expect.objectContaining({ attackAbility: "str" }),
            }),
          ]),
        })
      )
    })
  })

  describe("armor sub-form", () => {
    it("selecting armor type reveals armor stats fields", () => {
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      fireEvent.click(within(modal).getByRole("combobox", { name: "Item Type" }))
      fireEvent.click(screen.getByRole("option", { name: "Armor" }))
      expect(within(modal).getByText("Armor Stats")).toBeInTheDocument()
      expect(within(modal).getByLabelText(/base ac/i)).toBeInTheDocument()
    })

    it("saving an armor item includes armorStats with type armor in onUpdate", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getAllByRole("button", { name: /add item/i })[0])
      const modal = screen.getByRole("dialog")
      fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Chain Mail" } })
      fireEvent.click(within(modal).getByRole("combobox", { name: "Item Type" }))
      fireEvent.click(screen.getByRole("option", { name: "Armor" }))
      fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([
            expect.objectContaining({
              name: "Chain Mail",
              type: "armor",
              armorStats: expect.objectContaining({ armorType: "light" }),
            }),
          ]),
        })
      )
    })
  })

  describe("attunement limit", () => {
    const makeAttuned = (id: string) => makeMagicItem({ id, name: `Item ${id}`, attuned: true })

    it("allows attuning beyond the limit rather than blocking it", () => {
      const onUpdate = vi.fn()
      render(() => (
        <EquipmentInventoryModule
          character={makeCharacter({
            equipment: [makeAttuned("1"), makeAttuned("2"), makeAttuned("3"), makeMagicItem({ id: "4", name: "Item 4", attuned: false })],
          })}
          onUpdate={onUpdate}
        />
      ))
      fireEvent.click(screen.getByLabelText("Toggle attuned: Item 4"))
      expect(onUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          equipment: expect.arrayContaining([expect.objectContaining({ id: "4", attuned: true })]),
        })
      )
    })

    it("allows overriding the attunement limit via the calculated-value pencil toggle", () => {
      const onUpdate = vi.fn()
      render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={onUpdate} />)
      fireEvent.click(screen.getByRole("button", { name: /use custom attunement limit/i }))
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ useCalculatedAttunementLimit: false }))
    })
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <EquipmentInventoryModule character={makeCharacter()} onUpdate={vi.fn()} />)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  describe("readOnly mode", () => {
    const item = makeItem({ name: "Rope" })

    function renderReadOnly(overrides: Partial<Character> = {}) {
      return render(() => (
        <ReadOnlyProvider value={() => true}>
          <EquipmentInventoryModule character={makeCharacter(overrides)} onUpdate={vi.fn()} />
        </ReadOnlyProvider>
      ))
    }

    it("does not render the Add Item button", () => {
      renderReadOnly()
      expect(screen.queryByRole("button", { name: /add item/i })).not.toBeInTheDocument()
    })

    it("does not render per-item edit buttons", () => {
      renderReadOnly({ equipment: [item] })
      expect(screen.queryByRole("button", { name: /edit rope/i })).not.toBeInTheDocument()
    })

    it("does not render per-item delete buttons", () => {
      renderReadOnly({ equipment: [item] })
      expect(screen.queryByRole("button", { name: /delete rope/i })).not.toBeInTheDocument()
    })

    it("does not render quantity ± buttons", () => {
      renderReadOnly({ equipment: [item] })
      expect(screen.queryByRole("button", { name: /^increase .* quantity$/i })).not.toBeInTheDocument()
      expect(screen.queryByRole("button", { name: /^decrease .* quantity$/i })).not.toBeInTheDocument()
    })

    it("still renders the item name", () => {
      renderReadOnly({ equipment: [item] })
      expect(screen.getByText("Rope")).toBeInTheDocument()
    })

    it("renders coin values as static text rather than inputs", () => {
      renderReadOnly({ coins: { cp: 0, sp: 0, ep: 0, gp: 10, pp: 0 } })
      expect(screen.queryAllByRole("spinbutton")).toHaveLength(0)
    })
  })
})
