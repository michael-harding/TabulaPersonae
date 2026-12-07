export type ModuleId =
  | 'actions'
  | 'ability-scores'
  | 'combat-stats'
  | 'skills'
  | 'spells'
  | 'features'
  | 'inventory'
  | 'character-info'
  | 'notes'
  | 'campaigns'

export interface TabConfig<M extends string = ModuleId> {
  id: string
  label: string
  modules: M[]
}

export interface UserTabConfig<M extends string = ModuleId> {
  tabs: TabConfig<M>[]
}

export const VALID_MODULE_IDS: ReadonlySet<string> = new Set<string>([
  'actions', 'ability-scores', 'combat-stats', 'skills',
  'spells', 'features', 'inventory', 'character-info',
  'notes', 'campaigns',
] satisfies ModuleId[])

export function isValidTabConfig<M extends string = ModuleId>(
  data: unknown, // unknown: stored data can hold anything
  validIds: ReadonlySet<string> = VALID_MODULE_IDS,
): data is UserTabConfig<M> {
  if (!data || typeof data !== 'object') return false
  const d = data as Record<string, unknown>
  if (!Array.isArray(d.tabs)) return false
  return d.tabs.every(
    (tab) => {
      const t = tab as Record<string, unknown>
      return (
        tab &&
        typeof tab === 'object' &&
        typeof t.id === 'string' &&
        typeof t.label === 'string' &&
        Array.isArray(t.modules) &&
        (t.modules as unknown[]).every((m) => typeof m === 'string' && validIds.has(m))
      )
    },
  )
}

/**
 * A module this version doesn't know is dropped from its tab rather than failing the whole config, which would
 * discard the user's tabs: it may be retired, or added by a newer version of the app that saved the config
 * (an installed app can run an older version until it updates). Null if the data is not a tab config.
 */
export function parseTabConfig<M extends string = ModuleId>(
  data: unknown, // unknown: stored data can hold anything
  validIds: ReadonlySet<string> = VALID_MODULE_IDS,
): UserTabConfig<M> | null {
  const d = data as { tabs?: unknown } | null
  if (d && typeof d === 'object' && Array.isArray(d.tabs)) {
    const tabs = d.tabs.map((tab) => {
      const t = tab as { modules?: unknown } | null
      if (!t || typeof t !== 'object' || !Array.isArray(t.modules)) return tab
      return { ...t, modules: t.modules.filter((m) => typeof m !== 'string' || validIds.has(m)) }
    })
    data = { ...d, tabs }
  }
  return isValidTabConfig<M>(data, validIds) ? data : null
}

export const DEFAULT_TAB_CONFIG: UserTabConfig = {
  tabs: [
    {
      id: 'default-combat',
      label: 'Combat',
      modules: ['actions', 'ability-scores', 'combat-stats', 'skills'],
    },
    { id: 'default-spells', label: 'Spells', modules: ['spells'] },
    { id: 'default-features', label: 'Features', modules: ['features'] },
    { id: 'default-inventory', label: 'Inventory', modules: ['inventory'] },
    {
      id: 'default-character',
      label: 'Character',
      modules: ['character-info', 'notes', 'campaigns'],
    },
  ],
}
