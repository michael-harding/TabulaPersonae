import { Show, For, children, createMemo, type JSX } from "solid-js"
import ShieldIcon from "lucide-solid/icons/shield"
import Zap from "lucide-solid/icons/zap"
import Sword from "lucide-solid/icons/sword"
import Heart from "lucide-solid/icons/heart"

import type { AdvantageKind, Character } from "@/lib/character-types"
import { getEffectiveSpellSaveDC, getEffectiveSpellAttackBonus, getEffectiveSpellAttackTooltip, getEffectiveSpellSaveDCTooltip, formatModifier, getEffectiveValue, getEffectiveSpellcastingAbility, displayedConditions, activeEffects, advantageKinds, combatAdvantageKey, combatAdvantageLabel, getInitiativeAdvantage, getSpellAttackAdvantage, withAdvantageLabel, withAdvantageTooltip } from "@/lib/character-utils"
import { AdvantageBadges } from "@/components/ui/advantage-badge"
import { Tooltip } from "@/components/ui/tooltip"
import { useHpDisplay } from "@/hooks/use-hp-display"
import { cn, SPELL_EFFECT_COLOR, TEMP_HP_COLOR } from "@/lib/utils"

/**
 * Where the menu button floats on pages without a stats bar: exactly where the stats bar holds it
 * (below the 6px HP strip and the row's 6px padding, inside its 16px side padding), so the button
 * is in the same place on every page. Keep it in step with the layout below.
 */
export const MENU_BUTTON_FLOATING = "fixed left-4 top-3 z-40"

// The status pills: spells and features in effect, advantage and disadvantage, and conditions
const PILL = "inline-flex items-center px-1.5 py-0.5 text-xs font-medium rounded-full"
// A pill ending in A and D badges: the badges sit closer to its edge than text would
const PILL_WITH_BADGES = "gap-1 pr-0.5"

/** The A and D badges at a pill's right, each named for a screen reader. */
function PillAdvantageBadges(props: { kinds: AdvantageKind[]; pillTest: string }) {
  return (
    <>
      <span class="sr-only">{withAdvantageLabel("", props.kinds)}</span>
      <AdvantageBadges kinds={props.kinds} data-test={props.pillTest} />
    </>
  )
}

interface StatsBarProps {
  character: Character
  /** The menu button, at the bar's left. The public sheet has none. */
  menu?: JSX.Element
}

export function StatsBar(props: StatsBarProps) {
  const { currentHp, maxHp, tempHp, hpPercentage, hpColor, tempHpWidth, tempHpLeft } = useHpDisplay(() => props.character)

  const ac = createMemo(() => getEffectiveValue(props.character, "armorClass"))
  const initiative = createMemo(() => getEffectiveValue(props.character, "initiative"))
  const hasSpellcasting = createMemo(() => !!getEffectiveSpellcastingAbility(props.character))
  const spellSaveDC = createMemo(() => getEffectiveSpellSaveDC(props.character))
  const hitBonus = createMemo(() => getEffectiveSpellAttackBonus(props.character))
  const initiativeAdvantage = createMemo(() => getInitiativeAdvantage(props.character))
  const spellAttackAdvantage = createMemo(() => getSpellAttackAdvantage(props.character))
  const spellTooltip = createMemo(() =>
    `Spell Hit: ${withAdvantageTooltip(getEffectiveSpellAttackTooltip(props.character), spellAttackAdvantage())} · DC: ${getEffectiveSpellSaveDCTooltip(props.character)}`
  )
  const conditions = createMemo(() => displayedConditions(props.character))
  const effects = createMemo(() => activeEffects(props.character))
  const combatAdvantages = () => props.character.combatAdvantages ?? []
  // Resolved once: a JSX prop is a getter that builds a new instance of the menu on every read, and
  // the bar needs it in three places
  const menu = children(() => props.menu)

  const initiativeValue = () => (
    <div class="flex items-center gap-1 shrink-0">
      <Zap class="h-3.5 w-3.5 text-primary" aria-hidden="true" />
      <span class="text-xs text-muted-foreground">Init</span>
      <span class="text-sm font-bold">{formatModifier(initiative())}</span>
      <AdvantageBadges kinds={initiativeAdvantage().kinds} data-test="stats-bar-initiative" />
    </div>
  )

  return (
    <div data-sem="stats-bar" data-test="stats-bar" class="sticky top-0 z-50 backdrop-blur contrast-more:bg-background border-b">
      {/* HP progress bar */}
      <div class="relative h-1.5 w-full overflow-hidden">
        <div
          class={`absolute left-0 top-0 h-full transition-all duration-300 ${hpColor()}`}
          style={{ width: `${hpPercentage()}%` }}
        />
        <Show when={tempHp() > 0}>
          <div
            class={`absolute top-0 h-full ${TEMP_HP_COLOR.bar} transition-all duration-300`}
            style={{ left: `${tempHpLeft()}%`, width: `${tempHpWidth()}%` }}
          />
        </Show>
      </div>

      {/* Stats row. With the menu, at least as tall as the button's 44px target, which stays at the
          top as conditions and spells wrap the row onto more lines. */}
      <div class={cn("flex items-center gap-4 px-4", menu() ? "min-h-11 py-1.5" : "py-2")}>
        <Show when={menu()}>
          <div class="shrink-0 self-start">{menu()}</div>
        </Show>
        <div class="flex min-w-0 flex-1 items-center justify-between gap-4">
          {/* Left: combat stats + conditions */}
          <div class="flex items-center gap-3 flex-wrap min-w-0">
            {/* AC */}
            <div class="flex items-center gap-1 shrink-0">
              <ShieldIcon class="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span class="text-xs text-muted-foreground">AC</span>
              <span class="text-sm font-bold">{ac()}</span>
            </div>

            <div class="w-px h-4 bg-border shrink-0" />

            {/* Initiative: a tooltip only to say what gives advantage or disadvantage on it */}
            <Show when={initiativeAdvantage().tooltip} fallback={initiativeValue()}>
              {(tooltip) => (
                <Tooltip content={tooltip()} triggerFocusable triggerLabel={withAdvantageLabel(`Initiative ${formatModifier(initiative())}`, initiativeAdvantage().kinds)}>
                  {initiativeValue()}
                </Tooltip>
              )}
            </Show>

            {/* Hit/DC — only if spellcasting ability set */}
            <Show when={hasSpellcasting()}>
              <div class="w-px h-4 bg-border shrink-0" />
              <Tooltip content={spellTooltip()} triggerFocusable triggerLabel={`${withAdvantageLabel(`Spell Hit ${formatModifier(hitBonus())}`, spellAttackAdvantage().kinds)}, Spell Save DC ${spellSaveDC()}`}>
                <div class="flex items-center gap-1 shrink-0">
                  <Sword class="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span class="text-sm font-bold">{formatModifier(hitBonus())}</span>
                  <span class="text-xs text-muted-foreground">Hit</span>
                  <AdvantageBadges kinds={spellAttackAdvantage().kinds} data-test="stats-bar-spell-hit" />
                  <span class="text-xs text-muted-foreground mx-0.5">/</span>
                  <span class="text-sm font-bold">DC {spellSaveDC()}</span>
                </div>
              </Tooltip>
            </Show>

            {/* Spells and features in effect, then advantage and disadvantage added in combat, then conditions */}
            <Show when={effects().length > 0 || combatAdvantages().length > 0 || conditions().length > 0}>
              <div class="w-px h-4 bg-border shrink-0" />
              <div class="flex items-center gap-1.5 flex-wrap">
                <For each={effects()}>
                  {(effect) => {
                    const kinds = () => advantageKinds(effect)
                    const pillTest = () => `status-${effect.concentration ? "concentration" : "duration"}-${effect.id}`
                    return (
                      // Solid while concentrating, outlined otherwise; the hidden lead-in says which to a screen reader
                      <span
                        data-test={pillTest()}
                        class={cn(PILL, effect.concentration ? SPELL_EFFECT_COLOR.concentration : SPELL_EFFECT_COLOR.duration, kinds().length > 0 && PILL_WITH_BADGES)}
                      >
                        <span class="sr-only">{effect.concentration ? "Concentrating on " : "Active: "}</span>
                        {effect.name}
                        <PillAdvantageBadges kinds={kinds()} pillTest={pillTest()} />
                      </span>
                    )
                  }}
                </For>
                <For each={combatAdvantages()}>
                  {(entry) => {
                    const pillTest = () => `status-${entry.kind}-${combatAdvantageKey(entry)}`
                    return (
                      <span data-test={pillTest()} class={cn(PILL, SPELL_EFFECT_COLOR.duration, PILL_WITH_BADGES)}>
                        {combatAdvantageLabel(entry)}
                        <PillAdvantageBadges kinds={[entry.kind]} pillTest={pillTest()} />
                      </span>
                    )
                  }}
                </For>
                <For each={conditions()}>
                  {(condition) => (
                    <span class={cn(PILL, "bg-destructive text-destructive-foreground")}>
                      {condition}
                    </span>
                  )}
                </For>
              </div>
            </Show>
          </div>

          {/* Right: HP */}
          <div class="flex items-center gap-1.5 shrink-0">
            <Heart class="h-3.5 w-3.5 text-destructive shrink-0" aria-hidden="true" />
            <span class="text-sm font-bold whitespace-nowrap">
              <span data-test="current-hp">{currentHp()}</span>
              <Show when={tempHp() > 0}>
                <span data-test="temp-hp" class="text-secondary dark:text-blue-300">+{tempHp()}</span>
              </Show>
              <span class="text-muted-foreground font-normal">/{maxHp()}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
