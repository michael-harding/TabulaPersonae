import LayoutPanelTop from "lucide-solid/icons/layout-panel-top"

import { useTabConfig } from "@/lib/tab-config-context"
import { MODULE_REGISTRY, ALL_MODULE_IDS } from "@/lib/module-registry"
import SettingsSection, { SETTINGS_SECTION_ICON } from "@/components/settings-section"
import { TabLayoutEditor } from "@/components/tab-layout-editor"

const CHARACTER_MODULES = ALL_MODULE_IDS.map((id) => ({ id, label: MODULE_REGISTRY[id].label }))

/** The user's character sheet tabs, on both Profile Settings and Tab Settings. */
export default function CharacterTabsSection() {
  const { tabConfig, saveTabConfig } = useTabConfig()

  return (
    <SettingsSection data-test="character-tabs-section" title="Character Sheet Tabs" icon={<LayoutPanelTop class={SETTINGS_SECTION_ICON} aria-hidden="true" />}>
      <p class="text-sm text-muted-foreground">
        Configure the tabs on your character sheets, the same for every character. Reorder tabs, or modules within a tab, by dragging their handle or choosing a move from its menu.
      </p>
      <TabLayoutEditor
        tabs={tabConfig().tabs}
        modules={CHARACTER_MODULES}
        onSave={(tabs) => saveTabConfig({ tabs })}
      />
    </SettingsSection>
  )
}
