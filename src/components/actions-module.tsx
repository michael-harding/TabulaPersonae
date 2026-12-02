import { createSignal, createMemo, For, Show, untrack, type JSX } from "solid-js"
import Sword from "lucide-solid/icons/sword"
import Plus from "lucide-solid/icons/plus"
import Clock from "lucide-solid/icons/clock"
import Target from "lucide-solid/icons/target"
import Shield from "lucide-solid/icons/shield"
import Sparkles from "lucide-solid/icons/sparkles"
import Backpack from "lucide-solid/icons/backpack"

import { createPersistedSetSignal } from "@/lib/persisted-signal"
import type { AttackSaveFields as AttackSaveData, Character, ActionKind, ActionType, ActionSectionKey, ActionSectionLayout, Attack, Equipment, Feature, Spell, SpellSlotLevel } from "@/lib/character-types"
import { getEffectiveSpellSaveDC, getEffectiveSpellAttackBonus, getEffectiveSpellSaveDCTooltip, getEffectiveSpellAttackTooltip, spellSaveLabel, safeFeatures, getEquippedWeaponAttacks, getSpellAttackAdvantage, getEntryAttackAdvantage, getWeaponAttackAdvantage, effectiveMaxUses, effectiveEquipmentMaxUses, effectiveEquipmentUses, hasChargesTracking, FEATURE_KIND_LABELS, ACTION_KIND_LABELS, RECHARGE_ON_OPTIONS, activeSpells, isSustained, withSpellActivated, withSpellEnded, activeFeatures, hasUseLeft, withFeatureUsed, withFeatureEnded, withSpells, isSpellReady, getSpellSlots, getSpellGrantSources, freeCastSources, canAffordFreeCast, canCastWithSlots, withFreeCastSpent, type SpellGrantSource, withSpentSpellSlots, withFeatureSaved, featureListField, SPELL_SLOT_LEVELS, type SpellSlotState, getEffectiveProficiencyBonus, getEntryAttack, getEntrySave } from "@/lib/character-utils"
import { EditableModule } from "@/components/editable-module"
import { useModuleEdit } from "@/hooks/use-module-edit"
import { Button } from "@/components/ui/button"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { Input } from "@/components/ui/input"
import { NumericInput } from "@/components/ui/numeric-input"
import { GroupBox } from "@/components/ui/group-box"
import { Label } from "@/components/ui/label"
import { FieldError, FormErrorSummary, RequiredLegend } from "@/components/ui/form-validation"
import { requiredText, useFormValidation } from "@/hooks/use-form-validation"
import { Textarea } from "@/components/ui/textarea"
import { Modal, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/modal"
import { Select, SelectContent, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Combobox } from "@/components/ui/combobox"
import { Chip } from "@/components/ui/chip"
import { Collapsible, CollapsibleTrigger, CollapsibleContent, CollapsibleChevron } from "@/components/ui/collapsible"
import { SpellSlotTracker } from "@/components/spell-slot-tracker"
import { ActionCard, ActionCardList, type ActionCardReorder, type CastOption } from "@/components/action-card"
import { SortableGroup, SortableHandle, SortableList, SortableMoveButton, createSortableItem, type SortablePosition } from "@/components/ui/sortable"
import { actionCardKey, earlierPosition, laterPosition, moveCard, resolveLayout, type ActionCardPosition, type ActionKeyLayout } from "@/lib/action-layout"
import { SpellEditModal } from "@/components/spell-edit-modal"
import { FeatureEditModal } from "@/components/features-module"
import { EquipmentItemModal, RARITY_OPTIONS } from "@/components/equipment-item-modal"
import { AttackSaveFields, attackSaveFromForm, attackSaveToForm, DamageFields, GainFields, type AttackSaveValues } from "@/components/effect-fields"
import { useReadOnly } from "@/lib/read-only-context"
import { cn, HOVER_ACCENT } from "@/lib/utils"

interface ActionsModuleProps {
  character: Character
  onUpdate: (character: Character) => void
}

const ACTION_TYPES: { value: ActionType; label: string }[] = [
  { value: "attack", label: "Attack" },
  { value: "ability", label: "Ability" },
  { value: "other", label: "Other" },
]

export const ACTION_TYPE_LABEL: Record<string, string> = {
  attack: "Attack",
  ability: "Ability",
  "class-feature": "Class Feature",
  feat: "Feat",
  "species-ability": "Species Ability",
  other: "Other",
  weapon: "Attack",
  spell: "Ability",
}


interface ActionFormData extends AttackSaveValues {
  name: string
  type: string
  damage: string
  damageType: string
  damageRecurring: boolean
  gain: string
  gainType: string
  gainRecurring: boolean
  range: string
  trigger: string
  uses: number
  maxUses: number
  rechargeOn: '' | 'short-rest' | 'long-rest'
  highlights: string
  description: string
}

interface ActionFormProps {
  kind: ActionKind
  initialData?: Partial<Attack>
  onSubmit: (data: ActionFormData) => void
  onDelete?: () => void
  onCancel: () => void
}

const ACTION_TYPE_LABELS = ACTION_TYPES.map((t) => t.label)

function ActionForm(props: ActionFormProps) {
  const kindLabel = () => ACTION_KIND_LABELS[props.kind]
  const isEditing = () => !!props.initialData?.name
  const [formData, setFormData] = createSignal<ActionFormData>({
    name: props.initialData?.name ?? "",
    type: props.initialData?.type ?? "Ability",
    ...attackSaveToForm(props.initialData ?? {}),
    damage: props.initialData?.damage ?? "",
    damageType: props.initialData?.damageType ?? "Slashing",
    damageRecurring: props.initialData?.damageRecurring ?? false,
    gain: props.initialData?.gain ?? "",
    gainType: props.initialData?.gainType ?? "",
    gainRecurring: props.initialData?.gainRecurring ?? false,
    range: props.initialData?.range ?? "",
    trigger: props.initialData?.trigger ?? "",
    uses: props.initialData?.uses ?? 0,
    maxUses: props.initialData?.maxUses ?? 0,
    rechargeOn: props.initialData?.rechargeOn ?? "",
    highlights: props.initialData?.highlights ?? "",
    description: props.initialData?.description ?? "",
  })

  const validation = useFormValidation(() => [
    requiredText("action-name", `${kindLabel()} Name`, formData().name),
    props.kind === "reaction" && requiredText("action-trigger", "Trigger", formData().trigger),
  ])
  const handleSubmit = () => { if (validation.validate()) props.onSubmit(formData()) }

  return (
    <div class="space-y-4">
      <RequiredLegend />
      <FormErrorSummary validation={validation} />
      <div>
        <Label for="action-name" required>{kindLabel()} Name</Label>
        <Input id="action-name" data-test="action-name" autofocus required value={formData().name}
          onInput={(e) => setFormData(p => ({ ...p, name: e.currentTarget.value }))}
          {...validation.controlProps("action-name")}
          placeholder={props.kind === "reaction" ? "e.g., Shield, Opportunity Attack" : props.kind === "bonus-action" ? "e.g., Second Wind, Cunning Action" : "e.g., Lay on Hands, Breath Weapon"} />
        <FieldError validation={validation} fieldId="action-name" />
      </div>

      <div>
        <Label for="action-type">Type</Label>
        <Combobox id="action-type" value={formData().type} onValueChange={(v) => setFormData(p => ({ ...p, type: v }))} options={ACTION_TYPE_LABELS} />
      </div>

      <Show when={props.kind === "reaction"}>
        <div>
          <Label for="action-trigger" required>Trigger</Label>
          <Input id="action-trigger" data-test="action-trigger" required value={formData().trigger}
            onInput={(e) => setFormData(p => ({ ...p, trigger: e.currentTarget.value }))}
            {...validation.controlProps("action-trigger")}
            placeholder="e.g., When a creature moves out of your reach" />
          <FieldError validation={validation} fieldId="action-trigger" />
        </div>
      </Show>

      <AttackSaveFields idPrefix="action" value={formData()} onChange={(patch) => setFormData(p => ({ ...p, ...patch }))} />

      <Show when={formData().type.toLowerCase() === "attack"}>
        <DamageFields idPrefix="action" value={formData()} onChange={(patch) => setFormData(p => ({ ...p, ...patch }))} placeholder="e.g. 1d8+3" />
      </Show>

      <GainFields idPrefix="action" value={formData()} onChange={(patch) => setFormData(p => ({ ...p, ...patch }))} placeholder="e.g. 1d8" />

      <div>
        <Label for="action-range">Range</Label>
        <Input id="action-range" value={formData().range}
          onInput={(e) => setFormData(p => ({ ...p, range: e.currentTarget.value }))}
          placeholder="5 ft, 30 ft, Touch, Self" />
      </div>

      <GroupBox aria-label="Uses" data-test="action-uses-group">
        <div class="grid grid-cols-2 gap-2">
          <div>
            <Label for="action-uses">Uses Spent</Label>
            <NumericInput id="action-uses" min={0} value={formData().uses}
              onChange={(v) => setFormData(p => ({ ...p, uses: v }))} />
          </div>
          <div>
            <Label for="action-max-uses">Max Uses (0 = unlimited)</Label>
            <NumericInput id="action-max-uses" min={0} value={formData().maxUses}
              onChange={(v) => setFormData(p => ({ ...p, maxUses: v, uses: 0 }))} />
          </div>
        </div>

        <div>
          <Label for="action-recharge">Recharge On</Label>
          <Select options={RECHARGE_ON_OPTIONS} value={formData().rechargeOn} onValueChange={(v) => setFormData(p => ({ ...p, rechargeOn: v as '' | 'short-rest' | 'long-rest' }))}>
            <SelectTrigger id="action-recharge"><SelectValue placeholder="None" /></SelectTrigger>
            <SelectContent />
          </Select>
        </div>
      </GroupBox>

      <div>
        <Label for="action-highlights">Highlights</Label>
        <Textarea id="action-highlights" value={formData().highlights}
          onInput={(e) => setFormData(p => ({ ...p, highlights: e.currentTarget.value }))}
          placeholder="Shown on the action card (Markdown)" rows={2} />
      </div>

      <div>
        <Label for="action-description">Description</Label>
        <Textarea id="action-description" value={formData().description}
          onInput={(e) => setFormData(p => ({ ...p, description: e.currentTarget.value }))}
          placeholder={`Describe what this ${kindLabel().toLowerCase()} does...`} rows={3} />
      </div>

      <ModalFooter>
        <Show when={props.onDelete}>
          <ConfirmButton data-test="action-form-delete" variant="destructive" verb="Delete" onConfirm={() => props.onDelete?.()} class="mr-auto">Delete</ConfirmButton>
        </Show>
        <Button variant="outline" onClick={props.onCancel}>Cancel</Button>
        <Button data-test="action-form-submit" onClick={handleSubmit}>{isEditing() ? "Save" : "Add"} {kindLabel()}</Button>
      </ModalFooter>
    </div>
  )
}

/** The character's list a feature is stored in. */
/** A free cast option's value: the source that pays for it. */
const freeCastValue = (source: Pick<SpellGrantSource, "key">) => `free:${source.key}`

// Each accessor reads the spell's level when called: an edit keeps the same spell object (the store
// reconciles by id), so the card isn't redrawn when the level changes.
function createSpellAccessors(
  spell: Spell,
  spellSlots: () => Record<SpellSlotLevel, SpellSlotState>,
  sources: () => SpellGrantSource[] | undefined,
) {
  // A cantrip spends nothing, so it has nothing to choose from
  const freeOptions = (): CastOption[] => spell.level === 0 ? [] : freeCastSources(sources()).map((source) => ({
    value: freeCastValue(source),
    level: spell.level,
    available: canAffordFreeCast(source.free),
    free: { sourceName: source.shortName, cost: source.free.cost, remaining: source.free.remaining, total: source.free.total },
  }))
  // While the spell is prepared: a slot of its own level, spent or not, and each higher level the
  // character has slots of. Any spell of 1st level or higher can be cast with a higher slot, gaining
  // something or not.
  const slotOptions = (): CastOption[] => {
    if (!canCastWithSlots(spell, sources())) return []
    return SPELL_SLOT_LEVELS
      .filter((level) => level === spell.level || (level > spell.level && spellSlots()[level].total > 0))
      .map((level) => {
        const slots = spellSlots()[level]
        return { value: `slot:${level}`, level, available: slots.used < slots.total }
      })
  }
  const castOptions = (): CastOption[] => [...freeOptions(), ...slotOptions()]
  return { castOptions }
}

type ActionSection = 'actions' | 'bonus-actions' | 'reactions' | 'other'


// The fields this module's edit form shows (see useModuleEdit for how Save writes them): edit mode
// is where the cards of each section are reordered and set aside under "More", and where custom
// actions are added, so Cancel discards the ones added since the last save.
type ActionsDraft = Pick<Character, 'actionLayout' | CustomActionField>

/** The character's lists of the custom actions this module's own form edits. */
type CustomActionField = 'attacks' | 'bonusActions' | 'reactions' | 'otherActions'

const toDraft = (character: Character): ActionsDraft => ({
  actionLayout: character.actionLayout,
  attacks: character.attacks,
  bonusActions: character.bonusActions,
  reactions: character.reactions,
  otherActions: character.otherActions,
})

/** A card of an Actions section: its layout key, its name, what it shows, and how it's drawn. */
interface SectionEntry {
  key: string
  name: string
  /** What the card shows: the card is redrawn when this changes. */
  value: object
  render: (reorder?: ActionCardReorder) => JSX.Element
}

interface ActionSectionBodyProps {
  section: ActionSectionKey
  /** The section's cards, in their default order. */
  entries: SectionEntry[]
  layout: ActionSectionLayout | undefined
  editing: boolean
  /** The name of the section's "More" list: "More actions". */
  moreTitle: string
  moreOpen: boolean
  onMoreOpenChange: (open: boolean) => void
  onLayoutChange: (layout: ActionKeyLayout) => void
}

/**
 * A section's cards: those shown, then those set aside under its "More" list, collapsed. In edit
 * mode both are shown, and cards are moved in and between them by dragging, the move buttons, or
 * the menu of a card's drag handle.
 */
function ActionSectionBody(props: ActionSectionBodyProps) {
  const byKey = createMemo(() => new Map(props.entries.map((entry) => [entry.key, entry])))
  const keys = createMemo((): ActionKeyLayout => {
    const { main, more } = resolveLayout(props.entries, (entry) => entry.key, props.layout)
    return { main: main.map((entry) => entry.key), more: more.map((entry) => entry.key) }
  })
  const hook = (part: string) => `actions-${props.section}-${part}`
  let divider: HTMLDivElement | undefined

  const position = (key: string): ActionCardPosition => {
    const index = keys().main.indexOf(key)
    return index >= 0 ? { list: "main", index } : { list: "more", index: keys().more.indexOf(key) }
  }
  const move = (key: string, to: ActionCardPosition) => props.onLayoutChange(moveCard(keys(), position(key), to))
  const nameOf = (key: string) => byKey().get(key)?.name ?? key

  const describe = (key: string) => {
    const { list, index } = position(key)
    return `${nameOf(key)} moved to ${list === "more" ? `${props.moreTitle}, ` : ""}position ${index + 1} of ${keys()[list].length}`
  }

  // A dragged card is over More once the pointer is below the "More" heading
  const listAt = (point: { y: number }) => (divider && point.y > divider.getBoundingClientRect().top ? "more" : "main")
  const onMove = (key: string, to: SortablePosition) => move(key, { list: to.list === "more" ? "more" : "main", index: to.index })
  const [dragging, setDragging] = createSignal<string | null>(null)
  const draggingInMore = () => {
    const key = dragging()
    return key != null && keys().more.includes(key)
  }

  // The card for `key`, redrawn when what it shows changes
  const card = (key: string, reorder?: ActionCardReorder) => (
    <Show when={byKey().get(key)?.value} keyed>
      {(value) => untrack(() => {
        const entry = byKey().get(key)
        return entry?.value === value ? entry.render(reorder) : null
      })}
    </Show>
  )

  const SortableCard = (cardProps: { cardKey: string }) => {
    const key = untrack(() => cardProps.cardKey)
    const item = createSortableItem(key)
    const name = () => nameOf(key)
    const earlier = () => earlierPosition(keys(), position(key))
    const later = () => laterPosition(keys(), position(key))
    // Start and end are of the part the card is in; the other part takes it at the end nearest the divider
    const lastIndex = () => keys()[position(key).list].length - 1
    const toStart = () => move(key, { list: position(key).list, index: 0 })
    const toEnd = () => move(key, { list: position(key).list, index: lastIndex() })
    const menuItems = () => [
      { label: "Move to start", disabled: position(key).index === 0, onSelect: toStart, "data-test": hook(`card-${key}-move-start`) },
      { label: "Move to end", disabled: position(key).index === lastIndex(), onSelect: toEnd, "data-test": hook(`card-${key}-move-end`) },
      position(key).list === "main"
        ? { label: "Move to More", onSelect: () => move(key, { list: "more", index: 0 }), "data-test": hook(`card-${key}-move-to-more`) }
        : { label: "Move to main", onSelect: () => move(key, { list: "main", index: keys().main.length }), "data-test": hook(`card-${key}-move-to-main`) },
    ]
    return card(key, {
      ref: item.ref,
      style: item.style,
      isDragging: item.isDragging,
      onPointerDown: item.onItemPointerDown,
      controls: () => (
        <>
          <SortableMoveButton item={item} name={name()} direction="earlier" orientation="horizontal"
            onMove={earlier() ? () => move(key, earlier()!) : undefined} data-test={hook(`card-${key}-earlier`)} />
          <SortableHandle item={item} name={name()} dragsWithItem menuItems={menuItems()} data-test={hook(`card-${key}-handle`)} />
          <SortableMoveButton item={item} name={name()} direction="later" orientation="horizontal"
            onMove={later() ? () => move(key, later()!) : undefined} data-test={hook(`card-${key}-later`)} />
        </>
      ),
    })
  }

  const dropHint = (text: string, part: string, bordered: boolean) => (
    <div data-test={hook(part)} class={cn("p-4 text-center text-sm text-muted-foreground", bordered && "rounded-md border border-dashed")}>{text}</div>
  )

  return (
    <Show
      when={props.editing}
      fallback={
        <>
          <Show when={keys().main.length > 0}>
            <ActionCardList><For each={keys().main}>{(key) => card(key)}</For></ActionCardList>
          </Show>
          <Show when={keys().more.length > 0}>
            {/* Set apart from the page by its shade, toggle and all, as the list is in edit mode */}
            <Collapsible open={props.moreOpen} onOpenChange={props.onMoreOpenChange} class={cn("rounded-lg bg-well p-2", keys().main.length > 0 && "mt-3")}>
              <CollapsibleTrigger data-test={hook("more-toggle")} class={cn("flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm font-medium text-muted-foreground transition-colors", HOVER_ACCENT)}>
                <span>{props.moreTitle}</span>
                <Chip variant="secondary">{keys().more.length}</Chip>
                <CollapsibleChevron class="ml-auto" />
              </CollapsibleTrigger>
              <CollapsibleContent class="mt-2">
                <ActionCardList><For each={keys().more}>{(key) => card(key)}</For></ActionCardList>
              </CollapsibleContent>
            </Collapsible>
          </Show>
        </>
      }
    >
      <SortableGroup onMove={onMove} describe={describe} listAt={listAt} onDragging={setDragging} data-test={hook("sortable")}>
        <SortableList id="main" ids={keys().main}>
          <Show when={keys().main.length > 0} fallback={dropHint("Move cards here to show them in this section.", "main-empty", true)}>
            <ActionCardList><For each={keys().main}>{(key) => <SortableCard cardKey={key} />}</For></ActionCardList>
          </Show>
        </SortableList>
        <div ref={divider} data-test={hook("more-heading")} class="mb-2 mt-4 flex min-h-11 items-center gap-2 border-t px-3 pt-2 text-sm font-medium text-muted-foreground">
          <span>{props.moreTitle}</span>
          <Chip variant="secondary">{keys().more.length}</Chip>
        </div>
        {/* Marked as where set-aside cards go, set apart from the page by its shade, and lit up while a card is dragged over it */}
        <SortableList
          id="more"
          ids={keys().more}
          data-test={hook("more-list")}
          class={cn(
            "rounded-lg border border-dashed bg-well p-2 transition-colors",
            draggingInMore() && "border-primary bg-accent",
          )}
        >
          <Show when={keys().more.length > 0} fallback={dropHint("Move cards here to keep them out of the way.", "more-empty", false)}>
            <ActionCardList><For each={keys().more}>{(key) => <SortableCard cardKey={key} />}</For></ActionCardList>
          </Show>
        </SortableList>
      </SortableGroup>
    </Show>
  )
}

export function ActionsModule(props: ActionsModuleProps) {
  const isReadOnly = useReadOnly()
  const edit = useModuleEdit({
    character: () => props.character,
    toDraft,
    onUpdate: (c) => props.onUpdate(c),
  })
  const [isActionModalOpen, setIsActionModalOpen] = createSignal(false)
  const [isBonusActionModalOpen, setIsBonusActionModalOpen] = createSignal(false)
  const [isReactionModalOpen, setIsReactionModalOpen] = createSignal(false)
  const [isOtherModalOpen, setIsOtherModalOpen] = createSignal(false)

  const [editingAttack, setEditingAttack] = createSignal<Attack | null>(null)
  const [editingBonusAction, setEditingBonusAction] = createSignal<Attack | null>(null)
  const [editingReaction, setEditingReaction] = createSignal<Attack | null>(null)
  const [editingOther, setEditingOther] = createSignal<Attack | null>(null)

  const openAddAction = () => { setEditingAttack(null); setIsActionModalOpen(true) }
  const openEditAction = (item: Attack) => { setEditingAttack(item); setIsActionModalOpen(true) }
  const closeActionModal = () => { setIsActionModalOpen(false); setEditingAttack(null) }

  const openAddBonusAction = () => { setEditingBonusAction(null); setIsBonusActionModalOpen(true) }
  const openEditBonusAction = (item: Attack) => { setEditingBonusAction(item); setIsBonusActionModalOpen(true) }
  const closeBonusActionModal = () => { setIsBonusActionModalOpen(false); setEditingBonusAction(null) }

  const openAddReaction = () => { setEditingReaction(null); setIsReactionModalOpen(true) }
  const openEditReaction = (item: Attack) => { setEditingReaction(item); setIsReactionModalOpen(true) }
  const closeReactionModal = () => { setIsReactionModalOpen(false); setEditingReaction(null) }

  const openAddOther = () => { setEditingOther(null); setIsOtherModalOpen(true) }
  const openEditOther = (item: Attack) => { setEditingOther(item); setIsOtherModalOpen(true) }
  const closeOtherModal = () => { setIsOtherModalOpen(false); setEditingOther(null) }
  // The spell, feature or item an action card's Edit button opened, edited in its own module's form
  const [editingSpell, setEditingSpell] = createSignal<Spell | null>(null)
  const [editingFeature, setEditingFeature] = createSignal<Feature | null>(null)
  const [editingItem, setEditingItem] = createSignal<Equipment | null>(null)
  const [expandedSections, setExpandedSections] = createPersistedSetSignal<ActionSection>(
    () => `dnd-collapsible-actions-${props.character.id}`,
    ['actions', 'bonus-actions', 'reactions', 'other']
  )
  // Which sections have their "More" list open; all closed at first, so set-aside cards stay out of the way
  const [openMore, setOpenMore] = createPersistedSetSignal<ActionSectionKey>(
    () => `dnd-collapsible-actions-more-${props.character.id}`,
    []
  )
  const toggleMore = (section: ActionSectionKey, open: boolean) => {
    setOpenMore(prev => {
      const next = new Set(prev)
      if (open) next.add(section)
      else next.delete(section)
      return next
    })
  }
  const setSectionLayout = (section: ActionSectionKey, layout: ActionKeyLayout) => {
    edit.setDraft(draft => ({ ...draft, actionLayout: { ...draft.actionLayout, [section]: layout } }))
  }
  const toggleSection = (section: ActionSection, open: boolean) => {
    setExpandedSections(prev => {
      const next = new Set(prev)
      if (open) next.add(section)
      else next.delete(section)
      return next
    })
  }

  const safeSpells = createMemo(() => props.character.spells || [])
  const spellSaveDC = createMemo(() => getEffectiveSpellSaveDC(props.character))
  const spellSaveDCTooltip = createMemo(() => getEffectiveSpellSaveDCTooltip(props.character))
  const spellAttackBonus = createMemo(() => getEffectiveSpellAttackBonus(props.character))
  const spellAttackTooltip = createMemo(() => getEffectiveSpellAttackTooltip(props.character))

  const spellAttackAdvantage = createMemo(() => getSpellAttackAdvantage(props.character))

  const equippedWeaponAttacks = createMemo(() => getEquippedWeaponAttacks(props.character))

  const allFeatures = createMemo((): Feature[] => [
    ...safeFeatures(props.character.classFeatures),
    ...safeFeatures(props.character.speciesTraits),
    ...safeFeatures(props.character.feats),
    ...safeFeatures(props.character.backgroundFeatures),
  ])
  const featuresByKind = createMemo(() => {
    const level = props.character.level ?? 1
    const actions: Feature[] = [], bonuses: Feature[] = [], reactions: Feature[] = [], others: Feature[] = []
    for (const f of allFeatures()) {
      if ((f.level ?? 1) > level) continue
      if (f.actionKind === 'action')              actions.push(f)
      else if (f.actionKind === 'bonus-action')   bonuses.push(f)
      else if (f.actionKind === 'reaction')       reactions.push(f)
      else if (f.actionKind === 'other')          others.push(f)
    }
    return { actions, bonuses, reactions, others }
  })

  const equipmentByKind = createMemo(() => {
    const actions: Equipment[] = [], bonuses: Equipment[] = [], reactions: Equipment[] = [], others: Equipment[] = []
    for (const item of props.character.equipment || []) {
      // A weapon is only used once it's in hand: one still in the pack has no actions
      if (item.type === 'weapon' && !item.equipped) continue
      if (item.actionKind === 'action')            actions.push(item)
      else if (item.actionKind === 'bonus-action') bonuses.push(item)
      else if (item.actionKind === 'reaction')     reactions.push(item)
      else if (item.actionKind === 'other')        others.push(item)
    }
    return { actions, bonuses, reactions, others }
  })

  // Which features and items give each spell, and what's left of their free casts
  const grantSources = createMemo(() => getSpellGrantSources(props.character))
  const spellReady = (spell: Spell) => isSpellReady(spell, grantSources().get(spell.id))

  const attackSpells = createMemo(() => safeSpells().filter((spell) =>
    spellReady(spell) &&
    spell.castingTime.toLowerCase().includes("1 action") &&
    !spell.castingTime.toLowerCase().includes("bonus") &&
    !spell.castingTime.toLowerCase().includes("reaction")
  ))
  const bonusActionSpells = createMemo(() => safeSpells().filter((spell) =>
    spellReady(spell) && spell.castingTime.toLowerCase().includes("bonus")
  ))
  const reactionSpells = createMemo(() => safeSpells().filter((spell) =>
    spellReady(spell) && spell.castingTime.toLowerCase().includes("reaction")
  ))

  const spellSlots = createMemo(() => getSpellSlots(props.character))
  const updateSpellSlotUsed = (level: SpellSlotLevel, used: number) => {
    props.onUpdate(withSpentSpellSlots(props.character, level, used))
  }

  // Casting spends what the chosen option pays with: a slot of its level, or one of a feature's free
  // casts or an item's charges (a cantrip spends nothing). A spell that lasts is put in effect. One
  // update: two would each start from the same character, and the second would undo the first.
  const castSpell = (spell: Spell, option: CastOption | undefined) => {
    let spent = props.character
    if (option?.free) {
      const source = freeCastSources(grantSources().get(spell.id)).find((candidate) => freeCastValue(candidate) === option.value)
      if (!source || !canAffordFreeCast(source.free)) return
      spent = withFreeCastSpent(props.character, source, spell.id)
    } else if (option) {
      const slots = spellSlots()[option.level as SpellSlotLevel] as SpellSlotState | undefined
      if (!slots || slots.used >= slots.total) return
      spent = withSpentSpellSlots(props.character, option.level as SpellSlotLevel, slots.used + 1)
    }
    const next = withSpellActivated(spent, spell)
    if (next !== props.character) props.onUpdate(next)
  }
  const endSpell = (spellId: string) => {
    props.onUpdate(withSpellEnded(props.character, spellId))
  }
  const activeSpellIds = createMemo(() => new Set(activeSpells(props.character).map((spell) => spell.id)))
  const activeFeatureIds = createMemo(() => new Set(activeFeatures(props.character).map((feature) => feature.id)))

  // Blank optional fields are omitted rather than stored as "" or false
  const normalizeActionForm = (data: ActionFormData) => ({
    ...data,
    ...attackSaveFromForm(data),
    rechargeOn: data.rechargeOn || undefined,
    damageRecurring: (!!data.damage.trim() && data.damageRecurring) || undefined,
    gain: data.gain || undefined,
    gainType: data.gainType || undefined,
    gainRecurring: (!!data.gain.trim() && data.gainRecurring) || undefined,
    highlights: data.highlights.trim() || undefined,
  } as const)

  // In edit mode a custom action is added to the form, so Save writes it and Cancel discards it.
  // Outside it, where a card's Edit button opens the form (a card being edited can't be opened), the
  // change is saved at once, as a spell's, feature's or item's card saves its own form.
  // (A reaction's form always fills in its trigger, so every list holds what the form saves.)
  const updateCustomActions = (field: CustomActionField, update: (list: Attack[]) => Attack[]) => {
    if (edit.isEditing()) {
      edit.setDraft((draft) => ({ ...draft, [field]: update(draft[field] ?? []) }))
    } else {
      props.onUpdate({ ...props.character, [field]: update(props.character[field] ?? []) })
    }
  }
  /** Saves the form of a custom action: the one being edited, or a new one. */
  const saveCustomAction = (field: CustomActionField, editing: Attack | null, data: ActionFormData) => {
    const fields = normalizeActionForm(data)
    updateCustomActions(field, (list) => editing
      ? list.map((action) => (action.id === editing.id ? { ...action, ...fields } : action))
      : [...list, { id: crypto.randomUUID(), ...fields }])
  }
  const deleteCustomAction = (field: CustomActionField, id: string | undefined) => {
    if (id) updateCustomActions(field, (list) => list.filter((action) => action.id !== id))
  }

  const handleSaveAction = (data: ActionFormData) => { saveCustomAction('attacks', editingAttack(), data); closeActionModal() }
  const handleDeleteAttack = () => { deleteCustomAction('attacks', editingAttack()?.id); closeActionModal() }
  const handleSaveBonusAction = (data: ActionFormData) => { saveCustomAction('bonusActions', editingBonusAction(), data); closeBonusActionModal() }
  const handleDeleteBonusAction = () => { deleteCustomAction('bonusActions', editingBonusAction()?.id); closeBonusActionModal() }
  const handleSaveReaction = (data: ActionFormData) => { saveCustomAction('reactions', editingReaction(), data); closeReactionModal() }
  const handleDeleteReaction = () => { deleteCustomAction('reactions', editingReaction()?.id); closeReactionModal() }
  const handleSaveOther = (data: ActionFormData) => { saveCustomAction('otherActions', editingOther(), data); closeOtherModal() }
  const handleDeleteOther = () => { deleteCustomAction('otherActions', editingOther()?.id); closeOtherModal() }
  const handleOtherUsesChange = (id: string, v: number) => {
    props.onUpdate({ ...props.character, otherActions: (props.character.otherActions || []).map(o => o.id === id ? { ...o, uses: v } : o) })
  }
  const handleAttackUsesChange = (id: string, v: number) => {
    props.onUpdate({ ...props.character, attacks: (props.character.attacks || []).map(a => a.id === id ? { ...a, uses: v } : a) })
  }
  const handleBonusActionUsesChange = (id: string, v: number) => {
    props.onUpdate({ ...props.character, bonusActions: (props.character.bonusActions || []).map(b => b.id === id ? { ...b, uses: v } : b) })
  }
  const handleReactionUsesChange = (id: string, v: number) => {
    props.onUpdate({ ...props.character, reactions: (props.character.reactions || []).map(r => r.id === id ? { ...r, uses: v } : r) })
  }
  const handleFeatureUsesChange = (feature: Feature, v: number) => {
    const field = featureListField(feature.source)
    props.onUpdate({
      ...props.character,
      [field]: safeFeatures(props.character[field]).map(f => f.id === feature.id ? { ...f, uses: v } : f),
    })
  }
  const handleEquipmentUsesChange = (id: string, v: number) => {
    props.onUpdate({
      ...props.character,
      equipment: (props.character.equipment || []).map((item) => {
        if (item.id !== id) return item
        const clamped = Math.max(0, Math.min(v, effectiveEquipmentMaxUses(item)))
        return hasChargesTracking(item) ? { ...item, charges: clamped } : { ...item, consumedUses: clamped }
      }),
    })
  }

  // A spell cast as "1 bonus action or 1 reaction" is listed in both sections, so the section keeps
  // its test hooks apart from the other copy
  const renderSpell = (spell: Spell, section: 'action' | 'bonus' | 'reaction', reorder?: ActionCardReorder) => {
    const { castOptions } = createSpellAccessors(spell, spellSlots, () => grantSources().get(spell.id))
    return (
      <ActionCard
        data-test={`action-card-${section}-spell-${spell.id}`}
        name={spell.name}
        spellLevel={spell.level}
        spellSchool={spell.school}
        concentration={spell.concentration}
        duration={spell.duration}
        ritual={spell.ritual}
        castingTime={spell.castingTime}
        attackBonus={spell.attackRoll ? spellAttackBonus() : undefined}
        attackBonusTooltip={spell.attackRoll ? spellAttackTooltip() : undefined}
        attackAdvantage={spell.attackRoll ? spellAttackAdvantage() : undefined}
        advantageGrants={spell}
        // A save that starts with an ability gets the character's DC; any other text is shown as written
        attackSave={spellSaveLabel(spell.attackSave) ?? spell.attackSave}
        attackSaveDC={spellSaveLabel(spell.attackSave) ? spellSaveDC() : undefined}
        attackSaveTooltip={spellSaveLabel(spell.attackSave) ? spellSaveDCTooltip() : undefined}
        range={spell.range}
        components={spell.components}
        atHigherLevel={spell.atHigherLevel}
        // Only the sources giving it now: the card is about casting it now
        grantedBy={(grantSources().get(spell.id) ?? []).filter((source) => source.active).map((source) => source.name)}
        damage={spell.damage}
        damageType={spell.damageType}
        damageRecurring={spell.damageRecurring}
        gain={spell.gain}
        gainType={spell.gainType}
        gainRecurring={spell.gainRecurring}
        damagePerLevel={spell.damagePerLevel}
        gainPerLevel={spell.gainPerLevel}
        highlights={spell.highlights}
        description={spell.description}
        // A cantrip has no cast options and spends nothing
        castable={() => spell.level === 0}
        // A cantrip is only cast here when it lasts, to put it in effect
        onCast={spell.level > 0 || isSustained(spell) ? (option) => castSpell(spell, option) : undefined}
        active={activeSpellIds().has(spell.id)}
        onEnd={() => endSpell(spell.id)}
        castOptions={spell.level > 0 ? castOptions : undefined}
        onEdit={() => setEditingSpell(spell)}
        reorder={reorder}
      />
    )
  }

  // The attack and save badges of a feature or custom action, calculated from their sources
  const attackSaveBadges = (entry: AttackSaveData & { range?: string }) => {
    const attack = getEntryAttack(props.character, entry)
    const save = getEntrySave(props.character, entry)
    return {
      attackBonus: attack?.bonus,
      attackBonusTooltip: attack?.tooltip,
      attackAdvantage: getEntryAttackAdvantage(props.character, entry),
      attackSave: save?.label,
      attackSaveDC: save?.dc,
      attackSaveTooltip: save?.tooltip,
    }
  }

  const renderFeature = (feature: Feature, reorder?: ActionCardReorder) => (
    <ActionCard
      data-test={`action-card-feature-${feature.id}`}
      name={feature.name}
      badgeLabel={FEATURE_KIND_LABELS[feature.source] ?? feature.source}
      atLevel={feature.level}
      range={feature.range}
      concentration={feature.concentration}
      duration={feature.duration}
      advantageGrants={feature}
      {...attackSaveBadges(feature)}
      damage={feature.damage}
      damageType={feature.damageType}
      damageRecurring={feature.damageRecurring}
      gain={feature.gain}
      gainType={feature.gainType}
      gainRecurring={feature.gainRecurring}
      highlights={feature.highlights}
      description={feature.description}
      uses={feature.uses ?? 0}
      maxUses={effectiveMaxUses(feature, props.character)}
      rechargeOn={feature.rechargeOn}
      onUsesChange={(v) => handleFeatureUsesChange(feature, v)}
      // Only a feature that lasts is used here, to put it in effect; any other's uses are spent on the tracker
      activation="use"
      onCast={isSustained(feature) ? () => props.onUpdate(withFeatureUsed(props.character, feature)) : undefined}
      castable={() => hasUseLeft(feature, props.character)}
      active={activeFeatureIds().has(feature.id)}
      onEnd={() => props.onUpdate(withFeatureEnded(props.character, feature.id))}
      onEdit={() => setEditingFeature(feature)}
      reorder={reorder}
    />
  )

  const renderEquipmentAction = (item: Equipment, reorder?: ActionCardReorder) => (
    <ActionCard
      data-test={`action-card-item-${item.id}`}
      pipIcon={Backpack}
      name={item.name}
      badgeLabel={item.type.charAt(0).toUpperCase() + item.type.slice(1)}
      {...itemDetails(item)}
      damage={item.damage}
      damageType={item.damageType}
      damageRecurring={item.damageRecurring}
      gain={item.gain}
      gainType={item.gainType}
      gainRecurring={item.gainRecurring}
      highlights={item.highlights}
      description={item.description}
      uses={effectiveEquipmentUses(item)}
      maxUses={effectiveEquipmentMaxUses(item)}
      rechargeOn={item.rechargeOn}
      onUsesChange={(v) => handleEquipmentUsesChange(item.id, v)}
      onEdit={() => setEditingItem(item)}
      reorder={reorder}
    />
  )

  // The item details an item's card shows in its expanded view
  const itemDetails = (item: Equipment | null) => ({
    rarity: RARITY_OPTIONS.find((o) => o.value === item?.rarity)?.label,
    advantageGrants: item?.modifiers,
    requiresAttunement: item?.requiresAttunement,
    attuned: item?.attuned,
    // A consumable without charges counts its quantity as its uses, already shown as Max Uses
    quantity: item && (item.type !== "consumable" || hasChargesTracking(item)) ? item.quantity : undefined,
  })

  // A custom action, bonus action, reaction or other ability, edited in this module's own form
  const renderCustomAction = (action: Attack, hookKind: string, onUsesChange: (v: number) => void, onEdit: () => void, reorder?: ActionCardReorder) => (
    <ActionCard
      data-test={`action-card-${hookKind}-${action.id}`}
      name={action.name}
      badgeLabel={ACTION_TYPE_LABEL[action.type] ?? action.type}
      trigger={action.trigger}
      {...attackSaveBadges(action)}
      range={action.range}
      damage={action.damage}
      damageType={action.damageType}
      damageRecurring={action.damageRecurring}
      gain={action.gain}
      gainType={action.gainType}
      gainRecurring={action.gainRecurring}
      highlights={action.highlights}
      description={action.description}
      uses={action.uses ?? 0}
      maxUses={action.maxUses ?? 0}
      rechargeOn={action.rechargeOn}
      onUsesChange={onUsesChange}
      onEdit={onEdit}
      reorder={reorder}
    />
  )

  const equipmentById = (id: string) => (props.character.equipment ?? []).find((item) => item.id === id) ?? null
  const handleSaveSpell = (saved: Spell) => {
    props.onUpdate(withSpells(props.character, safeSpells().map((s) => (s.id === saved.id ? saved : s))))
    setEditingSpell(null)
  }
  const handleSaveFeature = (saved: Feature) => {
    props.onUpdate(withFeatureSaved(props.character, saved))
    setEditingFeature(null)
  }
  const handleSaveItem = (saved: Equipment) => {
    props.onUpdate({ ...props.character, equipment: (props.character.equipment ?? []).map((item) => (item.id === saved.id ? saved : item)) })
    setEditingItem(null)
  }

  const renderWeapon = (w: ReturnType<typeof getEquippedWeaponAttacks>[number], reorder?: ActionCardReorder) => {
    const item = equipmentById(w.itemId)
    // A weapon also used as an action is this one card (see actionEntries), which tracks its uses too
    const asAction = item?.actionKind === 'action' ? item : null
    return (
      <ActionCard
        data-test={`action-card-${w.id}`}
        name={w.name}
        badgeLabel="Weapon"
        {...itemDetails(item)}
        attackBonus={w.attackBonus}
        attackBonusTooltip={w.attackBonusTooltip}
        attackAdvantage={item ? getWeaponAttackAdvantage(props.character, item) : undefined}
        range={w.range}
        damage={w.damage}
        damageTooltip={w.damageTooltip}
        damageType={w.damageType}
        damageRecurring={w.damageRecurring}
        highlights={w.highlights}
        description={w.description}
        pipIcon={asAction ? Backpack : undefined}
        uses={asAction ? effectiveEquipmentUses(asAction) : undefined}
        maxUses={asAction ? effectiveEquipmentMaxUses(asAction) : undefined}
        rechargeOn={asAction?.rechargeOn}
        onUsesChange={asAction ? (v) => handleEquipmentUsesChange(asAction.id, v) : undefined}
        onEdit={() => setEditingItem(equipmentById(w.itemId))}
        reorder={reorder}
      />
    )
  }

  // Each section's cards in their default order: weapons, spells, features, items, then custom ones
  const spellEntries = (spells: Spell[], section: 'action' | 'bonus' | 'reaction'): SectionEntry[] =>
    spells.map((spell) => ({ key: actionCardKey('spell', spell.id), name: spell.name, value: spell, render: (r) => renderSpell(spell, section, r) }))
  const featureEntries = (features: Feature[]): SectionEntry[] =>
    features.map((feature) => ({ key: actionCardKey('feature', feature.id), name: feature.name, value: feature, render: (r) => renderFeature(feature, r) }))
  const itemEntries = (items: Equipment[]): SectionEntry[] =>
    items.map((item) => ({ key: actionCardKey('item', item.id), name: item.name, value: item, render: (r) => renderEquipmentAction(item, r) }))
  const customEntries = (actions: Attack[], hookKind: string, onUsesChange: (id: string, v: number) => void, onEdit: (action: Attack) => void): SectionEntry[] =>
    actions.map((action) => ({
      key: actionCardKey('custom', action.id),
      name: action.name,
      value: action,
      render: (r) => renderCustomAction(action, hookKind, (v) => onUsesChange(action.id, v), () => onEdit(action), r),
    }))

  const actionEntries = createMemo((): SectionEntry[] => [
    ...equippedWeaponAttacks().map((w): SectionEntry => ({ key: actionCardKey('weapon', w.itemId), name: w.name, value: w, render: (r) => renderWeapon(w, r) })),
    ...spellEntries(attackSpells(), 'action'),
    ...featureEntries(featuresByKind().actions),
    // An equipped weapon used as an action already has its weapon card
    ...itemEntries(equipmentByKind().actions.filter((item) => !equippedWeaponAttacks().some((w) => w.itemId === item.id))),
    ...customEntries(edit.merged().attacks || [], "attack", handleAttackUsesChange, openEditAction),
  ])
  const bonusActionEntries = createMemo((): SectionEntry[] => [
    ...spellEntries(bonusActionSpells(), 'bonus'),
    ...featureEntries(featuresByKind().bonuses),
    ...itemEntries(equipmentByKind().bonuses),
    ...customEntries(edit.merged().bonusActions || [], "bonus", handleBonusActionUsesChange, openEditBonusAction),
  ])
  const reactionEntries = createMemo((): SectionEntry[] => [
    ...spellEntries(reactionSpells(), 'reaction'),
    ...featureEntries(featuresByKind().reactions),
    ...itemEntries(equipmentByKind().reactions),
    ...customEntries(edit.merged().reactions || [], "reaction", handleReactionUsesChange, openEditReaction),
  ])
  const otherEntries = createMemo((): SectionEntry[] => [
    ...featureEntries(featuresByKind().others),
    ...itemEntries(equipmentByKind().others),
    ...customEntries(edit.merged().otherActions || [], "other", handleOtherUsesChange, openEditOther),
  ])

  const sectionBody = (section: ActionSectionKey, entries: () => SectionEntry[], moreTitle: string, emptyText: string) => (
    <Show when={entries().length > 0} fallback={<div class="text-center py-4 text-muted-foreground text-sm">{emptyText}</div>}>
      <ActionSectionBody
        section={section}
        entries={entries()}
        layout={edit.merged().actionLayout?.[section]}
        editing={edit.isEditing()}
        moreTitle={moreTitle}
        moreOpen={openMore().has(section)}
        onMoreOpenChange={(open) => toggleMore(section, open)}
        onLayoutChange={(layout) => setSectionLayout(section, layout)}
      />
    </Show>
  )

  return (
    <EditableModule data-test="actions-module"
      data-sem="actions-module"
      icon={<Sword class="h-5 w-5 text-primary" aria-hidden="true" />}
      title="Actions & Attacks"
      isEditing={edit.isEditing()}
      onEdit={edit.start}
      onSave={edit.save}
      onSaveKeepEditing={edit.commit}
      onCancel={edit.cancel}
      contentClass="space-y-6"
    >
        <div class="my-4">
          <SpellSlotTracker slots={spellSlots()} onToggle={updateSpellSlotUsed} />
        </div>

        {/* Actions */}
        <Collapsible open={expandedSections().has('actions')} onOpenChange={(open: boolean) => toggleSection('actions', open)}>
          <div class="flex items-center justify-between pr-1">
            <CollapsibleTrigger class={cn("flex flex-1 items-center gap-2 p-3 rounded-md transition-colors text-left", HOVER_ACCENT)}>
              <Target class="h-5 w-5 text-primary" aria-hidden="true" />
              <span class="text-lg font-semibold">Actions</span>
              <Chip variant="secondary">{actionEntries().length}</Chip>
              <CollapsibleChevron class="ml-auto" />
            </CollapsibleTrigger>
            <Show when={!isReadOnly && edit.isEditing()}>
              <Button data-test="add-action-button" variant="outline" size="sm" class="gap-1 h-7 ml-2" onClick={openAddAction}>
                <Plus class="h-3 w-3" aria-hidden="true" />
                Add Action
              </Button>
            </Show>
          </div>
          <CollapsibleContent class="mt-2">
            {sectionBody('action', actionEntries, "More actions", "No actions added yet.")}
          </CollapsibleContent>
        </Collapsible>

        {/* Bonus Actions */}
        <Collapsible open={expandedSections().has('bonus-actions')} onOpenChange={(open: boolean) => toggleSection('bonus-actions', open)}>
          <div class="flex items-center justify-between pr-1">
            <CollapsibleTrigger class={cn("flex flex-1 items-center gap-2 p-3 rounded-md transition-colors text-left", HOVER_ACCENT)}>
              <Clock class="h-5 w-5 text-primary" aria-hidden="true" />
              <span class="text-lg font-semibold">Bonus Actions</span>
              <Chip variant="secondary">{bonusActionEntries().length}</Chip>
              <CollapsibleChevron class="ml-auto" />
            </CollapsibleTrigger>
            <Show when={!isReadOnly && edit.isEditing()}>
              <Button data-test="add-bonus-action-button" variant="outline" size="sm" class="gap-1 h-7 ml-2" onClick={openAddBonusAction}>
                <Plus class="h-3 w-3" aria-hidden="true" />
                Add Bonus Action
              </Button>
            </Show>
          </div>
          <CollapsibleContent class="mt-2">
            {sectionBody('bonus-action', bonusActionEntries, "More bonus actions", "No bonus actions added yet.")}
          </CollapsibleContent>
        </Collapsible>

        {/* Reactions */}
        <Collapsible open={expandedSections().has('reactions')} onOpenChange={(open: boolean) => toggleSection('reactions', open)}>
          <div class="flex items-center justify-between pr-1">
            <CollapsibleTrigger class={cn("flex flex-1 items-center gap-2 p-3 rounded-md transition-colors text-left", HOVER_ACCENT)}>
              <Shield class="h-5 w-5 text-primary" aria-hidden="true" />
              <span class="text-lg font-semibold">Reactions</span>
              <Chip variant="secondary">{reactionEntries().length}</Chip>
              <CollapsibleChevron class="ml-auto" />
            </CollapsibleTrigger>
            <Show when={!isReadOnly && edit.isEditing()}>
              <Button data-test="add-reaction-button" variant="outline" size="sm" class="gap-1 h-7 ml-2" onClick={openAddReaction}>
                <Plus class="h-3 w-3" aria-hidden="true" />
                Add Reaction
              </Button>
            </Show>
          </div>
          <CollapsibleContent class="mt-2">
            {sectionBody('reaction', reactionEntries, "More reactions", "No reactions added yet.")}
          </CollapsibleContent>
        </Collapsible>

        {/* Other */}
        <Collapsible open={expandedSections().has('other')} onOpenChange={(open: boolean) => toggleSection('other', open)}>
          <div class="flex items-center justify-between pr-1">
            <CollapsibleTrigger class={cn("flex flex-1 items-center gap-2 p-3 rounded-md transition-colors text-left", HOVER_ACCENT)}>
              <Sparkles class="h-5 w-5 text-primary" aria-hidden="true" />
              <span class="text-lg font-semibold">Other</span>
              <Chip variant="secondary">{otherEntries().length}</Chip>
              <CollapsibleChevron class="ml-auto" />
            </CollapsibleTrigger>
            <Show when={!isReadOnly && edit.isEditing()}>
              <Button data-test="add-other-button" variant="outline" size="sm" class="gap-1 h-7 ml-2" onClick={openAddOther}>
                <Plus class="h-3 w-3" aria-hidden="true" />
                Add Other
              </Button>
            </Show>
          </div>
          <CollapsibleContent class="mt-2">
            {sectionBody('other', otherEntries, "More other abilities", "No other abilities added yet.")}
          </CollapsibleContent>
        </Collapsible>

      <Modal open={isActionModalOpen()} onOpenChange={(open) => { if (!open) closeActionModal() }}>
        <ModalContent class="max-w-md">
          <ModalHeader><ModalTitle>{editingAttack() ? "Edit Action" : "Add Custom Action"}</ModalTitle></ModalHeader>
          <ActionForm kind="action" initialData={editingAttack() ?? undefined} onSubmit={handleSaveAction} onDelete={editingAttack() ? handleDeleteAttack : undefined} onCancel={closeActionModal} />
        </ModalContent>
      </Modal>

      <Modal open={isBonusActionModalOpen()} onOpenChange={(open) => { if (!open) closeBonusActionModal() }}>
        <ModalContent class="max-w-md">
          <ModalHeader><ModalTitle>{editingBonusAction() ? "Edit Bonus Action" : "Add Custom Bonus Action"}</ModalTitle></ModalHeader>
          <ActionForm kind="bonus-action" initialData={editingBonusAction() ?? undefined} onSubmit={handleSaveBonusAction} onDelete={editingBonusAction() ? handleDeleteBonusAction : undefined} onCancel={closeBonusActionModal} />
        </ModalContent>
      </Modal>

      <Modal open={isReactionModalOpen()} onOpenChange={(open) => { if (!open) closeReactionModal() }}>
        <ModalContent class="max-w-md">
          <ModalHeader><ModalTitle>{editingReaction() ? "Edit Reaction" : "Add Custom Reaction"}</ModalTitle></ModalHeader>
          <ActionForm kind="reaction" initialData={editingReaction() ?? undefined} onSubmit={handleSaveReaction} onDelete={editingReaction() ? handleDeleteReaction : undefined} onCancel={closeReactionModal} />
        </ModalContent>
      </Modal>

      <Modal open={isOtherModalOpen()} onOpenChange={(open) => { if (!open) closeOtherModal() }}>
        <ModalContent class="max-w-md">
          <ModalHeader><ModalTitle>{editingOther() ? "Edit Other Ability" : "Add Other Ability"}</ModalTitle></ModalHeader>
          <ActionForm kind="other" initialData={editingOther() ?? undefined} onSubmit={handleSaveOther} onDelete={editingOther() ? handleDeleteOther : undefined} onCancel={closeOtherModal} />
        </ModalContent>
      </Modal>

      {/* Opened by a spell, feature or item card's Edit button: the same form its own module uses */}
      <SpellEditModal
        open={editingSpell() != null}
        spell={editingSpell()}
        grantSources={editingSpell() ? grantSources().get(editingSpell()!.id) ?? [] : []}
        onSave={handleSaveSpell}
        onCancel={() => setEditingSpell(null)}
      />
      <FeatureEditModal
        open={editingFeature() != null}
        kind={editingFeature()?.source ?? 'class-feature'}
        feature={editingFeature()}
        characterLevel={props.character.level ?? 1}
        proficiencyBonus={getEffectiveProficiencyBonus(props.character)}
        spells={props.character.spells ?? []}
        onSave={handleSaveFeature}
        onCancel={() => setEditingFeature(null)}
      />
      <EquipmentItemModal
        spells={props.character.spells ?? []}
        open={editingItem() != null}
        editingItem={editingItem()}
        onSave={handleSaveItem}
        onCancel={() => setEditingItem(null)}
      />
    </EditableModule>
  )
}
