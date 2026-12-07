import TriangleAlert from "lucide-solid/icons/triangle-alert"
import { Show } from "solid-js"

import type { Character, Equipment } from "@/lib/character-types"
import {
  BASE_ATTUNEMENT_LIMIT,
  getEffectiveCarryingCapacity,
  getCarryingCapacityBreakdown,
  getCustomValue,
  isCalculated,
} from "@/lib/character-utils"
import { useCalculatedValue } from "@/hooks/use-calculated-value"
import { CalculatedValue } from "@/components/ui/calculated-value"
import { Tooltip } from "@/components/ui/tooltip"
import { useReadOnly } from "@/lib/read-only-context"
import { InventoryPanel, roundToOneDecimal, type Coins } from "@/components/inventory-panel"

interface EquipmentInventoryModuleProps {
  character: Character
  onUpdate: (character: Character) => void
}

const NO_COINS: Coins = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }

export function EquipmentInventoryModule(props: EquipmentInventoryModuleProps) {
  const isReadOnly = useReadOnly()
  const safeEquipment = () => props.character.equipment || []
  const coins = (): Coins => ({ ...NO_COINS, ...props.character.coins })
  const attunedCount = () => safeEquipment().filter((item) => item.attuned).length
  const totalWeight = () => roundToOneDecimal(safeEquipment().reduce((total, item) => total + (item.weight || 0) * item.quantity, 0))

  const attunementLimitField = useCalculatedValue({
    useCalculated: () => isCalculated(props.character, "attunementLimit"),
    setUseCalculated: (v) => props.onUpdate({ ...props.character, useCalculatedAttunementLimit: v }),
    manualValue: () => getCustomValue(props.character, "attunementLimit"),
    setManualValue: (v) => props.onUpdate({ ...props.character, attunementLimit: v }),
    calculatedValue: () => BASE_ATTUNEMENT_LIMIT,
    calculatedTooltip: () => `${BASE_ATTUNEMENT_LIMIT} (base attunement limit)`,
  })
  const overAttunementLimit = () => attunedCount() > attunementLimitField.resolvedValue()

  const carryingCapacityField = useCalculatedValue({
    useCalculated: () => isCalculated(props.character, "carryingCapacity"),
    setUseCalculated: (v) => props.onUpdate({ ...props.character, useCalculatedCarryingCapacity: v }),
    manualValue: () => getCustomValue(props.character, "carryingCapacity"),
    setManualValue: (v) => props.onUpdate({ ...props.character, carryingCapacity: v }),
    calculatedValue: () => getEffectiveCarryingCapacity(props.character),
    calculatedTooltip: () => getCarryingCapacityBreakdown(props.character).breakdown,
  })
  const overCarryingCapacity = () => totalWeight() > carryingCapacityField.resolvedValue()

  const setEquipment = (equipment: Equipment[]) => props.onUpdate({ ...props.character, equipment })

  return (
    <InventoryPanel
      data-sem="equipment-inventory-module"
      title="Equipment & Inventory"
      equipment={safeEquipment()}
      coins={coins()}
      spells={props.character.spells ?? []}
      onSaveItem={(item, isNew) => setEquipment(isNew
        ? [...safeEquipment(), item]
        : safeEquipment().map((existing) => (existing.id === item.id ? item : existing)))}
      onDeleteItem={(itemId) => setEquipment(safeEquipment().filter((item) => item.id !== itemId))}
      onPatchItem={(itemId, changes) => setEquipment(safeEquipment().map((item) => (item.id === itemId ? { ...item, ...changes } : item)))}
      onCoinsChange={(changes) => props.onUpdate({ ...props.character, coins: { ...coins(), ...changes } })}
      capacityRow={
        <div data-test="carrying-capacity-row" class="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span>Carrying Capacity: {totalWeight()} /</span>
          <CalculatedValue data-test="carrying-capacity"
            label="Carrying Capacity"
            labelClass="sr-only"
            editable={!isReadOnly()}
            class="text-xs"
            {...carryingCapacityField.binding()}
          />
          <span>lbs</span>
          <Show when={overCarryingCapacity()}>
            <Tooltip content="Over carrying capacity" triggerFocusable>
              <TriangleAlert class="h-3.5 w-3.5 text-amber-500" aria-label="Over carrying capacity" />
            </Tooltip>
          </Show>
        </div>
      }
      attunementRow={
        <div data-test="attunement-limit-row" class="flex items-center gap-1.5 mb-2 text-xs text-muted-foreground">
          <span>{attunedCount()}/</span>
          <CalculatedValue data-test="attunement-limit"
            label="Attunement Limit"
            labelClass="sr-only"
            editable={!isReadOnly()}
            class="text-xs"
            {...attunementLimitField.binding()}
          />
          <span>attuned</span>
          <Show when={overAttunementLimit()}>
            <Tooltip content="Over attunement limit" triggerFocusable>
              <TriangleAlert class="h-3.5 w-3.5 text-amber-500" aria-label="Over attunement limit" />
            </Tooltip>
          </Show>
        </div>
      }
    />
  )
}
