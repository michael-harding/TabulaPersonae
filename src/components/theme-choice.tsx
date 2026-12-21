import { For, Show } from "solid-js"
import Check from "lucide-solid/icons/check"
import Monitor from "lucide-solid/icons/monitor"
import Moon from "lucide-solid/icons/moon"
import Sun from "lucide-solid/icons/sun"
import Sunrise from "lucide-solid/icons/sunrise"
import Sunset from "lucide-solid/icons/sunset"

import { setTheme, theme, type Theme } from "@/lib/theme"
import { cn } from "@/lib/utils"

const OPTIONS: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "warm-light", label: "Warm Light", icon: Sunrise },
  { value: "warm-dark", label: "Warm Dark", icon: Sunset },
  { value: "system", label: "System", icon: Monitor },
]

/** Light, dark, a warm light or dark, or following the device's own setting. Saved on this device and applied at once. */
export default function ThemeChoice() {
  return (
    <fieldset data-sem="theme-choice" class="space-y-2">
      <legend class="text-sm font-medium">Theme</legend>
      <div class="grid grid-cols-2 gap-2">
        <For each={OPTIONS}>
          {(option) => (
            // The tick, not only the colour, marks the choice (ACCESSIBILITY.md §9)
            <label
              class={cn(
                "flex min-h-11 cursor-pointer last:col-span-2 items-center justify-center gap-2 rounded-md border px-3 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 ring-offset-background",
                theme() === option.value
                  ? "border-primary bg-primary font-semibold text-primary-foreground"
                  : "bg-background hover:bg-accent hover:text-accent-foreground",
              )}
            >
              <input
                type="radio"
                name="theme"
                value={option.value}
                class="sr-only"
                data-test={`theme-option-${option.value}`}
                checked={theme() === option.value}
                onChange={() => setTheme(option.value)}
              />
              <option.icon class="h-4 w-4 shrink-0" aria-hidden="true" />
              {option.label}
              <Show when={theme() === option.value}><Check class="h-4 w-4 shrink-0" aria-hidden="true" /></Show>
            </label>
          )}
        </For>
      </div>
      <p class="text-xs text-muted-foreground">
        Saved on this device. Warm Light and Warm Dark use the Parchment and Dark brown backgrounds. A character
        sheet or campaign with its own background uses light or dark to suit it.
      </p>
    </fieldset>
  )
}
