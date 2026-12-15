import { createUniqueId, type JSX } from "solid-js"

/** The class for a section's heading icon. A destructive section gives its own colour. */
export const SETTINGS_SECTION_ICON = "h-5 w-5 text-primary"

interface SettingsSectionProps {
  icon: JSX.Element
  title: string
  "data-test": string
  children: JSX.Element
}

/** One titled card of a settings page, such as Profile Settings or Campaign Settings. */
export default function SettingsSection(props: SettingsSectionProps) {
  const headingId = createUniqueId()
  return (
    <section data-sem="settings-section" data-test={props["data-test"]} aria-labelledby={headingId} class="space-y-3 rounded-lg border bg-card p-4">
      <h2 id={headingId} class="flex items-center gap-2 text-lg font-semibold">
        {props.icon}
        {props.title}
      </h2>
      {props.children}
    </section>
  )
}
