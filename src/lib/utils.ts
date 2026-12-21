import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export const REPOSITORY_URL = "https://github.com/michael-harding/TabulaPersonae"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Centres an invisible 44×44 hit area over an element without changing its visual size. Only use it where no
// other interactive element is within 44px centre to centre, since it would steal that element's clicks.
export const TOUCH_TARGET =
  "relative after:absolute after:inset-1/2 after:h-11 after:w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"

// Makes the element itself at least 44×44. Use it for small icon buttons that sit side by side, as real
// layout boxes can't overlap.
export const TOUCH_TARGET_BOX = "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center"

// Keeps a link in running text on one line: one that wraps has a box spanning both lines, covering whatever
// sits beside it
export const INLINE_LINK_TARGET = "inline-flex min-h-11 items-center align-middle"

// Every text link looks alike: the sheet colour, underlined until hovered. Not for buttons, or for links that
// are a whole block such as a card or a menu row. .markdown-content in globals.css matches it.
export const TEXT_LINK = "text-primary underline underline-offset-4 hover:no-underline"

// The app's name where it is a heading. Outside a character sheet, primary is the Logo gold preset's shade
// for the theme: the logo's own gold when dark, darkened to 4.5:1 when light. Eagle Lake is wide: at 36px
// the name is 324px, past the 288px column of a 320px screen, so it is smaller there (WCAG 1.4.10).
export const APP_NAME_HEADING = "font-brand text-primary text-3xl sm:text-4xl"

// The footer's links keep its muted colour
export const MUTED_TEXT_LINK = "underline underline-offset-4 hover:no-underline"

// Use this instead of `hover:bg-accent` alone, so that text on the highlight is the colour each theme pairs
// with it
export const HOVER_ACCENT = "hover:bg-accent hover:text-accent-foreground"

export const TEMP_HP_COLOR = { bar: "bg-blue-500", border: "border-blue-500" } as const

// The solid pill also gets the outline's darker rim, because the gold fill alone is too pale against the
// light bar. theme-contrast.test.ts checks these pairs.
export const SPELL_EFFECT_COLOR = {
  concentration: "border border-amber-700 bg-amber-400 text-amber-950 dark:border-amber-400",
  duration: "border border-amber-700 text-amber-800 dark:border-amber-400 dark:text-amber-300",
} as const
