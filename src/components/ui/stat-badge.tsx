import { cva, type VariantProps } from "class-variance-authority"
import { Show, type JSX } from "solid-js"

import { AdvantageBadges } from "@/components/ui/advantage-badge"
import { Tooltip } from "@/components/ui/tooltip"
import { withAdvantageLabel, withAdvantageTooltip, type RollAdvantage } from "@/lib/character-utils"
import { cn, TEMP_HP_COLOR } from "@/lib/utils"

// `valueFirst` is for a badge whose value says more than its label (damage, gain).
const statBadgeVariants = cva(
  "flex min-w-[3.5rem] flex-1 flex-col items-center justify-center rounded border-2 px-1.5 py-3 text-center leading-tight",
  {
    variants: {
      tone: {
        neutral: "border-border",
        damage: "border-red-500 text-red-700 dark:text-red-400",
        gain: "border-green-500 text-green-700 dark:text-green-400",
        tempHp: `${TEMP_HP_COLOR.border} text-blue-700 dark:text-blue-300`,
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  }
)

export type StatBadgeTone = NonNullable<VariantProps<typeof statBadgeVariants>["tone"]>

export interface StatBadgeProps {
  "data-test": string
  tone?: StatBadgeTone
  label: JSX.Element
  value: JSX.Element
  valueFirst?: boolean
  tooltip?: string
  /** The trigger's accessible name. Required with `tooltip` or `advantage`. */
  tooltipLabel?: string
  advantage?: RollAdvantage
}

export function StatBadge(props: StatBadgeProps) {
  const value = () => (
    <Show when={props.advantage?.kinds.length} fallback={props.value}>
      <span class="inline-flex items-center gap-1">
        {props.value}
        <AdvantageBadges kinds={props.advantage?.kinds} data-test={props["data-test"]} />
      </span>
    </Show>
  )
  const badge = () => (
    <div data-sem="stat-badge" class={statBadgeVariants({ tone: props.tone })} data-test={props["data-test"]}>
      <span class={props.valueFirst ? "text-sm font-semibold" : "text-xs"}>{props.valueFirst ? value() : props.label}</span>
      <span class={props.valueFirst ? "text-xs" : "text-sm font-semibold"}>{props.valueFirst ? props.label : value()}</span>
    </div>
  )
  return (
    <Show when={withAdvantageTooltip(props.tooltip, props.advantage)} fallback={badge()}>
      {(tooltip) => <Tooltip content={tooltip()} triggerFocusable triggerLabel={props.tooltipLabel && withAdvantageLabel(props.tooltipLabel, props.advantage?.kinds)} triggerClass="flex flex-1">{badge()}</Tooltip>}
    </Show>
  )
}

export function StatBadgeGroup(props: { children: JSX.Element; class?: string }) {
  return <div class={cn("flex flex-wrap gap-1.5", props.class)}>{props.children}</div>
}
