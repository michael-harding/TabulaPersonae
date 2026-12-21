import { createSignal, createEffect, onCleanup } from 'solid-js'

import { SHEET_BACKGROUND_PRESETS, sheetBackground } from '@/lib/sheet-background'

type Theme = 'light' | 'dark' | 'warm-light' | 'warm-dark' | 'system'

// A warm theme is its preset sheet background shown on every page, so the presets' contrast tests cover it,
// and a sheet that has no background of its own shows it too.
const WARM_THEME_BACKGROUNDS: Partial<Record<Theme, string>> = { 'warm-light': 'Parchment', 'warm-dark': 'Dark brown' }

const warmBackground = (t: Theme) => {
  const name = WARM_THEME_BACKGROUNDS[t]
  return name == null ? null : sheetBackground(SHEET_BACKGROUND_PRESETS.find((p) => p.name === name)?.value)
}

const stored = localStorage.getItem('theme') as Theme | null
const [theme, setTheme] = createSignal<Theme>(stored ?? 'system')

// Set while a sheet with its own background is open, which then decides light or dark in place of the
// player's theme. Not stored, since it belongs to the open sheet.
const [sheetTone, setSheetTone] = createSignal<'light' | 'dark' | null>(null)

createEffect(() => {
  const t = theme()
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  const tone = sheetTone()
  const warm = warmBackground(t)
  const themeIsDark = warm != null ? warm.tone === 'dark' : t === 'dark' || (t === 'system' && prefersDark)
  const isDark = tone != null ? tone === 'dark' : themeIsDark
  const root = document.documentElement
  root.classList.toggle('dark', isDark)
  // On <html>, so that a sheet's own background, which useSheetBackground sets on <body>, replaces it
  if (warm != null) {
    for (const [name, value] of Object.entries(warm.style)) root.style.setProperty(name, value)
    onCleanup(() => {
      for (const name of Object.keys(warm.style)) root.style.removeProperty(name)
    })
  }
  localStorage.setItem('theme', t)
})

export { theme, setTheme, sheetTone, setSheetTone, type Theme }
