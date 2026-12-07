import { createSignal, createMemo, For, Show, untrack, type JSX } from "solid-js"
import Sword from "lucide-solid/icons/sword"
import Plus from "lucide-solid/icons/plus"
import Clock from "lucide-solid/icons/clock"
import Target from "lucide-solid/icons/target"
import Shield from "lucide-solid/icons/shield"
import Sparkles from "lucide-solid/icons/sparkles"
import Backpack from "lucide-solid/icons/backpack"

import { createPersistedSetSignal } from "@/lib/persisted-signal"
import type { AttackSaveFields as AttackSaveData, Character, ActionKind, ActionSectionKey, ActionSectionLayout, Equipment, Feature, FeatureKind, Spell, SpellSlotLevel } from "@/lib/character-types"
import { isReactionSpell, getEffectiveSpellSaveDC, getEffectiveSpellAttackBonus, getEffectiveSpellSaveDCTooltip, getEffectiveSpellAttackTooltip, spellSaveLabel, safeFeatures, getEquippedWeaponAttacks, getSpellAttackAdvantage, getEntryAttackAdvantage, getWeaponAttackAdvantage, effectiveMaxUses, remainingUses, effectiveEquipmentMaxUses, effectiveEquipmentUses, hasChargesTracking, FEATURE_KIND_LABELS, activeSpells, isSustained, withSpellActivated, withSpellEnded, activeFeatures, featuresWithLimitedUses, featureUsesSource, hasUseLeft, withFeatureUsed, withFeatureEnded, withSpells, isSpellReady, getSpellSlots, getSpellGrantSources, freeCastSources, canAffordFreeCast, canCastWithSlots, withFreeCastSpent, type SpellGrantSource, withSpentSpellSlots, withFeatureSaved, featureListField, SPELL_SLOT_LEVELS, type SpellSlotState, getEffectiveProficiencyBonus, getEntryAttack, getEntrySave } from "@/lib/character-utils"
import { EditableModule } from "@/components/editable-module"
import { useModuleEdit } from "@/hooks/use-module-edit"
import { Button } from "@/components/ui/button"
import { Chip } from "@/components/ui/chip"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Collapsible, CollapsibleTrigger, CollapsibleContent, CollapsibleChevron } from "@/components/ui/collapsible"
import { SpellSlotTracker } from "@/components/spell-slot-tracker"
import { ActionCard, ActionCardList, type ActionCardReorder, type CastPaymentOption } from "@/components/action-card"
import { SortableGroup, SortableHandle, SortableList, SortableMoveButton, createSortableItem, type SortablePosition } from "@/components/ui/sortable"
import { actionCardKey, earlierPosition, laterPosition, moveCard, resolveLayout, type ActionCardPosition, type ActionKeyLayout } from "@/lib/action-layout"
import { SpellEditModal } from "@/components/spell-edit-modal"
import { FEATURE_FIELD_CONFIG, FeatureEditModal } from "@/components/features-module"
import { EquipmentItemModal, RARITY_OPTIONS } from "@/components/equipment-item-modal"
import { useReadOnly } from "@/lib/read-only-context"
import { cn, HOVER_ACCENT } from "@/lib/utils"

interface ActionsModuleProps {
  character: Character
  onUpdate: (character: Character) => void
}

type AddChoice = FeatureKind | 'spell' | 'item'

interface AddMenuProps {
  kind: ActionKind
  label: string
  onChoose: (choice: AddChoice) => void
  "data-test": string
}

// A spell is listed by its casting time, and none puts it under Other
const SPELL_CASTING_TIMES: Partial<Record<ActionKind, string>> = {
  'action': "1 action",
  'bonus-action': "1 bonus action",
  'reaction': "1 reaction",
}

function AddMenu(props: AddMenuProps) {
  // The form opens once the closing menu has handed focus back to the button, so that the form can return
  // it there: a menu item would be gone by then. Reopening the menu first drops the choice.
  // Null unless the menu is closing on a choice
  let chosen: AddChoice | null = null
  const openChosen = () => {
    const choice = chosen
    const onChoose = props.onChoose
    chosen = null
    // After the menu's own focus hand-back, which follows its onCloseAutoFocus
    if (choice) queueMicrotask(() => onChoose(choice))
  }
  return (
    <DropdownMenu onOpenChange={(open: boolean) => { if (open) chosen = null }}>
      <DropdownMenuTrigger as={Button} data-sem="add-menu" data-test={props["data-test"]} variant="outline" size="sm" class="gap-1 h-7 ml-auto">
        <Plus class="h-3 w-3" aria-hidden="true" />
        {props.label}
      </DropdownMenuTrigger>
      <DropdownMenuContent data-test={`${props["data-test"]}-menu`} onCloseAutoFocus={openChosen}>
        <For each={FEATURE_FIELD_CONFIG}>
          {(section) => (
            <DropdownMenuItem data-test={`${props["data-test"]}-${section.kind}`} onSelect={() => { chosen = section.kind }}>
              <section.icon aria-hidden="true" />
              {section.singular}
            </DropdownMenuItem>
          )}
        </For>
        <Show when={SPELL_CASTING_TIMES[props.kind]}>
          <DropdownMenuItem data-test={`${props["data-test"]}-spell`} onSelect={() => { chosen = 'spell' }}>
            <Sparkles aria-hidden="true" />
            Spell
          </DropdownMenuItem>
        </Show>
        <DropdownMenuItem data-test={`${props["data-test"]}-item`} onSelect={() => { chosen = 'item' }}>
          <Backpack aria-hidden="true" />
          Item
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const freeCastOptionId = (source: Pick<SpellGrantSource, "key">) => `free:${source.key}`

// Each accessor reads the spell's level when called: an edit keeps the same spell object (the store
// reconciles by id), so the card isn't redrawn when the level changes.
function createSpellAccessors(
  spell: Spell,
  spellSlots: () => Record<SpellSlotLevel, SpellSlotState>,
  sources: () => SpellGrantSource[] | undefined,
) {
  const freeOptions = (): CastPaymentOption[] => spell.level === 0 ? [] : freeCastSources(sources()).map((source) => ({
    id: freeCastOptionId(source),
    level: spell.level,
    available: canAffordFreeCast(source.free),
    free: { sourceName: source.shortName, cost: source.free.cost, remaining: source.free.remaining, total: source.free.total },
  }))
  // Any spell of 1st level or higher can be cast with a higher slot, whether or not it gains anything
  const slotOptions = (): CastPaymentOption[] => {
    if (!canCastWithSlots(spell, sources())) return []
    return SPELL_SLOT_LEVELS
      .filter((level) => level === spell.level || (level > spell.level && spellSlots()[level].total > 0))
      .map((level) => {
        const slots = spellSlots()[level]
        return { id: `slot:${level}`, level, available: slots.used < slots.total }
      })
  }
  const castOptions = (): CastPaymentOption[] => [...freeOptions(), ...slotOptions()]
  return { castOptions }
}

const withEntrySaved = <T extends { id: string }>(list: T[], saved: T): T[] =>
  list.some((entry) => entry.id === saved.id) ? list.map((entry) => (entry.id === saved.id ? saved : entry)) : [...list, saved]

type ActionSection = 'actions' | 'bonus-actions' | 'reactions' | 'other'


type ActionsDraft = Pick<Character, 'actionLayout'>

const toDraft = (character: Character): ActionsDraft => ({ actionLayout: character.actionLayout })

interface SectionEntry {
  key: string
  name: string
  /** The card is redrawn when this changes. */
  value: object
  render: (reorder?: ActionCardReorder) => JSX.Element
}

interface ActionSectionBodyProps {
  section: ActionSectionKey
  /** In their default order. */
  entries: SectionEntry[]
  layout: ActionSectionLayout | undefined
  editing: boolean
  moreTitle: string
  moreOpen: boolean
  onMoreOpenChange: (open: boolean) => void
  onLayoutChange: (layout: ActionKeyLayout) => void
}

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

  const listAt = (point: { y: number }) => (divider && point.y > divider.getBoundingClientRect().top ? "more" : "main")
  const onMove = (key: string, to: SortablePosition) => move(key, { list: to.list === "more" ? "more" : "main", index: to.index })
  const [dragging, setDragging] = createSignal<string | null>(null)
  const draggingInMore = () => {
    const key = dragging()
    return key != null && keys().more.includes(key)
  }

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
    // Start and end are of the list the card is in. The other list takes it at the end nearest the divider.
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
  // Null while no form for a new entry is open
  const [adding, setAdding] = createSignal<{ choice: AddChoice; kind: ActionKind } | null>(null)
  // Null when what is being added, if anything, is not a feature
  const addingFeatureKind = (): FeatureKind | null => {
    const choice = adding()?.choice
    return choice == null || choice === 'spell' || choice === 'item' ? null : choice
  }
  const [editingSpell, setEditingSpell] = createSignal<Spell | null>(null)
  const [editingFeature, setEditingFeature] = createSignal<Feature | null>(null)
  const [editingItem, setEditingItem] = createSignal<Equipment | null>(null)
  const [expandedSections, setExpandedSections] = createPersistedSetSignal<ActionSection>(
    () => `dnd-collapsible-actions-${props.character.id}`,
    ['actions', 'bonus-actions', 'reactions', 'other']
  )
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
      if (item.type === 'weapon' && !item.equipped) continue
      if (item.actionKind === 'action')            actions.push(item)
      else if (item.actionKind === 'bonus-action') bonuses.push(item)
      else if (item.actionKind === 'reaction')     reactions.push(item)
      else if (item.actionKind === 'other')        others.push(item)
    }
    return { actions, bonuses, reactions, others }
  })

  const grantSources = createMemo(() => getSpellGrantSources(props.character))
  const spellReady = (spell: Spell) => isSpellReady(spell, grantSources().get(spell.id))

  const attackSpells = createMemo(() => safeSpells().filter((spell) =>
    spellReady(spell) &&
    spell.castingTime.toLowerCase().includes("1 action") &&
    !spell.castingTime.toLowerCase().includes("bonus") &&
    !isReactionSpell(spell)
  ))
  const bonusActionSpells = createMemo(() => safeSpells().filter((spell) =>
    spellReady(spell) && spell.castingTime.toLowerCase().includes("bonus")
  ))
  const reactionSpells = createMemo(() => safeSpells().filter((spell) =>
    spellReady(spell) && isReactionSpell(spell)
  ))

  const spellSlots = createMemo(() => getSpellSlots(props.character))
  const updateSpellSlotUsed = (level: SpellSlotLevel, used: number) => {
    props.onUpdate(withSpentSpellSlots(props.character, level, used))
  }

  // One update: two would each start from the same character, and the second would undo the first
  const castSpell = (spell: Spell, option: CastPaymentOption | undefined) => {
    let spent = props.character
    if (option?.free) {
      const source = freeCastSources(grantSources().get(spell.id)).find((candidate) => freeCastOptionId(candidate) === option.id)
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

  const handleFeatureUsesChange = (feature: Feature, v: number) => {
    const field = featureListField(feature.source)
    props.onUpdate({
      ...props.character,
      [field]: safeFeatures(props.character[field]).map(f => f.id === feature.id ? { ...f, spentUses: v } : f),
    })
  }
  const handleEquipmentUsesChange = (id: string, v: number) => {
    props.onUpdate({
      ...props.character,
      equipment: (props.character.equipment || []).map((item) => {
        if (item.id !== id) return item
        const clamped = Math.max(0, Math.min(v, effectiveEquipmentMaxUses(item)))
        return hasChargesTracking(item) ? { ...item, spentCharges: clamped } : { ...item, consumedUses: clamped }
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
        trigger={section === 'reaction' ? spell.trigger : undefined}
        attackBonus={spell.attackRoll ? spellAttackBonus() : undefined}
        attackBonusTooltip={spell.attackRoll ? spellAttackTooltip() : undefined}
        attackAdvantage={spell.attackRoll ? spellAttackAdvantage() : undefined}
        advantageGrants={spell}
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
        damagePerSlotLevel={spell.damagePerSlotLevel}
        gainPerSlotLevel={spell.gainPerSlotLevel}
        highlights={spell.highlights}
        description={spell.description}
        castable={() => spell.level === 0}
        // A cantrip is only cast here when it lasts, to put it in effect
        onCast={spell.level > 0 || isSustained(spell) ? (option) => castSpell(spell, option) : undefined}
        inEffect={activeSpellIds().has(spell.id)}
        onEnd={() => endSpell(spell.id)}
        castOptions={spell.level > 0 ? castOptions : undefined}
        onEdit={() => setEditingSpell(spell)}
        reorder={reorder}
      />
    )
  }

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

  const featureUseOptions = (feature: Feature): CastPaymentOption[] => {
    const source = featureUsesSource(feature, props.character)
    if (!source) return []
    const total = effectiveMaxUses(source, props.character)
    return [{
      id: `uses:${source.id}`,
      level: 0,
      available: hasUseLeft(feature, props.character),
      free: { sourceName: source.name, cost: 1, remaining: Math.max(0, remainingUses(source.spentUses, total)), total },
    }]
  }

  const renderFeature = (feature: Feature, reorder?: ActionCardReorder) => (
    <ActionCard
      data-test={`action-card-feature-${feature.id}`}
      name={feature.name}
      badgeLabel={FEATURE_KIND_LABELS[feature.source] ?? feature.source}
      gainedAtLevel={feature.level}
      trigger={feature.trigger}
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
      spentUses={feature.spentUses ?? 0}
      maxUses={effectiveMaxUses(feature, props.character)}
      rechargeOn={feature.rechargeOn}
      onUsesChange={(v) => handleFeatureUsesChange(feature, v)}
      // A feature is used here to put it in effect or to spend another's uses; otherwise its uses are spent on
      // the tracker
      activation="use"
      onCast={isSustained(feature) || featureUsesSource(feature, props.character) ? () => props.onUpdate(withFeatureUsed(props.character, feature)) : undefined}
      castable={() => hasUseLeft(feature, props.character)}
      castOptions={() => featureUseOptions(feature)}
      inEffect={activeFeatureIds().has(feature.id)}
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
      spentUses={effectiveEquipmentUses(item)}
      maxUses={effectiveEquipmentMaxUses(item)}
      rechargeOn={item.rechargeOn}
      onUsesChange={(v) => handleEquipmentUsesChange(item.id, v)}
      onEdit={() => setEditingItem(item)}
      reorder={reorder}
    />
  )

  const itemDetails = (item: Equipment | null) => ({
    rarityLabel: RARITY_OPTIONS.find((o) => o.value === item?.rarity)?.label,
    advantageGrants: item?.modifiers,
    requiresAttunement: item?.requiresAttunement,
    attuned: item?.attuned,
    // A consumable without charges counts its quantity as its uses, already shown as Max Uses
    quantity: item && (item.type !== "consumable" || hasChargesTracking(item)) ? item.quantity : undefined,
  })

  const equipmentById = (id: string) => (props.character.equipment ?? []).find((item) => item.id === id) ?? null
  // Like the forms opened from a card, these save at once, even while the module is being edited
  const handleSaveSpell = (saved: Spell) => {
    props.onUpdate(withSpells(props.character, withEntrySaved(safeSpells(), saved)))
    setEditingSpell(null)
    setAdding(null)
  }
  const handleSaveFeature = (saved: Feature) => {
    props.onUpdate(withFeatureSaved(props.character, saved))
    setEditingFeature(null)
    setAdding(null)
  }
  const handleSaveItem = (saved: Equipment) => {
    props.onUpdate({ ...props.character, equipment: withEntrySaved(props.character.equipment ?? [], saved) })
    setEditingItem(null)
    setAdding(null)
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
        spentUses={asAction ? effectiveEquipmentUses(asAction) : undefined}
        maxUses={asAction ? effectiveEquipmentMaxUses(asAction) : undefined}
        rechargeOn={asAction?.rechargeOn}
        onUsesChange={asAction ? (v) => handleEquipmentUsesChange(asAction.id, v) : undefined}
        onEdit={() => setEditingItem(equipmentById(w.itemId))}
        reorder={reorder}
      />
    )
  }

  const spellEntries = (spells: Spell[], section: 'action' | 'bonus' | 'reaction'): SectionEntry[] =>
    spells.map((spell) => ({ key: actionCardKey('spell', spell.id), name: spell.name, value: spell, render: (r) => renderSpell(spell, section, r) }))
  const featureEntries = (features: Feature[]): SectionEntry[] =>
    features.map((feature) => ({ key: actionCardKey('feature', feature.id), name: feature.name, value: feature, render: (r) => renderFeature(feature, r) }))
  const itemEntries = (items: Equipment[]): SectionEntry[] =>
    items.map((item) => ({ key: actionCardKey('item', item.id), name: item.name, value: item, render: (r) => renderEquipmentAction(item, r) }))

  const actionEntries = createMemo((): SectionEntry[] => [
    ...equippedWeaponAttacks().map((w): SectionEntry => ({ key: actionCardKey('weapon', w.itemId), name: w.name, value: w, render: (r) => renderWeapon(w, r) })),
    ...spellEntries(attackSpells(), 'action'),
    ...featureEntries(featuresByKind().actions),
    // An equipped weapon used as an action already has its weapon card
    ...itemEntries(equipmentByKind().actions.filter((item) => !equippedWeaponAttacks().some((w) => w.itemId === item.id))),
  ])
  const bonusActionEntries = createMemo((): SectionEntry[] => [
    ...spellEntries(bonusActionSpells(), 'bonus'),
    ...featureEntries(featuresByKind().bonuses),
    ...itemEntries(equipmentByKind().bonuses),
  ])
  const reactionEntries = createMemo((): SectionEntry[] => [
    ...spellEntries(reactionSpells(), 'reaction'),
    ...featureEntries(featuresByKind().reactions),
    ...itemEntries(equipmentByKind().reactions),
  ])
  const otherEntries = createMemo((): SectionEntry[] => [
    ...featureEntries(featuresByKind().others),
    ...itemEntries(equipmentByKind().others),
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
      icon={<Sword class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />}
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

        <Collapsible open={expandedSections().has('actions')} onOpenChange={(open: boolean) => toggleSection('actions', open)}>
          <div class="flex flex-wrap items-center gap-2 pr-1">
            <CollapsibleTrigger class={cn("flex flex-1 items-center gap-2 p-3 rounded-md transition-colors text-left", HOVER_ACCENT)}>
              <Target class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <span class="text-lg font-semibold">Actions</span>
              <Chip variant="secondary">{actionEntries().length}</Chip>
              <CollapsibleChevron class="ml-auto" />
            </CollapsibleTrigger>
            <Show when={!isReadOnly() && edit.isEditing()}>
              <AddMenu data-test="add-action-button" kind="action" label="Add Action" onChoose={(choice) => setAdding({ choice, kind: 'action' })} />
            </Show>
          </div>
          <CollapsibleContent class="mt-2">
            {sectionBody('action', actionEntries, "More actions", "No actions added yet.")}
          </CollapsibleContent>
        </Collapsible>

        <Collapsible open={expandedSections().has('bonus-actions')} onOpenChange={(open: boolean) => toggleSection('bonus-actions', open)}>
          <div class="flex flex-wrap items-center gap-2 pr-1">
            <CollapsibleTrigger class={cn("flex flex-1 items-center gap-2 p-3 rounded-md transition-colors text-left", HOVER_ACCENT)}>
              <Clock class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <span class="text-lg font-semibold">Bonus Actions</span>
              <Chip variant="secondary">{bonusActionEntries().length}</Chip>
              <CollapsibleChevron class="ml-auto" />
            </CollapsibleTrigger>
            <Show when={!isReadOnly() && edit.isEditing()}>
              <AddMenu data-test="add-bonus-action-button" kind="bonus-action" label="Add Bonus Action" onChoose={(choice) => setAdding({ choice, kind: 'bonus-action' })} />
            </Show>
          </div>
          <CollapsibleContent class="mt-2">
            {sectionBody('bonus-action', bonusActionEntries, "More bonus actions", "No bonus actions added yet.")}
          </CollapsibleContent>
        </Collapsible>

        <Collapsible open={expandedSections().has('reactions')} onOpenChange={(open: boolean) => toggleSection('reactions', open)}>
          <div class="flex flex-wrap items-center gap-2 pr-1">
            <CollapsibleTrigger class={cn("flex flex-1 items-center gap-2 p-3 rounded-md transition-colors text-left", HOVER_ACCENT)}>
              <Shield class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <span class="text-lg font-semibold">Reactions</span>
              <Chip variant="secondary">{reactionEntries().length}</Chip>
              <CollapsibleChevron class="ml-auto" />
            </CollapsibleTrigger>
            <Show when={!isReadOnly() && edit.isEditing()}>
              <AddMenu data-test="add-reaction-button" kind="reaction" label="Add Reaction" onChoose={(choice) => setAdding({ choice, kind: 'reaction' })} />
            </Show>
          </div>
          <CollapsibleContent class="mt-2">
            {sectionBody('reaction', reactionEntries, "More reactions", "No reactions added yet.")}
          </CollapsibleContent>
        </Collapsible>

        <Collapsible open={expandedSections().has('other')} onOpenChange={(open: boolean) => toggleSection('other', open)}>
          <div class="flex flex-wrap items-center gap-2 pr-1">
            <CollapsibleTrigger class={cn("flex flex-1 items-center gap-2 p-3 rounded-md transition-colors text-left", HOVER_ACCENT)}>
              <Sparkles class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <span class="text-lg font-semibold">Other</span>
              <Chip variant="secondary">{otherEntries().length}</Chip>
              <CollapsibleChevron class="ml-auto" />
            </CollapsibleTrigger>
            <Show when={!isReadOnly() && edit.isEditing()}>
              <AddMenu data-test="add-other-button" kind="other" label="Add Other" onChoose={(choice) => setAdding({ choice, kind: 'other' })} />
            </Show>
          </div>
          <CollapsibleContent class="mt-2">
            {sectionBody('other', otherEntries, "More other abilities", "No other abilities added yet.")}
          </CollapsibleContent>
        </Collapsible>

      <SpellEditModal
        open={editingSpell() != null || adding()?.choice === 'spell'}
        spell={editingSpell()}
        // Prepared, so that a leveled spell added here is listed here
        initialForm={{ castingTime: SPELL_CASTING_TIMES[adding()?.kind ?? 'action'], prepared: true }}
        grantSources={editingSpell() ? grantSources().get(editingSpell()!.id) ?? [] : []}
        onSave={handleSaveSpell}
        onCancel={() => { setEditingSpell(null); setAdding(null) }}
      />
      <FeatureEditModal
        open={editingFeature() != null || addingFeatureKind() != null}
        kind={editingFeature()?.source ?? addingFeatureKind() ?? 'class-feature'}
        feature={editingFeature()}
        initialActionKind={adding()?.kind}
        characterLevel={props.character.level ?? 1}
        proficiencyBonus={getEffectiveProficiencyBonus(props.character)}
        spells={props.character.spells ?? []}
        limitedUseFeatures={featuresWithLimitedUses(props.character)}
        onSave={handleSaveFeature}
        onCancel={() => { setEditingFeature(null); setAdding(null) }}
      />
      <EquipmentItemModal
        spells={props.character.spells ?? []}
        open={editingItem() != null || adding()?.choice === 'item'}
        editingItem={editingItem()}
        initialActionKind={adding()?.kind}
        onSave={handleSaveItem}
        onCancel={() => { setEditingItem(null); setAdding(null) }}
      />
    </EditableModule>
  )
}
