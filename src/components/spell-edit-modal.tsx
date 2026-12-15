import { createSignal, Show } from "solid-js"
import Save from "lucide-solid/icons/save"

import type { AdvantageGrants, Spell, DamageFields as DamageValues, GainFields as GainValues } from "@/lib/character-types"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { FieldError, FormErrorSummary, RequiredLegend } from "@/components/ui/form-validation"
import { MarkdownEditor } from "@/components/ui/markdown-editor"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Combobox } from "@/components/ui/combobox"
import { GroupBox } from "@/components/ui/group-box"
import { Modal, ModalContent, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/modal"
import { DamageFields, GainFields } from "@/components/effect-fields"
import { ABILITY_ABBREVIATIONS, isAlwaysPrepared, isReactionSpell, isSustained, type SpellGrantSource } from "@/lib/character-utils"
import { InEffectAdvantageFields } from "@/components/advantage-fields"
import { Tooltip } from "@/components/ui/tooltip"
import { alwaysPreparedTooltip, SpellGrantChips } from "@/components/spell-grant-chips"
import { requiredText, useFormValidation } from "@/hooks/use-form-validation"

export interface SpellFormData extends DamageValues, GainValues, AdvantageGrants {
  name: string
  level: number
  school: string
  castingTime: string
  trigger: string
  range: string
  components: string
  duration: string
  attackRoll: boolean
  attackSave?: string
  atHigherLevel?: string
  damagePerSlotLevel: string
  gainPerSlotLevel: string
  highlights: string
  description: string
  prepared: boolean
  known: boolean
  concentration?: boolean
  ritual?: boolean
}

const SPELL_SCHOOLS = ["Abjuration","Conjuration","Divination","Enchantment","Evocation","Illusion","Necromancy","Transmutation"]

export const SPELL_LEVELS = [
  { value: 0, label: "Cantrip" },
  { value: 1, label: "1st Level" },
  { value: 2, label: "2nd Level" },
  { value: 3, label: "3rd Level" },
  { value: 4, label: "4th Level" },
  { value: 5, label: "5th Level" },
  { value: 6, label: "6th Level" },
  { value: 7, label: "7th Level" },
  { value: 8, label: "8th Level" },
  { value: 9, label: "9th Level" },
]
const SPELL_LEVEL_OPTIONS = SPELL_LEVELS.map((l) => ({ value: String(l.value), label: l.label }))

const SAVE_ABILITIES = Object.values(ABILITY_ABBREVIATIONS)

const CASTING_TIMES = ["1 action","1 bonus action","1 reaction","1 minute","10 minutes","1 hour","8 hours","24 hours"]

export const defaultSpellForm: SpellFormData = {
  name: "",
  level: 0,
  school: "Evocation",
  castingTime: "1 action",
  trigger: "",
  range: "Touch",
  components: "V, S",
  duration: "Instantaneous",
  damage: "",
  damageType: "",
  damageRecurring: false,
  attackRoll: false,
  attackSave: "",
  gain: "",
  gainType: "",
  gainRecurring: false,
  atHigherLevel: "",
  damagePerSlotLevel: "",
  gainPerSlotLevel: "",
  highlights: "",
  description: "",
  prepared: false,
  known: true,
  concentration: false,
  ritual: false,
}

interface SpellFormProps {
  initialData: SpellFormData
  onSubmit: (data: SpellFormData) => void
  onCancel: () => void
  editing: boolean
  grantSources: readonly SpellGrantSource[]
}

export function SpellForm(props: SpellFormProps) {
  const [formData, setFormData] = createSignal<SpellFormData>(props.initialData)
  const alwaysPrepared = () => isAlwaysPrepared(props.grantSources)
  const lockedTooltip = () => alwaysPreparedTooltip(props.grantSources, formData().level === 0)
  const validation = useFormValidation(() => [requiredText("spell-name", "Spell Name", formData().name)])

  return (
    <div class="space-y-4">
      <Show when={props.grantSources.length > 0}>
        <div class="space-y-1" data-test="spell-granted-by">
          <div class="text-sm font-medium">Granted By</div>
          <div class="flex flex-wrap gap-1">
            <SpellGrantChips data-test="spell-granted-by-chip" sources={props.grantSources} />
          </div>
        </div>
      </Show>
      <RequiredLegend />
      <FormErrorSummary validation={validation} />
      <div>
        <Label for="spell-name" required>Spell Name</Label>
        <Input id="spell-name" data-test="spell-name" required value={formData().name} onInput={(e) => setFormData((p) => ({ ...p, name: e.currentTarget.value }))} {...validation.controlProps("spell-name")} placeholder="e.g. Fireball" />
        <FieldError validation={validation} fieldId="spell-name" />
      </div>

      <GroupBox aria-label="Spell Details" data-test="spell-details-group">
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label for="spell-level">Level</Label>
            <Select options={SPELL_LEVEL_OPTIONS} value={formData().level.toString()} onValueChange={(v: string) => setFormData((p) => ({ ...p, level: parseInt(v) }))}>
              <SelectTrigger id="spell-level" data-test="spell-level-select"><SelectValue /></SelectTrigger>
              <SelectContent />
            </Select>
          </div>
          <div>
            <Label for="spell-school">School</Label>
            <Combobox id="spell-school" data-test="spell-school-combobox" value={formData().school} onValueChange={(v) => setFormData((p) => ({ ...p, school: v }))} options={SPELL_SCHOOLS} />
          </div>
          <div>
            <Label for="casting-time">Casting Time</Label>
            <Combobox id="casting-time" data-test="spell-casting-time-combobox" value={formData().castingTime} onValueChange={(v) => setFormData((p) => ({ ...p, castingTime: v }))} options={CASTING_TIMES} />
          </div>
          <div>
            <Label for="range">Range</Label>
            <Input id="range" data-test="spell-range" value={formData().range} onInput={(e) => setFormData((p) => ({ ...p, range: e.currentTarget.value }))} placeholder="Touch" />
          </div>
          <div>
            <Label for="components">Components</Label>
            <Input id="components" data-test="spell-components" value={formData().components} onInput={(e) => setFormData((p) => ({ ...p, components: e.currentTarget.value }))} placeholder="V, S, M" />
          </div>
          <div>
            <Label for="duration">Duration</Label>
            <Input id="duration" data-test="spell-duration" value={formData().duration} onInput={(e) => setFormData((p) => ({ ...p, duration: e.currentTarget.value }))} placeholder="Instantaneous" />
          </div>
          <Show when={isReactionSpell(formData())}>
            <div class="sm:col-span-2">
              <Label for="spell-trigger">Trigger</Label>
              <Input id="spell-trigger" data-test="spell-trigger" value={formData().trigger} onInput={(e) => setFormData((p) => ({ ...p, trigger: e.currentTarget.value }))} placeholder="e.g. When you are hit by an attack roll" />
            </div>
          </Show>
        </div>
        <div class="flex flex-wrap gap-x-6 gap-y-2">
          <Checkbox
            data-test="spell-concentration-checkbox"
            checked={!!formData().concentration}
            onChange={(checked: boolean) => setFormData((p) => ({ ...p, concentration: checked }))}
            label="Concentration"
            labelClass="text-sm font-medium leading-none cursor-pointer"
            containerClass="gap-3 min-h-[44px]"
          />
          <Checkbox
            data-test="spell-ritual-checkbox"
            checked={!!formData().ritual}
            onChange={(checked: boolean) => setFormData((p) => ({ ...p, ritual: checked }))}
            label="Ritual"
            labelClass="text-sm font-medium leading-none cursor-pointer"
            containerClass="gap-3 min-h-[44px]"
          />
        </div>
      </GroupBox>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <GroupBox aria-label="Spell Damage" data-test="spell-damage-group">
          <DamageFields idPrefix="spell" value={formData()} onChange={(patch) => setFormData((p) => ({ ...p, ...patch }))} placeholder="e.g. 8d6" perSlotLevelPlaceholder="e.g. 1d6" />
        </GroupBox>
        <GroupBox aria-label="Spell Gain" data-test="spell-gain-group">
          <GainFields idPrefix="spell" value={formData()} onChange={(patch) => setFormData((p) => ({ ...p, ...patch }))} placeholder="e.g. 2d8" perSlotLevelPlaceholder="e.g. 1d8" />
        </GroupBox>
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
        <div>
          <Label for="attack-save">Attack/Save</Label>
          <Combobox id="attack-save" data-test="spell-attack-save" value={formData().attackSave || ""} onValueChange={(v) => setFormData((p) => ({ ...p, attackSave: v }))} options={SAVE_ABILITIES} placeholder="e.g. DEX" />
        </div>
        {/* Separate from Attack/Save: a spell can call for both an attack roll and a save */}
        <Checkbox
          data-test="spell-attack-roll-checkbox"
          checked={formData().attackRoll}
          onChange={(checked: boolean) => setFormData((p) => ({ ...p, attackRoll: checked }))}
          label="Has attack roll"
          labelClass="text-sm font-medium leading-none cursor-pointer"
          containerClass="gap-3 min-h-[44px]"
        />
      </div>

      <MarkdownEditor
        id="spell-highlights"
        label="Highlights"
        data-test="spell-highlights"
        value={formData().highlights}
        onValueChange={(value) => setFormData((p) => ({ ...p, highlights: value }))}
        placeholder="Shown on the action card (Markdown)"
        rows={2}
      />

      <MarkdownEditor
        id="description"
        label="Description"
        data-test="spell-description"
        value={formData().description}
        onValueChange={(value) => setFormData((p) => ({ ...p, description: value }))}
        placeholder="Spell description and effects"
        rows={4}
      />

      <div>
        <Label for="at-higher-level">At Higher Level</Label>
        <Input id="at-higher-level" data-test="spell-at-higher-level" value={formData().atHigherLevel || ""} onInput={(e) => setFormData((p) => ({ ...p, atHigherLevel: e.currentTarget.value }))} placeholder="e.g. +1d6 per level" />
      </div>

      <Show
        when={alwaysPrepared() && formData().level === 0}
        fallback={
          <Checkbox
            data-test="spell-known-checkbox"
            checked={formData().known}
            onChange={(checked: boolean) => setFormData((p) => ({ ...p, known: checked, prepared: checked ? p.prepared : false }))}
            label="Known"
            labelClass="text-sm font-medium leading-none cursor-pointer"
            containerClass="gap-3 min-h-[44px]"
          />
        }
      >
        <Tooltip content={lockedTooltip()} triggerFocusable triggerLabel={`Known, ${lockedTooltip()}`}>
          <Checkbox data-test="spell-known-checkbox" checked disabled label="Known" labelClass="text-sm font-medium leading-none" containerClass="gap-3 min-h-[44px]" />
        </Tooltip>
      </Show>

      <Show when={formData().level > 0}>
        <Show
          when={alwaysPrepared()}
          fallback={
            <Checkbox
              data-test="spell-prepared-checkbox"
              checked={formData().prepared}
              disabled={!formData().known}
              onChange={(checked: boolean) => setFormData((p) => ({ ...p, prepared: checked }))}
              label="Prepared"
              labelClass={`text-sm font-medium leading-none ${formData().known ? "cursor-pointer" : "cursor-not-allowed"}`}
              containerClass={`gap-3 min-h-[44px] ${formData().known ? "" : "opacity-50 cursor-not-allowed"}`}
            />
          }
        >
          <Tooltip content={lockedTooltip()} triggerFocusable triggerLabel={`Prepared, ${lockedTooltip()}`}>
            <Checkbox data-test="spell-prepared-checkbox" checked disabled label="Prepared" labelClass="text-sm font-medium leading-none" containerClass="gap-3 min-h-[44px]" />
          </Tooltip>
        </Show>
      </Show>

      <Show when={isSustained(formData())}>
        <InEffectAdvantageFields idPrefix="spell" subject="spell" value={formData()} onChange={(patch) => setFormData((p) => ({ ...p, ...patch }))} />
      </Show>

      <ModalFooter>
        <Button data-test="spell-form-cancel" variant="outline" onClick={props.onCancel}>Cancel</Button>
        <Button data-test="spell-form-submit" onClick={() => { if (validation.validate()) props.onSubmit(formData()) }} class="gap-2">
          <Save class="h-4 w-4" aria-hidden="true" />
          {props.editing ? "Update Spell" : "Add Spell"}
        </Button>
      </ModalFooter>
    </div>
  )
}


export function spellToForm(spell: Spell): SpellFormData {
  return {
    name: spell.name,
    level: spell.level,
    school: spell.school,
    castingTime: spell.castingTime,
    trigger: spell.trigger ?? "",
    range: spell.range,
    components: spell.components,
    duration: spell.duration,
    damage: spell.damage || "",
    damageType: spell.damageType || "",
    damageRecurring: spell.damageRecurring ?? false,
    attackRoll: spell.attackRoll ?? false,
    attackSave: spell.attackSave || "",
    highlights: spell.highlights || "",
    description: spell.description,
    prepared: spell.prepared || false,
    known: spell.known ?? true,
    gain: spell.gain || "",
    gainType: spell.gainType || "",
    gainRecurring: spell.gainRecurring ?? false,
    atHigherLevel: spell.atHigherLevel || "",
    damagePerSlotLevel: spell.damagePerSlotLevel || "",
    gainPerSlotLevel: spell.gainPerSlotLevel || "",
    concentration: spell.concentration ?? false,
    ritual: spell.ritual ?? false,
    skillAdvantage: spell.skillAdvantage,
    skillDisadvantage: spell.skillDisadvantage,
    rollAdvantage: spell.rollAdvantage,
    rollDisadvantage: spell.rollDisadvantage,
  }
}

/** Keeps `base`'s id and any field the form doesn't show. */
export function spellFromForm(form: SpellFormData, base?: Spell): Spell {
  const sustained = isSustained(form)
  return {
    ...base,
    id: base?.id ?? crypto.randomUUID(),
    name: form.name.trim(),
    level: form.level,
    school: form.school,
    castingTime: form.castingTime,
    trigger: (isReactionSpell(form) && form.trigger.trim()) || undefined,
    range: form.range,
    components: form.components,
    duration: form.duration,
    highlights: form.highlights.trim() || undefined,
    description: form.description.trim(),
    prepared: form.prepared,
    known: form.known,
    damage: form.damage,
    damageType: form.damageType || undefined,
    damageRecurring: (!!form.damage?.trim() && form.damageRecurring) || undefined,
    attackRoll: form.attackRoll || undefined,
    attackSave: form.attackSave,
    gain: form.gain,
    gainType: form.gainType || undefined,
    gainRecurring: (!!form.gain?.trim() && form.gainRecurring) || undefined,
    atHigherLevel: form.atHigherLevel,
    damagePerSlotLevel: form.damagePerSlotLevel.trim() || undefined,
    gainPerSlotLevel: form.gainPerSlotLevel.trim() || undefined,
    concentration: form.concentration,
    ritual: form.ritual,
    // A spell that doesn't last hides these lists, so they aren't kept where they can't be seen or apply
    skillAdvantage: sustained ? form.skillAdvantage : undefined,
    skillDisadvantage: sustained ? form.skillDisadvantage : undefined,
    rollAdvantage: sustained ? form.rollAdvantage : undefined,
    rollDisadvantage: sustained ? form.rollDisadvantage : undefined,
  }
}

interface SpellEditModalProps {
  open: boolean
  /** Null adds a new one. */
  spell: Spell | null
  /** What a new spell starts with in place of the defaults. */
  initialForm?: Partial<SpellFormData>
  grantSources: readonly SpellGrantSource[]
  onSave: (spell: Spell) => void
  onCancel: () => void
}

export function SpellEditModal(props: SpellEditModalProps) {
  const handleSubmit = (form: SpellFormData) => props.onSave(spellFromForm(form, props.spell ?? undefined))
  return (
    <Modal open={props.open} onOpenChange={(open: boolean) => { if (!open) props.onCancel() }}>
      <ModalContent class="max-w-2xl">
        <ModalHeader><ModalTitle>{props.spell ? "Edit Spell" : "Add New Spell"}</ModalTitle></ModalHeader>
        <SpellForm
          initialData={props.spell ? spellToForm(props.spell) : { ...defaultSpellForm, ...props.initialForm }}
          onSubmit={handleSubmit}
          onCancel={props.onCancel}
          editing={!!props.spell}
          grantSources={props.grantSources}
        />
      </ModalContent>
    </Modal>
  )
}
