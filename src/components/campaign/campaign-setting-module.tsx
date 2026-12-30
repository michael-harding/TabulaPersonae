import { Show } from "solid-js"
import BookOpen from "lucide-solid/icons/book-open"

import { imageUrl, requiredText } from "@/hooks/use-form-validation"
import { useModuleEdit } from "@/hooks/use-module-edit"
import { SETTING_ANCHOR } from "@/lib/campaign-anchors"
import { useCampaign, useLoadedCampaign } from "@/lib/campaign-context"
import { CAMPAIGN_NAME_MAX_LENGTH, type Campaign } from "@/lib/campaign-types"
import { pickFields } from "@/lib/changes"
import { EditableModule } from "@/components/editable-module"
import { ExternalImage } from "@/components/ui/external-image"
import { FieldError, FormErrorSummary } from "@/components/ui/form-validation"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MarkdownContent } from "@/components/ui/markdown-content"
import { MarkdownEditor } from "@/components/ui/markdown-editor"

const SETTING_FIELDS = ["name", "highlightImageUrl", "setting"] as const satisfies readonly (keyof Campaign)[]
type SettingField = (typeof SETTING_FIELDS)[number]

export function CampaignSettingModule() {
  const { update } = useCampaign()
  const campaign = useLoadedCampaign()
  const edit = useModuleEdit<Pick<Campaign, SettingField>, Campaign>({
    source: campaign,
    toDraft: (c) => pickFields(c, SETTING_FIELDS),
    resolve: (draft) => ({ ...draft, name: draft.name.trim() }),
    check: (draft) => [
      requiredText("campaign-name", "Campaign Name", draft.name),
      imageUrl("campaign-highlight-image-url", "Highlight Image URL", draft.highlightImageUrl),
    ],
    onUpdate: (next) => {
      const changed = SETTING_FIELDS.filter((field) => next[field] !== campaign()[field])
      if (changed.length > 0) void update(changed.map((field) => ({ path: [field], value: next[field] })))
    },
  })
  const validation = edit.validation
  const setField = (field: SettingField, value: string) => edit.setDraft((prev) => ({ ...prev, [field]: value }))

  return (
    <EditableModule
      id={SETTING_ANCHOR}
      data-sem="campaign-setting-module"
      data-test="campaign-setting-module"
      icon={<BookOpen class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />}
      title="Campaign Setting"
      banner={
        <ExternalImage
          data-test="campaign-highlight-image"
          src={campaign().highlightImageUrl}
          alt=""
          class="block w-full rounded-t-[calc(var(--radius)-1px)]"
          lightbox={{ name: `${campaign().name || "Campaign"} highlight image`, class: "w-full rounded-t-[calc(var(--radius)-1px)]" }}
        />
      }
      isEditing={edit.isEditing()}
      onEdit={edit.start}
      onSave={edit.save}
      onSaveKeepEditing={edit.commit}
      onCancel={edit.cancel}
      contentClass="space-y-4"
    >
      <Show
        when={edit.isEditing()}
        fallback={
          <Show when={edit.merged().setting} fallback={<p class="text-sm text-muted-foreground">No setting written yet.</p>}>
            <MarkdownContent text={edit.merged().setting} centered />
          </Show>
        }
      >
        <FormErrorSummary validation={validation} />
        <div>
          <Label for="campaign-name" required>Campaign Name</Label>
          <Input
            id="campaign-name"
            data-test="campaign-name-input"
            required
            maxLength={CAMPAIGN_NAME_MAX_LENGTH}
            value={edit.draft().name}
            onInput={(e) => setField("name", e.currentTarget.value)}
            {...validation.controlProps("campaign-name")}
            class="mt-1"
          />
          <FieldError validation={validation} fieldId="campaign-name" />
        </div>
        <div>
          <Label for="campaign-highlight-image-url">Highlight Image URL</Label>
          <Input
            id="campaign-highlight-image-url"
            data-test="campaign-highlight-image-url-input"
            type="url"
            value={edit.draft().highlightImageUrl}
            onInput={(e) => setField("highlightImageUrl", e.currentTarget.value)}
            {...validation.controlProps("campaign-highlight-image-url")}
            placeholder="https://example.com/image.jpg"
            class="mt-1"
          />
          <FieldError validation={validation} fieldId="campaign-highlight-image-url" />
        </div>
        <MarkdownEditor
          id="campaign-setting"
          label="Setting"
          data-test="campaign-setting-input"
          value={edit.draft().setting}
          onValueChange={(value) => setField("setting", value)}
          placeholder="The world, its history, and where the story begins..."
          rows={8}
        />
      </Show>
    </EditableModule>
  )
}
