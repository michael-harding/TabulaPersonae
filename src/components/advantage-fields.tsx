import type { AdvantageGrants, AdvantageKind, ItemRollTarget, Skills } from "@/lib/character-types"
import { advantageTargetLabel, advantageTargets, withAdvantageTargets } from "@/lib/character-utils"
import { ChipListEditor } from "@/components/ui/chip-list-editor"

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
