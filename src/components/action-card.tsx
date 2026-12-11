import { createEffect, createSignal, For, on, onCleanup, Show, type JSX } from "solid-js"
import { Dynamic } from "solid-js/web"
import RefreshCw from "lucide-solid/icons/refresh-cw"
import WandSparkles from "lucide-solid/icons/wand-sparkles"
import X from "lucide-solid/icons/x"
import Zap from "lucide-solid/icons/zap"

import { useReadOnly } from "@/lib/read-only-context"
import { Chip } from "@/components/ui/chip"
import { Button } from "@/components/ui/button"
import { StatBadge, StatBadgeGroup } from "@/components/ui/stat-badge"
import { PipTracker, type PipIcon } from "@/components/ui/pip-tracker"
import { StepperInput } from "@/components/ui/stepper-input"
import { Popover, PopoverTrigger, PopoverContent, PopoverTitle } from "@/components/ui/popover"
import { Select, SelectContent, SelectTrigger, SelectValue, type SelectOption } from "@/components/ui/select"
import { MarkdownContent } from "@/components/ui/markdown-content"
import type { AdvantageGrants, AdvantageKind, ItemRollTarget } from "@/lib/character-types"
import { formatModifier, ordinal, remainingUses, lastingDurationLabel, spentFromRemaining, TEMP_HP_GAIN_TYPE, RECHARGE_ON_LABELS, advantageTargetLabel, advantageTargets, type SourcedRollAdvantage } from "@/lib/character-utils"
import { scaleDiceExpression } from "@/lib/dice"
import { cn, TOUCH_TARGET_BOX } from "@/lib/utils"

export function ActionCardList(props: { children: JSX.Element }) {
  return (
    // role="list" because Safari drops a <ul>'s list semantics once its bullets are styled away
    <ul role="list" class="grid grid-cols-2 gap-3 md:grid-cols-4">
      {props.children}
    </ul>
  )
}

export const CAST_FEEDBACK_MS = 1000

type ControlsLocation = "card" | "expanded"
const CONTROLS_LOCATIONS: readonly ControlsLocation[] = ["card", "expanded"]
const controlsLocation = (inExpanded: boolean): ControlsLocation => (inExpanded ? "expanded" : "card")

export interface CastPaymentOption {
  id: string
  level: number
  available: boolean
  /** Absent for a slot. */
  free?: {
    sourceName: string
    /** 1 for a feature, the charges per cast for an item (0 spends none). */
    cost: number
    /** Absent when the casts aren't counted. */
    remaining?: number
    total?: number
  }
}

const isSlotAt = (option: CastPaymentOption, level: number) => !option.free && option.level === level

/** Prefers a free cast, since a slot is the scarcer resource. */
export function defaultCastOption(options: readonly CastPaymentOption[], spellLevel: number): CastPaymentOption | undefined {
  return options.find((option) => option.free && option.available)
    ?? options.find((option) => isSlotAt(option, spellLevel))
    ?? options[0]
}

function freeCastCount(free: NonNullable<CastPaymentOption["free"]>): string | undefined {
  return free.remaining != null ? `(${free.remaining}/${free.total})` : undefined
}

const INTERACTIVE_SELECTOR = 'button, a, input, select, textarea, label, [tabindex]:not([tabindex="-1"]), [role="button"], [role="option"], [role="listbox"]'

export interface ActionCardProps {
  "data-test": string
  name: string
  badgeLabel?: string

  spellLevel?: number
  spellSchool?: string
  concentration?: boolean
  duration?: string
  ritual?: boolean
  castingTime?: string
  components?: string
  atHigherLevel?: string
  grantedBy?: string[]

  gainedAtLevel?: number

  rarityLabel?: string
  requiresAttunement?: boolean
  attuned?: boolean
  quantity?: number

  attackBonus?: number
  attackBonusTooltip?: string
  attackAdvantage?: SourcedRollAdvantage
  advantageGrants?: AdvantageGrants<ItemRollTarget>
  range?: string
  attackSave?: string
  attackSaveDC?: number
  attackSaveTooltip?: string
  trigger?: string

  damage?: string
  damageTooltip?: string
  damageType?: string
  damageRecurring?: boolean
  gain?: string
  gainType?: string
  gainRecurring?: boolean
  damagePerSlotLevel?: string
  gainPerSlotLevel?: string

  highlights?: string
  description?: string

  spentUses?: number
  maxUses?: number
  rechargeOn?: "short-rest" | "long-rest"
  onUsesChange?: (v: number) => void
  pipIcon?: PipIcon

  activation?: "cast" | "use"
  castable?: () => boolean
  /** The option is undefined for an entry with none (a cantrip, or a feature). */
  onCast?: (option: CastPaymentOption | undefined) => void
  /**
   * Free casts first, then slots from the spell's own level up. A feature that spends another's uses has that
   * one as its only option.
   */
  castOptions?: () => CastPaymentOption[]
  inEffect?: boolean
  onEnd?: () => void

  onEdit?: () => void

  reorder?: ActionCardReorder
}

export interface ActionCardReorder {
  ref: (el: HTMLElement) => void
  style: () => JSX.CSSProperties | undefined
  isDragging: () => boolean
  onPointerDown: (e: PointerEvent) => void
  controls: () => JSX.Element
}

export function ActionCard(props: ActionCardProps) {
  const isReadOnly = useReadOnly()
  const [expanded, setExpanded] = createSignal(false)
  const [cardWidth, setCardWidth] = createSignal(0)
  // undefined means the default option. Every cast resets to it, so a scarcer slot is only ever spent
  // when chosen for that cast
  const [chosenOptionId, setChosenOptionId] = createSignal<string>()
  const [justCast, setJustCast] = createSignal(false)
  let castTimer: ReturnType<typeof setTimeout> | undefined
  onCleanup(() => clearTimeout(castTimer))
  let cardRef!: HTMLLIElement
  let nameButtonRef: HTMLButtonElement | undefined
  let expandedRef: HTMLDivElement | undefined

  const hook = (part: string, inExpanded: boolean) => `${props["data-test"]}${inExpanded ? "-expanded" : ""}-${part}`

  const spellLevelLabel = () => {
    if (props.spellLevel == null) return null
    return props.spellLevel === 0 ? "Cantrip" : ordinal(props.spellLevel)
  }
  const badgeText = () => spellLevelLabel() ?? props.badgeLabel

  const durationLabel = () => lastingDurationLabel(props.duration)
  const activation = () => props.activation ?? "cast"
  const activationLabel = () => (activation() === "use" ? "Use" : "Cast")

  const isTempHp = () => props.gainType === TEMP_HP_GAIN_TYPE

  const hasCastButton = () => !!props.onCast && !isReadOnly()
  const hasEndButton = () => hasCastButton() && !!props.inEffect && !!props.onEnd && !justCast()
  // A spell's uses are its slots and free casts, which the cast choices show
  const hasUsesTracker = () => (props.maxUses ?? 0) > 0 && (!props.onCast || activation() === "use")

  const castChoices = () => props.castOptions?.() ?? []
  // The chosen option can stop being offered, e.g. when its source is unequipped
  const selectedOption = () => {
    const choices = castChoices()
    return choices.find((option) => option.id === chosenOptionId()) ?? defaultCastOption(choices, props.spellLevel ?? 0)
  }
  const selectedLevel = () => selectedOption()?.level ?? props.spellLevel ?? 0
  const hasSlotSelect = () => hasCastButton() && castChoices().length > 1
  const canCast = () => castChoices().length > 0 ? !!selectedOption()?.available : !!props.castable?.()
  // The slot select already shows these counts
  const countedFreeCasts = () => hasSlotSelect() ? [] : castChoices().filter((option) => option.free?.remaining != null)
  const cast = () => {
    // So a double tap spends one slot
    if (justCast()) return
    const option = selectedOption()
    // Before onCast, which can put the spell in effect: the end button would otherwise replace the Cast
    // button for an instant, losing its focus
    setJustCast(true)
    props.onCast?.(option)
    setChosenOptionId(undefined)
    castTimer = setTimeout(() => {
      const focused = CONTROLS_LOCATIONS.find((location) => swapButtons[location].cast && document.activeElement === swapButtons[location].cast)
      setJustCast(false)
      if (focused) focusSwapButton(focused)
    }, CAST_FEEDBACK_MS)
  }
  // The Cast and end buttons replace each other, which would drop focus to the page. It moves to the
  // replacement, or to the card's name or the view when that is a Cast button disabled for lack of slots.
  const swapButtons: Record<ControlsLocation, { cast?: HTMLButtonElement; end?: HTMLButtonElement }> = { card: {}, expanded: {} }
  const focusSwapButton = (location: ControlsLocation) => queueMicrotask(() => {
    const { cast, end } = swapButtons[location]
    const target = cast?.isConnected && !cast.disabled ? cast : end?.isConnected ? end : location === "expanded" ? expandedRef : nameButtonRef
    target?.focus()
  })
  const [justEnded, setJustEnded] = createSignal(false)
  createEffect(on(() => props.inEffect, (inEffect) => { if (inEffect) setJustEnded(false) }, { defer: true }))
  const end = (location: ControlsLocation) => {
    setJustEnded(true)
    props.onEnd?.()
    focusSwapButton(location)
  }
  const castStatus = () => (justCast() ? `${props.name} ${activation() === "use" ? "used" : "cast"}` : justEnded() ? `${props.name} ended` : "")

  const castSelectOptions = (): SelectOption[] => castChoices().map((option) => option.free
    ? {
        value: option.id,
        label: option.free.sourceName,
        ...(freeCastCount(option.free) ? { suffix: freeCastCount(option.free) } : {}),
        ...(option.free.cost > 1 ? { detail: `${option.free.cost} charges per cast` } : {}),
        ...(option.available ? {} : { muted: true, srHint: "none left" }),
      }
    : {
        value: option.id,
        label: ordinal(option.level),
        ...(option.available ? { icon: WandSparkles } : { muted: true, srHint: "no slots" }),
      })

  const upcastSteps = () => selectedLevel() - (props.spellLevel ?? 0)
  const scaled = (base: string | undefined, perLevel: string | undefined): { value: string; tooltip: string | undefined } => {
    if (!base || !perLevel || upcastSteps() <= 0) return { value: base ?? "", tooltip: undefined }
    const { value, added } = scaleDiceExpression(base, perLevel, upcastSteps())
    if (!added) return { value: base, tooltip: undefined }
    const tooltip = `${base} (${ordinal(props.spellLevel ?? 0)} Level) + ${added} (Upcast to ${ordinal(selectedLevel())})`
    return { value, tooltip }
  }
  const shownDamage = () => scaled(props.damage, props.damagePerSlotLevel)
  const shownGain = () => scaled(props.gain, props.gainPerSlotLevel)
  const damageText = () => (props.damageType ? `${shownDamage().value} ${props.damageType}` : shownDamage().value)
  const gainText = () => (props.gainType ? `${shownGain().value} ${props.gainType}` : shownGain().value)

  // An approved pointer convenience: the name is the real button, for keyboard and screen reader users
  // (ACCESSIBILITY.md §3)
  const handleCardClick = (e: MouseEvent) => {
    if (props.reorder) return
    // Not target.closest(): a control can remove what was clicked before the click gets here, as a pip does
    // its icon, while the path stays as it was at the click
    if (e.composedPath().some((node) => node instanceof Element && node.matches(INTERACTIVE_SELECTOR))) return
    if (window.getSelection()?.toString()) return
    nameButtonRef?.click()
  }

  // The edit form opens once the expanded view has finished closing and handed focus back to the
  // card's name (see onCloseAutoFocus): opened sooner, that hand-back would pull focus out of the
  // open form, disarming a two-click Delete in it. The form then returns focus to the name.
  let editPending = false
  const openEdit = () => {
    editPending = true
    setExpanded(false)
  }

  const recurring = (show: boolean | undefined) => (
    <Show when={show}>
      <RefreshCw class="ml-0.5 inline-block h-3 w-3 align-[-0.125em]" aria-hidden="true" />
      <span class="sr-only">, recurs each turn</span>
    </Show>
  )

  const statBadges = (inExpanded: boolean) => (
    <Show when={props.attackBonus != null || props.attackSave || props.damage || props.gain}>
      <StatBadgeGroup>
        <Show when={props.attackBonus != null}>
          <StatBadge
            data-test={hook("attack-badge", inExpanded)}
            label="Attack"
            value={formatModifier(props.attackBonus!)}
            tooltip={props.attackBonusTooltip}
            tooltipLabel={`Attack ${formatModifier(props.attackBonus!)}`}
            advantage={props.attackAdvantage}
          />
        </Show>
        <Show when={props.attackSave}>
          <Show
            when={props.attackSaveDC != null}
            fallback={<StatBadge data-test={hook("attack-save-badge", inExpanded)} label="Attack/Save" value={props.attackSave} />}
          >
            <StatBadge
              data-test={hook("attack-save-badge", inExpanded)}
              label={props.attackSave}
              value={`DC ${props.attackSaveDC}`}
              tooltip={props.attackSaveTooltip}
              tooltipLabel={`${props.attackSave} DC ${props.attackSaveDC}`}
            />
          </Show>
        </Show>
        <Show when={props.damage}>
          <StatBadge
            data-test={hook("damage-badge", inExpanded)}
            tone="damage"
            valueFirst
            value={shownDamage().value}
            label={<>{props.damageType || "Damage"}{recurring(props.damageRecurring)}</>}
            tooltip={shownDamage().tooltip ?? props.damageTooltip}
            tooltipLabel={`Damage ${damageText()}`}
          />
        </Show>
        <Show when={props.gain}>
          <StatBadge
            data-test={hook("gain-badge", inExpanded)}
            tone={isTempHp() ? "tempHp" : "gain"}
            valueFirst
            value={shownGain().value}
            label={<>{props.gainType || "Gain"}{recurring(props.gainRecurring)}</>}
            tooltip={shownGain().tooltip}
            tooltipLabel={`Gain ${gainText()}`}
          />
        </Show>
      </StatBadgeGroup>
    </Show>
  )

  const statusChips = (inExpanded: boolean) => (
    <>
      <Show when={props.concentration}>
        <Chip variant="outline" class="text-xs text-muted-foreground" data-test={hook("concentration-badge", inExpanded)}>
          Concentration
        </Chip>
      </Show>
      <Show when={durationLabel()}>
        <Chip variant="outline" class="max-w-full text-xs text-muted-foreground" data-test={hook("duration-badge", inExpanded)}>
          <span class="truncate">{durationLabel()}</span>
        </Chip>
      </Show>
    </>
  )

  // Not trackers: these uses are spent and restored on the feature or item's own card
  const freeCastChips = (inExpanded: boolean) => (
    <Show when={countedFreeCasts().length > 0}>
      <div class="flex flex-wrap gap-1" data-test={hook("free-casts", inExpanded)}>
        <For each={countedFreeCasts()}>
          {(option) => (
            <Chip variant="outline" class="max-w-full text-xs text-muted-foreground">
              <span class="truncate">
                {option.free!.sourceName} {freeCastCount(option.free!)}
                <span class="sr-only"> {activation() === "use" ? "uses" : option.free!.cost > 1 ? "free charges" : "free casts"} left</span>
              </span>
            </Chip>
          )}
        </For>
      </div>
    </Show>
  )

  const hasStatList = () => !!(props.trigger || props.range)
  const statList = () => (
    <Show when={hasStatList()}>
      <ul class="min-w-24 flex-1 space-y-0.5 text-xs [overflow-wrap:anywhere]">
        <Show when={props.trigger}><li><strong>Trigger:</strong> {props.trigger}</li></Show>
        <Show when={props.range}><li><strong>Range:</strong> {props.range}</li></Show>
      </ul>
    </Show>
  )

  const controls = (inExpanded: boolean) => (
    <>
      <Show when={hasUsesTracker()}>
        <Show
          when={(props.maxUses ?? 0) <= 5}
          fallback={
            <StepperInput data-test={hook("uses-stepper", inExpanded)}
              value={remainingUses(props.spentUses, props.maxUses)}
              min={0}
              max={props.maxUses}
              onChange={(v) => props.onUsesChange!(spentFromRemaining(v, props.maxUses))}
              readOnly={isReadOnly()}
              aria-label={`${props.name} uses remaining`}
            />
          }
        >
          <PipTracker
            data-test={hook("uses", inExpanded)}
            icon={props.pipIcon}
            total={props.maxUses!}
            used={props.spentUses ?? 0}
            onToggle={props.onUsesChange!}
            usedTitle="Charge spent (click to restore)"
            availableTitle="Charge available (click to use)"
            usedLabel="Charge spent"
            availableLabel="Charge available"
            readOnly={isReadOnly()}
          />
        </Show>
      </Show>
      <Show when={hasCastButton()}>
        <div class="flex flex-wrap items-center justify-end gap-1">
          <Show
            when={!hasEndButton()}
            fallback={
              <Button
                variant="outline"
                size="sm"
                class="h-11 w-11 p-0"
                ref={(el) => (swapButtons[controlsLocation(inExpanded)].end = el)}
                data-test={hook("end-button", inExpanded)}
                aria-label={`End ${props.name}`}
                onClick={() => end(controlsLocation(inExpanded))}
              >
                <X class="h-4 w-4" aria-hidden="true" />
              </Button>
            }
          >
          <Show when={hasSlotSelect()}>
            <Select options={castSelectOptions()} value={selectedOption()?.id ?? ""} onValueChange={setChosenOptionId}>
              {/* No visible label: the design gives the select only what Cast spends (ACCESSIBILITY.md §11) */}
              <SelectTrigger class="w-auto shrink-0 gap-1 px-1.5" aria-label={`Cast ${props.name} using`} data-test={hook("slot-select", inExpanded)}>
                <SelectValue labelClass="inline-block max-w-[10ch] truncate align-bottom" />
              </SelectTrigger>
              <SelectContent />
            </Select>
          </Show>
          <Button
            ref={(el) => (swapButtons[controlsLocation(inExpanded)].cast = el)}
            variant={justCast() ? "default" : "outline"}
            size="sm"
            class="h-11 px-3"
            data-test={hook(`${activation()}-button`, inExpanded)}
            aria-label={`${activationLabel()} ${props.name}`}
            // Not disabled during the feedback, even with no slots left: it would show faded
            disabled={!justCast() && !canCast()}
            onClick={cast}
          >
            <span class={justCast() ? "invisible" : undefined}>{activationLabel()}</span>
            <Show when={justCast()}>
              <Dynamic component={activation() === "use" ? Zap : WandSparkles} class="absolute inset-0 m-auto" aria-hidden="true" data-test={hook(`${activation()}-icon`, inExpanded)} />
            </Show>
          </Button>
          </Show>
          {/* Always present, or its changes wouldn't be announced (ACCESSIBILITY.md §12). The card and the
              expanded view each have one, but the open view hides the card's from assistive technology */}
          <span class="sr-only" aria-live="polite" data-test={hook(`${activation()}-status`, inExpanded)}>{castStatus()}</span>
        </div>
      </Show>
    </>
  )

  const hasControls = () => hasUsesTracker() || hasCastButton()

  const attackSources = (kind: AdvantageKind) => (props.attackAdvantage?.sources[kind] ?? []).join(", ")
  const grantedOn = (kind: AdvantageKind) => advantageTargets(props.advantageGrants ?? {}, kind).map(advantageTargetLabel).join(", ")

  const detailRow = (label: string, value: JSX.Element) => <div><span class="font-medium">{label}:</span> {value}</div>

  return (
    <Popover
      open={expanded()}
      onOpenChange={(open) => {
        if (open) setCardWidth(cardRef.offsetWidth)
        setExpanded(open)
      }}
      // Zero height, so the expanded view covers the card, and near the bottom of the screen flips to
      // open upward from the same line
      getAnchorRect={() => {
        const r = cardRef.getBoundingClientRect()
        return { x: r.left, y: r.top, width: r.width, height: 0 }
      }}
      placement="bottom"
      gutter={0}
      overflowPadding={16}
      // Traps focus in the expanded view; Escape or its close button leaves it. Without this, a click
      // outside to close it would also open any card under the pointer.
      modal
    >
      <li
        ref={(el) => {
          cardRef = el
          props.reorder?.ref(el)
        }}
        data-sem="action-card"
        data-test={props["data-test"]}
        style={props.reorder?.style()}
        class={cn(
          "flex flex-col gap-2 rounded-lg border p-3 transition-colors hover:border-primary",
          props.reorder ? "cursor-grab select-none bg-card" : "cursor-pointer",
          props.reorder?.isDragging() && "relative z-10 cursor-grabbing border-primary opacity-80 shadow-lg",
        )}
        onClick={handleCardClick}
        onPointerDown={(e) => props.reorder?.onPointerDown(e)}
      >
        {/* Reversed, so a badge that doesn't fit beside the name wraps above it. That also swaps start and
            end: items-end is the top */}
        <div class="flex flex-wrap-reverse items-end gap-1">
          <Show
            when={!props.reorder}
            fallback={<span class="flex min-h-11 min-w-24 flex-1 items-center font-medium leading-tight [overflow-wrap:anywhere]" data-test={hook("name", false)}>{props.name}</span>}
          >
            <PopoverTrigger
              ref={nameButtonRef}
              class="flex min-h-11 min-w-24 flex-1 items-center rounded text-left font-medium leading-tight [overflow-wrap:anywhere] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              data-test={hook("name", false)}
            >
              {props.name}
            </PopoverTrigger>
          </Show>
          <Show when={badgeText()}>
            <Chip variant="secondary" class="ml-auto shrink-0 text-xs" data-sem="action-type-badge" data-test={hook("type", false)}>{badgeText()}</Chip>
          </Show>
        </div>

        {statBadges(false)}

        <Show when={hasStatList() || props.concentration || durationLabel()}>
          <div class="flex flex-wrap items-start gap-2">
            {statList()}
            <Show when={props.concentration || durationLabel()}>
              <div class={cn("ml-auto flex min-w-0 max-w-full gap-1", hasStatList() ? "flex-col items-end" : "flex-wrap justify-end")}>{statusChips(false)}</div>
            </Show>
          </div>
        </Show>

        {freeCastChips(false)}

        <Show
          when={props.highlights}
          fallback={
            <Show when={props.description}>
              {/* The line clamp doesn't count a table's or code block's lines, so max-h cuts those short. It
                  leaves room for two lines with a paragraph or heading gap between them */}
              {(description) => <MarkdownContent inert text={description()} class="max-h-11 text-xs line-clamp-2" data-test={hook("description", false)} />}
            </Show>
          }
        >
          {(highlights) => <MarkdownContent text={highlights()} class="text-xs" />}
        </Show>

        <Show when={props.atHigherLevel}>
          <div class="text-xs line-clamp-2" data-test={hook("at-higher-level", false)}>
            <span class="font-medium">At Higher Levels:</span> {props.atHigherLevel}
          </div>
        </Show>

        <Show
          when={props.reorder}
          fallback={
            <Show when={hasControls()}>
              <div class="mt-auto flex flex-wrap items-center justify-end gap-2">{controls(false)}</div>
            </Show>
          }
        >
          {(reorder) => (
            // Negative margins so the three 44px controls fit a phone-width card on one row
            <div class="-mx-2 -mb-2 mt-auto flex items-center justify-between" data-test={hook("reorder", false)}>
              {reorder().controls()}
            </div>
          )}
        </Show>
      </li>

      <PopoverContent
        motion="fade"
        data-test={`${props["data-test"]}-expanded`}
        class="max-h-[var(--kb-popper-content-available-height)] w-[min(36rem,calc(100vw-2rem))] origin-[var(--kb-popper-content-transform-origin)] overflow-y-auto border-primary bg-card p-4 text-card-foreground"
        style={{ "min-width": `${cardWidth()}px` }}
        ref={expandedRef}
        // Focuses the view, not its first control: the close button would show a focus ring on every
        // pointer open
        onOpenAutoFocus={(e: Event) => {
          e.preventDefault()
          expandedRef?.focus({ preventScroll: true })
        }}
        onCloseAutoFocus={() => {
          if (!editPending) return
          editPending = false
          const onEdit = props.onEdit
          // After the popover's own focus hand-back, which follows this handler
          if (onEdit) queueMicrotask(onEdit)
        }}
      >
        <div class="space-y-3">
          <div class="flex items-start gap-2">
            <PopoverTitle as="h2" class="min-w-0 flex-1 font-semibold leading-tight">{props.name}</PopoverTitle>
            <Show when={badgeText()}>
              <Chip variant="secondary" class="mt-1 shrink-0 text-xs">{badgeText()}</Chip>
            </Show>
            <button
              type="button"
              class={cn(TOUCH_TARGET_BOX, "-mr-2 -mt-2 rounded-full text-muted-foreground hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring")}
              aria-label={`Close ${props.name}`}
              data-test={hook("close", true)}
              onClick={() => setExpanded(false)}
            >
              <X class="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {statBadges(true)}

          <Show when={props.concentration || durationLabel() || props.ritual}>
            <div class="flex flex-wrap gap-1">
              {statusChips(true)}
              <Show when={props.ritual}><Chip variant="outline" class="text-xs text-muted-foreground">Ritual</Chip></Show>
            </div>
          </Show>

          {freeCastChips(true)}

          <div class="space-y-1 text-xs">
            <Show when={props.spellSchool}>{detailRow("School", props.spellSchool)}</Show>
            <Show when={(props.grantedBy ?? []).length > 0}>{detailRow("Granted By", props.grantedBy!.join(", "))}</Show>
            <Show when={props.gainedAtLevel}>{detailRow("At Level", props.gainedAtLevel)}</Show>
            <Show when={props.rarityLabel}>{detailRow("Rarity", props.rarityLabel)}</Show>
            <Show when={props.requiresAttunement}>{detailRow("Attunement", props.attuned ? "Attuned" : "Required, not attuned")}</Show>
            <Show when={(props.quantity ?? 0) > 1}>{detailRow("Quantity", props.quantity)}</Show>
            <Show when={props.castingTime}>{detailRow("Casting Time", props.castingTime)}</Show>
            <Show when={props.range}>{detailRow("Range", props.range)}</Show>
            <Show when={props.components}>{detailRow("Components", props.components)}</Show>
            <Show when={props.duration}>{detailRow("Duration", props.duration)}</Show>
            <Show when={props.trigger}>{detailRow("Trigger", props.trigger)}</Show>
            <Show when={attackSources("advantage")}>{detailRow("Attack Advantage", attackSources("advantage"))}</Show>
            <Show when={attackSources("disadvantage")}>{detailRow("Attack Disadvantage", attackSources("disadvantage"))}</Show>
            <Show when={grantedOn("advantage")}>{detailRow("Grants Advantage On", grantedOn("advantage"))}</Show>
            <Show when={grantedOn("disadvantage")}>{detailRow("Grants Disadvantage On", grantedOn("disadvantage"))}</Show>
            {/* Only with an amount: the forms keep "recurs" only with one, but older saves may not */}
            <Show when={props.damageRecurring && props.damage}>{detailRow("Damage", `${damageText()}, recurs each turn`)}</Show>
            <Show when={props.gainRecurring && props.gain}>{detailRow("Gain", `${gainText()}, recurs each turn`)}</Show>
            <Show when={(props.maxUses ?? 0) > 0}>{detailRow("Max Uses", props.maxUses)}</Show>
            <Show when={props.rechargeOn}>{detailRow("Recharge On", RECHARGE_ON_LABELS[props.rechargeOn!])}</Show>
          </div>

          <Show when={props.highlights}>
            {(highlights) => <MarkdownContent text={highlights()} class="text-xs" data-test={hook("highlights", true)} />}
          </Show>
          <Show when={props.description}>
            <div class="border-t pt-2">
              <MarkdownContent text={props.description!} class="text-xs leading-relaxed" />
            </div>
          </Show>
          <Show when={props.atHigherLevel}>
            <div class="border-t pt-2 text-xs">
              <span class="font-medium">At Higher Levels:</span> {props.atHigherLevel}
            </div>
          </Show>

          <Show when={hasControls() || (props.onEdit && !isReadOnly())}>
            <div class="flex flex-wrap items-center gap-2 border-t pt-3">
              <Show when={props.onEdit && !isReadOnly()}>
                <Button variant="outline" size="sm" class="h-11 px-4" data-test={hook("edit-button", true)} aria-label={`Edit ${props.name}`} onClick={openEdit}>
                  Edit
                </Button>
              </Show>
              <div class="ml-auto flex flex-wrap items-center justify-end gap-2">{controls(true)}</div>
            </div>
          </Show>
        </div>
      </PopoverContent>
    </Popover>
  )
}
