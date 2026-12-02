import { createMemo, For, Show } from "solid-js"
import Zap from "lucide-solid/icons/zap"

import type { AbilityScores, Character } from "@/lib/character-types"
import { getAbilityModifier, getSavingThrowAdvantage, withAdvantageLabel, withAdvantageTooltip, getEffectiveProficiencyBonus, formatModifier, formatTerm, formatBonusTerm, formatLeadingTerm, getSavingThrowModifier, getEquipmentModifierTotals, getActiveFeatureEffects, getCalculatedAbilityScore, getAbilityScoreBaseMax, ABILITY_ABBREVIATIONS, ABILITY_TITLE_CASE, ABILITY_DISPLAY_NAMES, ABILITY_KEYS } from "@/lib/character-utils"
import { useCalculatedValue } from "@/hooks/use-calculated-value"
import { useModuleEdit } from "@/hooks/use-module-edit"
import { EditableModule } from "@/components/editable-module"
import { NumericInput } from "@/components/ui/numeric-input"
import { AdvantageBadges } from "@/components/ui/advantage-badge"
import { CalculatedValue } from "@/components/ui/calculated-value"
import { Chip } from "@/components/ui/chip"
import { Tooltip } from "@/components/ui/tooltip"
import { Checkbox } from "@/components/ui/checkbox"

interface AbilityScoresModuleProps {
  character: Character
  onUpdate: (character: Character) => void
}

const DEFAULT_SCORES = { strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10, charisma: 10 }
const DEFAULT_SAVES = { strength: false, dexterity: false, constitution: false, intelligence: false, wisdom: false, charisma: false }

// The fields this module's edit form shows (see useModuleEdit for how Save writes them)
const toDraft = (c: Character) => ({
  abilityScores: c.abilityScores || DEFAULT_SCORES,
  savingThrows: c.savingThrows || DEFAULT_SAVES,
  abilityScoreOverrides: c.abilityScoreOverrides ?? {},
  useCalculatedAbilityScores: c.useCalculatedAbilityScores ?? {},
})

type Draft = ReturnType<typeof toDraft>

export function AbilityScoresModule(props: AbilityScoresModuleProps) {
  const safeScores = () => props.character.abilityScores || DEFAULT_SCORES
  const safeSaves = () => props.character.savingThrows || DEFAULT_SAVES

  const edit = useModuleEdit({ character: () => props.character, toDraft, onUpdate: (c) => props.onUpdate(c) })
  const isEditing = edit.isEditing
  const updateDraft = <K extends keyof Draft>(field: K, ability: keyof AbilityScores, value: Draft[K][keyof AbilityScores]) =>
    edit.setDraft((prev) => ({ ...prev, [field]: { ...prev[field], [ability]: value } }))

  const modifierTotals = createMemo(() => getEquipmentModifierTotals(props.character.equipment))
  const featureTotals = createMemo(() => getActiveFeatureEffects(props.character))
  const proficiencyBonus = createMemo(() => getEffectiveProficiencyBonus(props.character))

  return (
    <EditableModule data-test="ability-scores-module"
      data-sem="ability-scores-module"
      icon={<Zap class="h-5 w-5 text-primary" aria-hidden="true" />}
      title="Ability Scores"
      isEditing={isEditing()}
      onEdit={edit.start}
      onSave={edit.save}
      onSaveKeepEditing={edit.commit}
      onCancel={edit.cancel}
    >
        <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
          <For each={ABILITY_KEYS}>
            {(ability) => {
              const score = () => isEditing() ? edit.draft().abilityScores[ability] : safeScores()[ability]
              const itemGrants = () => modifierTotals().abilityScoreGrants[ability]
              const featureGrants = () => featureTotals().abilityScoreGrants[ability]
              const floor = () => {
                const itemFloor = modifierTotals().abilityScoreFloors[ability]
                const featureFloor = featureTotals().abilityScoreFloors[ability]
                if (itemFloor == null && featureFloor == null) return undefined
                return Math.max(itemFloor ?? -Infinity, featureFloor ?? -Infinity)
              }
              const cap = () => {
                const itemCap = modifierTotals().abilityScoreMaxCaps[ability]
                const featureCap = featureTotals().abilityScoreMaxCaps[ability]
                if (itemCap == null && featureCap == null) return undefined
                return Math.min(itemCap ?? Infinity, featureCap ?? Infinity)
              }
              const baseMax = () => getAbilityScoreBaseMax(props.character, ability)
              const saveItemBonus = () => modifierTotals().savingThrows[ability]
              const abilityCalculated = () =>
                getCalculatedAbilityScore({ ...props.character, abilityScores: { ...safeScores(), [ability]: score() } }, ability)

              const abilityField = useCalculatedValue({
                useCalculated: () =>
                  (isEditing() ? edit.draft().useCalculatedAbilityScores[ability] : props.character.useCalculatedAbilityScores?.[ability]) ?? true,
                setUseCalculated: (v) => updateDraft("useCalculatedAbilityScores", ability, v),
                manualValue: () =>
                  (isEditing() ? edit.draft().abilityScoreOverrides[ability] : props.character.abilityScoreOverrides?.[ability]) ?? abilityCalculated(),
                setManualValue: (v) => updateDraft("abilityScoreOverrides", ability, v),
                calculatedValue: abilityCalculated,
                calculatedTooltip: () => {
                  const grants = [...itemGrants(), ...featureGrants()]
                  const bonusTotal = grants.reduce((sum, g) => sum + g.amount, 0)
                  const withBonus = score() + bonusTotal
                  const effective = abilityCalculated()
                  const mod = getAbilityModifier(effective)
                  const flooredNote = floor() != null && effective > withBonus ? `, floor ${floor()}` : ""
                  const cappedNote = cap() != null && effective < withBonus ? `, cap ${cap()}` : ""
                  const terms = grants.map((g) => formatTerm(g.amount, g.source)).join("")
                  const base = (grants.length > 0 || flooredNote || cappedNote) ? `${score()} base${terms}${flooredNote}${cappedNote} = ${effective}; ` : ""
                  return `${base}(${effective} − 10) / 2 = ${formatModifier(mod)}`
                },
              })

              const modifier = () => getAbilityModifier(abilityField.resolvedValue())
              const scoreTooltip = () => {
                const binding = abilityField.binding()
                return binding.custom ? "Custom" : binding.calculatedTooltip
              }
              const grantedBySave = () => featureTotals().savingThrowProficiencies[ability]
              const ownProfSave = () => isEditing() ? edit.draft().savingThrows[ability] : (safeSaves()[ability] || false)
              const isProfSave = () => ownProfSave() || !!grantedBySave()
              const savingThrowMod = () => getSavingThrowModifier(abilityField.resolvedValue(), proficiencyBonus(), true, saveItemBonus())
              const saveAdvantage = createMemo(() => getSavingThrowAdvantage(props.character, ability))
              const saveTooltip = () => formatLeadingTerm(modifier(), ABILITY_TITLE_CASE[ability])
                + formatTerm(proficiencyBonus(), "Prof")
                + formatBonusTerm(saveItemBonus(), "Item")

              return (
                <div class="text-center space-y-2">
                  <div class="font-medium text-sm text-muted-foreground">{ABILITY_ABBREVIATIONS[ability]}</div>
                  {isEditing() ? (
                    <div class="space-y-2">
                      <NumericInput
                        min={1} max={baseMax()}
                        aria-label={ABILITY_DISPLAY_NAMES[ability]}
                        data-test={`${ability}-score-input`}
                        value={edit.draft().abilityScores[ability]}
                        onChange={(v) => updateDraft("abilityScores", ability, v)}
                        class="text-center text-2xl font-bold h-16"
                      />
                      <CalculatedValue data-test={`${ability}-effective-score`}
                        label={`${ABILITY_DISPLAY_NAMES[ability]} Effective`}
                        labelPosition="left"
                        labelClass="text-xs text-muted-foreground"
                        editable={true}
                        class="justify-center"
                        {...abilityField.binding()}
                      />
                      <Show
                        when={grantedBySave()}
                        fallback={
                          <Checkbox
                            aria-label={`${ABILITY_DISPLAY_NAMES[ability]} saving throw`}
                            data-test={`${ability}-save-prof-checkbox`}
                            checked={ownProfSave()}
                            onChange={(checked) => updateDraft("savingThrows", ability, checked)}
                            label="Save Prof"
                            labelClass="text-xs cursor-pointer"
                            containerClass="justify-center gap-1"
                          />
                        }
                      >
                        <Tooltip content={`Granted by ${grantedBySave()}`} triggerFocusable triggerLabel={`${ABILITY_DISPLAY_NAMES[ability]} saving throw proficient`}>
                          <Checkbox
                            aria-label={`${ABILITY_DISPLAY_NAMES[ability]} saving throw`}
                            data-test={`${ability}-save-prof-checkbox`}
                            checked
                            disabled
                            label="Save Prof"
                            labelClass="text-xs cursor-pointer"
                            containerClass="justify-center gap-1"
                          />
                        </Tooltip>
                      </Show>
                    </div>
                  ) : (
                    <Tooltip
                      content={scoreTooltip()}
                      triggerFocusable
                      triggerLabel={`${ABILITY_DISPLAY_NAMES[ability]} ${abilityField.resolvedValue()}, modifier ${formatModifier(modifier())}`}
                      triggerClass="w-full"
                    >
                      <div class="ring-1 ring-black rounded-lg p-3 w-full" data-test={`${ability}-score-value`}>
                        <div class="text-2xl font-bold text-primary">{abilityField.resolvedValue()}</div>
                        <div class="text-lg font-semibold text-foreground">{formatModifier(modifier())}</div>
                      </div>
                    </Tooltip>
                  )}
                  {!isEditing() && isProfSave() && (
                    <Tooltip
                      content={withAdvantageTooltip(saveTooltip(), saveAdvantage())}
                      triggerFocusable
                      triggerLabel={withAdvantageLabel(`${ABILITY_DISPLAY_NAMES[ability]} saving throw ${formatModifier(savingThrowMod())}, proficient`, saveAdvantage().kinds)}
                      triggerClass="w-full"
                    >
                      <div class="space-y-1 w-full" data-test={`${ability}-saving-throw-value`}>
                        <div class="text-xs">Saving Throw</div>
                        <div class="flex items-center justify-center gap-1">
                          <span class="font-medium">
                            {formatModifier(savingThrowMod())}
                          </span>
                          <AdvantageBadges kinds={saveAdvantage().kinds} data-test={`${ability}-saving-throw`} />
                          <Chip variant="secondary" class="text-xs px-1 py-0">Prof</Chip>
                        </div>
                      </div>
                    </Tooltip>
                  )}
                </div>
              )
            }}
          </For>
        </div>
    </EditableModule>
  )
}
