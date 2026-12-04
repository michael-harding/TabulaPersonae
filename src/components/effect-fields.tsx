import { Show } from "solid-js"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Combobox } from "@/components/ui/combobox"
import { Checkbox } from "@/components/ui/checkbox"
import { GroupBox } from "@/components/ui/group-box"
import { NumericInput } from "@/components/ui/numeric-input"
import { Select, SelectContent, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ABILITY_DISPLAY_NAMES, ABILITY_KEYS, DAMAGE_TYPE_OPTIONS, GAIN_TYPE_OPTIONS } from "@/lib/character-utils"
import type { AbilityScores, AttackSaveFields, AttackSource, DamageFields as DamageValues, GainFields as GainValues } from "@/lib/character-types"

// Shared by every form that authors damage or gain (spells, features, custom actions, items), or an
// attack roll and save (features, custom actions), so the fields always appear together and in the
// same layout.

interface EffectFieldsProps<T> {
  /** Prefix for each control's id and data-test, e.g. "spell" gives "spell-damage". Page-unique. */
  idPrefix: string
  value: T
  onChange: (patch: Partial<T>) => void
  /** What this kind of entry usually holds, e.g. "e.g. 8d6" for a spell. */
  placeholder: string
  /**
   * Adds the amount added per slot level above the entry's own, for entries cast with a higher slot
   * (spells). Its placeholder, e.g. "e.g. 1d6".
   */
  perLevelPlaceholder?: string
}

export function DamageFields(props: EffectFieldsProps<DamageValues & { damagePerSlotLevel?: string }>) {
  const id = (suffix: string) => `${props.idPrefix}-${suffix}`
  return (
    <div class="space-y-1">
      <div class="grid grid-cols-2 gap-2">
        <div>
          <Label for={id("damage")}>Damage</Label>
          <Input id={id("damage")} data-test={id("damage")} value={props.value.damage ?? ""}
            onInput={(e) => props.onChange({ damage: e.currentTarget.value })} placeholder={props.placeholder} />
        </div>
        <div>
          <Label for={id("damage-type")}>Damage Type</Label>
          <Combobox id={id("damage-type")} data-test={id("damage-type")} value={props.value.damageType ?? ""}
            onValueChange={(v) => props.onChange({ damageType: v })} options={DAMAGE_TYPE_OPTIONS} />
        </div>
      </div>
      <Show when={props.perLevelPlaceholder}>
        <div>
          <Label for={id("damage-per-level")}>Damage per Higher Level</Label>
          <Input id={id("damage-per-level")} data-test={id("damage-per-level")} value={props.value.damagePerSlotLevel ?? ""}
            onInput={(e) => props.onChange({ damagePerSlotLevel: e.currentTarget.value })} placeholder={props.perLevelPlaceholder} />
        </div>
      </Show>
      <Checkbox
        data-test={id("damage-recurring")}
        checked={!!props.value.damageRecurring}
        onChange={(checked: boolean) => props.onChange({ damageRecurring: checked })}
        label="Damage recurs each turn"
        labelClass="text-sm font-medium leading-none cursor-pointer"
        containerClass="gap-3 min-h-[44px]"
      />
    </div>
  )
}

export function GainFields(props: EffectFieldsProps<GainValues & { gainPerSlotLevel?: string }>) {
  const id = (suffix: string) => `${props.idPrefix}-${suffix}`
  return (
    <div class="space-y-1">
      <div class="grid grid-cols-2 gap-2">
        <div>
          <Label for={id("gain")}>Gain</Label>
          <Input id={id("gain")} data-test={id("gain")} value={props.value.gain ?? ""}
            onInput={(e) => props.onChange({ gain: e.currentTarget.value })} placeholder={props.placeholder} />
        </div>
        <div>
          <Label for={id("gain-type")}>Gain Type</Label>
          <Combobox id={id("gain-type")} data-test={id("gain-type")} value={props.value.gainType ?? ""}
            onValueChange={(v) => props.onChange({ gainType: v })} options={GAIN_TYPE_OPTIONS} />
        </div>
      </div>
      <Show when={props.perLevelPlaceholder}>
        <div>
          <Label for={id("gain-per-level")}>Gain per Higher Level</Label>
          <Input id={id("gain-per-level")} data-test={id("gain-per-level")} value={props.value.gainPerSlotLevel ?? ""}
            onInput={(e) => props.onChange({ gainPerSlotLevel: e.currentTarget.value })} placeholder={props.perLevelPlaceholder} />
        </div>
      </Show>
      <Checkbox
        data-test={id("gain-recurring")}
        checked={!!props.value.gainRecurring}
        onChange={(checked: boolean) => props.onChange({ gainRecurring: checked })}
        label="Gain recurs each turn"
        labelClass="text-sm font-medium leading-none cursor-pointer"
        containerClass="gap-3 min-h-[44px]"
      />
    </div>
  )
}

/** The attack roll and saving throw fields of a form, as AttackSaveFields edits them. */
export interface AttackSaveValues {
  attackRoll: boolean
  attackAbility: AttackSource
  attackProficient: boolean
  attackBonus: number
  /** '' for no saving throw. */
  saveAbility: keyof AbilityScores | ''
  saveDCAbility: AttackSource
  saveDC: number
}

// What a newly ticked attack roll and a newly picked saving throw start from
export const ATTACK_SAVE_DEFAULTS: AttackSaveValues = {
  attackRoll: false, attackAbility: "strength", attackProficient: true, attackBonus: 0,
  saveAbility: "", saveDCAbility: "constitution", saveDC: 0,
}

const isAbilitySource = (source: AttackSource): source is keyof AbilityScores =>
  (ABILITY_KEYS as string[]).includes(source)

/** The form's fields for an entry's stored attack roll and saving throw. */
export function attackSaveToForm(entry: AttackSaveFields): AttackSaveValues {
  return {
    attackRoll: !!entry.attackRoll,
    attackAbility: entry.attackAbility ?? ATTACK_SAVE_DEFAULTS.attackAbility,
    attackProficient: entry.attackProficient ?? true,
    attackBonus: entry.attackBonus ?? 0,
    saveAbility: entry.saveAbility ?? "",
    saveDCAbility: entry.saveDCAbility ?? ATTACK_SAVE_DEFAULTS.saveDCAbility,
    saveDC: entry.saveDC ?? 0,
  }
}

/**
 * The stored fields a form's attack roll and saving throw describe. A field that doesn't apply (no
 * attack roll, no save, a bonus for a calculated source) is left out; so is a proficiency that's set.
 */
export function attackSaveFromForm(form: AttackSaveValues): { [K in keyof Required<AttackSaveFields>]: AttackSaveFields[K] } {
  const attack = form.attackRoll
  const save = form.saveAbility || undefined
  return {
    attackRoll: attack || undefined,
    attackAbility: attack ? form.attackAbility : undefined,
    attackProficient: (attack && isAbilitySource(form.attackAbility) && !form.attackProficient) ? false : undefined,
    attackBonus: (attack && form.attackAbility === "custom") ? form.attackBonus : undefined,
    saveAbility: save,
    saveDCAbility: save ? form.saveDCAbility : undefined,
    saveDC: (save && form.saveDCAbility === "custom") ? form.saveDC : undefined,
  }
}

const ATTACK_SOURCE_OPTIONS = [
  { value: "spellcasting", label: "Spell Attack" },
  ...ABILITY_KEYS.map((ability) => ({ value: ability, label: ABILITY_DISPLAY_NAMES[ability] })),
  { value: "custom", label: "Custom" },
]

const SAVE_ABILITY_OPTIONS = [
  { value: "", label: "None" },
  ...ABILITY_KEYS.map((ability) => ({ value: ability, label: ABILITY_DISPLAY_NAMES[ability] })),
]

const SAVE_DC_SOURCE_OPTIONS = [
  { value: "spellcasting", label: "Spell Save DC" },
  ...ABILITY_KEYS.map((ability) => ({ value: ability, label: `8 + Prof + ${ABILITY_DISPLAY_NAMES[ability]}` })),
  { value: "custom", label: "Custom" },
]

/**
 * An action's attack roll and the saving throw it calls for, shared by the feature and custom action
 * forms. Each value is calculated from its source (see getEntryAttack and getEntrySave), and shown
 * with its breakdown on the action card.
 */
export function AttackSaveFields(props: Omit<EffectFieldsProps<AttackSaveValues>, "placeholder" | "perLevelPlaceholder">) {
  const id = (suffix: string) => `${props.idPrefix}-${suffix}`
  // Each group leads with the control that turns it on, and the fields it reveals appear just below
  return (
    <>
      <GroupBox aria-label="Attack Roll" data-test={id("attack-group")}>
        <Checkbox
          data-test={id("attack-roll")}
          checked={props.value.attackRoll}
          onChange={(checked: boolean) => props.onChange({ attackRoll: checked })}
          label="Has attack roll"
          labelClass="text-sm font-medium leading-none cursor-pointer"
          containerClass="gap-3 min-h-[44px]"
        />
        <Show when={props.value.attackRoll}>
          <div class="grid grid-cols-2 gap-2 items-end">
            <div class="space-y-1">
              <Label for={id("attack-ability")}>Attack Ability</Label>
              <Select options={ATTACK_SOURCE_OPTIONS} value={props.value.attackAbility}
                onValueChange={(v) => props.onChange({ attackAbility: v as AttackSource })}>
                <SelectTrigger id={id("attack-ability")} data-test={id("attack-ability")} aria-label="Attack Ability"><SelectValue /></SelectTrigger>
                <SelectContent />
              </Select>
            </div>
            <Show when={props.value.attackAbility === "custom"} fallback={
              <Show when={isAbilitySource(props.value.attackAbility)}>
                <Checkbox
                  data-test={id("attack-proficient")}
                  checked={props.value.attackProficient}
                  onChange={(checked: boolean) => props.onChange({ attackProficient: checked })}
                  label="Proficient"
                  labelClass="text-sm font-medium leading-none cursor-pointer"
                  containerClass="gap-3 min-h-[44px]"
                />
              </Show>
            }>
              <div class="space-y-1">
                <Label for={id("attack-bonus")}>Attack Bonus</Label>
                <NumericInput id={id("attack-bonus")} data-test={id("attack-bonus")} value={props.value.attackBonus}
                  onChange={(v) => props.onChange({ attackBonus: v })} placeholder="+5" />
              </div>
            </Show>
          </div>
        </Show>
      </GroupBox>
      <GroupBox aria-label="Saving Throw" data-test={id("save-group")}>
        <div class="grid grid-cols-2 gap-2 items-end">
          <div class="space-y-1">
            <Label for={id("save-ability")}>Saving Throw</Label>
            <Select options={SAVE_ABILITY_OPTIONS} value={props.value.saveAbility}
              onValueChange={(v) => props.onChange({ saveAbility: v as keyof AbilityScores | "" })}>
              <SelectTrigger id={id("save-ability")} data-test={id("save-ability")} aria-label="Saving Throw"><SelectValue /></SelectTrigger>
              <SelectContent />
            </Select>
          </div>
        </div>
        <Show when={props.value.saveAbility}>
          <div class="grid grid-cols-2 gap-2 items-end">
            <div class="space-y-1">
              <Label for={id("save-dc-ability")}>Save DC</Label>
              <Select options={SAVE_DC_SOURCE_OPTIONS} value={props.value.saveDCAbility}
                onValueChange={(v) => props.onChange({ saveDCAbility: v as AttackSource })}>
                <SelectTrigger id={id("save-dc-ability")} data-test={id("save-dc-ability")} aria-label="Save DC"><SelectValue /></SelectTrigger>
                <SelectContent />
              </Select>
            </div>
            <Show when={props.value.saveDCAbility === "custom"}>
              <div class="space-y-1">
                <Label for={id("save-dc")}>DC</Label>
                <NumericInput id={id("save-dc")} data-test={id("save-dc")} min={0} value={props.value.saveDC}
                  onChange={(v) => props.onChange({ saveDC: v })} placeholder="13" />
              </div>
            </Show>
          </div>
        </Show>
      </GroupBox>
    </>
  )
}
