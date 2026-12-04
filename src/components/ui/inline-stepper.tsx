import Minus from "lucide-solid/icons/minus"
import Plus from "lucide-solid/icons/plus"

import { Button } from "@/components/ui/button"

interface InlineStepperProps {
  "data-test": string
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  label: string
}

/**
 * Each 24px button has a 44×44 hit area. The value's minimum width and the gaps keep the two from
 * overlapping, so don't shrink them below 44px centre to centre. The hit areas also reach 10px above and
 * below, so keep other controls out of that margin.
 */
export function InlineStepper(props: InlineStepperProps) {
  const atMin = () => props.min != null && props.value <= props.min
  const atMax = () => props.max != null && props.value >= props.max
  return (
    <div role="group" aria-label={props.label} data-sem="inline-stepper" data-test={props["data-test"]} class="inline-flex items-center gap-1">
      <Button
        data-test={`${props["data-test"]}-decrease`}
        variant="outline"
        size="sm"
        aria-label={`Decrease ${props.label}`}
        onClick={() => props.onChange(props.value - 1)}
        disabled={atMin()}
        class="h-6 w-6 p-0"
      >
        <Minus class="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
      <span class="min-w-8 text-center tabular-nums" aria-live="polite">{props.value}</span>
      <Button
        data-test={`${props["data-test"]}-increase`}
        variant="outline"
        size="sm"
        aria-label={`Increase ${props.label}`}
        onClick={() => props.onChange(props.value + 1)}
        disabled={atMax()}
        class="h-6 w-6 p-0"
      >
        <Plus class="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
    </div>
  )
}
