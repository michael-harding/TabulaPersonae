import type { ActionSectionLayout } from "./character-types"

export type ActionCardSource = "weapon" | "spell" | "feature" | "item" | "custom"

export const actionCardKey = (source: ActionCardSource, id: string) => `${source}:${id}`

/** "more" holds the cards set aside under a section's collapsed "More" list. */
export type ActionCardList = "main" | "more"

export interface ActionKeyLayout {
  main: string[]
  more: string[]
}

export interface ActionCardPosition {
  list: ActionCardList
  index: number
}

/**
 * An item in neither stored list (a card added since) goes at the end of main. Keys of cards that no longer
 * exist are ignored.
 */
export function resolveLayout<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
  layout: ActionSectionLayout | undefined,
): { main: T[]; more: T[] } {
  const byKey = new Map(items.map((item) => [keyOf(item), item]))
  const placed = new Set<string>()
  const take = (keys: readonly string[] | undefined) => {
    const taken: T[] = []
    for (const key of keys ?? []) {
      const item = byKey.get(key)
      if (item == null || placed.has(key)) continue
      placed.add(key)
      taken.push(item)
    }
    return taken
  }
  const main = take(layout?.main)
  const more = take(layout?.more)
  for (const item of items) {
    if (!placed.has(keyOf(item))) main.push(item)
  }
  return { main, more }
}

/** `to.index` is a place in its list with the card taken out. */
export function moveCard(layout: ActionKeyLayout, from: ActionCardPosition, to: ActionCardPosition): ActionKeyLayout {
  const next: ActionKeyLayout = { main: [...layout.main], more: [...layout.more] }
  const [key] = next[from.list].splice(from.index, 1)
  if (key == null) return layout
  const target = next[to.list]
  target.splice(Math.max(0, Math.min(to.index, target.length)), 0, key)
  return next
}

/** The last card of main moves to the start of More. Null for the section's last card. */
export function laterPosition(layout: ActionKeyLayout, from: ActionCardPosition): ActionCardPosition | null {
  if (from.index < layout[from.list].length - 1) return { list: from.list, index: from.index + 1 }
  return from.list === "main" ? { list: "more", index: 0 } : null
}

/** The first card of More moves to the end of main. Null for the section's first card. */
export function earlierPosition(layout: ActionKeyLayout, from: ActionCardPosition): ActionCardPosition | null {
  if (from.index > 0) return { list: from.list, index: from.index - 1 }
  return from.list === "more" ? { list: "main", index: layout.main.length } : null
}
