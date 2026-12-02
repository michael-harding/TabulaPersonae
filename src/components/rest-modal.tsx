import { createSignal, For, Show } from "solid-js"
import FlameKindling from "lucide-solid/icons/flame-kindling"
import Dices from "lucide-solid/icons/dices"

import type { Character, Equipment } from "@/lib/character-types"
import { getAbilityModifier, formatModifier, getEffectiveAbilityScore, getEffectiveHitDiceSize, rollHitDice, safeFeatures, getEffectiveMaxHp, reconcileEquipmentRest, featuresEndedByRest, spellsEndedByRest, withEffectsEndedByRest, RECHARGE_ON_LABELS, withSpellCastsRecharged, combatAdvantageLabel } from "@/lib/character-utils"
import { type DieSize } from "@/lib/dice"
import { Modal, ModalContent, ModalHeader, ModalTitle, ModalFooter } from "@/components/ui/modal"
import { Button } from "@/components/ui/button"
import { PipTracker } from "@/components/ui/pip-tracker"
import { StepperInput } from "@/components/ui/stepper-input"

interface RestModalProps {
  character: Character
  open: boolean
  onOpenChange: (open: boolean) => void
  onRest: (updated: Character) => void
}

export function RestModal(props: RestModalProps) {
  const [restType, setRestType] = createSignal<"short" | "long">("short")
  const [dicesToSpend, setDicesToSpend] = createSignal(0)
  const [rollResult, setRollResult] = createSignal<{ rolls: number[]; total: number } | null>(null)

  // Hit die size is only ever set via a Feature grant — with no such feature there's no valid
  // hit die to speak of, so the whole "spend hit dice" section stays hidden rather than falling
  // back to a base/legacy value the user has no way to see or control.
  const activeHitDiceSize = () => getEffectiveHitDiceSize(props.character)
  const hasHitDieFeature = () => activeHitDiceSize() != null
  const dieSize = () => activeHitDiceSize() as DieSize
  const totalHitDice = () => props.character.level ?? 1
  const spentHitDice = () => props.character.spentHitDice ?? 0
  const availableHitDice = () => totalHitDice() - spentHitDice()
  const conMod = () => getAbilityModifier(getEffectiveAbilityScore(props.character, "constitution"))

  // A feature's spells' free casts recharge with its uses (see Feature.spellCastsSpent)
  const resetMatching = <T extends { rechargeOn?: string; spellCastsSpent?: Record<string, number> }>(actions: T[], ...types: string[]): T[] =>
    actions.map((a) => (a.rechargeOn && types.includes(a.rechargeOn) ? withSpellCastsRecharged({ ...a, uses: 0 }) : a))

  const rechargingFeatures = () => {
    const all = [
      ...(props.character.attacks ?? []),
      ...(props.character.bonusActions ?? []),
      ...(props.character.reactions ?? []),
      ...(props.character.otherActions ?? []),
      ...safeFeatures(props.character.classFeatures),
      ...safeFeatures(props.character.speciesTraits),
      ...safeFeatures(props.character.feats),
      ...safeFeatures(props.character.backgroundFeatures),
      ...(props.character.equipment ?? []),
    ]
    return all.filter((a) => {
      const consumedPending = "quantity" in a && (a as Equipment).type === "consumable" && ((a as Equipment).consumedUses ?? 0) > 0
      const rechargeMatches = restType() === "short"
        ? a.rechargeOn === "short-rest"
        : a.rechargeOn === "short-rest" || a.rechargeOn === "long-rest"
      return consumedPending || rechargeMatches
    })
  }

  // The spells and features in effect whose duration this rest outlasts
  const endingSpells = () => spellsEndedByRest(props.character, restType())
  const endingFeatures = () => featuresEndedByRest(props.character, restType())
  // Every rest ends the advantage and disadvantage added in combat
  const endingCombatAdvantages = () => props.character.combatAdvantages ?? []
  const combatAdvantagesAfter = (char: Character) => (char.combatAdvantages?.length ? { combatAdvantages: [] } : {})

  const handleClose = () => {
    setDicesToSpend(0)
    setRollResult(null)
    setRestType("short")
    props.onOpenChange(false)
  }

  const handleConfirm = () => {
    const char = withEffectsEndedByRest(props.character, restType())
    const attacks = char.attacks ?? []
    const bonusActions = char.bonusActions ?? []
    const reactions = char.reactions ?? []
    const otherActions = char.otherActions ?? []

    if (restType() === "short") {
      const spent = dicesToSpend()
      let hpGained = 0
      if (spent > 0) {
        const result = rollHitDice(spent, dieSize(), conMod())
        hpGained = result.total
        setRollResult(result)
      }
      const newHP = Math.min(getEffectiveMaxHp(char), char.hitPoints.current + hpGained)
      props.onRest({
        ...char,
        hitPoints: { ...char.hitPoints, current: newHP },
        spentHitDice: spentHitDice() + spent,
        attacks: resetMatching(attacks, "short-rest"),
        bonusActions: resetMatching(bonusActions, "short-rest"),
        reactions: resetMatching(reactions, "short-rest"),
        otherActions: resetMatching(otherActions, "short-rest"),
        classFeatures: resetMatching(safeFeatures(char.classFeatures), "short-rest"),
        speciesTraits: resetMatching(safeFeatures(char.speciesTraits), "short-rest"),
        feats: resetMatching(safeFeatures(char.feats), "short-rest"),
        backgroundFeatures: resetMatching(safeFeatures(char.backgroundFeatures), "short-rest"),
        equipment: (char.equipment ?? []).map((item) => reconcileEquipmentRest(item, ["short-rest"])),
        ...combatAdvantagesAfter(char),
      })
      if (spent === 0) handleClose()
    } else {
      props.onRest({
        ...char,
        hitPoints: { ...char.hitPoints, current: getEffectiveMaxHp(char), temporary: 0 },
        spentHitDice: 0,
        spentSpellSlots: {},
        // A long rest removes one level of Exhaustion. 2014 adds "if the creature also ate and drank",
        // which the sheet takes as given for every long rest.
        ...((char.exhaustionLevel ?? 0) > 0 ? { exhaustionLevel: (char.exhaustionLevel ?? 0) - 1 } : {}),
        attacks: resetMatching(attacks, "short-rest", "long-rest"),
        bonusActions: resetMatching(bonusActions, "short-rest", "long-rest"),
        reactions: resetMatching(reactions, "short-rest", "long-rest"),
        otherActions: resetMatching(otherActions, "short-rest", "long-rest"),
        classFeatures: resetMatching(safeFeatures(char.classFeatures), "short-rest", "long-rest"),
        speciesTraits: resetMatching(safeFeatures(char.speciesTraits), "short-rest", "long-rest"),
        feats: resetMatching(safeFeatures(char.feats), "short-rest", "long-rest"),
        backgroundFeatures: resetMatching(safeFeatures(char.backgroundFeatures), "short-rest", "long-rest"),
        equipment: (char.equipment ?? []).map((item) => reconcileEquipmentRest(item, ["short-rest", "long-rest"])),
        ...combatAdvantagesAfter(char),
      })
      handleClose()
    }
  }

  return (
    <Modal open={props.open} onOpenChange={(open) => { if (!open) handleClose() }}>
      <ModalContent data-sem="rest-modal" class="max-w-md">
        <ModalHeader>
          <ModalTitle class="flex items-center gap-2">
            <FlameKindling class="h-5 w-5 text-orange-500" aria-hidden="true" />
            Take a Rest
          </ModalTitle>
        </ModalHeader>

        <div class="space-y-4">
          {/* Rest type selector */}
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-test="rest-type-short-button"
              aria-pressed={restType() === "short"}
              onClick={() => { setRestType("short"); setDicesToSpend(0); setRollResult(null) }}
              class={`p-3 rounded-lg border-2 text-left transition-colors ${restType() === "short" ? "border-primary" : "border-border"}`}
            >
              <div class="font-semibold">Short Rest</div>
              <div class="text-xs text-muted-foreground mt-0.5">1 hour</div>
            </button>
            <button
              type="button"
              data-test="rest-type-long-button"
              aria-pressed={restType() === "long"}
              onClick={() => { setRestType("long"); setDicesToSpend(0); setRollResult(null) }}
              class={`p-3 rounded-lg border-2 text-left transition-colors ${restType() === "long" ? "border-primary" : "border-border"}`}
            >
              <div class="font-semibold">Long Rest</div>
              <div class="text-xs text-muted-foreground mt-0.5">8 hours</div>
            </button>
          </div>

          {/* Benefits */}
          <div class="p-3 rounded-lg space-y-1">
            <div class="text-sm font-medium">Benefits</div>
            <Show
              when={restType() === "short"}
              fallback={
                <ul class="text-sm text-muted-foreground space-y-0.5 list-disc list-inside">
                  <li>Regain all lost Hit Points</li>
                  <li>All spent Hit Dice restored</li>
                  <li>All spell slots restored</li>
                  <li>Exhaustion level reduced by 1</li>
                  <li>Long-rest features recharge</li>
                  <li>Reset temporary hit points to 0</li>
                </ul>
              }
            >
              <ul class="text-sm text-muted-foreground space-y-0.5 list-disc list-inside">
                <Show when={hasHitDieFeature()}>
                  <li>Spend Hit Dice to regain HP</li>
                </Show>
                <li>Short-rest features recharge</li>
              </ul>
            </Show>
          </div>

          {/* Hit Dice section — short rest only, and only when a feature grants a hit die size */}
          <Show when={restType() === "short" && hasHitDieFeature()}>
            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <div class="text-sm font-medium">Hit Dice to Spend</div>
                <div class="text-xs text-muted-foreground">
                  {availableHitDice()} d{dieSize()} available
                </div>
              </div>
              <Show
                when={availableHitDice() > 0}
                fallback={
                  <p class="text-sm text-muted-foreground italic">No hit dice available.</p>
                }
              >
                <Show
                  when={availableHitDice() <= 5}
                  fallback={
                    <StepperInput data-test="rest-hit-dice-stepper"
                      value={dicesToSpend()}
                      min={0}
                      max={availableHitDice()}
                      onChange={setDicesToSpend}
                      aria-label="Hit dice to spend"
                    />
                  }
                >
                  <PipTracker
                    data-test="rest-hit-dice"
                    icon={Dices}
                    total={availableHitDice()}
                    used={dicesToSpend()}
                    onToggle={setDicesToSpend}
                    usedTitle="Die selected to spend"
                    availableTitle="Click to spend this die"
                  />
                </Show>
                <Show when={dicesToSpend() > 0}>
                  <p class="text-xs text-muted-foreground">
                    Roll {dicesToSpend()}d{dieSize()}
                    {conMod() !== 0 ? ` ${formatModifier(conMod())} per die` : ""} (min 1 per die)
                  </p>
                </Show>
              </Show>

              {/* Roll result */}
              <Show when={rollResult()}>
                {(result) => (
                  <div class="p-3 bg-green-500/10 border border-green-500/30 rounded-lg">
                    <div class="text-sm font-medium text-green-700 dark:text-green-400">
                      Rolled: [{result().rolls.join(", ")}] = +{result().total} HP
                    </div>
                  </div>
                )}
              </Show>
            </div>
          </Show>

          {/* Recharging features */}
          <div class="space-y-2">
            <div class="text-sm font-medium">Recharging Features</div>
            <Show
              when={rechargingFeatures().length > 0}
              fallback={
                <p class="text-sm text-muted-foreground italic">No features recharge on this rest.</p>
              }
            >
              <ul class="space-y-1">
                <For each={rechargingFeatures()}>
                  {(feature) => (
                    <li class="text-sm flex items-center justify-between">
                      <span>{feature.name}</span>
                      <span class="text-xs text-muted-foreground capitalize">
                        {"quantity" in feature && (feature as Equipment).type === "consumable" && ((feature as Equipment).consumedUses ?? 0) > 0
                          ? `-${(feature as Equipment).consumedUses} qty`
                          : feature.rechargeOn && RECHARGE_ON_LABELS[feature.rechargeOn]}
                      </span>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </div>

          {/* Spells this rest ends: those whose duration it outlasts */}
          <Show when={endingSpells().length > 0}>
            <div class="space-y-2">
              <div class="text-sm font-medium" id="rest-ending-spells-heading">Ending Spells</div>
              <ul class="space-y-1" aria-labelledby="rest-ending-spells-heading" data-test="rest-ending-spells">
                <For each={endingSpells()}>
                  {(spell) => (
                    <li class="text-sm flex items-center justify-between">
                      <span>{spell.name}</span>
                      <span class="text-xs text-muted-foreground">{spell.duration}</span>
                    </li>
                  )}
                </For>
              </ul>
            </div>
          </Show>

          <Show when={endingFeatures().length > 0}>
            <div class="space-y-2">
              <div class="text-sm font-medium" id="rest-ending-features-heading">Ending Features</div>
              <ul class="space-y-1" aria-labelledby="rest-ending-features-heading" data-test="rest-ending-features">
                <For each={endingFeatures()}>
                  {(feature) => (
                    <li class="text-sm flex items-center justify-between">
                      <span>{feature.name}</span>
                      <span class="text-xs text-muted-foreground">{feature.duration}</span>
                    </li>
                  )}
                </For>
              </ul>
            </div>
          </Show>

          <Show when={endingCombatAdvantages().length > 0}>
            <div class="space-y-2">
              <div class="text-sm font-medium" id="rest-ending-combat-advantages-heading">Ending Advantage and Disadvantage</div>
              <ul class="space-y-1" aria-labelledby="rest-ending-combat-advantages-heading" data-test="rest-ending-combat-advantages">
                <For each={endingCombatAdvantages()}>
                  {(entry) => (
                    <li class="text-sm flex items-center justify-between">
                      <span>{combatAdvantageLabel(entry)}</span>
                      <span class="text-xs text-muted-foreground">{entry.kind === "advantage" ? "Advantage" : "Disadvantage"}</span>
                    </li>
                  )}
                </For>
              </ul>
            </div>
          </Show>
        </div>

        <ModalFooter>
          <Show
            when={rollResult()}
            fallback={
              <>
                <Button data-test="rest-cancel-button" variant="outline" onClick={handleClose}>Cancel</Button>
                <Button data-test="rest-confirm-button" onClick={handleConfirm}>Confirm Rest</Button>
              </>
            }
          >
            <Button data-test="rest-done-button" onClick={handleClose}>Done</Button>
          </Show>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
