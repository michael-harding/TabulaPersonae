import { axe } from "vitest-axe"

import { SpellSlotTracker } from "@/components/spell-slot-tracker"
import type { SpellSlotLevel } from "@/lib/character-types"
import { SPELL_SLOT_LEVELS, type SpellSlotState } from "@/lib/character-utils"
import { ReadOnlyProvider } from "@/lib/read-only-context"

import { render, screen, fireEvent } from "../test-utils"

type SpellSlots = Record<SpellSlotLevel, SpellSlotState>

function makeSpellSlots(overrides: Partial<SpellSlots> = {}): SpellSlots {
  const none = Object.fromEntries(SPELL_SLOT_LEVELS.map((level) => [level, { total: 0, used: 0 }])) as SpellSlots
  return { ...none, ...overrides }
}

describe("SpellSlotTracker", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("renders nothing when all slot totals are 0", () => {
    render(() => <SpellSlotTracker slots={makeSpellSlots()} onToggle={vi.fn()} />)
    expect(screen.queryAllByRole("button")).toHaveLength(0)
  })

  it("only renders levels with total > 0", () => {
    render(() => (
      <SpellSlotTracker
        slots={makeSpellSlots({ 1: { total: 3, used: 0 }, 3: { total: 2, used: 0 } })}
        onToggle={vi.fn()}
      />
    ))
    expect(screen.getByText("1st")).toBeInTheDocument()
    expect(screen.getByText("3rd")).toBeInTheDocument()
    expect(screen.queryByText("2nd")).not.toBeInTheDocument()
  })

  it("renders correct ordinal suffixes for all levels 1–9", () => {
    const allSlots = makeSpellSlots(
      Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => [l, { total: 1, used: 0 }]))
    )
    render(() => <SpellSlotTracker slots={allSlots} onToggle={vi.fn()} />)
    for (const label of ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th"]) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
  })

  it("renders the correct number of circle buttons for a level", () => {
    render(() => (
      <SpellSlotTracker slots={makeSpellSlots({ 1: { total: 3, used: 0 } })} onToggle={vi.fn()} />
    ))
    expect(screen.getAllByLabelText("Available slot (click to use)")).toHaveLength(3)
  })

  it("renders used slots with the correct title", () => {
    render(() => (
      <SpellSlotTracker slots={makeSpellSlots({ 1: { total: 3, used: 2 } })} onToggle={vi.fn()} />
    ))
    expect(screen.getAllByLabelText("Used slot (click to restore)")).toHaveLength(2)
    expect(screen.getAllByLabelText("Available slot (click to use)")).toHaveLength(1)
  })

  it("calls onToggle with level and used+1 when an available slot is clicked", () => {
    const onToggle = vi.fn()
    render(() => (
      <SpellSlotTracker slots={makeSpellSlots({ 1: { total: 3, used: 0 } })} onToggle={onToggle} />
    ))
    fireEvent.click(screen.getAllByLabelText("Available slot (click to use)")[0])
    expect(onToggle).toHaveBeenCalledWith(1, 1)
  })

  it("calls onToggle with level and used-1 when a used slot is clicked", () => {
    const onToggle = vi.fn()
    render(() => (
      <SpellSlotTracker slots={makeSpellSlots({ 1: { total: 3, used: 2 } })} onToggle={onToggle} />
    ))
    fireEvent.click(screen.getAllByLabelText("Used slot (click to restore)")[0])
    expect(onToggle).toHaveBeenCalledWith(1, 1)
  })

  it("clamps newUsed to total when clicking the last available slot at full capacity", () => {
    const onToggle = vi.fn()
    render(() => (
      <SpellSlotTracker slots={makeSpellSlots({ 1: { total: 2, used: 1 } })} onToggle={onToggle} />
    ))
    // slot at index 1 (>= used=1) → newUsed = 2, clamped to min(2, 2) = 2
    fireEvent.click(screen.getAllByLabelText("Available slot (click to use)")[0])
    expect(onToggle).toHaveBeenCalledWith(1, 2)
  })

  it("renders multiple levels independently", () => {
    render(() => (
      <SpellSlotTracker
        slots={makeSpellSlots({ 1: { total: 2, used: 0 }, 2: { total: 4, used: 0 } })}
        onToggle={vi.fn()}
      />
    ))
    expect(screen.getAllByLabelText("Available slot (click to use)")).toHaveLength(6)
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => (
      <SpellSlotTracker slots={makeSpellSlots({ 1: { total: 3, used: 1 } })} onToggle={vi.fn()} />
    ))
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  it("marks each available slot with a wand", () => {
    render(() => <SpellSlotTracker slots={makeSpellSlots({ 1: { total: 3, used: 1 } })} onToggle={vi.fn()} />)
    expect(screen.getByTestId("spell-slot-level-1-pips-slot-0").querySelector("svg")).toBeNull()
    expect(screen.getByTestId("spell-slot-level-1-pips-slot-1").querySelector(".lucide-wand-sparkles")).not.toBeNull()
  })

  describe("readOnly mode", () => {
    it("renders pips as non-interactive spans (no buttons) when readOnly context is active", () => {
      render(() => (
        <ReadOnlyProvider value={() => true}>
          <SpellSlotTracker
            slots={makeSpellSlots({ 1: { total: 3, used: 1 } })}
            onToggle={vi.fn()}
          />
        </ReadOnlyProvider>
      ))
      expect(screen.queryAllByRole("button")).toHaveLength(0)
      // Read-only: named by state, since they cannot be clicked
      expect(screen.queryAllByRole("img", { name: "Available slot" })).toHaveLength(2)
      expect(screen.queryAllByRole("img", { name: "Used slot" })).toHaveLength(1)
    })

    it("still renders the level label when readOnly", () => {
      render(() => (
        <ReadOnlyProvider value={() => true}>
          <SpellSlotTracker
            slots={makeSpellSlots({ 2: { total: 2, used: 0 } })}
            onToggle={vi.fn()}
          />
        </ReadOnlyProvider>
      ))
      expect(screen.getByText("2nd")).toBeInTheDocument()
    })
  })
})
