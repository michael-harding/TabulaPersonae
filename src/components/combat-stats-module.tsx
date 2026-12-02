import { createMemo, createSignal, Show } from "solid-js"
import ShieldIcon from "lucide-solid/icons/shield"
import Heart from "lucide-solid/icons/heart"
import Plus from "lucide-solid/icons/plus"
import Minus from "lucide-solid/icons/minus"
import Skull from "lucide-solid/icons/skull"
import CheckCircle from "lucide-solid/icons/check-circle"
import XCircle from "lucide-solid/icons/x-circle"

import type { AdvantageKind, Character, CombatAdvantage } from "@/lib/character-types"
import { getAbilityModifier, getProficiencyBonus, getEffectiveProficiencyBonus, getCustomValue, isCalculated, getPassiveScore, calculateEquippedAC, calculateInitiative, calculateMaxHitPoints, getEffectiveAbilityScore, getEffectiveSkillProficiency, formatModifier, formatTerm, formatLeadingTerm, getEffectiveMaxHp, CONDITIONS, getEffectiveMovementSpeeds, getMovementSpeedGrants, getEffectiveConditionImmunities, speciesGrantTooltip, ABILITY_TITLE_CASE, EXHAUSTION, MAX_EXHAUSTION_LEVEL, getExhaustionEffects, combatAdvantageKey, combatAdvantageLabel, combatAdvantagesOfKind, hasCombatAdvantage, withCombatAdvantageKeys, ADVANTAGE_TARGETS, advantageTargetLabel, getInitiativeAdvantage } from "@/lib/character-utils"
import { useHpDisplay } from "@/hooks/use-hp-display"
import { useCalculatedValue } from "@/hooks/use-calculated-value"
import { useModuleEdit } from "@/hooks/use-module-edit"
import { EditableModule } from "@/components/editable-module"
import { ChipListEditor } from "@/components/ui/chip-list-editor"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { PipTracker } from "@/components/ui/pip-tracker"
import { StepperInput } from "@/components/ui/stepper-input"
import { InlineStepper } from "@/components/ui/inline-stepper"
import { Select, SelectContent, SelectTrigger, SelectValue, type SelectOption } from "@/components/ui/select"
import { CalculatedValue } from "@/components/ui/calculated-value"
import { useReadOnly } from "@/lib/read-only-context"
import { TEMP_HP_COLOR } from "@/lib/utils"

interface CombatStatsModuleProps {
  character: Character
  onUpdate: (character: Character) => void
}

// What a combat advantage applies to; "" is nothing on the sheet
const COMBAT_ADVANTAGE_TARGET_OPTIONS: SelectOption[] = [
  { value: "", label: "Reminder only" },
  ...ADVANTAGE_TARGETS.map((target) => ({ value: target, label: advantageTargetLabel(target) })),
]

/**
 * The advantages, or the disadvantages, added in combat: a reason typed with the skill or
 * roll it applies to, if any, beside it. Saved as they change, in either mode.
 */
function CombatAdvantageList(props: { kind: AdvantageKind; character: Character; onUpdate: (character: Character) => void }) {
  const isReadOnly = useReadOnly()
  // Null: the next entry is only a reminder (see CombatAdvantage.appliesTo)
  const [appliesTo, setAppliesTo] = createSignal<CombatAdvantage["appliesTo"]>(null)
  const title = () => (props.kind === "advantage" ? "Advantage" : "Disadvantage")

  const add = (name: string) => {
    const entry: CombatAdvantage = { name, kind: props.kind, appliesTo: appliesTo() }
    if (isReadOnly || hasCombatAdvantage(props.character, entry)) return false
    props.onUpdate({ ...props.character, combatAdvantages: [...(props.character.combatAdvantages ?? []), entry] })
    return true
  }
  // The list's values are keys, as two entries can have the same label
  const labels = createMemo(() =>
    new Map(combatAdvantagesOfKind(props.character, props.kind).map((entry) => [combatAdvantageKey(entry), combatAdvantageLabel(entry)])))
  const setKeys = (keys: string[]) => {
    if (isReadOnly) return
    props.onUpdate({ ...props.character, combatAdvantages: withCombatAdvantageKeys(props.character, props.kind, keys) })
  }

  return (
    <ChipListEditor
      label={title()}
      labelClass="text-sm text-muted-foreground"
      itemLabel={props.kind}
      data-test={`combat-${props.kind}`}
      variant="outline"
      emptyText="None"
      editing={!isReadOnly}
      addOpensInput
      placeholder="Reason, e.g. Help"
      values={[...labels().keys()]}
      optionLabel={(key) => labels().get(key) ?? key}
      onChange={setKeys}
      onAdd={add}
      onInputClose={() => setAppliesTo(null)}
      inputAccessory={
        <div class="w-52 shrink-0">
          <Select
            options={COMBAT_ADVANTAGE_TARGET_OPTIONS}
            value={appliesTo() ?? ""}
            onValueChange={(value) => setAppliesTo(value === "" ? null : value as CombatAdvantage["appliesTo"])}
          >
            <SelectTrigger data-test={`combat-${props.kind}-target`} aria-label={`${title()} on`}><SelectValue /></SelectTrigger>
            <SelectContent />
          </Select>
        </div>
      }
    />
  )
}

// The fields this module's edit form shows (see useModuleEdit for how Save writes them).
// Conditions, exhaustion, advantage and disadvantage, condition immunities and death saves save as
// they change, in either mode.
const toDraft = (c: Character) => ({
  hitPoints: {
    current: c.hitPoints?.current ?? 0,
    maximum: getCustomValue(c, "maximumHp"),
    temporary: c.hitPoints?.temporary ?? 0,
    temporaryMaximum: c.hitPoints?.temporaryMaximum ?? 0,
  },
  useCalculatedMaximumHp: isCalculated(c, "maximumHp"),
  armorClass: getCustomValue(c, "armorClass"),
  initiative: getCustomValue(c, "initiative"),
  speed: getCustomValue(c, "speed"),
  flySpeed: getCustomValue(c, "flySpeed"),
  swimSpeed: getCustomValue(c, "swimSpeed"),
  climbSpeed: getCustomValue(c, "climbSpeed"),
  burrowSpeed: getCustomValue(c, "burrowSpeed"),
  proficiencyBonus: getCustomValue(c, "proficiencyBonus"),
  useCalculatedInitiative: isCalculated(c, "initiative"),
  useCalculatedProficiencyBonus: isCalculated(c, "proficiencyBonus"),
  useCalculatedArmorClass: isCalculated(c, "armorClass"),
  useCalculatedPassivePerception: isCalculated(c, "passivePerception"),
  useCalculatedSpeed: isCalculated(c, "speed"),
  useCalculatedFlySpeed: isCalculated(c, "flySpeed"),
  useCalculatedSwimSpeed: isCalculated(c, "swimSpeed"),
  useCalculatedClimbSpeed: isCalculated(c, "climbSpeed"),
  useCalculatedBurrowSpeed: isCalculated(c, "burrowSpeed"),
  passivePerception: getCustomValue(c, "passivePerception"),
})


export function CombatStatsModule(props: CombatStatsModuleProps) {
  const isReadOnly = useReadOnly()
  const edit = useModuleEdit({
    character: () => props.character,
    toDraft,
    resolve: (draft): Partial<Character> => ({
      ...draft,
      hitPoints: {
        ...draft.hitPoints,
        maximum: maximumHpField.resolvedValue(),
        current: Math.max(0, Math.min(draft.hitPoints.current, getEffectiveMaxHp({ ...props.character, ...draft }))),
      },
      // Not edited in the form (death saves save as they are clicked): only filled in where missing
      deathSaves: { successes: props.character.deathSaves?.successes || 0, failures: props.character.deathSaves?.failures || 0 },
      initiative: initiativeField.resolvedValue(),
      proficiencyBonus: profBonusField.resolvedValue(),
      armorClass: acField.resolvedValue(),
      passivePerception: passivePerceptionField.resolvedValue(),
      speed: speedField.resolvedValue(),
      flySpeed: flySpeedField.resolvedValue(),
      swimSpeed: swimSpeedField.resolvedValue(),
      climbSpeed: climbSpeedField.resolvedValue(),
      burrowSpeed: burrowSpeedField.resolvedValue(),
    }),
    onUpdate: (c) => props.onUpdate(c),
  })
  const current = edit.merged
  const blurFocused = () => (document.activeElement as HTMLElement | null)?.blur()

  const edition = createMemo(() => props.character.edition ?? "2024")

  const updateHP = (field: "current" | "maximum" | "temporary" | "temporaryMaximum", value: number) => {
    const prev = edit.draft()
    const next = { ...prev.hitPoints, [field]: value }
    const effMax = getEffectiveMaxHp({ ...props.character, ...prev, hitPoints: next })
    next.current = Math.max(0, Math.min(next.current ?? 0, effMax))
    edit.setDraft({ ...prev, hitPoints: next })
  }

  const adjustHitPoints = (amount: number) => {
    if (isReadOnly) return
    const currentHP = props.character.hitPoints?.current ?? 0
    const maxHP = getEffectiveMaxHp(props.character)
    const tempHP = props.character.hitPoints?.temporary ?? 0

    let newTempHP = tempHP
    let newCurrentHP = currentHP

    if (amount < 0) {
      const damage = -amount
      const tempAbsorbed = Math.min(tempHP, damage)
      newTempHP = tempHP - tempAbsorbed
      newCurrentHP = Math.max(0, currentHP - (damage - tempAbsorbed))
    } else {
      newCurrentHP = Math.min(maxHP, currentHP + amount)
    }

    const updated = { ...props.character, hitPoints: { ...props.character.hitPoints, current: newCurrentHP, temporary: newTempHP } }
    props.onUpdate(updated)
  }

  const toggleDeathSave = (type: "successes" | "failures", newValue: number) => {
    if (isReadOnly) return
    const updated = { ...props.character, deathSaves: { ...props.character.deathSaves, [type]: newValue } }
    props.onUpdate(updated)
  }

  const {
    currentHp: currentHP, maxHp: maxHP, tempHp: tempHP,
    hpPercentage, hpColor, tempHpWidth, tempHpLeft,
  } = useHpDisplay(() => props.character)

  // Exhaustion is listed with the conditions but stored as a level, not as one of them
  const exhaustionLevel = () => props.character.exhaustionLevel ?? 0
  const conditionValues = () => [...(props.character.conditions ?? []), ...(exhaustionLevel() > 0 ? [EXHAUSTION] : [])]
  const conditionLabel = (condition: string) =>
    condition === EXHAUSTION && exhaustionLevel() > 0 ? `${EXHAUSTION} ${exhaustionLevel()}` : condition

  const setConditions = (next: string[]) => {
    if (isReadOnly) return
    // Choosing Exhaustion starts it at level 1; removing it ends it
    const level = next.includes(EXHAUSTION) ? Math.max(exhaustionLevel(), 1) : 0
    props.onUpdate({
      ...props.character,
      conditions: next.filter((condition) => condition !== EXHAUSTION),
      ...(level !== exhaustionLevel() ? { exhaustionLevel: level } : {}),
    })
  }
  const setExhaustionLevel = (exhaustionLevel: number) => {
    if (isReadOnly) return
    props.onUpdate({ ...props.character, exhaustionLevel })
  }

  const setConditionImmunities = (conditionImmunities: string[]) => {
    if (isReadOnly) return
    props.onUpdate({ ...props.character, conditionImmunities })
  }

  const effectiveConditionImmunities = createMemo(() => getEffectiveConditionImmunities(props.character))
  const effectiveMovement = createMemo(() => getEffectiveMovementSpeeds(props.character))
  const movementGrants = createMemo(() => getMovementSpeedGrants(props.character))

  const passivePerceptionCalc = createMemo(() => {
    const wis = getEffectiveAbilityScore(current(), "wisdom")
    const prof = getEffectiveProficiencyBonus(current())
    const percSkill = getEffectiveSkillProficiency(current(), "perception")
    return getPassiveScore(wis, prof, percSkill.proficient, percSkill.expertise)
  })

  const passivePerceptionTooltip = createMemo(() => {
    const wis = getEffectiveAbilityScore(current(), "wisdom")
    const prof = getEffectiveProficiencyBonus(current())
    const percSkill = getEffectiveSkillProficiency(current(), "perception")
    const wisMod = getAbilityModifier(wis)
    let formula = formatTerm(wisMod, ABILITY_TITLE_CASE.wisdom)
    if (percSkill.expertise) {
      formula += formatTerm(prof, "Prof") + formatTerm(prof, "Exp")
    } else if (percSkill.proficient) {
      formula += formatTerm(prof, "Prof")
    }
    return `10${formula}`
  })

  const passivePerceptionLabel = createMemo(() => edition() === "2014" ? "Passive Wisdom (Perception)" : "Passive Perception")

  const equippedInitiative = createMemo(() => calculateInitiative(props.character))
  const calcInitiative = () => equippedInitiative().initiative
  const initiativeTooltip = () => equippedInitiative().breakdown
  const calcProfBonus = createMemo(() => getProficiencyBonus(props.character.level ?? 1))
  const profBonusTooltip = createMemo(() => formatLeadingTerm(calcProfBonus(), `Level ${props.character.level ?? 1}`))

  const equippedAC = createMemo(() => calculateEquippedAC(props.character))
  const acTooltip = createMemo(() => equippedAC().breakdown)

  const acField = useCalculatedValue({
    useCalculated: () => isCalculated(current(), "armorClass"),
    setUseCalculated: (v) => edit.setDraft((prev) => ({ ...prev, useCalculatedArmorClass: v })),
    manualValue: () => getCustomValue(current(), "armorClass"),
    setManualValue: (v) => edit.setDraft((prev) => ({ ...prev, armorClass: v })),
    calculatedValue: () => equippedAC().ac,
    calculatedTooltip: acTooltip,
  })

  const maxHpCalc = createMemo(() => calculateMaxHitPoints(current()))

  const maximumHpField = useCalculatedValue({
    useCalculated: () => isCalculated(current(), "maximumHp"),
    setUseCalculated: (v) => edit.setDraft((prev) => ({ ...prev, useCalculatedMaximumHp: v })),
    manualValue: () => getCustomValue(current(), "maximumHp"),
    setManualValue: (v) => updateHP("maximum", v),
    calculatedValue: () => maxHpCalc().hp,
    calculatedTooltip: () => maxHpCalc().breakdown,
  })

  const speedField = useCalculatedValue({
    useCalculated: () => isCalculated(current(), "speed"),
    setUseCalculated: (v) => edit.setDraft((prev) => ({ ...prev, useCalculatedSpeed: v })),
    manualValue: () => getCustomValue(current(), "speed"),
    setManualValue: (v) => edit.setDraft((prev) => ({ ...prev, speed: v })),
    calculatedValue: () => effectiveMovement().walk,
    calculatedTooltip: () => speciesGrantTooltip(effectiveMovement().walk, movementGrants().walk),
  })

  const flySpeedField = useCalculatedValue({
    useCalculated: () => isCalculated(current(), "flySpeed"),
    setUseCalculated: (v) => edit.setDraft((prev) => ({ ...prev, useCalculatedFlySpeed: v })),
    manualValue: () => getCustomValue(current(), "flySpeed"),
    setManualValue: (v) => edit.setDraft((prev) => ({ ...prev, flySpeed: v })),
    calculatedValue: () => effectiveMovement().fly,
    calculatedTooltip: () => speciesGrantTooltip(effectiveMovement().fly, movementGrants().fly),
  })

  const swimSpeedField = useCalculatedValue({
    useCalculated: () => isCalculated(current(), "swimSpeed"),
    setUseCalculated: (v) => edit.setDraft((prev) => ({ ...prev, useCalculatedSwimSpeed: v })),
    manualValue: () => getCustomValue(current(), "swimSpeed"),
    setManualValue: (v) => edit.setDraft((prev) => ({ ...prev, swimSpeed: v })),
    calculatedValue: () => effectiveMovement().swim,
    calculatedTooltip: () => speciesGrantTooltip(effectiveMovement().swim, movementGrants().swim),
  })

  const climbSpeedField = useCalculatedValue({
    useCalculated: () => isCalculated(current(), "climbSpeed"),
    setUseCalculated: (v) => edit.setDraft((prev) => ({ ...prev, useCalculatedClimbSpeed: v })),
    manualValue: () => getCustomValue(current(), "climbSpeed"),
    setManualValue: (v) => edit.setDraft((prev) => ({ ...prev, climbSpeed: v })),
    calculatedValue: () => effectiveMovement().climb,
    calculatedTooltip: () => speciesGrantTooltip(effectiveMovement().climb, movementGrants().climb),
  })

  const burrowSpeedField = useCalculatedValue({
    useCalculated: () => isCalculated(current(), "burrowSpeed"),
    setUseCalculated: (v) => edit.setDraft((prev) => ({ ...prev, useCalculatedBurrowSpeed: v })),
    manualValue: () => getCustomValue(current(), "burrowSpeed"),
    setManualValue: (v) => edit.setDraft((prev) => ({ ...prev, burrowSpeed: v })),
    calculatedValue: () => effectiveMovement().burrow,
    calculatedTooltip: () => speciesGrantTooltip(effectiveMovement().burrow, movementGrants().burrow),
  })

  const initiativeField = useCalculatedValue({
    useCalculated: () => isCalculated(current(), "initiative"),
    setUseCalculated: (v) => edit.setDraft((prev) => ({ ...prev, useCalculatedInitiative: v })),
    manualValue: () => getCustomValue(current(), "initiative"),
    setManualValue: (v) => edit.setDraft((prev) => ({ ...prev, initiative: v })),
    calculatedValue: calcInitiative,
    calculatedTooltip: initiativeTooltip,
  })

  const profBonusField = useCalculatedValue({
    useCalculated: () => isCalculated(current(), "proficiencyBonus"),
    setUseCalculated: (v) => edit.setDraft((prev) => ({ ...prev, useCalculatedProficiencyBonus: v })),
    manualValue: () => getCustomValue(current(), "proficiencyBonus"),
    setManualValue: (v) => edit.setDraft((prev) => ({ ...prev, proficiencyBonus: v })),
    calculatedValue: calcProfBonus,
    calculatedTooltip: profBonusTooltip,
  })

  const passivePerceptionField = useCalculatedValue({
    useCalculated: () => isCalculated(current(), "passivePerception"),
    setUseCalculated: (v) => edit.setDraft((prev) => ({ ...prev, useCalculatedPassivePerception: v })),
    manualValue: () => current().passivePerception ?? passivePerceptionCalc(),
    setManualValue: (v) => edit.setDraft((prev) => ({ ...prev, passivePerception: v })),
    calculatedValue: passivePerceptionCalc,
    calculatedTooltip: passivePerceptionTooltip,
  })

  return (
    <EditableModule
      data-sem="combat-stats-module"
      data-test="combat-stats-module"
      icon={<ShieldIcon class="h-5 w-5 text-primary" aria-hidden="true" />}
      title="Combat Stats"
      isEditing={edit.isEditing()}
      onEdit={edit.start}
      onSave={() => { blurFocused(); edit.save() }}
      onSaveKeepEditing={() => { blurFocused(); edit.commit() }}
      onCancel={edit.cancel}
      contentClass="space-y-6"
    >
        {/* Hit Points */}
        <div class="space-y-3">
          <div class="flex items-center justify-between">
            <Label class="flex items-center gap-2">
              <Heart class="h-4 w-4 text-destructive" aria-hidden="true" />
              Hit Points
            </Label>
            <Show when={!edit.isEditing() && !isReadOnly}>
              <div class="flex gap-1">
                <Button data-test="hp-decrease-button" size="sm" variant="outline" aria-label="Decrease HP" onClick={() => adjustHitPoints(-1)} disabled={currentHP() <= 0}>
                  <Minus class="h-3 w-3" aria-hidden="true" />
                </Button>
                <Button data-test="hp-increase-button" size="sm" variant="outline" aria-label="Increase HP" onClick={() => adjustHitPoints(1)} disabled={currentHP() >= maxHP()}>
                  <Plus class="h-3 w-3" aria-hidden="true" />
                </Button>
              </div>
            </Show>
          </div>

          <Show when={edit.isEditing()} fallback={
            <div class="space-y-2">
              <div class="flex justify-between items-center">
                <span class="text-2xl font-bold">
                  {currentHP()}
                  <Show when={tempHP() > 0}><span class="text-blue-500 dark:text-blue-300">+{tempHP()}</span></Show>
                  <span class="text-muted-foreground">/{maxHP()}</span>
                </span>
                <span class="text-sm text-muted-foreground">{Math.round(hpPercentage())}%</span>
              </div>
              <div class="relative h-2 w-full overflow-hidden rounded-full">
                <div
                  class={`absolute left-0 top-0 h-full transition-all duration-300 ${hpColor()}`}
                  style={{ width: `${hpPercentage()}%` }}
                />
                <Show when={tempHP() > 0}>
                  <div
                    class={`absolute top-0 h-full ${TEMP_HP_COLOR.bar} transition-all duration-300`}
                    style={{ left: `${tempHpLeft()}%`, width: `${tempHpWidth()}%` }}
                  />
                </Show>
              </div>
              <Show when={!isReadOnly}>
                <div class="flex items-center gap-2">
                  <span class="text-xs text-muted-foreground">Temp HP:</span>
                  <StepperInput data-test="temp-hp-quick-stepper"
                    min={0}
                    value={props.character.hitPoints?.temporary ?? 0}
                    onChange={(v) => {
                      const updated = { ...props.character, hitPoints: { ...props.character.hitPoints, temporary: v } }
                      props.onUpdate(updated)
                    }}
                    aria-label="Set temporary hit points"
                  />
                </div>
              </Show>
            </div>
          }>
            <div class="flex flex-wrap items-end justify-center gap-4">
              <div class="space-y-1">
                <Label class="text-xs">Current</Label>
                <StepperInput data-test="current-hp-stepper" min={0} value={edit.draft().hitPoints?.current ?? 0} onChange={(v) => updateHP("current", v)} aria-label="Current hit points" />
              </div>
              <CalculatedValue data-test="max-hp" label="Maximum" editable={edit.isEditing()} min={1} {...maximumHpField.binding()} />
              <div class="space-y-1">
                <Label class="text-xs">Temporary</Label>
                <StepperInput data-test="temp-hp-stepper" min={0} value={edit.draft().hitPoints?.temporary ?? 0} onChange={(v) => updateHP("temporary", v)} aria-label="Temporary hit points" />
              </div>
              <div class="space-y-1">
                <Label class="text-xs">Temp Max HP</Label>
                <StepperInput data-test="temp-max-hp-stepper" min={-999} value={edit.draft().hitPoints?.temporaryMaximum ?? 0} onChange={(v) => updateHP("temporaryMaximum", v)} aria-label="Temporary maximum hit points" />
              </div>
            </div>
          </Show>
        </div>

        {/* Death Saves — only at 0 HP */}
        <Show when={currentHP() === 0}>
          <div class="space-y-3">
            <Label class="flex items-center gap-2">
              <Skull class="h-4 w-4 text-destructive" aria-hidden="true" />
              Death Saves
            </Label>
            <div class="grid grid-cols-2 gap-4">
              <div class="space-y-2">
                <div class="text-sm font-medium text-green-700 dark:text-green-400 flex items-center gap-1">
                  <CheckCircle class="h-3 w-3" aria-hidden="true" /> Successes
                </div>
                <PipTracker
                  data-test="death-save-successes"
                  total={3}
                  used={props.character.deathSaves?.successes || 0}
                  onToggle={(n) => toggleDeathSave("successes", n)}
                  icon={null}
                  filledClass="bg-green-600 border-green-600 hover:bg-green-700"
                  emptyClass="bg-background border-green-600 hover:bg-green-100"
                  filledIcon={<CheckCircle class="h-4 w-4 text-white" aria-hidden="true" />}
                  usedTitle="Success (click to remove)"
                  availableTitle="Click to add success"
                  usedLabel="Success"
                  availableLabel="No success"
                  readOnly={isReadOnly}
                />
              </div>
              <div class="space-y-2">
                <div class="text-sm font-medium text-red-600 dark:text-red-400 flex items-center gap-1">
                  <XCircle class="h-3 w-3" aria-hidden="true" /> Failures
                </div>
                <PipTracker
                  data-test="death-save-failures"
                  total={3}
                  used={props.character.deathSaves?.failures || 0}
                  onToggle={(n) => toggleDeathSave("failures", n)}
                  icon={null}
                  filledClass="bg-red-500 border-red-500 hover:bg-red-600"
                  emptyClass="bg-background border-red-500 hover:bg-red-100"
                  filledIcon={<XCircle class="h-4 w-4 text-white" aria-hidden="true" />}
                  usedTitle="Failure (click to remove)"
                  availableTitle="Click to add failure"
                  usedLabel="Failure"
                  availableLabel="No failure"
                  readOnly={isReadOnly}
                />
              </div>
            </div>
            <Show when={(props.character.deathSaves?.successes || 0) >= 3}>
              <div class="text-sm text-green-700 dark:text-green-400 font-medium">✓ Stabilized! Character is unconscious but stable.</div>
            </Show>
            <Show when={(props.character.deathSaves?.failures || 0) >= 3}>
              <div class="text-sm text-red-600 dark:text-red-400 font-medium">✗ Character has died.</div>
            </Show>
          </div>
        </Show>

        {/* Conditions */}
        <ChipListEditor
          label="Conditions"
          labelClass="text-sm text-muted-foreground"
          itemLabel="condition"
          data-test="condition"
          variant="destructive"
          emptyText="None"
          editing={!isReadOnly}
          options={CONDITIONS}
          values={conditionValues()}
          optionLabel={conditionLabel}
          onChange={setConditions}
        />
        <Show when={exhaustionLevel() > 0}>
          {/* mt-3: the stepper's hit areas reach 10px above it, clear of the chips */}
          <div data-sem="exhaustion" class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <Show when={!isReadOnly}>
              <span class="inline-flex items-center gap-2">
                <span class="text-muted-foreground">Exhaustion level</span>
                <InlineStepper data-test="exhaustion-level" label="Exhaustion level" value={exhaustionLevel()} min={1} max={MAX_EXHAUSTION_LEVEL} onChange={setExhaustionLevel} />
              </span>
            </Show>
            <p data-test="exhaustion-effects" class="text-xs text-muted-foreground">
              {edition()} rules: {getExhaustionEffects(edition(), exhaustionLevel()).join(" · ")}
            </p>
          </div>
        </Show>

        {/* Advantage and disadvantage added in combat: each counts on the skill or roll it applies to */}
        <CombatAdvantageList kind="advantage" character={props.character} onUpdate={props.onUpdate} />
        <CombatAdvantageList kind="disadvantage" character={props.character} onUpdate={props.onUpdate} />

        {/* Condition Immunities */}
        <ChipListEditor
          label="Condition Immunities"
          labelClass="text-sm text-muted-foreground"
          itemLabel="condition immunity"
          data-test="condition-immunity"
          emptyText="None"
          editing={!isReadOnly}
          options={CONDITIONS}
          values={effectiveConditionImmunities().own}
          grantedValues={effectiveConditionImmunities().granted}
          grantedTooltip={(condition) => {
            const source = effectiveConditionImmunities().grantedBy[condition]
            return source === "equipment" ? "Granted by an equipped item" : `Granted by ${source} — edit in Features`
          }}
          onChange={setConditionImmunities}
        />

        {/* Other Combat Stats */}
        <div class="grid grid-cols-2 gap-4">
          {/* AC */}
          <div class="text-center">
            <CalculatedValue data-test="armor-class"
              label="Armor Class"
              editable={edit.isEditing()}
              {...acField.binding()}
            />
          </div>

          {/* Initiative */}
          <div class="text-center">
            <CalculatedValue data-test="initiative"
              label="Initiative"
              editable={edit.isEditing()}
              {...initiativeField.binding()}
              format={formatModifier}
              advantage={getInitiativeAdvantage(props.character)}
            />
          </div>

          {/* Speed */}
          <div class="text-center">
            <CalculatedValue data-test="speed"
              label="Speed"
              editable={edit.isEditing()}
              {...speedField.binding()}
              format={(n) => `${n} ft`}
            />
            <Show
              when={edit.isEditing()}
              fallback={
                <div class="flex flex-wrap justify-center gap-x-2 text-xs text-muted-foreground mt-0.5">
                  <Show when={flySpeedField.resolvedValue() > 0}><span>Fly {flySpeedField.resolvedValue()} ft</span></Show>
                  <Show when={swimSpeedField.resolvedValue() > 0}><span>Swim {swimSpeedField.resolvedValue()} ft</span></Show>
                  <Show when={climbSpeedField.resolvedValue() > 0}><span>Climb {climbSpeedField.resolvedValue()} ft</span></Show>
                  <Show when={burrowSpeedField.resolvedValue() > 0}><span>Burrow {burrowSpeedField.resolvedValue()} ft</span></Show>
                </div>
              }
            >
              <div class="grid grid-cols-2 gap-1 mt-2">
                <CalculatedValue data-test="fly-speed" variant="compact" label="Fly" editable={edit.isEditing()} min={0} {...flySpeedField.binding()} format={(n) => `${n} ft`} />
                <CalculatedValue data-test="swim-speed" variant="compact" label="Swim" editable={edit.isEditing()} min={0} {...swimSpeedField.binding()} format={(n) => `${n} ft`} />
                <CalculatedValue data-test="climb-speed" variant="compact" label="Climb" editable={edit.isEditing()} min={0} {...climbSpeedField.binding()} format={(n) => `${n} ft`} />
                <CalculatedValue data-test="burrow-speed" variant="compact" label="Burrow" editable={edit.isEditing()} min={0} {...burrowSpeedField.binding()} format={(n) => `${n} ft`} />
              </div>
            </Show>
          </div>

          {/* Proficiency Bonus */}
          <div class="text-center">
            <CalculatedValue data-test="proficiency-bonus"
              label="Proficiency Bonus"
              editable={edit.isEditing()}
              {...profBonusField.binding()}
              format={formatModifier}
            />
          </div>

          {/* Passive Perception — both editions */}
          <div class="text-center">
            <CalculatedValue data-test="passive-perception"
              label={passivePerceptionLabel()}
              editable={edit.isEditing()}
              {...passivePerceptionField.binding()}
            />
          </div>
        </div>

    </EditableModule>
  )
}
