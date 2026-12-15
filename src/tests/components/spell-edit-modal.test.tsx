import userEvent from "@testing-library/user-event"
import { axe } from "vitest-axe"

import { SpellEditModal, spellFromForm, spellToForm, defaultSpellForm, type SpellFormData } from "@/components/spell-edit-modal"
import type { Spell } from "@/lib/character-types"
import type { SpellGrantSource } from "@/lib/character-utils"
import { preloadMarkdownEditor } from "@/components/ui/markdown-editor"

import { render, screen, fireEvent, cleanup, cleanupPortals, waitFor, within, setMarkdown } from "../test-utils"

beforeAll(() => preloadMarkdownEditor())

function makeSpell(overrides: Partial<Spell> = {}): Spell {
  return {
    id: "spell-1",
    name: "Fire Bolt",
    level: 0,
    school: "Evocation",
    castingTime: "1 action",
    range: "120 feet",
    components: "V, S",
    duration: "Instantaneous",
    description: "A mote of fire.",
    prepared: false,
    known: true,
    ...overrides,
  }
}

function makeSource(overrides: Partial<SpellGrantSource> = {}): SpellGrantSource {
  return { key: "feature:life", kind: "feature", sourceId: "life", name: "Life Domain Class Feature", shortName: "Life Domain", active: true, alwaysPrepared: true, ...overrides }
}

function makeForm(overrides: Partial<SpellFormData> = {}): SpellFormData {
  return { ...defaultSpellForm, name: "Fire Bolt", ...overrides }
}

describe("spellFromForm", () => {
  it("creates a new spell with a fresh id when there is no base", () => {
    const spell = spellFromForm(makeForm({ name: "  Fire Bolt  " }))
    expect(spell.id).toEqual(expect.any(String))
    expect(spell.name).toBe("Fire Bolt")
  })

  it("keeps the base's id and the fields the form doesn't show", () => {
    const base = makeSpell({ id: "keep-me" })
    const withExtra = { ...base, legacyField: "kept" } as Spell
    const spell = spellFromForm(makeForm({ name: "Ray of Frost" }), withExtra)
    expect(spell.id).toBe("keep-me")
    expect(spell.name).toBe("Ray of Frost")
    expect((spell as Spell & { legacyField: string }).legacyField).toBe("kept")
  })

  it("maps the damage, gain and highlights fields", () => {
    const spell = spellFromForm(makeForm({
      damage: "2d6", damageType: "Fire", damageRecurring: true,
      gain: "1d8", gainType: "Healing", gainRecurring: true,
      highlights: "  **Burns** each turn  ",
    }))
    expect(spell).toMatchObject({
      damage: "2d6", damageType: "Fire", damageRecurring: true,
      gain: "1d8", gainType: "Healing", gainRecurring: true,
      highlights: "**Burns** each turn",
    })
  })

  // Blank optional fields aren't stored, so a spell without them looks the same as one saved
  // before the fields existed.
  it("omits blank types, unset recurring flags and blank highlights", () => {
    const spell = spellFromForm(makeForm({ damageType: "", damageRecurring: false, gainType: "", gainRecurring: false, highlights: "   " }))
    expect(spell.damageType).toBeUndefined()
    expect(spell.damageRecurring).toBeUndefined()
    expect(spell.gainType).toBeUndefined()
    expect(spell.gainRecurring).toBeUndefined()
    expect(spell.highlights).toBeUndefined()
  })

  it("keeps a trigger only on a spell cast as a reaction", () => {
    expect(spellFromForm(makeForm({ castingTime: "1 reaction", trigger: " When hit " })).trigger).toBe("When hit")
    expect(spellFromForm(makeForm({ castingTime: "1 reaction", trigger: " " })).trigger).toBeUndefined()
    expect(spellFromForm(makeForm({ castingTime: "1 action", trigger: "When hit" }), makeSpell({ trigger: "When hit" })).trigger).toBeUndefined()
  })

  it("keeps a recurring flag only with an amount", () => {
    const spell = spellFromForm(makeForm({ damage: " ", damageRecurring: true, gain: "", gainRecurring: true }))
    expect(spell.damageRecurring).toBeUndefined()
    expect(spell.gainRecurring).toBeUndefined()
  })

  it("stores the per-level damage and gain, omitting blank ones", () => {
    expect(spellFromForm(makeForm({ damagePerSlotLevel: " 1d6 ", gainPerSlotLevel: "1d8" }))).toMatchObject({ damagePerSlotLevel: "1d6", gainPerSlotLevel: "1d8" })
    const blank = spellFromForm(makeForm({ damagePerSlotLevel: "  ", gainPerSlotLevel: "" }))
    expect(blank.damagePerSlotLevel).toBeUndefined()
    expect(blank.gainPerSlotLevel).toBeUndefined()
  })

  it("stores attackRoll only when set", () => {
    expect(spellFromForm(makeForm({ attackRoll: false })).attackRoll).toBeUndefined()
    expect(spellFromForm(makeForm({ attackRoll: true })).attackRoll).toBe(true)
  })

  it("stores the skills it grants advantage and disadvantage on, and an empty list as absent", () => {
    const spell = spellFromForm(makeForm({ duration: "1 hour", skillAdvantage: ["acrobatics", "stealth"], rollAdvantage: ["dexterity-save"] }))
    expect(spell.skillAdvantage).toEqual(["acrobatics", "stealth"])
    expect(spell.rollAdvantage).toEqual(["dexterity-save"])
    expect(spell.skillDisadvantage).toBeUndefined()
  })

  // The form hides the lists for a spell that doesn't last, so they aren't kept out of sight
  it("drops the skill grants of a spell that doesn't last", () => {
    const spell = spellFromForm(makeForm({ duration: "Instantaneous", skillAdvantage: ["stealth"], skillDisadvantage: ["perception"], rollAdvantage: ["attacks"], rollDisadvantage: ["initiative"] }))
    expect(spell.skillAdvantage).toBeUndefined()
    expect(spell.rollAdvantage).toBeUndefined()
    expect(spell.rollDisadvantage).toBeUndefined()
    expect(spell.skillDisadvantage).toBeUndefined()
  })

  it("keeps the skill grants of a concentration spell, whatever its duration says", () => {
    expect(spellFromForm(makeForm({ duration: "Instantaneous", concentration: true, skillAdvantage: ["stealth"] })).skillAdvantage).toEqual(["stealth"])
  })

  // Which features and items give a spell is set on them, never stored on the spell
  it("writes no source of the spell onto it", () => {
    const spell = spellFromForm(makeForm())
    expect(spell).not.toHaveProperty("grantedBy")
    expect(spell).not.toHaveProperty("freeCast")
  })
})

describe("spellToForm", () => {
  it("round-trips through spellFromForm", () => {
    const spell = makeSpell({
      level: 3, damage: "8d6", damageType: "Fire", damageRecurring: true,
      gain: "2d4", gainType: "Temp HP", gainRecurring: true, highlights: "Big *boom*",
      concentration: true, ritual: false, attackRoll: true, attackSave: "DEX save", atHigherLevel: "+1d6",
      damagePerSlotLevel: "1d6", gainPerSlotLevel: "1d4", duration: "1 minute", skillAdvantage: ["stealth"], skillDisadvantage: ["perception"], rollAdvantage: ["attacks"], rollDisadvantage: ["initiative"],
    })
    expect(spellFromForm(spellToForm(spell), spell)).toEqual(expect.objectContaining({
      id: spell.id, level: 3, damage: "8d6", damageType: "Fire", damageRecurring: true,
      gain: "2d4", gainType: "Temp HP", gainRecurring: true, highlights: "Big *boom*",
      attackRoll: true, attackSave: "DEX save", damagePerSlotLevel: "1d6", gainPerSlotLevel: "1d4",
      skillAdvantage: ["stealth"], skillDisadvantage: ["perception"], rollAdvantage: ["attacks"], rollDisadvantage: ["initiative"],
    }))
  })

  it("fills blanks for a spell saved before the new fields existed", () => {
    const form = spellToForm(makeSpell())
    expect(form).toMatchObject({ damageType: "", damageRecurring: false, gainType: "", gainRecurring: false, highlights: "", attackRoll: false, damagePerSlotLevel: "", gainPerSlotLevel: "" })
  })
})

describe("SpellEditModal", () => {
  afterEach(() => {
    cleanup()
    cleanupPortals()
  })

  it("edits a spell, keeping its id", () => {
    const onSave = vi.fn()
    render(() => <SpellEditModal open spell={makeSpell({ id: "s1" })} grantSources={[]} onSave={onSave} onCancel={vi.fn()} />)
    expect(screen.getByRole("heading", { name: "Edit Spell" })).toBeInTheDocument()
    setMarkdown(screen.getByLabelText("Highlights"), "Ranged spell attack")
    fireEvent.input(screen.getByLabelText("Damage"), { target: { value: "1d10" } })
    fireEvent.click(screen.getByRole("checkbox", { name: "Damage recurs each turn" }))
    fireEvent.click(screen.getByTestId("spell-form-submit"))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      id: "s1", highlights: "Ranged spell attack", damage: "1d10", damageRecurring: true,
    }))
  })

  it("edits the damage and gain added per higher slot level", () => {
    const onSave = vi.fn()
    render(() => <SpellEditModal open spell={makeSpell({ level: 3, damagePerSlotLevel: "1d6" })} grantSources={[]} onSave={onSave} onCancel={vi.fn()} />)
    expect(screen.getByLabelText("Damage per Higher Level")).toHaveValue("1d6")
    fireEvent.input(screen.getByLabelText("Damage per Higher Level"), { target: { value: "2d6" } })
    fireEvent.input(screen.getByLabelText("Gain per Higher Level"), { target: { value: "1d8" } })
    fireEvent.click(screen.getByTestId("spell-form-submit"))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ damagePerSlotLevel: "2d6", gainPerSlotLevel: "1d8" }))
  })

  it("groups the spell's details, damage and gain", () => {
    render(() => <SpellEditModal open spell={makeSpell()} grantSources={[]} onSave={vi.fn()} onCancel={vi.fn()} />)
    const details = screen.getByRole("group", { name: "Spell Details" })
    const damage = screen.getByRole("group", { name: "Spell Damage" })
    const gain = screen.getByRole("group", { name: "Spell Gain" })
    for (const label of ["Level", "School", "Casting Time", "Range", "Components", "Duration", "Concentration", "Ritual"]) {
      expect(within(details).getByLabelText(label)).toBeInTheDocument()
    }
    expect(within(damage).getByRole("textbox", { name: "Damage per Higher Level" })).toBeInTheDocument()
    expect(within(gain).getByRole("textbox", { name: "Gain per Higher Level" })).toBeInTheDocument()
  })

  it("edits At Higher Level", () => {
    const onSave = vi.fn()
    render(() => <SpellEditModal open spell={makeSpell()} grantSources={[]} onSave={onSave} onCancel={vi.fn()} />)
    fireEvent.input(screen.getByLabelText("At Higher Level"), { target: { value: "+1d6 per level" } })
    fireEvent.click(screen.getByTestId("spell-form-submit"))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ atHigherLevel: "+1d6 per level" }))
  })

  it("keeps its actions in the sticky modal footer", () => {
    render(() => <SpellEditModal open spell={null} grantSources={[]} onSave={vi.fn()} onCancel={vi.fn()} />)
    const footer = screen.getByTestId("modal-footer")
    expect(footer).toContainElement(screen.getByTestId("spell-form-submit"))
    expect(footer).toContainElement(screen.getByTestId("spell-form-cancel"))
  })

  it("adds a spell when given none", () => {
    const onSave = vi.fn()
    render(() => <SpellEditModal open spell={null} grantSources={[]} onSave={onSave} onCancel={vi.fn()} />)
    expect(screen.getByRole("heading", { name: "Add New Spell" })).toBeInTheDocument()
    fireEvent.input(screen.getByLabelText("Spell Name"), { target: { value: "Shield" } })
    fireEvent.click(screen.getByTestId("spell-form-submit"))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: "Shield" }))
  })

  it("offers the six save abilities for Attack/Save", () => {
    render(() => <SpellEditModal open spell={makeSpell()} grantSources={[]} onSave={vi.fn()} onCancel={vi.fn()} />)
    fireEvent.focus(screen.getByRole("combobox", { name: "Attack/Save" }))
    const options = screen.getAllByRole("option").map((o) => o.textContent)
    expect(options).toEqual(["STR", "DEX", "CON", "INT", "WIS", "CHA"])
  })

  it("saves a chosen save ability and the attack roll checkbox", () => {
    const onSave = vi.fn()
    render(() => <SpellEditModal open spell={makeSpell()} grantSources={[]} onSave={onSave} onCancel={vi.fn()} />)
    fireEvent.focus(screen.getByRole("combobox", { name: "Attack/Save" }))
    fireEvent.click(screen.getByRole("option", { name: "WIS" }))
    fireEvent.click(screen.getByRole("checkbox", { name: "Has attack roll" }))
    fireEvent.click(screen.getByTestId("spell-form-submit"))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ attackSave: "WIS", attackRoll: true }))
  })

  it("keeps Attack/Save text saved before the abilities were offered", () => {
    const onSave = vi.fn()
    render(() => <SpellEditModal open spell={makeSpell({ attackSave: "Dex Save" })} grantSources={[]} onSave={onSave} onCancel={vi.fn()} />)
    expect(screen.getByRole("combobox", { name: "Attack/Save" })).toHaveValue("Dex Save")
    fireEvent.click(screen.getByTestId("spell-form-submit"))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ attackSave: "Dex Save" }))
  })

  it("offers a Trigger only while the casting time is a reaction", () => {
    const onSave = vi.fn()
    render(() => <SpellEditModal open spell={makeSpell()} grantSources={[]} onSave={onSave} onCancel={vi.fn()} />)
    expect(screen.queryByLabelText("Trigger")).not.toBeInTheDocument()
    fireEvent.focus(screen.getByRole("combobox", { name: "Casting Time" }))
    fireEvent.click(screen.getByRole("option", { name: "1 reaction" }))
    fireEvent.input(screen.getByLabelText("Trigger"), { target: { value: "When you are hit" } })
    fireEvent.click(screen.getByTestId("spell-form-submit"))
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ castingTime: "1 reaction", trigger: "When you are hit" }))
  })

  it("does not save a spell without a name, and says why", () => {
    const onSave = vi.fn()
    render(() => <SpellEditModal open spell={null} grantSources={[]} onSave={onSave} onCancel={vi.fn()} />)
    fireEvent.click(screen.getByTestId("spell-form-submit"))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByTestId("spell-name")).toBeRequired()
    expect(screen.getByTestId("spell-name")).toHaveAccessibleDescription("Spell Name is required")
    expect(screen.getByTestId("form-error-summary")).toHaveFocus()
  })

  it("has no accessibility violations", async () => {
    render(() => <SpellEditModal open spell={makeSpell()} grantSources={[]} onSave={vi.fn()} onCancel={vi.fn()} />)
    expect((await axe(screen.getByRole("dialog"))).violations).toHaveLength(0)
  })

  describe("skill advantage and disadvantage", () => {
    // The two lists each have a menu, and jsdom keeps a closed one mounted, so a pick is scoped to
    // the menu its own "+ Add" opened.
    async function openMenu(user: ReturnType<typeof userEvent.setup>, list: "advantage" | "disadvantage") {
      const trigger = screen.getByRole("button", { name: `Add ${list}` })
      await user.click(trigger)
      return waitFor(() => screen.getAllByRole("menu").find((menu) => menu.getAttribute("aria-labelledby") === trigger.id)!)
    }
    async function pick(user: ReturnType<typeof userEvent.setup>, list: "advantage" | "disadvantage", skill: string) {
      await user.click(within(await openMenu(user, list)).getByRole("menuitem", { name: skill }))
    }

    const lasting = (overrides: Partial<Spell> = {}) => makeSpell({ duration: "1 hour", ...overrides })

    it("saves the rolls and skills it grants advantage and disadvantage on, in the order offered", async () => {
      const user = userEvent.setup()
      const onSave = vi.fn()
      render(() => <SpellEditModal open spell={lasting()} grantSources={[]} onSave={onSave} onCancel={vi.fn()} />)
      await pick(user, "advantage", "Stealth")
      await pick(user, "advantage", "Acrobatics")
      await pick(user, "advantage", "Attack Rolls")
      await pick(user, "disadvantage", "Perception")
      fireEvent.click(screen.getByTestId("spell-form-submit"))
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ rollAdvantage: ["attacks"], skillAdvantage: ["acrobatics", "stealth"], skillDisadvantage: ["perception"] }))
    })

    it("doesn't offer a skill in one list once it's in the other", async () => {
      const user = userEvent.setup()
      render(() => <SpellEditModal open spell={lasting({ skillAdvantage: ["stealth"] })} grantSources={[]} onSave={vi.fn()} onCancel={vi.fn()} />)
      const menu = await openMenu(user, "disadvantage")
      expect(within(menu).getByRole("menuitem", { name: "Perception" })).toBeInTheDocument()
      expect(within(menu).queryByRole("menuitem", { name: "Stealth" })).not.toBeInTheDocument()
    })

    it("groups the lists in a group box that says they apply only while the spell is in effect", () => {
      render(() => <SpellEditModal open spell={lasting()} grantSources={[]} onSave={vi.fn()} onCancel={vi.fn()} />)
      const group = screen.getByRole("group", { name: "Advantage/Disadvantage" })
      expect(group).toHaveAccessibleDescription("Applies only while the spell is in effect.")
      expect(within(group).getByRole("button", { name: "Add advantage" })).toBeInTheDocument()
      expect(within(group).getByRole("button", { name: "Add disadvantage" })).toBeInTheDocument()
    })

    it("hides the lists for an instantaneous spell, and shows them once it has a duration", () => {
      render(() => <SpellEditModal open spell={makeSpell({ duration: "Instantaneous" })} grantSources={[]} onSave={vi.fn()} onCancel={vi.fn()} />)
      expect(screen.queryByRole("group", { name: "Advantage/Disadvantage" })).not.toBeInTheDocument()
      fireEvent.input(screen.getByLabelText("Duration"), { target: { value: "1 hour" } })
      expect(screen.getByRole("group", { name: "Advantage/Disadvantage" })).toBeInTheDocument()
    })

    it("shows the lists for a concentration spell", () => {
      render(() => <SpellEditModal open spell={makeSpell({ duration: "Instantaneous", concentration: true })} grantSources={[]} onSave={vi.fn()} onCancel={vi.fn()} />)
      expect(screen.getByRole("group", { name: "Advantage/Disadvantage" })).toBeInTheDocument()
    })

    it("has no accessibility violations with the lists shown", async () => {
      render(() => <SpellEditModal open spell={lasting({ skillAdvantage: ["stealth"] })} grantSources={[]} onSave={vi.fn()} onCancel={vi.fn()} />)
      expect((await axe(screen.getByRole("dialog"))).violations).toHaveLength(0)
    })
  })

  describe("granted spells", () => {
    const sources = [
      makeSource(),
      makeSource({ key: "item:wand", kind: "item", sourceId: "wand", name: "Wand of Healing", shortName: "Wand of Healing", active: false, alwaysPrepared: false }),
    ]

    it("shows no Granted By for a spell nothing gives", () => {
      render(() => <SpellEditModal open spell={makeSpell()} grantSources={[]} onSave={vi.fn()} onCancel={vi.fn()} />)
      expect(screen.queryByTestId("spell-granted-by")).not.toBeInTheDocument()
    })

    it("shows each source as a display chip at the top, dimming one that doesn't give it now", () => {
      render(() => <SpellEditModal open spell={makeSpell({ level: 1 })} grantSources={sources} onSave={vi.fn()} onCancel={vi.fn()} />)
      const grantedBy = screen.getByTestId("spell-granted-by")
      expect(screen.getByTestId("spell-granted-by-chip-feature:life")).toHaveTextContent("Granted: Life Domain Class Feature")
      const inactive = screen.getByTestId("spell-granted-by-chip-inactive-item:wand")
      expect(inactive).toHaveTextContent("Granted: Wand of Healing")
      expect(inactive).toHaveClass("text-muted-foreground")
      expect(screen.getByRole("group", { name: "Granted: Wand of Healing, Item not currently equipped/attuned" })).toBeInTheDocument()
      // Above every field: it's where the spell comes from, not something to edit
      expect(grantedBy.compareDocumentPosition(screen.getByTestId("spell-name")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(grantedBy.querySelector("select, input, [role=combobox]")).toBeNull()
    })

    it("locks Prepared, checked, while a feature keeps the spell prepared, and saves the spell's own choice", () => {
      const onSave = vi.fn()
      render(() => <SpellEditModal open spell={makeSpell({ level: 1, prepared: false })} grantSources={sources} onSave={onSave} onCancel={vi.fn()} />)
      const prepared = screen.getByRole("checkbox", { name: "Prepared" })
      expect(prepared).toBeChecked()
      expect(prepared).toBeDisabled()
      expect(screen.getByRole("group", { name: "Prepared, Always prepared (Life Domain Class Feature)" })).toBeInTheDocument()
      fireEvent.click(screen.getByTestId("spell-form-submit"))
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ prepared: false }))
    })

    it("locks Known for a cantrip a feature keeps known", () => {
      render(() => <SpellEditModal open spell={makeSpell({ level: 0, known: false })} grantSources={[makeSource()]} onSave={vi.fn()} onCancel={vi.fn()} />)
      const known = screen.getByRole("checkbox", { name: "Known" })
      expect(known).toBeChecked()
      expect(known).toBeDisabled()
    })

    it("leaves Prepared editable when the feature's tier isn't reached", () => {
      render(() => <SpellEditModal open spell={makeSpell({ level: 1 })} grantSources={[makeSource({ active: false, fromLevel: 5 })]} onSave={vi.fn()} onCancel={vi.fn()} />)
      expect(screen.getByRole("checkbox", { name: "Prepared" })).toBeEnabled()
    })

    it("has no accessibility violations", async () => {
      render(() => <SpellEditModal open spell={makeSpell({ level: 1 })} grantSources={sources} onSave={vi.fn()} onCancel={vi.fn()} />)
      expect((await axe(screen.getByRole("dialog"))).violations).toHaveLength(0)
    })
  })
})
