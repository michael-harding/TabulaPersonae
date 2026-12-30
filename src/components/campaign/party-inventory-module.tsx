import { createMemo } from "solid-js"

import { partyItemAnchor } from "@/lib/campaign-anchors"
import { useCampaign, useLoadedCampaign } from "@/lib/campaign-context"
import { nextOrder, sortedEntries, type PartyItem } from "@/lib/campaign-types"
import type { CampaignChange } from "@/network/campaign-storage"
import { InventoryPanel } from "@/components/inventory-panel"

const itemPath = (id: string, field?: string) =>
  field == null ? ["inventory", "equipment", id] : ["inventory", "equipment", id, field]

/** The items and coins the party shares. Nobody equips or attunes to them. */
export function PartyInventoryModule() {
  const { update } = useCampaign()
  const campaign = useLoadedCampaign()
  const items = createMemo(() => sortedEntries(campaign().inventory.equipment))

  const saveItem = (item: PartyItem | Omit<PartyItem, "order">, isNew: boolean) => {
    const existing = campaign().inventory.equipment[item.id]
    const order = isNew || existing == null ? nextOrder(campaign().inventory.equipment) : existing.order
    void update([{ path: itemPath(item.id), value: { ...item, order, equipped: false } }])
  }

  return (
    <InventoryPanel
      data-sem="party-inventory-module"
      title="Party Inventory"
      partyMode
      itemAnchor={partyItemAnchor}
      equipment={items()}
      coins={campaign().inventory.coins}
      spells={[]}
      onSaveItem={saveItem}
      onDeleteItem={(id) => void update([{ path: itemPath(id), remove: true }])}
      onPatchItem={(id, changes) => void update(
        Object.entries(changes).map(([field, value]): CampaignChange => ({ path: itemPath(id, field), value: value ?? null })),
      )}
      onCoinsChange={(coins) => void update(
        Object.entries(coins).map(([denom, count]): CampaignChange => ({ path: ["inventory", "coins", denom], value: count })),
      )}
    />
  )
}
