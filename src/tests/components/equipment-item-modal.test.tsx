import { axe } from "vitest-axe"
import userEvent from "@testing-library/user-event"
import { createSignal } from "solid-js"
import { createStore } from "solid-js/store"

import { EquipmentItemModal, hasOtherModifierFields } from "@/components/equipment-item-modal"
import type { Equipment, ItemModifiers, Spell } from "@/lib/character-types"
import { preloadMarkdownEditor } from "@/components/ui/markdown-editor"

import { render, screen, fireEvent, waitFor, within, cleanupPortals, markdownOf, setMarkdown } from "../test-utils"

beforeAll(() => preloadMarkdownEditor())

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

function setNumericValue(input: HTMLElement, value: string) {
  fireEvent.input(input, { target: { value } })
  fireEvent.blur(input)
}

describe("EquipmentItemModal", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
  })

  // The app keeps the character in a Solid store, so an item handed to the editor is a reactive
  // proxy, and so are its nested objects and arrays. structuredClone can't copy a proxy, so the
  // editor must unwrap before cloning. Plain-object fixtures elsewhere in this file can't catch
  // that, which is how editing any weapon, armour or item with list modifiers shipped broken.
  describe("editing an item held in a Solid store (as the app does)", () => {
    beforeEach(() => cleanupPortals())

    it.each([
      ["a weapon", { type: "weapon" as const, weaponStats: { damage: "1d8", damageType: "piercing", weaponRange: "150/600 ft", attackAbility: "dex" as const, proficient: true } }],
      ["armour", { type: "armor" as const, armorStats: { baseAC: 11, armorType: "light" as const } }],
      ["an item with list modifiers", { magic: true, modifiers: { languages: ["Elvish"], skillAdvantage: ["stealth" as const] } }],
    ])("opens the editor for %s", (_label, overrides) => {
      const [store] = createStore({ equipment: [makeItem({ name: "Proxied", ...overrides } as Partial<Equipment>)] })
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={store.equipment[0]} onSave={vi.fn()} onCancel={vi.fn()} />)
      expect(screen.getByTestId("item-name")).toHaveValue("Proxied")
    })
  })

  describe("open/closed rendering", () => {
    it("renders nothing when open is false", () => {
      render(() => <EquipmentItemModal spells={[]} open={false} editingItem={null} onSave={vi.fn()} onCancel={vi.fn()} />)
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    })

    it("shows 'Add New Item' and 'Add Item' submit label when adding", () => {
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={vi.fn()} onCancel={vi.fn()} />)
      expect(screen.getByText("Add New Item")).toBeInTheDocument()
      expect(screen.getByTestId("equipment-modal-submit")).toHaveTextContent("Add Item")
    })

    it("shows 'Edit Item' and 'Update Item' submit label when editing", () => {
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={makeItem()} onSave={vi.fn()} onCancel={vi.fn()} />)
      expect(screen.getByText("Edit Item")).toBeInTheDocument()
      expect(screen.getByTestId("equipment-modal-submit")).toHaveTextContent("Update Item")
    })

    // ACCESSIBILITY.md §13: tapping a checkbox's label toggles it, so each label is a 44px-tall target, and
    // looks clickable like the app's other checkbox labels
    it("gives every checkbox label a 44px-tall touch target", () => {
      const weapon = makeItem({ type: "weapon", weaponStats: { damage: "1d8", damageType: "Slashing", weaponRange: "5 ft", attackAbility: "str", proficient: true }, magic: true, requiresAttunement: true })
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={weapon} onSave={vi.fn()} onCancel={vi.fn()} />)
      for (const text of ["Proficient with this weapon", "This is a Magic Item", "Requires Attunement", "Attuned", "Currently equipped"]) {
        expect(screen.getByText(text).closest("label"), text).toHaveClass("min-h-11", "cursor-pointer", "select-none")
      }
    })
  })

  it("keeps its actions in the sticky modal footer", () => {
    render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={vi.fn()} onCancel={vi.fn()} />)
    const footer = screen.getByTestId("modal-footer")
    expect(footer).toContainElement(screen.getByTestId("equipment-modal-submit"))
    expect(footer).toContainElement(screen.getByTestId("equipment-modal-cancel"))
  })

  describe("cancel and validation", () => {
    it("calls onCancel when Cancel is clicked", () => {
      const onCancel = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={vi.fn()} onCancel={onCancel} />)
      fireEvent.click(screen.getByTestId("equipment-modal-cancel"))
      expect(onCancel).toHaveBeenCalledTimes(1)
    })

    it.each([
      { label: "empty", value: "" },
      { label: "only whitespace", value: "   " },
    ])("does not call onSave when the name is $label, and says why", ({ value }) => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.input(screen.getByTestId("item-name"), { target: { value } })
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).not.toHaveBeenCalled()
      expect(screen.getByTestId("item-name")).toBeRequired()
      expect(screen.getByTestId("item-name")).toHaveAccessibleDescription("Item Name is required")
      expect(screen.getByTestId("form-error-summary")).toHaveFocus()
    })
  })

  it("saves a language typed but not yet added along with the item", () => {
    const onSave = vi.fn()
    const item = makeItem({ magic: true, modifiers: { languages: ["Elvish"] } })
    render(() => <EquipmentItemModal spells={[]} open={true} editingItem={item} onSave={onSave} onCancel={vi.fn()} />)

    fireEvent.input(screen.getByTestId("modifier-languages-input"), { target: { value: "Dwarvish" } })
    fireEvent.click(screen.getByTestId("equipment-modal-submit"))

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ modifiers: expect.objectContaining({ languages: ["Elvish", "Dwarvish"] }) }))
  })

  describe("adding a new item", () => {
    it("saves a new mundane item with trimmed name and no magic/charges/modifier metadata", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.input(screen.getByTestId("item-name"), { target: { value: "  Rope  " } })
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Rope",
          quantity: 1,
          weight: 0,
          description: "",
          equipped: false,
          type: "other",
          actionKind: undefined,
          weaponStats: undefined,
          armorStats: undefined,
          magic: undefined,
          requiresAttunement: undefined,
          attuned: undefined,
          rarity: undefined,
          spentCharges: undefined,
          maxUses: undefined,
          rechargeOn: undefined,
          consumedUses: undefined,
          modifiers: undefined,
        })
      )
    })

    it("assigns a generated id to a newly created item", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.input(screen.getByTestId("item-name"), { target: { value: "Torch" } })
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ id: expect.any(String) }))
    })
  })

  describe("editing an existing item", () => {
    it("pre-fills the form with the existing item's data", () => {
      render(() => (
        <EquipmentItemModal
          spells={[]}
          open={true}
          editingItem={makeItem({ name: "Lantern", quantity: 2, description: "A simple lantern" })}
          onSave={vi.fn()}
          onCancel={vi.fn()}
        />
      ))
      expect(screen.getByTestId("item-name")).toHaveValue("Lantern")
      expect(screen.getByTestId("quantity")).toHaveValue(2)
      expect(markdownOf(screen.getByTestId("description"))).toBe("A simple lantern")
    })

    it("preserves the original id and merges in the edited fields on save", () => {
      const onSave = vi.fn()
      render(() => (
        <EquipmentItemModal
          spells={[]}
          open={true}
          editingItem={makeItem({ id: "rope-42", name: "Rope" })}
          onSave={onSave}
          onCancel={vi.fn()}
        />
      ))
      fireEvent.input(screen.getByTestId("item-name"), { target: { value: "Silk Rope" } })
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ id: "rope-42", name: "Silk Rope" }))
    })
  })

  describe("weapon sub-form", () => {
    it("defaults range, attack ability, and proficient when Weapon type is selected", () => {
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={vi.fn()} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Weapon" }))
      expect(screen.getByTestId("weapon-range")).toHaveValue("5 ft")
      expect(screen.getByRole("checkbox", { name: /proficient with this weapon/i })).toBeChecked()
    })

    // Regression: the "Damage Type" label was not connected to its field, which had no name at all.
    it("names the damage type field by its visible label", () => {
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={vi.fn()} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Weapon" }))

      expect(screen.getByRole("combobox", { name: "Damage Type" })).toBe(screen.getByTestId("weapon-damage-type"))
    })

    it("has no accessibility violations with the weapon fields shown and the damage type list open", async () => {
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={vi.fn()} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Weapon" }))
      fireEvent.focus(screen.getByTestId("weapon-damage-type"))
      expect(screen.getByRole("listbox", { name: "Damage Type" })).toBeInTheDocument()

      const results = await axe(screen.getByRole("dialog"))
      expect(results.violations).toHaveLength(0)
    })

    it("saves entered weapon stats", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.input(screen.getByTestId("item-name"), { target: { value: "Longsword" } })
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Weapon" }))
      fireEvent.input(screen.getByTestId("weapon-damage"), { target: { value: "1d8" } })
      fireEvent.focus(screen.getByTestId("weapon-damage-type"))
      fireEvent.click(screen.getByRole("option", { name: "Slashing" }))
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Longsword",
          type: "weapon",
          weaponStats: { damage: "1d8", damageType: "Slashing", weaponRange: "5 ft", attackAbility: "str", proficient: true },
        })
      )
    })

    it("saves a magic weapon's attack and damage bonus entered in the Combat Bonuses group", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.input(screen.getByTestId("item-name"), { target: { value: "Longsword +1" } })
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Weapon" }))
      fireEvent.click(screen.getByText("This is a Magic Item"))
      fireEvent.click(screen.getByTestId("modifier-group-combat-bonuses"))
      setNumericValue(screen.getByTestId("modifier-weapon-bonus"), "1")
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ modifiers: { weaponBonus: 1 } }))
    })

    it("opens the Combat Bonuses group on an existing weapon bonus and drops it from the saved item when set back to 0", () => {
      const onSave = vi.fn()
      const item: Equipment = {
        id: "w1", name: "Longsword +1", quantity: 1, weight: 3, description: "", equipped: true, type: "weapon",
        weaponStats: { damage: "1d8", damageType: "slashing", weaponRange: "5 ft", attackAbility: "str", proficient: true },
        magic: true, requiresAttunement: false, rarity: "uncommon", modifiers: { weaponBonus: 1 },
      }
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={item} onSave={onSave} onCancel={vi.fn()} />)
      expect(screen.getByTestId("modifier-weapon-bonus")).toHaveValue(1)
      setNumericValue(screen.getByTestId("modifier-weapon-bonus"), "0")
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave.mock.calls[0][0].modifiers).toBeUndefined()
    })

    it("offers the attack and damage bonus only for weapons", () => {
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={vi.fn()} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByText("This is a Magic Item"))
      fireEvent.click(screen.getByTestId("modifier-group-combat-bonuses"))
      expect(screen.queryByTestId("modifier-weapon-bonus")).not.toBeInTheDocument()
    })

    it("drops the attack and damage bonus when the type is changed away from Weapon before saving", () => {
      const onSave = vi.fn()
      const item: Equipment = {
        id: "w1", name: "Longsword +1", quantity: 1, weight: 3, description: "", equipped: true, type: "weapon",
        weaponStats: { damage: "1d8", damageType: "slashing", weaponRange: "5 ft", attackAbility: "str", proficient: true },
        magic: true, requiresAttunement: false, rarity: "uncommon", modifiers: { weaponBonus: 1, armorClass: 1 },
      }
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={item} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Other" }))
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave.mock.calls[0][0].modifiers).toEqual({ armorClass: 1 })
    })

    it("does not bring back the attack and damage bonus when the type is changed away from Weapon and back", () => {
      const onSave = vi.fn()
      const item: Equipment = {
        id: "w1", name: "Longsword +1", quantity: 1, weight: 3, description: "", equipped: true, type: "weapon",
        weaponStats: { damage: "1d8", damageType: "slashing", weaponRange: "5 ft", attackAbility: "str", proficient: true },
        magic: true, requiresAttunement: false, rarity: "uncommon", modifiers: { weaponBonus: 1 },
      }
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={item} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Other" }))
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Weapon" }))
      expect(screen.getByTestId("modifier-weapon-bonus")).toHaveValue(0)
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave.mock.calls[0][0].modifiers).toBeUndefined()
    })

    it("clears weaponStats when the type is changed away from Weapon before saving", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.input(screen.getByTestId("item-name"), { target: { value: "Torch" } })
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Weapon" }))
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Other" }))
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ type: "other", weaponStats: undefined }))
    })
  })

  describe("armor sub-form", () => {
    it("defaults base AC and armor type when Armor type is selected", () => {
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={vi.fn()} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Armor" }))
      expect(screen.getByTestId("armor-base-ac")).toHaveValue(11)
    })

    it("hides the Base AC input and shows the fixed +2 bonus for Shield armor type", () => {
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={vi.fn()} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Armor" }))
      fireEvent.click(screen.getByTestId("armor-type"))
      fireEvent.click(screen.getByRole("option", { name: /^shield/i }))
      expect(screen.queryByTestId("armor-base-ac")).not.toBeInTheDocument()
      expect(screen.getByText("+2 (fixed)")).toBeInTheDocument()
    })

    // Regression: "AC Bonus" was a <label> with nothing to label, since a shield's bonus is fixed text.
    it("connects the AC Bonus label to a shield's fixed bonus", () => {
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={vi.fn()} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Armor" }))
      fireEvent.click(screen.getByTestId("armor-type"))
      fireEvent.click(screen.getByRole("option", { name: /^shield/i }))

      expect(screen.getByLabelText("AC Bonus")).toHaveTextContent("+2 (fixed)")
    })

    it("has no accessibility violations with a shield's fixed bonus shown", async () => {
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={vi.fn()} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Armor" }))
      fireEvent.click(screen.getByTestId("armor-type"))
      fireEvent.click(screen.getByRole("option", { name: /^shield/i }))

      const results = await axe(screen.getByRole("dialog"))
      expect(results.violations).toHaveLength(0)
    })

    it("saves the selected armor type", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.input(screen.getByTestId("item-name"), { target: { value: "Buckler" } })
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Armor" }))
      fireEvent.click(screen.getByTestId("armor-type"))
      fireEvent.click(screen.getByRole("option", { name: /^shield/i }))
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Buckler", type: "armor", armorStats: expect.objectContaining({ armorType: "shield" }) })
      )
    })
  })

  describe("magic item fields", () => {
    it("reveals Magic Item Details, defaulted to Common rarity and attunement required but not attuned", () => {
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={vi.fn()} onCancel={vi.fn()} />)
      expect(screen.queryByText("Magic Item Details")).not.toBeInTheDocument()
      fireEvent.click(screen.getByText("This is a Magic Item"))
      expect(screen.getByText("Magic Item Details")).toBeInTheDocument()
      // The trigger shows the option's label, not its stored value "common" (see RARITY_OPTIONS)
      expect(screen.getByTestId("item-rarity")).toHaveTextContent("Common")
      expect(screen.getByRole("checkbox", { name: /requires attunement/i })).toBeChecked()
      expect(screen.getByRole("checkbox", { name: /^attuned$/i })).not.toBeChecked()
    })

    it("hides the Attuned checkbox and omits attuned on save when Requires Attunement is unchecked", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.input(screen.getByTestId("item-name"), { target: { value: "Bag of Holding" } })
      fireEvent.click(screen.getByText("This is a Magic Item"))
      fireEvent.click(screen.getByRole("checkbox", { name: /requires attunement/i }))
      expect(screen.queryByRole("checkbox", { name: /^attuned$/i })).not.toBeInTheDocument()
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Bag of Holding", magic: true, requiresAttunement: false, attuned: undefined })
      )
    })

    it("saves the selected rarity", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.input(screen.getByTestId("item-name"), { target: { value: "Vorpal Sword" } })
      fireEvent.click(screen.getByText("This is a Magic Item"))
      fireEvent.click(screen.getByTestId("item-rarity"))
      fireEvent.click(screen.getByRole("option", { name: "Legendary" }))
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: "Vorpal Sword", rarity: "legendary" }))
    })

    it("saves AC/initiative bonuses entered in the Combat Bonuses group", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.input(screen.getByTestId("item-name"), { target: { value: "Ring of Protection" } })
      fireEvent.click(screen.getByText("This is a Magic Item"))
      fireEvent.click(screen.getByTestId("modifier-group-combat-bonuses"))
      setNumericValue(screen.getByTestId("modifier-ac"), "1")
      setNumericValue(screen.getByTestId("modifier-initiative"), "2")
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Ring of Protection",
          modifiers: { armorClass: 1, initiative: 2 },
        })
      )
    })
  })

  describe("charges (magic item uses)", () => {
    it("only shows the Charges group's content once Max Charges is set, and includes charges/rechargeOn on save", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.input(screen.getByTestId("item-name"), { target: { value: "Wand of Magic Missiles" } })
      fireEvent.click(screen.getByText("This is a Magic Item"))
      fireEvent.click(screen.getByTestId("modifier-group-charges"))
      expect(screen.queryByTestId("item-recharge-on")).not.toBeInTheDocument()
      setNumericValue(screen.getByTestId("item-max-uses"), "3")
      fireEvent.click(screen.getByTestId("item-recharge-on"))
      fireEvent.click(screen.getByRole("option", { name: "Long Rest" }))
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Wand of Magic Missiles", magic: true, spentCharges: 0, maxUses: 3, rechargeOn: "long-rest" })
      )
    })

    it("omits charges/maxUses/rechargeOn for a non-magic item even if type would otherwise allow uses", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.input(screen.getByTestId("item-name"), { target: { value: "Mundane Wand" } })
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ spentCharges: undefined, maxUses: undefined, rechargeOn: undefined })
      )
    })
  })

  describe("granted spells", () => {
    const spell = (id: string, name: string): Spell => ({
      id, name, level: 1, school: "Evocation", castingTime: "1 action", range: "Self", components: "V", duration: "Instantaneous", description: "", prepared: false, known: true,
    })
    const spells = [spell("burning", "Burning Hands"), spell("fireball", "Fireball")]
    const staff = (overrides: Partial<Equipment> = {}) => makeItem({ id: "staff", name: "Staff of Fire", magic: true, maxUses: 10, spentCharges: 0, ...overrides })
    const pick = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
      await user.click(screen.getByTestId("modifier-granted-spells-add"))
      await waitFor(() => expect(screen.getByRole("menuitem", { name })).toBeInTheDocument())
      await user.click(screen.getByRole("menuitem", { name }))
    }

    it("adds spells castable from the item for one charge, each with its own cost", async () => {
      const user = userEvent.setup()
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={spells} open={true} editingItem={staff()} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("modifier-group-granted-spells"))
      await pick(user, "Burning Hands")
      await pick(user, "Fireball")
      setNumericValue(screen.getByRole("spinbutton", { name: "Fireball Charges per cast" }), "3")
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
        modifiers: { grantedSpells: [{ spellId: "burning", chargesPerCast: 1 }, { spellId: "fireball", chargesPerCast: 3 }] },
      }))
    })

    it("casts every spell on the item from the item, with no choice to opt out", () => {
      render(() => <EquipmentItemModal spells={spells} open={true} editingItem={staff({ modifiers: { grantedSpells: [{ spellId: "fireball", chargesPerCast: 3 }] } })} onSave={vi.fn()} onCancel={vi.fn()} />)
      expect(screen.getByRole("spinbutton", { name: "Fireball Charges per cast" })).toHaveValue(3)
      expect(within(screen.getByTestId("modifier-granted-spell-fireball")).queryByRole("checkbox")).not.toBeInTheDocument()
    })

    it("casts for free from an item without charges, with no cost to set", async () => {
      const user = userEvent.setup()
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={spells} open={true} editingItem={staff({ maxUses: undefined, spentCharges: undefined })} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("modifier-group-granted-spells"))
      await pick(user, "Fireball")
      expect(screen.queryByRole("spinbutton", { name: "Fireball Charges per cast" })).not.toBeInTheDocument()
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ modifiers: { grantedSpells: [{ spellId: "fireball", chargesPerCast: 0 }] } }))
    })

    it("removes a spell with its chip", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={spells} open={true} editingItem={staff({ modifiers: { grantedSpells: [{ spellId: "fireball", chargesPerCast: 3 }] } })} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("modifier-granted-spells-remove-fireball"))
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave.mock.calls[0][0].modifiers).toBeUndefined()
    })

    it("drops the grants of an item no longer magic", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={spells} open={true} editingItem={staff({ modifiers: { grantedSpells: [{ spellId: "fireball", chargesPerCast: 3 }] } })} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByText("This is a Magic Item"))
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave.mock.calls[0][0].modifiers).toBeUndefined()
    })

    it("lowers a spell's charges per cast along with Max Charges, so it can still be cast from the item", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={spells} open={true} editingItem={staff({ modifiers: { grantedSpells: [{ spellId: "fireball", chargesPerCast: 5 }, { spellId: "burning", chargesPerCast: 1 }] } })} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("modifier-group-charges"))
      setNumericValue(screen.getByTestId("item-max-uses"), "3")
      expect(screen.getByRole("spinbutton", { name: "Fireball Charges per cast" })).toHaveValue(3)
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
        maxUses: 3,
        modifiers: { grantedSpells: [{ spellId: "fireball", chargesPerCast: 3 }, { spellId: "burning", chargesPerCast: 1 }] },
      }))
    })

    it("never saves charges per cast above Max Charges, even from an item already stored that way", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={spells} open={true} editingItem={staff({ maxUses: 3, modifiers: { grantedSpells: [{ spellId: "fireball", chargesPerCast: 5 }] } })} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ modifiers: { grantedSpells: [{ spellId: "fireball", chargesPerCast: 3 }] } }))
    })

    it("opens the Granted Spells group for an item with granted spells when the item changes, and closes it for one without", async () => {
      const [item, setItem] = createSignal<Equipment>(staff())
      render(() => <EquipmentItemModal spells={spells} open={true} editingItem={item()} onSave={vi.fn()} onCancel={vi.fn()} />)
      const group = () => screen.getByTestId("modifier-group-granted-spells")
      expect(group()).toHaveAttribute("aria-expanded", "false")

      setItem(staff({ id: "other", modifiers: { grantedSpells: [{ spellId: "fireball", chargesPerCast: 3 }] } }))
      await waitFor(() => expect(group()).toHaveAttribute("aria-expanded", "true"))

      setItem(staff({ id: "plain" }))
      await waitFor(() => expect(group()).toHaveAttribute("aria-expanded", "false"))
    })

    it("has no accessibility violations with spells granted", async () => {
      render(() => <EquipmentItemModal spells={spells} open={true} editingItem={staff({ modifiers: { grantedSpells: [{ spellId: "fireball", chargesPerCast: 3 }, { spellId: "burning", chargesPerCast: 1 }] } })} onSave={vi.fn()} onCancel={vi.fn()} />)
      expect((await axe(screen.getByRole("dialog"))).violations).toHaveLength(0)
    })
  })

  describe("consumable quantity-consumed tracking", () => {
    it("hides Quantity Consumed until the item is both Consumable and Used As an action", () => {
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={vi.fn()} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Consumable" }))
      expect(screen.queryByTestId("item-uses-consumed")).not.toBeInTheDocument()
      fireEvent.click(screen.getByTestId("item-action-kind"))
      fireEvent.click(screen.getByRole("option", { name: "Action" }))
      expect(screen.getByTestId("item-uses-consumed")).toBeInTheDocument()
    })

    it("saves consumedUses only when greater than zero", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.input(screen.getByTestId("item-name"), { target: { value: "Potion of Healing" } })
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Consumable" }))
      fireEvent.click(screen.getByTestId("item-action-kind"))
      fireEvent.click(screen.getByRole("option", { name: "Action" }))
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: "Potion of Healing", consumedUses: undefined }))

      onSave.mockClear()
      // Quantity Consumed is capped at the item's quantity (default 1), so 1 is the max valid value here.
      setNumericValue(screen.getByTestId("item-uses-consumed"), "1")
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: "Potion of Healing", consumedUses: 1 }))
    })
  })

  describe("advantage/disadvantage (not gated behind magic)", () => {
    const weapon = () => makeItem({
      type: "weapon",
      weaponStats: { damage: "1d8", damageType: "slashing", weaponRange: "5 ft", attackAbility: "str", proficient: true },
      modifiers: { rollAdvantage: ["this-weapon", "initiative"] },
    })
    const savedModifiers = (onSave: ReturnType<typeof vi.fn>) => {
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      return JSON.parse(JSON.stringify(onSave.mock.calls[0][0].modifiers ?? null))
    }

    it("keeps a weapon's advantage on its own attacks, rolls and skills", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={weapon()} onSave={onSave} onCancel={vi.fn()} />)
      expect(screen.getByRole("button", { name: "Remove advantage This Weapon's Attacks" })).toBeInTheDocument()
      expect(savedModifiers(onSave)).toEqual({ rollAdvantage: ["this-weapon", "initiative"] })
    })

    it("drops advantage on its own attacks once the item is no longer a weapon", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={weapon()} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("item-type"))
      fireEvent.click(screen.getByRole("option", { name: "Other" }))
      expect(screen.queryByRole("button", { name: "Remove advantage This Weapon's Attacks" })).not.toBeInTheDocument()
      expect(savedModifiers(onSave)).toEqual({ rollAdvantage: ["initiative"] })
    })

    it("saves no modifiers once its last advantage is removed", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={makeItem({ modifiers: { rollAdvantage: ["initiative"] } })} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByRole("button", { name: "Remove advantage Initiative" }))
      expect(savedModifiers(onSave)).toBeNull()
    })

    it("doesn't offer an item that isn't a weapon advantage on its own attacks", async () => {
      const user = userEvent.setup()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={makeItem()} onSave={vi.fn()} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("modifier-group-advantage"))
      await user.click(screen.getByTestId("modifier-advantage-add"))
      await waitFor(() => expect(screen.getByRole("menuitem", { name: "Attack Rolls" })).toBeInTheDocument())
      expect(screen.queryByRole("menuitem", { name: "This Weapon's Attacks" })).not.toBeInTheDocument()
    })

    it("saves a granted skill advantage on a mundane item", async () => {
      const user = userEvent.setup()
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.input(screen.getByTestId("item-name"), { target: { value: "Cloak of Elvenkind" } })
      fireEvent.click(screen.getByTestId("modifier-group-advantage"))
      await user.click(screen.getByTestId("modifier-advantage-add"))
      await waitFor(() => expect(screen.getByRole("menuitem", { name: "Stealth" })).toBeInTheDocument())
      await user.click(screen.getByRole("menuitem", { name: "Stealth" }))
      fireEvent.click(screen.getByTestId("equipment-modal-submit"))
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Cloak of Elvenkind",
          magic: undefined,
          modifiers: { skillAdvantage: ["stealth"] },
        })
      )
    })
  })

  describe("hasOtherModifierFields", () => {
    it("returns false for undefined modifiers", () => {
      expect(hasOtherModifierFields(undefined)).toBe(false)
    })

    it("returns false for an empty modifiers object", () => {
      expect(hasOtherModifierFields({})).toBe(false)
    })

    it("returns false when only skillAdvantage/skillDisadvantage are set", () => {
      const mods: ItemModifiers = { skillAdvantage: ["stealth"], skillDisadvantage: ["athletics"] }
      expect(hasOtherModifierFields(mods)).toBe(false)
    })

    it("returns true when a magic-gated field is set alongside skill effects", () => {
      const mods: ItemModifiers = { skillAdvantage: ["stealth"], armorClass: 1 }
      expect(hasOtherModifierFields(mods)).toBe(true)
    })

    it("returns true for any other single modifier field", () => {
      expect(hasOtherModifierFields({ speed: 10 })).toBe(true)
    })
  })

  describe("accessibility", () => {
    it("has no accessibility violations when adding a new item", async () => {
      const { container } = render(() => <EquipmentItemModal spells={[]} open={true} editingItem={null} onSave={vi.fn()} onCancel={vi.fn()} />)
      const results = await axe(container)
      expect(results.violations).toHaveLength(0)
    })

    it("has no accessibility violations when editing a fully-populated magic weapon with expanded groups", async () => {
      const item = makeItem({
        name: "Flame Tongue",
        type: "weapon",
        weaponStats: { damage: "1d8", damageType: "slashing", weaponRange: "5 ft", attackAbility: "str", proficient: true },
        magic: true,
        requiresAttunement: true,
        attuned: true,
        rarity: "rare",
        modifiers: { armorClass: 1, savingThrows: { wisdom: 2 }, senses: { darkvision: 60 } },
      })
      const { container } = render(() => <EquipmentItemModal spells={[]} open={true} editingItem={item} onSave={vi.fn()} onCancel={vi.fn()} />)
      const results = await axe(container)
      expect(results.violations).toHaveLength(0)
    })
  })

  describe("highlights and action effects", () => {
    const save = () => fireEvent.click(screen.getByRole("button", { name: /update item|add item/i }))

    it("saves and pre-fills Highlights", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={makeItem({ highlights: "Old" })} onSave={onSave} onCancel={vi.fn()} />)
      expect(markdownOf(screen.getByLabelText("Highlights"))).toBe("Old")
      setMarkdown(screen.getByLabelText("Highlights"), "  Glows *faintly*  ")
      save()
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ highlights: "Glows *faintly*" }))
    })

    it("saves a weapon's recurring damage flag in its weapon stats", () => {
      const onSave = vi.fn()
      const weapon = makeItem({ type: "weapon", weaponStats: { damage: "1d8", damageType: "Slashing", weaponRange: "5 ft", attackAbility: "str", proficient: true } })
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={weapon} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByRole("checkbox", { name: "Damage recurs each turn" }))
      save()
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ weaponStats: expect.objectContaining({ damageRecurring: true }) }))
    })

    it("keeps an item's recurring flags only with an amount", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={makeItem({ type: "consumable", actionKind: "action" })} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByRole("checkbox", { name: "Damage recurs each turn" }))
      fireEvent.click(screen.getByRole("checkbox", { name: "Gain recurs each turn" }))
      save()
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ damageRecurring: undefined, gainRecurring: undefined }))
    })

    it("offers damage and gain only for a non-weapon item used as an action", () => {
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={makeItem({ type: "consumable" })} onSave={vi.fn()} onCancel={vi.fn()} />)
      expect(screen.queryByLabelText("Gain")).not.toBeInTheDocument()
      fireEvent.click(screen.getByTestId("item-action-kind"))
      fireEvent.click(screen.getByRole("option", { name: "Action" }))
      expect(screen.getByLabelText("Gain")).toBeInTheDocument()
      expect(screen.getByLabelText("Damage")).toBeInTheDocument()
    })

    it("saves a potion's gain", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={makeItem({ type: "consumable", actionKind: "action" })} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.input(screen.getByLabelText("Gain"), { target: { value: "2d4+2" } })
      save()
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ gain: "2d4+2", damage: undefined, damageRecurring: undefined }))
    })

    it("clears a non-weapon item's damage and gain once it's no longer used as an action", () => {
      const onSave = vi.fn()
      render(() => <EquipmentItemModal spells={[]} open={true} editingItem={makeItem({ type: "consumable", actionKind: "action", damage: "1d4", gain: "2d4" })} onSave={onSave} onCancel={vi.fn()} />)
      fireEvent.click(screen.getByTestId("item-action-kind"))
      fireEvent.click(screen.getByRole("option", { name: "None" }))
      save()
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ damage: undefined, gain: undefined }))
    })
  })
})
