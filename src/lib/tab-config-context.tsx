import { createContext, useContext, createSignal, createEffect, onCleanup, ParentComponent } from 'solid-js'

import { useAuth } from '@/lib/auth-context'
import { DEFAULT_TAB_CONFIG, parseTabConfig } from '@/lib/tab-config-types'
import type { UserTabConfig } from '@/lib/tab-config-types'
import { saveTabConfigToFirebase, getTabConfigFromFirebase } from '@/network/firebase-storage'
import { LOCAL_TAB_CONFIG_KEY } from '@/lib/local-user-data'
import { toast } from '@/hooks/use-toast'

interface TabConfigContextType {
  tabConfig: () => UserTabConfig
  /** False until the config for the current sign-in state has been read; until then tabConfig is the default. */
  tabConfigLoaded: () => boolean
  saveTabConfig: (config: UserTabConfig) => Promise<void>
}

const TabConfigContext = createContext<TabConfigContextType>()

export function useTabConfig() {
  const ctx = useContext(TabConfigContext)
  if (!ctx) throw new Error('useTabConfig must be used within a TabConfigProvider')
  return ctx
}

function parseLocalConfig(raw: string): UserTabConfig {
  try {
    return parseTabConfig(JSON.parse(raw)) ?? DEFAULT_TAB_CONFIG
  } catch {
    return DEFAULT_TAB_CONFIG
  }
}

export const TabConfigProvider: ParentComponent = (props) => {
  const { user } = useAuth()
  const [tabConfig, setTabConfig] = createSignal<UserTabConfig>(DEFAULT_TAB_CONFIG)
  const [tabConfigLoaded, setTabConfigLoaded] = createSignal(false)

  createEffect(() => {
    const u = user()
    let cancelled = false
    onCleanup(() => { cancelled = true })
    setTabConfigLoaded(false)
    void (async () => {
      if (u) {
        const localRaw = localStorage.getItem(LOCAL_TAB_CONFIG_KEY)
        if (localRaw) {
          const localConfig = parseLocalConfig(localRaw)
          const existingFirebaseConfig = await getTabConfigFromFirebase(u.uid)
          if (cancelled) return
          if (existingFirebaseConfig) {
            // The account's config wins over one made without an account
            localStorage.removeItem(LOCAL_TAB_CONFIG_KEY)
            setTabConfig(existingFirebaseConfig)
          } else {
            const saved = await saveTabConfigToFirebase(localConfig, u.uid)
            if (cancelled) return
            if (saved) {
              localStorage.removeItem(LOCAL_TAB_CONFIG_KEY)
            } else {
              toast({
                title: 'Settings sync failed',
                description: 'Could not upload your settings to the cloud. Your local settings are preserved.',
                variant: 'destructive',
              })
            }
            setTabConfig(localConfig)
          }
        } else {
          const firebaseConfig = await getTabConfigFromFirebase(u.uid)
          if (cancelled) return
          setTabConfig(firebaseConfig ?? DEFAULT_TAB_CONFIG)
        }
      } else {
        const stored = localStorage.getItem(LOCAL_TAB_CONFIG_KEY)
        setTabConfig(stored ? parseLocalConfig(stored) : DEFAULT_TAB_CONFIG)
      }
    })().then(() => {
      if (!cancelled) setTabConfigLoaded(true)
    })
  })

  const saveTabConfig = async (config: UserTabConfig) => {
    setTabConfig(config)
    const u = user()
    if (u) {
      const saved = await saveTabConfigToFirebase(config, u.uid)
      if (!saved) {
        toast({
          title: 'Settings not saved',
          description: 'Could not save to cloud. Changes may be lost if you refresh.',
          variant: 'destructive',
        })
      }
    } else {
      localStorage.setItem(LOCAL_TAB_CONFIG_KEY, JSON.stringify(config))
    }
  }

  return (
    <TabConfigContext.Provider value={{ tabConfig, tabConfigLoaded, saveTabConfig }}>
      {props.children}
    </TabConfigContext.Provider>
  )
}
