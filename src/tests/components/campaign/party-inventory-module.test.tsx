import { axe } from "vitest-axe"

import { PartyInventoryModule } from "@/components/campaign/party-inventory-module"
import type { PartyItem } from "@/lib/campaign-types"
import { updateCampaign } from "@/network/campaign-storage"

import { screen, fireEvent, within, cleanupPortals, confirmClick } from "../../test-utils"
import { renderCampaignModule, testCampaign } from "./render-campaign-module"

const item = (id: string, order: number, overrides: Partial<PartyItem> = {}): PartyItem =>
  ({ id, order, name: `Item ${id}`, quantity: 1, weight: 1, description: "", equipped: false, type: "other", ...overrides })

const coins = { cp: 0, sp: 0, ep: 0, gp: 5, pp: 0 }

function renderInventory(items: PartyItem[], options: { readOnly?: boolean } = {}) {
  const campaign = (list: PartyItem[]) => testCampaign({ inventory: { equipment: Object.fromEntries(list.map((i) => [i.id, i])), coins } })
  const result = renderCampaignModule(() => <PartyInventoryModule />, campaign(items), options)
  return { ...result, receiveItems: (list: PartyItem[]) => result.receive(campaign(list)) }
}

const writes = () => vi.mocked(updateCampaign).mock.lastCall?.[1]

describe("PartyInventoryModule", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
  })

  it("lists the items in their order, with nothing to equip", () => {
    renderInventory([item("b", 1, { name: "Rope" }), item("a", 0, { name: "Tent" })])

    expect(screen.getAllByTestId(/^equipment-item-name-/).map((el) => el.textContent)).toEqual(["Tent", "Rope"])
    expect(screen.queryByTestId("equipment-toggle-equipped-a")).not.toBeInTheDocument()
  })

  // The id is what's under test: search results link to it
  it("gives each item an anchor for links to it, magic or not", () => {
    renderInventory([item("a", 0), item("m", 1, { magic: true })])

    expect(document.getElementById("party-item-a")).toContainElement(screen.getByTestId("equipment-item-name-a"))
    expect(document.getElementById("party-item-m")).toHaveTextContent("Item m")
  })

  it("shows the Magic Items heading only once the party has a magic item", () => {
    const { receiveItems } = renderInventory([item("a", 0)])
    expect(screen.queryByTestId("magic-items-section")).not.toBeInTheDocument()

    receiveItems([item("a", 0), item("b", 1, { name: "Wand", magic: true })])

    expect(screen.getByTestId("magic-items-section")).toHaveTextContent("Wand")
  })

  it("adds an item after the others, unequipped", () => {
    renderInventory([item("a", 3)])

    fireEvent.click(screen.getByTestId("add-equipment-button"))
    const modal = screen.getByRole("dialog")
    fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Tent" } })
    fireEvent.click(within(modal).getByRole("button", { name: /add item/i }))

    expect(writes()).toEqual([{ path: ["inventory", "equipment", expect.any(String)], value: expect.objectContaining({ name: "Tent", order: 4, equipped: false }) }])
  })

  it("edits an item, keeping its place", () => {
    renderInventory([item("a", 0), item("b", 1)])

    fireEvent.click(screen.getByTestId("equipment-edit-b"))
    const modal = screen.getByRole("dialog")
    fireEvent.input(within(modal).getByLabelText(/item name/i), { target: { value: "Silk Rope" } })
    fireEvent.click(within(modal).getByRole("button", { name: /update item/i }))

    expect(writes()).toEqual([{ path: ["inventory", "equipment", "b"], value: expect.objectContaining({ name: "Silk Rope", order: 1 }) }])
  })

  it("writes only the field that changed", () => {
    renderInventory([item("a", 0, { quantity: 2 })])

    fireEvent.click(screen.getByTestId("equipment-quantity-a-increase"))

    expect(writes()).toEqual([{ path: ["inventory", "equipment", "a", "quantity"], value: 3 }])
  })

  it("writes only the coins that changed", () => {
    renderInventory([])

    fireEvent.click(screen.getByTestId("currency-gp-decrease"))

    expect(writes()).toEqual([{ path: ["inventory", "coins", "gp"], value: 4 }])
  })

  it("deletes an item on a second click", () => {
    renderInventory([item("a", 0)])

    confirmClick(screen.getByTestId("equipment-delete-a"))

    expect(writes()).toEqual([{ path: ["inventory", "equipment", "a"], remove: true }])
  })

  it("keeps each item's controls in place when another player changes the inventory", () => {
    const { receiveItems } = renderInventory([item("a", 0, { quantity: 2 }), item("b", 1)])
    const stepper = screen.getByTestId("equipment-quantity-a-increase")

    receiveItems([item("a", 0, { quantity: 2 }), item("b", 1, { name: "Renamed" })])

    expect(screen.getByTestId("equipment-quantity-a-increase")).toBe(stepper)
    expect(screen.getByTestId("equipment-item-name-b")).toHaveTextContent("Renamed")
  })

  it("can't be changed when read-only", () => {
    renderInventory([item("a", 0)], { readOnly: true })

    expect(screen.queryByTestId("add-equipment-button")).not.toBeInTheDocument()
    expect(screen.queryByTestId("equipment-delete-a")).not.toBeInTheDocument()
  })

  it("has no accessibility violations", async () => {
    const { container } = renderInventory([item("a", 0), item("b", 1, { magic: true, requiresAttunement: true })])

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
