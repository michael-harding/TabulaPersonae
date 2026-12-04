import { createSignal } from "solid-js"
import { axe } from "vitest-axe"

import { RestModal } from "@/components/rest-modal"
import { createDefaultCharacter } from "@/lib/character-types"
import type { Character, Attack, BonusAction, Feature, Equipment, OtherAction, Spell } from "@/lib/character-types"
import { getSpellSlots, makeSpellcastingFeature } from "@/lib/character-utils"

import { render, screen, fireEvent, within, cleanupPortals } from "../test-utils"

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    ...createDefaultCharacter(),
    level: 3,
    hitPoints: { current: 15, maximum: 24, temporary: 0 },
    useCalculatedMaximumHp: false,
    spentHitDice: 0,
    hitDice: "1d8",
    // Hit die size is only ever consulted via a Feature grant — most of this file's tests exercise
    // the hit-dice-spending flow, so the default fixture carries a granting feature matching hitDice.
    classFeatures: [{
      id: "hit-die-feature", name: "Hit Points", description: "", source: "class-feature",
      levelEffects: [{ level: 1, effects: { hitDiceSize: 8 } }],
    }],
    abilityScores: { ...createDefaultCharacter().abilityScores, constitution: 14 }, // +2 mod
    ...overrides,
  }
}

function makeAttack(overrides: Partial<Attack> = {}): Attack {
  return { id: "a1", name: "Lay on Hands", type: "class-feature", description: "", ...overrides }
}

function makeBonusAction(overrides: Partial<BonusAction> = {}): BonusAction {
  return { id: "b1", name: "Second Wind", type: "class-feature", description: "", ...overrides }
}

function makeOtherAction(overrides: Partial<OtherAction> = {}): OtherAction {
  return { id: "o1", name: "Speak with Animals", type: "ability", description: "", ...overrides }
}

function makeFeature(overrides: Partial<Feature> = {}): Feature {
  return { id: "f1", name: "Lay on Hands", description: "", source: "class-feature", ...overrides }
}

function makeEquipmentItem(overrides: Partial<Equipment> = {}): Equipment {
  return {
    id: "e1",
    name: "Wand of Magic Missiles",
    quantity: 1,
    weight: 1,
    description: "",
    equipped: true,
    type: "other",
    magic: true,
    ...overrides,
  }
}

describe("RestModal", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
  })

  // Wrap RestModal with a trigger button so Kobalte's Portal initialises correctly
  const openModal = (character: Character, onRest = vi.fn()) => {
    function Wrapper() {
      const [open, setOpen] = createSignal(false)
      return (
        <>
          <button onClick={() => setOpen(true)}>Open</button>
          <RestModal character={character} open={open()} onOpenChange={setOpen} onRest={onRest} />
        </>
      )
    }
    render(() => <Wrapper />)
    fireEvent.click(screen.getByRole("button", { name: "Open" }))
  }

  const getDialog = () => screen.getByRole("dialog")

  describe("short rest (default)", () => {
    it("renders short rest benefits text", () => {
      openModal(makeCharacter())
      const dialog = getDialog()
      expect(within(dialog).getByText(/Spend Hit Dice to regain HP/i)).toBeInTheDocument()
      expect(within(dialog).getByText(/Short-rest features recharge/i)).toBeInTheDocument()
    })

    it("shows available hit dice count", () => {
      openModal(makeCharacter({ level: 3, spentHitDice: 1 }))
      expect(within(getDialog()).getByText(/2 d8 available/i)).toBeInTheDocument()
    })

    it("marks each hit die with dice", () => {
      openModal(makeCharacter({ level: 3, spentHitDice: 1 }))
      expect(within(getDialog()).getByTestId("rest-hit-dice-slot-0").querySelector(".lucide-dices")).not.toBeNull()
    })

    it("lists actions with rechargeOn 'short-rest' in the features section", () => {
      const char = makeCharacter({
        attacks: [makeAttack({ rechargeOn: "short-rest", name: "Action Shot" })],
      })
      openModal(char)
      expect(within(getDialog()).getByText("Action Shot")).toBeInTheDocument()
    })

    it("does not list actions with rechargeOn 'long-rest' in short rest features", () => {
      const char = makeCharacter({
        attacks: [makeAttack({ rechargeOn: "long-rest", name: "Arcane Recovery" })],
      })
      openModal(char)
      expect(within(getDialog()).queryByText("Arcane Recovery")).not.toBeInTheDocument()
    })

    it("shows 'No features recharge on this rest' when no matching actions", () => {
      openModal(makeCharacter())
      expect(within(getDialog()).getByText(/No features recharge on this rest/i)).toBeInTheDocument()
    })

    it("calls onRest with uses reset for short-rest actions on confirm with 0 dice", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        attacks: [makeAttack({ rechargeOn: "short-rest", spentUses: 2, maxUses: 3 })],
      })
      openModal(char, onRest)
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      expect(onRest).toHaveBeenCalledOnce()
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.attacks![0].spentUses).toBe(0)
    })

    it("leaves a long-rest Granted Spells feature's free casts spent on a short rest", () => {
      const onRest = vi.fn()
      const fey: Feature = {
        id: "fey", name: "Fey Touched", description: "", source: "feat", featureType: "Granted Spells", rechargeOn: "long-rest", spentFreeCastsBySpellId: { misty: 1 },
        levelEffects: [{ level: 1, effects: { grantedSpellIds: ["misty"], grantedSpellsFreeCasts: 1 } }],
      }
      openModal(makeCharacter({ feats: [fey] }), onRest)
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.feats![0].spentFreeCastsBySpellId).toEqual({ misty: 1 })
    })

    it("does not change HP when 0 dice are selected", () => {
      const onRest = vi.fn()
      openModal(makeCharacter({ hitPoints: { current: 10, maximum: 24, temporary: 0 } }), onRest)
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.hitPoints.current).toBe(10)
    })

    it("disables dice selector when no hit dice available", () => {
      openModal(makeCharacter({ level: 3, spentHitDice: 3 }))
      expect(within(getDialog()).getByText(/No hit dice available/i)).toBeInTheDocument()
    })

    it("calls onRest with increased spentHitDice when dice are spent via stepper", () => {
      const onRest = vi.fn()
      const char = makeCharacter({ level: 10, spentHitDice: 2 })
      openModal(char, onRest)
      // Available = 8, > 5, so stepper renders
      const increaseBtn = within(getDialog()).getByRole("button", { name: /increase/i })
      fireEvent.click(increaseBtn)
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.spentHitDice).toBe(3) // was 2, spent 1
    })

    it("calls onRest with HP increased (capped at max) when dice are spent", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        level: 10,
        spentHitDice: 0,
        hitPoints: { current: 20, maximum: 80, temporary: 0 },
        abilityScores: { ...createDefaultCharacter().abilityScores, constitution: 10 }, // +0 mod
      })
      openModal(char, onRest)
      const increaseBtn = within(getDialog()).getByRole("button", { name: /increase/i })
      fireEvent.click(increaseBtn) // spend 1 die
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.hitPoints.current).toBeGreaterThan(20)
      expect(updated.hitPoints.current).toBeLessThanOrEqual(80)
    })

    it("caps healing at maximum + temporaryMaximum, not just maximum", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        level: 10,
        spentHitDice: 0,
        hitPoints: { current: 78, maximum: 80, temporary: 0, temporaryMaximum: 10 },
        abilityScores: { ...createDefaultCharacter().abilityScores, constitution: 20 }, // +5 mod, guarantees healing past 80
      })
      openModal(char, onRest)
      const increaseBtn = within(getDialog()).getByRole("button", { name: /increase/i })
      fireEvent.click(increaseBtn) // spend 1 die
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.hitPoints.current).toBeGreaterThan(80)
      expect(updated.hitPoints.current).toBeLessThanOrEqual(90)
    })

    it("caps hit-dice healing at a feature-boosted effective max (Dwarven Toughness: +1/level)", () => {
      const onRest = vi.fn()
      const feature: Feature = {
        id: "toughness", name: "Dwarven Toughness", description: "", source: "species-trait",
        levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 1 } }],
      }
      const char = makeCharacter({
        level: 10,
        useCalculatedMaximumHp: true,
        spentHitDice: 0,
        hitPoints: { current: 88, maximum: 80, temporary: 0 },
        speciesTraits: [feature],
        abilityScores: { ...createDefaultCharacter().abilityScores, constitution: 20 }, // +5 mod, guarantees healing past the cap
      })
      openModal(char, onRest)
      const increaseBtn = within(getDialog()).getByRole("button", { name: /increase/i })
      fireEvent.click(increaseBtn) // spend 1 die
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      // makeCharacter's default d8 Hit Die + CON 20 (+5 mod): level 1 = 13, +9 more levels * avg(5+5) = 90 -> base 103
      // + 1/level bonus * level 10 = 10 -> effective max 113
      expect(updated.hitPoints.current).toBeLessThanOrEqual(113)
    })

    // Regression: hit-dice healing computed CON modifier from the raw base ability score,
    // ignoring equipment-granted CON bonuses that every other stat in this branch respects
    // via getEffectiveAbilityScore.
    it("uses the equipment-boosted CON modifier (not raw base) for the per-die healing hint", () => {
      const char = makeCharacter({
        level: 10, // available hit dice > 5, so the stepper (not pip tracker) renders
        abilityScores: { ...createDefaultCharacter().abilityScores, constitution: 10 }, // +0 base mod
        equipment: [makeEquipmentItem({ modifiers: { abilityScores: { constitution: 4 } } })], // effective 14 -> +2 mod
      })
      openModal(char)
      const increaseBtn = within(getDialog()).getByRole("button", { name: /increase/i })
      fireEvent.click(increaseBtn) // spend 1 die
      expect(within(getDialog()).getByText(/\+2 per die/i)).toBeInTheDocument()
    })
  })

  describe("hit dice require a granting feature", () => {
    it("does not show the Hit Dice section when no feature grants a hit die size", () => {
      const char = makeCharacter({ classFeatures: [] })
      openModal(char)
      expect(within(getDialog()).queryByText(/hit dice to spend/i)).not.toBeInTheDocument()
      expect(within(getDialog()).queryByText(/spend hit dice to regain hp/i)).not.toBeInTheDocument()
    })

    it("does not fall back to the base hitDice string once the granting feature is gone (no stale die size shown)", () => {
      // Simulates a Paladin (base hit die d10) whose Hit Die feature (e.g. a d12 override) was
      // removed — hit die size must never fall back to the raw hitDice field once Class-Feature-only.
      const char = makeCharacter({ classFeatures: [], hitDice: "1d10" })
      openModal(char)
      expect(within(getDialog()).queryByText(/d10 available/i)).not.toBeInTheDocument()
      expect(within(getDialog()).queryByText(/hit dice to spend/i)).not.toBeInTheDocument()
    })

    it("shows the Hit Dice section again once a feature grants a hit die size", () => {
      const char = makeCharacter() // default fixture carries a hit-die-granting feature
      openModal(char)
      expect(within(getDialog()).getByText(/hit dice to spend/i)).toBeInTheDocument()
    })
  })

  describe("spells in effect", () => {
    const spell = (id: string, name: string, duration: string, concentration = false): Spell => ({
      id, name, duration, concentration, description: "", level: 1, school: "Abjuration", castingTime: "1 action",
      range: "Self", components: "V", prepared: true, known: true,
    })
    const spells = [
      spell("bless", "Bless", "Concentration, up to 1 minute", true),
      spell("longstrider", "Longstrider", "1 hour"),
      spell("mage-armor", "Mage Armor", "8 hours"),
      spell("alarm", "Alarm", "Until dispelled"),
    ]
    const char = () => makeCharacter({ spells, activeSpellIds: ["bless", "longstrider", "mage-armor", "alarm"] })
    const confirm = () => fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
    const switchToLong = () => fireEvent.click(within(getDialog()).getByRole("button", { name: /long rest/i }))
    const endingList = () => within(getDialog()).getByRole("list", { name: "Ending Spells" })

    it("ends minute and one-hour spells on a short rest, keeping longer and unread ones", () => {
      const onRest = vi.fn()
      openModal(char(), onRest)
      expect(within(endingList()).getAllByRole("listitem").map((li) => li.firstChild?.textContent)).toEqual(["Bless", "Longstrider"])
      confirm()
      expect(onRest.mock.calls[0][0].activeSpellIds).toEqual(["mage-armor", "alarm"])
    })

    it("also ends spells of up to 8 hours on a long rest", () => {
      const onRest = vi.fn()
      openModal(char(), onRest)
      switchToLong()
      expect(within(endingList()).getAllByRole("listitem").map((li) => li.firstChild?.textContent)).toEqual(["Bless", "Longstrider", "Mage Armor"])
      confirm()
      expect(onRest.mock.calls[0][0].activeSpellIds).toEqual(["alarm"])
    })

    it("shows no Ending Spells list when the rest ends none", () => {
      openModal(makeCharacter({ spells, activeSpellIds: ["alarm"] }))
      expect(within(getDialog()).queryByText("Ending Spells")).not.toBeInTheDocument()
    })

    it("adds no activeSpellIds to a character without any", () => {
      const onRest = vi.fn()
      openModal(makeCharacter(), onRest)
      confirm()
      expect(onRest.mock.calls[0][0]).not.toHaveProperty("activeSpellIds")
    })
  })

  describe("features in effect", () => {
    const feature = (id: string, name: string, duration: string): Feature => ({
      id, name, duration, description: "", source: "class-feature", featureType: "Action", actionKind: "bonus-action", maxUses: 2, spentUses: 1, rechargeOn: "short-rest",
    })
    const classFeatures = [feature("rage", "Rage", "10 minutes"), feature("sacred", "Sacred Weapon", "8 hours"), feature("pact", "Pact", "Until dismissed")]
    const char = () => makeCharacter({ classFeatures, activeFeatureIds: ["rage", "sacred", "pact"] })
    const endingNames = () => within(within(getDialog()).getByRole("list", { name: "Ending Features" })).getAllByRole("listitem").map((li) => li.textContent)
    const confirm = () => fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))

    it("ends those a short rest outlasts, still recharging their uses", () => {
      const onRest = vi.fn()
      openModal(char(), onRest)
      expect(endingNames()).toEqual(["Rage10 minutes"])
      confirm()
      expect(onRest.mock.calls[0][0].activeFeatureIds).toEqual(["sacred", "pact"])
      expect(onRest.mock.calls[0][0].classFeatures[0].spentUses).toBe(0)
    })

    it("also ends those of up to 8 hours on a long rest", () => {
      const onRest = vi.fn()
      openModal(char(), onRest)
      fireEvent.click(within(getDialog()).getByRole("button", { name: /long rest/i }))
      expect(endingNames()).toEqual(["Rage10 minutes", "Sacred Weapon8 hours"])
      confirm()
      expect(onRest.mock.calls[0][0].activeFeatureIds).toEqual(["pact"])
    })

    it("shows no list and adds no activeFeatureIds when nothing is in effect", () => {
      const onRest = vi.fn()
      openModal(makeCharacter({ classFeatures }), onRest)
      expect(within(getDialog()).queryByText("Ending Features")).not.toBeInTheDocument()
      confirm()
      expect(onRest.mock.calls[0][0]).not.toHaveProperty("activeFeatureIds")
    })

    it("has no accessibility violations with the list shown", async () => {
      openModal(char())
      expect((await axe(getDialog())).violations).toHaveLength(0)
    })
  })

  describe("advantage and disadvantage added in combat", () => {
    const combatAdvantages = [
      { name: "Help", kind: "advantage" as const, appliesTo: "stealth" as const },
      { name: "Distracted", kind: "disadvantage" as const, appliesTo: null },
    ]
    const confirm = () => fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
    const switchToLong = () => fireEvent.click(within(getDialog()).getByRole("button", { name: /long rest/i }))
    const endingList = () => within(getDialog()).getByRole("list", { name: "Ending Advantage and Disadvantage" })

    it("lists each with its skill and kind, and clears them on a short rest", () => {
      const onRest = vi.fn()
      openModal(makeCharacter({ combatAdvantages }), onRest)
      expect(within(endingList()).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Help (Stealth)Advantage", "DistractedDisadvantage"])
      confirm()
      expect(onRest.mock.calls[0][0].combatAdvantages).toEqual([])
    })

    it("clears them on a long rest", () => {
      const onRest = vi.fn()
      openModal(makeCharacter({ combatAdvantages }), onRest)
      switchToLong()
      expect(endingList()).toBeInTheDocument()
      confirm()
      expect(onRest.mock.calls[0][0].combatAdvantages).toEqual([])
    })

    it("shows no list and adds no combatAdvantages to a character without any", () => {
      const onRest = vi.fn()
      openModal(makeCharacter(), onRest)
      expect(within(getDialog()).queryByText("Ending Advantage and Disadvantage")).not.toBeInTheDocument()
      confirm()
      expect(onRest.mock.calls[0][0]).not.toHaveProperty("combatAdvantages")
    })

    it("has no accessibility violations with the list shown", async () => {
      openModal(makeCharacter({ combatAdvantages }))
      expect((await axe(getDialog())).violations).toHaveLength(0)
    })
  })

  describe("long rest", () => {
    const switchToLong = () =>
      fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /long rest/i }))

    it("renders long rest benefits text", () => {
      openModal(makeCharacter())
      switchToLong()
      const dialog = getDialog()
      expect(within(dialog).getByText(/Regain all lost Hit Points/i)).toBeInTheDocument()
      expect(within(dialog).getByText(/All spell slots restored/i)).toBeInTheDocument()
      expect(within(dialog).getByText(/Exhaustion level reduced by 1/i)).toBeInTheDocument()
    })

    // 2014 PHB: a long rest lowers exhaustion only if the creature also ate and drank. The sheet
    // takes that as given, so neither edition shows the condition.
    it.each(["2014", "2024"] as const)("lists the exhaustion benefit without a condition in %s", (edition) => {
      openModal(makeCharacter({ edition }))
      switchToLong()
      expect(within(getDialog()).getByText("Exhaustion level reduced by 1")).toBeInTheDocument()
    })

    it("lists both short-rest and long-rest actions in recharging features", () => {
      const char = makeCharacter({
        attacks: [
          makeAttack({ id: "a1", name: "Quick Strike", rechargeOn: "short-rest" }),
          makeAttack({ id: "a2", name: "Arcane Recovery", rechargeOn: "long-rest" }),
        ],
      })
      openModal(char)
      switchToLong()
      const dialog = getDialog()
      expect(within(dialog).getByText("Quick Strike")).toBeInTheDocument()
      expect(within(dialog).getByText("Arcane Recovery")).toBeInTheDocument()
    })

    it("restores a Granted Spells feature's free casts with its uses, on its own rest only", () => {
      const onRest = vi.fn()
      const spells = (id: string, rechargeOn: Feature["rechargeOn"]): Feature => ({
        id, name: id, description: "", source: "feat", featureType: "Granted Spells", rechargeOn, spentFreeCastsBySpellId: { misty: 1 },
        levelEffects: [{ level: 1, effects: { grantedSpellIds: ["misty"], grantedSpellsFreeCasts: 1 } }],
      })
      openModal(makeCharacter({ feats: [spells("fey", "long-rest"), spells("never", undefined)] }), onRest)
      switchToLong()
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.feats![0]).not.toHaveProperty("spentFreeCastsBySpellId")
      expect(updated.feats![1].spentFreeCastsBySpellId).toEqual({ misty: 1 })
    })

    it("calls onRest with HP restored to maximum", () => {
      const onRest = vi.fn()
      openModal(makeCharacter({ hitPoints: { current: 5, maximum: 24, temporary: 3 } }), onRest)
      switchToLong()
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.hitPoints.current).toBe(24)
    })

    it("calls onRest with HP restored to maximum + temporaryMaximum when set", () => {
      const onRest = vi.fn()
      openModal(makeCharacter({ hitPoints: { current: 5, maximum: 24, temporary: 3, temporaryMaximum: 10 } }), onRest)
      switchToLong()
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.hitPoints.current).toBe(34)
    })

    it("calls onRest with HP restored to a feature-boosted effective max (Dwarven Toughness: +1/level)", () => {
      const onRest = vi.fn()
      const feature: Feature = {
        id: "toughness", name: "Dwarven Toughness", description: "", source: "species-trait",
        levelEffects: [{ level: 1, effects: { hpBonusPerLevel: 1 } }],
      }
      openModal(
        makeCharacter({
          level: 5,
          useCalculatedMaximumHp: true,
          hitPoints: { current: 5, maximum: 24, temporary: 0 },
          speciesTraits: [feature],
        }),
        onRest,
      )
      switchToLong()
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      // makeCharacter's default d8 Hit Die + CON 14 (+2 mod): level 1 = 10, +4 more levels * avg(5+2) = 28 -> base 38
      // + 1/level bonus * level 5 = 5 -> 43
      expect(updated.hitPoints.current).toBe(43)
    })

    it("calls onRest with temporary HP cleared", () => {
      const onRest = vi.fn()
      openModal(makeCharacter({ hitPoints: { current: 24, maximum: 24, temporary: 5 } }), onRest)
      switchToLong()
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.hitPoints.temporary).toBe(0)
    })

    it("calls onRest with spentHitDice = 0", () => {
      const onRest = vi.fn()
      openModal(makeCharacter({ spentHitDice: 2 }), onRest)
      switchToLong()
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.spentHitDice).toBe(0)
    })

    it("calls onRest with every spent spell slot restored, keeping the slots the feature gives", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        classFeatures: [...makeCharacter().classFeatures!, makeSpellcastingFeature({ spellSlots: { 1: 4, 2: 3 } }, 1, "")],
        spentSpellSlots: { 1: 3, 2: 2 },
      })
      openModal(char, onRest)
      switchToLong()
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.spentSpellSlots).toEqual({})
      expect(getSpellSlots(updated)[1]).toEqual({ total: 4, used: 0 })
      expect(getSpellSlots(updated)[2]).toEqual({ total: 3, used: 0 })
    })

    it("leaves spent spell slots spent on a short rest", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        classFeatures: [...makeCharacter().classFeatures!, makeSpellcastingFeature({ spellSlots: { 1: 4 } }, 1, "")],
        spentSpellSlots: { 1: 3 },
      })
      openModal(char, onRest)
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.spentSpellSlots).toEqual({ 1: 3 })
    })

    it.each([[3, 2], [1, 0]])("lowers exhaustion from level %i to %i", (from, to) => {
      const onRest = vi.fn()
      openModal(makeCharacter({ exhaustionLevel: from }), onRest)
      switchToLong()
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      expect(onRest.mock.calls[0][0].exhaustionLevel).toBe(to)
    })

    it("adds no exhaustion level to a character without exhaustion", () => {
      const onRest = vi.fn()
      openModal(makeCharacter(), onRest)
      switchToLong()
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      expect(onRest.mock.calls[0][0]).not.toHaveProperty("exhaustionLevel")
    })

    it("does not remove any condition", () => {
      const onRest = vi.fn()
      openModal(makeCharacter({ conditions: ["Poisoned", "Blinded"] }), onRest)
      switchToLong()
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.conditions).toContain("Poisoned")
      expect(updated.conditions).toContain("Blinded")
    })

    it("lists class features with rechargeOn 'long-rest' in the long rest features section", () => {
      const char = makeCharacter({
        classFeatures: [makeFeature({ name: "Lay on Hands", rechargeOn: "long-rest" })],
      })
      openModal(char)
      switchToLong()
      expect(within(getDialog()).getByText("Lay on Hands")).toBeInTheDocument()
    })

    it("calls onRest with uses reset for both short-rest and long-rest actions", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        attacks: [
          makeAttack({ id: "a1", name: "Quick Strike", rechargeOn: "short-rest", spentUses: 1, maxUses: 2 }),
          makeAttack({ id: "a2", name: "Power Word", rechargeOn: "long-rest", spentUses: 1, maxUses: 1 }),
        ],
        bonusActions: [
          makeBonusAction({ rechargeOn: "short-rest", spentUses: 2, maxUses: 3 }),
        ],
      })
      openModal(char, onRest)
      switchToLong()
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.attacks![0].spentUses).toBe(0)
      expect(updated.attacks![1].spentUses).toBe(0)
      expect(updated.bonusActions![0].spentUses).toBe(0)
    })

    it("calls onRest with class feature uses reset on long rest", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        classFeatures: [makeFeature({ id: "f1", rechargeOn: "long-rest", spentUses: 3, maxUses: 5, actionKind: "action" })],
      })
      openModal(char, onRest)
      switchToLong()
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.classFeatures![0].spentUses).toBe(0)
    })

    it("calls onRest with species trait uses reset on long rest", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        speciesTraits: [makeFeature({ id: "s1", source: "species-trait", rechargeOn: "long-rest", spentUses: 1, maxUses: 2, actionKind: "action" })],
      })
      openModal(char, onRest)
      switchToLong()
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.speciesTraits![0].spentUses).toBe(0)
    })

    it("calls onRest with background feature uses reset on long rest", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        backgroundFeatures: [makeFeature({ id: "b1", source: "background", rechargeOn: "long-rest", spentUses: 1, maxUses: 2, actionKind: "action" })],
      })
      openModal(char, onRest)
      switchToLong()
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.backgroundFeatures![0].spentUses).toBe(0)
    })

    it("does not reset class feature uses when rechargeOn is long-rest and only short rest is taken", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        classFeatures: [makeFeature({ id: "f1", rechargeOn: "long-rest", spentUses: 3, maxUses: 5, actionKind: "action" })],
      })
      openModal(char, onRest)
      // stay on short rest (default)
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.classFeatures![0].spentUses).toBe(3)
    })
  })

  describe("short rest feature recharge", () => {
    it("lists class features with rechargeOn 'short-rest' in the recharging section", () => {
      const char = makeCharacter({
        classFeatures: [makeFeature({ name: "Second Wind", rechargeOn: "short-rest", actionKind: "action" })],
      })
      openModal(char)
      expect(within(getDialog()).getByText("Second Wind")).toBeInTheDocument()
    })

    it("calls onRest with class feature uses reset on short rest", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        classFeatures: [makeFeature({ id: "f1", rechargeOn: "short-rest", spentUses: 2, maxUses: 3, actionKind: "action" })],
      })
      openModal(char, onRest)
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.classFeatures![0].spentUses).toBe(0)
    })
  })

  // "Other" actions recharge like every other kind of action; they were once left out.
  it("leaves exhaustion alone on a short rest", () => {
    const onRest = vi.fn()
    openModal(makeCharacter({ exhaustionLevel: 2 }), onRest)
    fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
    expect(onRest.mock.calls[0][0].exhaustionLevel).toBe(2)
  })

  describe("other actions recharge", () => {
    const pick = (name: RegExp) => fireEvent.click(within(getDialog()).getByRole("button", { name }))
    const confirm = () => fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
    const char = () => makeCharacter({
      otherActions: [
        makeOtherAction({ id: "o1", name: "Bardic Trick", rechargeOn: "short-rest", spentUses: 1, maxUses: 1 }),
        makeOtherAction({ id: "o2", name: "Speak with Animals", rechargeOn: "long-rest", spentUses: 3, maxUses: 3 }),
      ],
    })

    it("lists and resets short-rest other actions on a short rest, leaving long-rest ones spent", () => {
      const onRest = vi.fn()
      openModal(char(), onRest)
      expect(within(getDialog()).getByText("Bardic Trick")).toBeInTheDocument()
      expect(within(getDialog()).queryByText("Speak with Animals")).not.toBeInTheDocument()
      confirm()
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.otherActions.map((a) => a.spentUses)).toEqual([0, 3])
    })

    it("lists and resets every recharging other action on a long rest", () => {
      const onRest = vi.fn()
      openModal(char(), onRest)
      pick(/long rest/i)
      expect(within(getDialog()).getByText("Bardic Trick")).toBeInTheDocument()
      expect(within(getDialog()).getByText("Speak with Animals")).toBeInTheDocument()
      confirm()
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.otherActions.map((a) => a.spentUses)).toEqual([0, 0])
    })
  })

  // WCAG 4.1.2: the highlighted border is the only other sign of which rest is chosen.
  it("tells assistive tech which kind of rest is chosen", () => {
    openModal(makeCharacter())
    const short = within(getDialog()).getByRole("button", { name: /short rest/i })
    const long = within(getDialog()).getByRole("button", { name: /long rest/i })
    expect(short).toHaveAttribute("aria-pressed", "true")
    expect(long).toHaveAttribute("aria-pressed", "false")
    fireEvent.click(long)
    expect(short).toHaveAttribute("aria-pressed", "false")
    expect(long).toHaveAttribute("aria-pressed", "true")
  })

  describe("equipment recharge", () => {
    it("lists an equipment item with rechargeOn 'short-rest' in the short rest recharging features", () => {
      const char = makeCharacter({
        equipment: [makeEquipmentItem({ rechargeOn: "short-rest" })],
      })
      openModal(char)
      expect(within(getDialog()).getByText("Wand of Magic Missiles")).toBeInTheDocument()
    })

    it("does not list a 'long-rest' equipment item in the short rest recharging features", () => {
      const char = makeCharacter({
        equipment: [makeEquipmentItem({ rechargeOn: "long-rest" })],
      })
      openModal(char)
      expect(within(getDialog()).queryByText("Wand of Magic Missiles")).not.toBeInTheDocument()
    })

    it("lists a 'long-rest' equipment item in the long rest recharging features", () => {
      const char = makeCharacter({
        equipment: [makeEquipmentItem({ rechargeOn: "long-rest" })],
      })
      openModal(char)
      fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /long rest/i }))
      expect(within(getDialog()).getByText("Wand of Magic Missiles")).toBeInTheDocument()
    })

    it("calls onRest with equipment charges reset to 0 for a short-rest item on short rest confirm", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        equipment: [makeEquipmentItem({ rechargeOn: "short-rest", spentCharges: 2, maxUses: 3 })],
      })
      openModal(char, onRest)
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.equipment![0].spentCharges).toBe(0)
    })

    it("calls onRest with equipment charges reset to 0 for both short-rest and long-rest items on long rest confirm", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        equipment: [
          makeEquipmentItem({ id: "e1", name: "Wand", rechargeOn: "short-rest", spentCharges: 1, maxUses: 2 }),
          makeEquipmentItem({ id: "e2", name: "Staff", rechargeOn: "long-rest", spentCharges: 1, maxUses: 1 }),
        ],
      })
      openModal(char, onRest)
      fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /long rest/i }))
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.equipment![0].spentCharges).toBe(0)
      expect(updated.equipment![1].spentCharges).toBe(0)
    })

    it("does not reset a long-rest equipment item's charges when only a short rest is taken", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        equipment: [makeEquipmentItem({ rechargeOn: "long-rest", spentCharges: 2, maxUses: 3 })],
      })
      openModal(char, onRest)
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.equipment![0].spentCharges).toBe(2)
    })

    it("decrements quantity and zeroes consumedUses for a consumable item on rest, instead of hard-resetting charges", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        equipment: [makeEquipmentItem({ type: "consumable", quantity: 5, rechargeOn: "short-rest", consumedUses: 2 })],
      })
      openModal(char, onRest)
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.equipment![0].quantity).toBe(3)
      expect(updated.equipment![0].consumedUses).toBe(0)
    })

    it("shows the quantity delta instead of a rest-type label for a consumable with spent consumedUses", () => {
      const char = makeCharacter({
        equipment: [makeEquipmentItem({ type: "consumable", quantity: 5, rechargeOn: "short-rest", consumedUses: 2 })],
      })
      openModal(char)
      expect(within(getDialog()).getByText("-2 qty")).toBeInTheDocument()
    })

    it("does not reduce quantity below 0 when consumedUses exceeds quantity", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        equipment: [makeEquipmentItem({ type: "consumable", quantity: 1, rechargeOn: "short-rest", consumedUses: 3 })],
      })
      openModal(char, onRest)
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.equipment![0].quantity).toBe(0)
      expect(updated.equipment![0].consumedUses).toBe(0)
    })

    it("decrements quantity and zeroes consumedUses for a consumable item on rest even with no rechargeOn set", () => {
      const onRest = vi.fn()
      const char = makeCharacter({
        equipment: [makeEquipmentItem({ type: "consumable", quantity: 5, rechargeOn: undefined, consumedUses: 2 })],
      })
      openModal(char, onRest)
      fireEvent.click(within(getDialog()).getByRole("button", { name: /confirm rest/i }))
      const updated: Character = onRest.mock.calls[0][0]
      expect(updated.equipment![0].quantity).toBe(3)
      expect(updated.equipment![0].consumedUses).toBe(0)
    })
  })

  it("has no accessibility violations when open", async () => {
    openModal(makeCharacter())
    const results = await axe(document.body)
    expect(results.violations).toHaveLength(0)
  })
})
