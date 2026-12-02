import { For, Show } from "solid-js"

import type { AdvantageGrants, AdvantageKind, ItemRollTarget, Skills } from "@/lib/character-types"
import { ADVANTAGE_TARGETS, advantageParts, advantageTargetLabel, advantageTargets, withAdvantageTargets } from "@/lib/character-utils"
import { ChipListEditor } from "@/components/ui/chip-list-editor"
import { GroupBox } from "@/components/ui/group-box"
import { cn } from "@/lib/utils"

interface AdvantageFieldsProps<Roll extends ItemRollTarget> {
  /** Prefix for the lists' data-test, e.g. "spell" gives "spell-advantage". Page-unique. */
  idPrefix: string
  /** The rolls and skills offered, in order (ADVANTAGE_TARGETS, or ITEM_ADVANTAGE_TARGETS for a weapon). */
  options: readonly (Roll | keyof Skills)[]
  value: AdvantageGrants<Roll>
  onChange: (patch: AdvantageGrants<Roll>) => void
}

/** What a feature, item or spell gives advantage and disadvantage on. Nothing can be in both: each list only offers what the other lacks. */
export function AdvantageFields<Roll extends ItemRollTarget>(props: AdvantageFieldsProps<Roll>) {
  const list = (kind: AdvantageKind, label: string) => {
    const other = () => advantageTargets(props.value, kind === "advantage" ? "disadvantage" : "advantage")
    return (
      <ChipListEditor
        label={label}
        itemLabel={kind}
        data-test={`${props.idPrefix}-${kind}`}
        emptyText="None"
        options={props.options.filter((target) => !other().includes(target))}
        optionLabel={advantageTargetLabel}
        values={advantageTargets(props.value, kind)}
        onChange={(targets) => props.onChange(withAdvantageTargets(kind, targets))}
      />
    )
  }
  return (
    <div data-sem="advantage-fields" class="space-y-3">
      {list("advantage", "Grants Advantage On")}
      {list("disadvantage", "Grants Disadvantage On")}
    </div>
  )
}

interface InEffectAdvantageFieldsProps {
  /** Prefix for the ids and data-test, e.g. "spell" gives "spell-advantage-group". Page-unique. */
  idPrefix: string
  /** What is in effect, as its form calls it. */
  subject: "spell" | "feature"
  value: AdvantageGrants
  onChange: (patch: AdvantageGrants) => void
}

/** AdvantageFields for a spell or feature that lasts, which gives them only while it's in effect. */
export function InEffectAdvantageFields(props: InEffectAdvantageFieldsProps) {
  return (
    <GroupBox
      class="space-y-3"
      aria-labelledby={`${props.idPrefix}-advantage-heading`}
      aria-describedby={`${props.idPrefix}-advantage-hint`}
      data-test={`${props.idPrefix}-advantage-group`}
    >
      <div>
        <div id={`${props.idPrefix}-advantage-heading`} class="text-sm font-medium">Advantage/Disadvantage</div>
        <p id={`${props.idPrefix}-advantage-hint`} class="text-xs text-muted-foreground">Applies only while the {props.subject} is in effect.</p>
      </div>
      <AdvantageFields idPrefix={props.idPrefix} options={ADVANTAGE_TARGETS} value={props.value} onChange={props.onChange} />
    </GroupBox>
  )
}

/** A spell or feature card's line for the advantage it gives while in effect; nothing when it gives none. */
export function InEffectAdvantageLine(props: { grants: AdvantageGrants; inEffect: boolean; class?: string; "data-test": string }) {
  return (
    <Show when={advantageParts(props.grants).length > 0}>
      <div
        data-sem="in-effect-advantage-line"
        data-test={props["data-test"]}
        class={cn("flex flex-wrap gap-x-2 gap-y-0.5 text-xs", props.inEffect ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground italic", props.class)}
      >
        <For each={advantageParts(props.grants)}>{(part) => <span>{part}</span>}</For>
        <Show when={!props.inEffect}><span>(while in effect)</span></Show>
      </div>
    </Show>
  )
}
