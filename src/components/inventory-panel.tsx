import { createSignal, For, Show, type JSX } from "solid-js"
import Package from "lucide-solid/icons/package"
import Backpack from "lucide-solid/icons/backpack"
import Plus from "lucide-solid/icons/plus"
import Edit from "lucide-solid/icons/edit"
import Trash2 from "lucide-solid/icons/trash-2"
import Scale from "lucide-solid/icons/scale"
import Gem from "lucide-solid/icons/gem"
import Coins from "lucide-solid/icons/coins"
import Zap from "lucide-solid/icons/zap"

import type { AbilityScores, Character, Equipment, SenseType, Spell } from "@/lib/character-types"
import {
  SENSE_LABELS,
  ABILITY_ABBREVIATIONS,
  remainingUses,
  spentFromRemaining,
  effectiveEquipmentMaxUses,
  effectiveEquipmentUses,
  hasChargesTracking,
  isItemModifierActive,
  formatModifier,
  ACTION_KIND_LABELS,
  advantageParts,
  isItemRollAdvantageActive,
} from "@/lib/character-utils"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { SearchInput } from "@/components/ui/search-input"
import { CurrencyInput } from "@/components/ui/currency-input"
import { InlineStepper } from "@/components/ui/inline-stepper"
import { cascadeDecrement } from "@/lib/currency-utils"
import { Label } from "@/components/ui/label"
import { Chip } from "@/components/ui/chip"
import { Checkbox } from "@/components/ui/checkbox"
import { Tooltip } from "@/components/ui/tooltip"
import { Separator } from "@/components/ui/separator"
import { PipTracker } from "@/components/ui/pip-tracker"
import { StepperInput } from "@/components/ui/stepper-input"
import { useReadOnly } from "@/lib/read-only-context"
import { MarkdownContent } from "@/components/ui/markdown-content"
import { EquipmentItemModal, hasOtherModifierFields } from "@/components/equipment-item-modal"
import { spellNameResolver } from "@/lib/feature-effect-lines"

export const roundToOneDecimal = (n: number): number => Math.round(n * 10) / 10

export type Coins = NonNullable<Character["coins"]>

const changedCoins = (before: Coins, after: Coins): Partial<Coins> =>
  Object.fromEntries(Object.entries(after).filter(([denom, count]) => before[denom as keyof Coins] !== count))

/**
 * Skills only need the item equipped, while rolls may also need it attuned, so the two are listed together
 * unless only the skills apply.
 */
function ItemAdvantageLines(props: { item: Equipment; partyMode: boolean }) {
  const lines = () => {
    const { skillAdvantage, skillDisadvantage, rollAdvantage, rollDisadvantage } = props.item.modifiers ?? {}
    const skills = { skillAdvantage, skillDisadvantage }
    const rolls = { rollAdvantage, rollDisadvantage }
    const hook = `item-advantage-${props.item.id}`
    // Nobody has equipped a party's item, so there is nothing to say about activating it
    if (props.partyMode) return [{ hook, parts: advantageParts({ ...skills, ...rolls }), inactive: "" }]
    if (!props.item.equipped) return [{ hook, parts: advantageParts({ ...skills, ...rolls }), inactive: "(equip to activate)" }]
    if (isItemRollAdvantageActive(props.item)) return [{ hook, parts: advantageParts({ ...skills, ...rolls }), inactive: "" }]
    return [
      { hook, parts: advantageParts(skills), inactive: "" },
      { hook: `${hook}-needs-attunement`, parts: advantageParts(rolls), inactive: "(attune to activate)" },
    ]
  }
  return (
    <For each={lines().filter((line) => line.parts.length > 0)}>
      {(line) => (
        <div data-sem="item-advantage" data-test={line.hook} class={`text-xs mt-1 flex flex-wrap gap-x-2 gap-y-0.5 ${line.inactive ? "text-muted-foreground italic" : "text-emerald-600 dark:text-emerald-400"}`}>
          <For each={line.parts}>{(part) => <span>{part}</span>}</For>
          <Show when={line.inactive}><span>{line.inactive}</span></Show>
        </div>
      )}
    </For>
  )
}

export interface InventoryPanelProps {
  title: string
  equipment: Equipment[]
  coins: Coins
  /** For the names of spells an item grants, and to pick them in the item form. */
  spells: readonly Spell[]
  /** Shown above the currency, for a character's carrying capacity. */
  capacityRow?: JSX.Element
  /** Shown under the Magic Items heading, for a character's attunement. */
  attunementRow?: JSX.Element
  /** An inventory the whole party shares: nobody equips or attunes to its items. */
  partyMode?: boolean
  /** Each item's element id, for links to it. */
  itemAnchor?: (itemId: string) => string
  onSaveItem: (item: Equipment, isNew: boolean) => void
  onDeleteItem: (itemId: string) => void
  /** Changes some of one item's fields, leaving the rest as they are now. */
  onPatchItem: (itemId: string, changes: Partial<Equipment>) => void
  /** The denominations that changed. */
  onCoinsChange: (coins: Partial<Coins>) => void
  "data-sem"?: string
}

/** A list of items and coins, for a character or a party. Edits are passed up item by item. */
export function InventoryPanel(props: InventoryPanelProps) {
  const isReadOnly = useReadOnly()
  const [searchTerm, setSearchTerm] = createSignal("")
  const [modalOpen, setModalOpen] = createSignal(false)
  const [editingItem, setEditingItem] = createSignal<Equipment | null>(null)
  const partyMode = () => props.partyMode ?? false

  const safeEquipment = () => props.equipment

  const matchingItems = () => {
    const term = searchTerm().toLowerCase()
    return safeEquipment().filter((item) => item.name.toLowerCase().includes(term) || item.description?.toLowerCase().includes(term))
  }
  const filteredMagicItems = () => matchingItems().filter((item) => item.magic)
  // A character's attunement sits under the heading, so it always shows. A party with no magic items has
  // nothing to put there, and the empty heading would read as the label of the items below it.
  const showMagicItems = () => !partyMode() || props.equipment.some((item) => item.magic)
  const filteredEquipment = () => matchingItems().filter((item) => !item.magic)
  const onlyMagicItemsMatch = () => searchTerm() !== "" && filteredEquipment().length === 0 && filteredMagicItems().length > 0
  const totalWeight = () => roundToOneDecimal(safeEquipment().reduce((total, item) => total + (item.weight || 0) * item.quantity, 0))
  const equippedItems = () => safeEquipment().filter((item) => item.equipped)

  const openAdd = () => { setEditingItem(null); setModalOpen(true) }
  const openEdit = (item: Equipment) => { setEditingItem(item); setModalOpen(true) }
  const closeModal = () => { setEditingItem(null); setModalOpen(false) }

  const handleSaveItem = (item: Equipment) => {
    props.onSaveItem(item, editingItem() == null)
    closeModal()
  }

  const handleDeleteItem = (itemId: string) => props.onDeleteItem(itemId)

  const itemById = (itemId: string) => safeEquipment().find((item) => item.id === itemId)

  const toggleEquipped = (itemId: string) => {
    const item = itemById(itemId)
    if (item) props.onPatchItem(itemId, { equipped: !item.equipped })
  }

  const updateQuantity = (itemId: string, quantity: number) => {
    const item = itemById(itemId)
    if (quantity < 1 || !item) return
    const changes: Partial<Equipment> = { quantity }
    if (item.type === "consumable" && (item.consumedUses ?? 0) > quantity) changes.consumedUses = quantity
    props.onPatchItem(itemId, changes)
  }

  const toggleAttuned = (itemId: string) => {
    const item = itemById(itemId)
    if (item) props.onPatchItem(itemId, { attuned: !item.attuned })
  }

  const updateItemUses = (itemId: string, uses: number) => {
    const item = itemById(itemId)
    if (!item) return
    const clamped = Math.max(0, Math.min(uses, effectiveEquipmentMaxUses(item)))
    props.onPatchItem(itemId, hasChargesTracking(item) ? { spentCharges: clamped } : { consumedUses: clamped })
  }

  return (
    <Card data-sem={props["data-sem"] ?? "inventory-panel"}>
      <CardHeader>
        <CardTitle class="flex flex-wrap items-center gap-2">
          <div class="flex flex-1 items-center gap-2">
            <Package class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            {props.title}
          </div>
          <div class="ml-auto flex items-center gap-2">
            <Chip variant="outline" class="gap-1">
              <Scale class="h-3 w-3" aria-hidden="true" />
              {totalWeight()} lbs
            </Chip>
            <Show when={!isReadOnly()}>
              <Button data-test="add-equipment-button" size="sm" class="gap-2" onClick={openAdd}>
                <Plus class="h-4 w-4" aria-hidden="true" />
                Add Item
              </Button>
            </Show>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent class="space-y-4">
        {props.capacityRow}

        <div>
          <h2 class="font-semibold mb-2 text-sm flex items-center gap-2">
            <Coins class="h-4 w-4 text-primary" aria-hidden="true" />
            Currency
          </h2>
          <div class="flex flex-wrap gap-2">
            <For each={["cp", "sp", "ep", "gp", "pp"] as const}>{(denom) => (
              <div class="text-center space-y-1">
                <Label class="text-xs font-medium text-muted-foreground">{denom.toUpperCase()}</Label>
                <Show
                  when={!isReadOnly()}
                  fallback={
                    <div class="h-11 w-16 flex items-center justify-center border rounded-md text-sm font-medium">
                      {props.coins[denom]}
                    </div>
                  }
                >
                  <CurrencyInput
                    data-test={`currency-${denom}`}
                    aria-label={`${denom.toUpperCase()} currency`}
                    min={0}
                    value={props.coins[denom]}
                    onChange={(v) => props.onCoinsChange({ [denom]: v })}
                    onAtMin={() => {
                      const result = cascadeDecrement(props.coins, denom)
                      if (result) props.onCoinsChange(changedCoins(props.coins, result))
                    }}
                  />
                </Show>
              </div>
            )}</For>
          </div>
        </div>

        <Separator />

        <SearchInput data-test="equipment-search-input" subject="equipment" value={searchTerm()} onChange={setSearchTerm} />

        <Show when={!partyMode() && equippedItems().length > 0}>
          <div>
            <h2 class="font-semibold mb-2 text-sm text-muted-foreground">Currently Equipped</h2>
            <div class="flex flex-wrap gap-1 mb-4">
              <For each={equippedItems()}>
                {(item) => (
                  <Chip variant="secondary" class="text-xs">
                    {item.name}{item.quantity > 1 && ` (${item.quantity})`}
                  </Chip>
                )}
              </For>
            </div>
            <Separator />
          </div>
        </Show>

        <Show when={showMagicItems()}>
          <div data-sem="magic-items-section" data-test="magic-items-section">
            <h2 class="font-semibold text-sm flex items-center gap-2 mb-2">
              <Gem class="h-4 w-4 text-primary" aria-hidden="true" />
              Magic Items
            </h2>
            {props.attunementRow}
            <Show when={filteredMagicItems().length > 0}>
              <div class="space-y-2">
                <For each={filteredMagicItems()}>
                  {(item) => (
                    <div id={props.itemAnchor?.(item.id)} class="flex scroll-mt-4 items-center justify-between border rounded-md px-3 py-2">
                      <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-2 flex-wrap">
                          <Show when={!isReadOnly() && !partyMode()} fallback={<span class="font-medium text-sm">{item.name}</span>}>
                            <Tooltip content="Toggle equipped">
                              <Checkbox
                                data-test={`magic-item-toggle-equipped-${item.id}`}
                                checked={item.equipped ?? false}
                                onChange={() => toggleEquipped(item.id)}
                                aria-label={`Toggle equipped: ${item.name}`}
                                flush
                                label={item.name}
                                labelClass="font-medium text-sm cursor-pointer select-none"
                              />
                            </Tooltip>
                          </Show>
                          <Show when={item.type && item.type !== "other"}>
                            <Chip variant="outline" class="text-xs capitalize">{item.type}</Chip>
                          </Show>
                          <Show when={item.actionKind}>
                            <Chip variant="outline" class="text-xs flex items-center gap-1">
                              <Zap class="h-3 w-3" aria-hidden="true" />
                              {ACTION_KIND_LABELS[item.actionKind!]}
                            </Chip>
                          </Show>
                          <Show when={item.rarity}>
                            <Chip variant="outline" class="text-xs capitalize">{item.rarity?.replace("-", " ")}</Chip>
                          </Show>
                          <Show when={item.requiresAttunement && !partyMode()}>
                            <Show when={!isReadOnly()}>
                              <Tooltip content="Toggle attuned">
                                <Checkbox data-test={`magic-item-toggle-attuned-${item.id}`} checked={item.attuned ?? false} onChange={() => toggleAttuned(item.id)} aria-label={`Toggle attuned: ${item.name}`} />
                              </Tooltip>
                            </Show>
                            <Show when={item.attuned}>
                              <Chip variant="secondary" class="text-xs">Attuned</Chip>
                            </Show>
                          </Show>
                          <Show when={item.equipped}>
                            <Chip variant="secondary" class="text-xs">Equipped</Chip>
                          </Show>
                        </div>
                        <Show when={item.weaponStats}>
                          <p class="text-xs text-muted-foreground mt-1">
                            {item.weaponStats!.damage} {item.weaponStats!.damageType} · {item.weaponStats!.weaponRange}
                          </p>
                        </Show>
                        <Show when={item.armorStats}>
                          <p class="text-xs text-muted-foreground mt-1">
                            {item.armorStats!.armorType === "shield" ? "AC +2 · shield" : `AC ${item.armorStats!.baseAC} · ${item.armorStats!.armorType}`}
                          </p>
                        </Show>
                        <Show when={item.description}>
                          <MarkdownContent text={item.description!} class="text-xs text-muted-foreground line-clamp-1" />
                        </Show>
                        <Show when={hasOtherModifierFields(item.modifiers)}>
                          <div class={`text-xs mt-1 flex flex-wrap gap-x-2 gap-y-0.5 ${partyMode() ? "text-muted-foreground" : isItemModifierActive(item) ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground italic"}`}>
                            <Show when={item.modifiers?.armorClass}>
                              <span>AC {formatModifier(item.modifiers!.armorClass!)}</span>
                            </Show>
                            <Show when={item.modifiers?.initiative}>
                              <span>Init {formatModifier(item.modifiers!.initiative!)}</span>
                            </Show>
                            <Show when={item.modifiers?.weaponBonus}>
                              <span>Atk &amp; Dmg {formatModifier(item.modifiers!.weaponBonus!)}</span>
                            </Show>
                            <For each={Object.entries(item.modifiers?.savingThrows ?? {})}>
                              {([ability, bonus]) => <span>{ABILITY_ABBREVIATIONS[ability as keyof AbilityScores]} Save {formatModifier(bonus as number)}</span>}
                            </For>
                            <For each={Object.entries(item.modifiers?.abilityScores ?? {})}>
                              {([ability, bonus]) => <span>{ABILITY_ABBREVIATIONS[ability as keyof AbilityScores]} {formatModifier(bonus as number)}</span>}
                            </For>
                            <For each={Object.entries(item.modifiers?.abilityScoreFloors ?? {})}>
                              {([ability, floor]) => <span>{ABILITY_ABBREVIATIONS[ability as keyof AbilityScores]} floor {floor as number}</span>}
                            </For>
                            <For each={Object.entries(item.modifiers?.abilityScoreMaxCaps ?? {})}>
                              {([ability, cap]) => <span>{ABILITY_ABBREVIATIONS[ability as keyof AbilityScores]} max {cap as number}</span>}
                            </For>
                            <Show when={(item.modifiers?.resistances?.length ?? 0) > 0}>
                              <span>Resist: {item.modifiers!.resistances!.join(", ")}</span>
                            </Show>
                            <Show when={(item.modifiers?.immunities?.length ?? 0) > 0}>
                              <span>Immune: {item.modifiers!.immunities!.join(", ")}</span>
                            </Show>
                            <Show when={(item.modifiers?.vulnerabilities?.length ?? 0) > 0}>
                              <span>Vulnerable: {item.modifiers!.vulnerabilities!.join(", ")}</span>
                            </Show>
                            <Show when={(item.modifiers?.conditionImmunities?.length ?? 0) > 0}>
                              <span>Condition Immune: {item.modifiers!.conditionImmunities!.join(", ")}</span>
                            </Show>
                            <For each={Object.entries(item.modifiers?.senses ?? {})}>
                              {([sense, ft]) => <span>{SENSE_LABELS[sense as SenseType]} +{ft as number} ft</span>}
                            </For>
                            <Show when={item.modifiers?.speed}>
                              <span>Speed {formatModifier(item.modifiers!.speed!)} ft</span>
                            </Show>
                            <Show when={item.modifiers?.flySpeed}>
                              <span>Fly {item.modifiers!.flySpeed!} ft</span>
                            </Show>
                            <Show when={item.modifiers?.swimSpeed}>
                              <span>Swim {item.modifiers!.swimSpeed!} ft</span>
                            </Show>
                            <Show when={item.modifiers?.climbSpeed}>
                              <span>Climb {item.modifiers!.climbSpeed!} ft</span>
                            </Show>
                            <Show when={item.modifiers?.burrowSpeed}>
                              <span>Burrow {item.modifiers!.burrowSpeed!} ft</span>
                            </Show>
                            <Show when={item.modifiers?.carryingCapacityBonus}>
                              <span>Capacity {formatModifier(item.modifiers!.carryingCapacityBonus!)} lbs</span>
                            </Show>
                            <Show when={item.modifiers?.carryingCapacityMultiplier}>
                              <span>Capacity x{item.modifiers!.carryingCapacityMultiplier!}</span>
                            </Show>
                            <Show when={(item.modifiers?.languages?.length ?? 0) > 0}>
                              <span>Languages: {item.modifiers!.languages!.join(", ")}</span>
                            </Show>
                            <Show when={(item.modifiers?.proficiencies?.length ?? 0) > 0}>
                              <span>Proficiencies: {item.modifiers!.proficiencies!.join(", ")}</span>
                            </Show>
                            <Show when={(item.modifiers?.grantedSpells?.length ?? 0) > 0}>
                              <span>Spells: {item.modifiers!.grantedSpells!.map((grant) => spellNameResolver([...props.spells])(grant.spellId)).join(", ")}</span>
                            </Show>
                            <Show when={!partyMode() && !isItemModifierActive(item)}>
                              <span>(inactive)</span>
                            </Show>
                          </div>
                        </Show>
                        <ItemAdvantageLines item={item} partyMode={partyMode()} />
                        <Show when={effectiveEquipmentMaxUses(item) > 0}>
                          <div class="mt-1">
                            <Show
                              when={effectiveEquipmentMaxUses(item) <= 5}
                              fallback={
                                <StepperInput data-test={`magic-item-uses-stepper-${item.id}`}
                                  value={remainingUses(effectiveEquipmentUses(item), effectiveEquipmentMaxUses(item))}
                                  min={0}
                                  max={effectiveEquipmentMaxUses(item)}
                                  onChange={(v) => updateItemUses(item.id, spentFromRemaining(v, effectiveEquipmentMaxUses(item)))}
                                  readOnly={isReadOnly()}
                                  aria-label={`${item.name} uses remaining`}
                                />
                              }
                            >
                              <PipTracker
                                data-test={`magic-item-uses-${item.id}`}
                                icon={Backpack}
                                total={effectiveEquipmentMaxUses(item)}
                                used={effectiveEquipmentUses(item)}
                                onToggle={(v) => updateItemUses(item.id, v)}
                                usedTitle={item.type === "consumable" ? "Used (click to restore)" : "Charge spent (click to restore)"}
                                availableTitle={item.type === "consumable" ? "Available (click to use)" : "Charge available (click to use)"}
                                usedLabel={item.type === "consumable" ? "Used" : "Charge spent"}
                                availableLabel={item.type === "consumable" ? "Available" : "Charge available"}
                                readOnly={isReadOnly()}
                              />
                            </Show>
                          </div>
                        </Show>
                      </div>
                      <Show when={!isReadOnly()}>
                        <div class="flex items-center gap-2 shrink-0 ml-2">
                          <Tooltip content={`Edit ${item.name}`}>
                            <Button data-test={`magic-item-edit-${item.id}`} variant="ghost" size="sm" aria-label={`Edit ${item.name}`} onClick={() => openEdit(item)}>
                              <Edit class="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </Tooltip>
                          <Tooltip content={`Delete ${item.name}`}>
                            <ConfirmButton data-test={`magic-item-delete-${item.id}`} variant="ghost" size="sm" verb="Delete" subject={item.name} onConfirm={() => handleDeleteItem(item.id)}>
                              <Trash2 class="h-4 w-4" aria-hidden="true" />
                            </ConfirmButton>
                          </Tooltip>
                        </div>
                      </Show>
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </div>
        </Show>

        <Show when={!onlyMagicItemsMatch()}>
          <Show when={showMagicItems()}><Separator /></Show>

          <div class="space-y-2">
            <Show
              when={filteredEquipment().length > 0}
              fallback={
                <div class="text-center py-8 text-muted-foreground">
                  {searchTerm() ? "No items match your search." : "No equipment added yet."}
                </div>
              }
            >
              <For each={filteredEquipment()}>
                {(item) => (
                  <div id={props.itemAnchor?.(item.id)} class="scroll-mt-4 border rounded-lg p-3 space-y-2">
                    <div class="flex items-start justify-between">
                      <div class="flex-1">
                        <div class="flex items-center gap-2 flex-wrap">
                          <div class="flex items-center gap-2">
                            <Show when={!isReadOnly() && !partyMode()} fallback={<h3 data-test={`equipment-item-name-${item.id}`} class="font-medium">{item.name}</h3>}>
                              <Tooltip content="Toggle equipped">
                                <Checkbox
                                  data-test={`equipment-toggle-equipped-${item.id}`}
                                  checked={item.equipped || false}
                                  onChange={() => toggleEquipped(item.id)}
                                  aria-label={`Toggle equipped: ${item.name}`}
                                  flush
                                  label={item.name}
                                  labelHeading="h3"
                                  labelTestId={`equipment-item-name-${item.id}`}
                                  labelClass="font-medium cursor-pointer select-none"
                                />
                              </Tooltip>
                            </Show>
                          </div>
                          <Show when={item.type && item.type !== "other"}>
                            <Chip variant="outline" class="text-xs capitalize">{item.type}</Chip>
                          </Show>
                          <Show when={item.actionKind}>
                            <Chip variant="outline" class="text-xs flex items-center gap-1">
                              <Zap class="h-3 w-3" aria-hidden="true" />
                              {ACTION_KIND_LABELS[item.actionKind!]}
                            </Chip>
                          </Show>
                          <Show when={item.magic}>
                            <Chip variant="outline" class="text-xs gap-1">
                              <Gem class="h-3 w-3" aria-hidden="true" />
                              Magic
                            </Chip>
                          </Show>
                          <Show when={item.equipped}>
                            <Chip variant="secondary" class="text-xs">Equipped</Chip>
                          </Show>
                        </div>
                        <Show when={item.weaponStats}>
                          <p class="text-xs text-muted-foreground mt-1">
                            {item.weaponStats!.damage} {item.weaponStats!.damageType} · {item.weaponStats!.weaponRange}
                          </p>
                        </Show>
                        <Show when={item.armorStats}>
                          <p class="text-xs text-muted-foreground mt-1">
                            {item.armorStats!.armorType === "shield" ? "AC +2 · shield" : `AC ${item.armorStats!.baseAC} · ${item.armorStats!.armorType}`}
                          </p>
                        </Show>
                        <Show when={item.description}>
                          <MarkdownContent text={item.description!} class="text-muted-foreground mt-1" />
                        </Show>
                        <ItemAdvantageLines item={item} partyMode={partyMode()} />
                      </div>
                      <Show when={!isReadOnly()}>
                        <div class="flex items-center gap-2">
                          <Tooltip content={`Edit ${item.name}`}>
                            <Button data-test={`equipment-edit-${item.id}`} variant="ghost" size="sm" aria-label={`Edit ${item.name}`} onClick={() => openEdit(item)}>
                              <Edit class="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </Tooltip>
                          <Tooltip content={`Delete ${item.name}`}>
                            <ConfirmButton data-test={`equipment-delete-${item.id}`} variant="ghost" size="sm" verb="Delete" subject={item.name} onConfirm={() => handleDeleteItem(item.id)}>
                              <Trash2 class="h-4 w-4" aria-hidden="true" />
                            </ConfirmButton>
                          </Tooltip>
                        </div>
                      </Show>
                    </div>

                    <div class="flex items-center justify-between text-sm text-muted-foreground">
                      <div class="flex items-center gap-4">
                        <div class="flex items-center gap-2">
                          <Label class="text-xs">Qty:</Label>
                          <Show
                            when={!isReadOnly()}
                            fallback={<span class="w-8 text-center">{item.quantity}</span>}
                          >
                            <InlineStepper
                              data-test={`equipment-quantity-${item.id}`}
                              label={`${item.name} quantity`}
                              value={item.quantity}
                              min={1}
                              onChange={(v) => updateQuantity(item.id, v)}
                            />
                          </Show>
                        </div>
                        <Show when={item.weight && item.weight > 0}>
                          <div>
                            Weight: {roundToOneDecimal((item.weight ?? 0) * item.quantity)} lbs
                            {item.quantity > 1 && ` (${item.weight} each)`}
                          </div>
                        </Show>
                      </div>
                    </div>
                    <Show when={item.type === "consumable" && effectiveEquipmentMaxUses(item) > 0}>
                      <div>
                        <Show
                          when={effectiveEquipmentMaxUses(item) <= 5}
                          fallback={
                            <StepperInput data-test={`equipment-uses-stepper-${item.id}`}
                              value={remainingUses(effectiveEquipmentUses(item), effectiveEquipmentMaxUses(item))}
                              min={0}
                              max={effectiveEquipmentMaxUses(item)}
                              onChange={(v) => updateItemUses(item.id, spentFromRemaining(v, effectiveEquipmentMaxUses(item)))}
                              readOnly={isReadOnly()}
                              aria-label={`${item.name} uses remaining`}
                            />
                          }
                        >
                          <PipTracker
                            data-test={`equipment-uses-${item.id}`}
                            icon={Backpack}
                            total={effectiveEquipmentMaxUses(item)}
                            used={effectiveEquipmentUses(item)}
                            onToggle={(v) => updateItemUses(item.id, v)}
                            usedTitle="Used (click to restore)"
                            availableTitle="Available (click to use)"
                            usedLabel="Used"
                            availableLabel="Available"
                            readOnly={isReadOnly()}
                          />
                        </Show>
                      </div>
                    </Show>
                  </div>
                )}
              </For>
            </Show>
          </div>
        </Show>
      </CardContent>

      <EquipmentItemModal
        spells={props.spells}
        partyMode={partyMode()}
        open={modalOpen()}
        editingItem={editingItem()}
        onSave={handleSaveItem}
        onCancel={closeModal}
      />
    </Card>
  )
}

export default InventoryPanel
