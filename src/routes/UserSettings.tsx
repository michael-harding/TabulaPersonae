import { createEffect, createSignal, Match, onCleanup, Show, Switch } from "solid-js"
import { useNavigate } from "@solidjs/router"
import ChevronLeft from "lucide-solid/icons/chevron-left"
import Palette from "lucide-solid/icons/palette"
import UserRound from "lucide-solid/icons/user-round"

import { useDocumentTitle } from "@/hooks/use-document-title"
import { useAuth } from "@/lib/auth-context"
import { useTabConfig } from "@/lib/tab-config-context"
import type { Character } from "@/lib/character-types"
import { useStorageManager } from "@/lib/storage-manager"
import { useUserProfile } from "@/lib/user-profile-context"
import { TEXT_LINK } from "@/lib/utils"
import { AppLogo } from "@/components/app-logo"
import CharacterTabsSection from "@/components/character-tabs-section"
import DeleteAccountSection from "@/components/delete-account-section"
import { LoadingScreen } from "@/components/loading-screen"
import { PageHeader } from "@/components/page-header"
import ProfileForm from "@/components/profile-form"
import SettingsSection, { SETTINGS_SECTION_ICON } from "@/components/settings-section"
import { SidebarMenu } from "@/components/sidebar-menu"
import { MENU_BUTTON_FLOATING } from "@/components/stats-bar"
import ThemeChoice from "@/components/theme-choice"

export default function UserSettings() {
  const navigate = useNavigate()
  const storageManager = useStorageManager()
  const { user, skipAuth, loading: authLoading } = useAuth()
  const { profile, profileLoaded } = useUserProfile()
  const { tabConfigLoaded } = useTabConfig()
  useDocumentTitle(() => "User Settings")

  // Loaded only once sign-in has settled: before that the storage is the device's, not the account's
  const [characters, setCharacters] = createSignal<Character[]>([])
  createEffect(() => {
    if (authLoading()) return
    if (!user() && !skipAuth()) {
      navigate("/auth")
      return
    }
    // A load the sign-in state has since replaced must not overwrite the one that replaced it
    let current = true
    onCleanup(() => { current = false })
    storageManager().getCharacters()
      .then((chars) => { if (current) setCharacters(chars) })
      .catch((err) => console.error("Failed to load characters:", err))
  })

  return (
    <Show
      when={!authLoading() && (!user() || profileLoaded()) && tabConfigLoaded()}
      fallback={<LoadingScreen data-sem="user-settings-route" message="Loading your settings..." />}
    >
      <div data-sem="user-settings-route" class="px-1">
        <SidebarMenu characters={characters()} class={MENU_BUTTON_FLOATING} />

        <div class="max-w-4xl mx-auto pb-8 space-y-6">
          <PageHeader class="px-3 md:px-0 min-[1600px]:pt-8" emblem={<AppLogo data-test="user-settings-logo" size={256} />}>
            <div class="space-y-6">
              <button
                type="button"
                onClick={() => navigate(-1)}
                class={`-mx-2 -my-3 flex min-h-11 items-center gap-1 px-2 text-sm ${TEXT_LINK}`}
                data-test="back-button"
              >
                <ChevronLeft class="h-4 w-4" aria-hidden="true" />
                Back
              </button>
              <h1 class="text-2xl font-bold">User Settings</h1>
            </div>
          </PageHeader>

          <SettingsSection data-test="profile-section" title="Profile" icon={<UserRound class={SETTINGS_SECTION_ICON} aria-hidden="true" />}>
            <Switch>
              <Match when={!user()}>
                <p data-test="profile-signed-out" class="text-sm text-muted-foreground">
                  Sign in to set a display name, pronouns and Discord name.
                </p>
              </Match>
              <Match when={profile()}>
                {(loaded) => <ProfileForm profile={loaded()} />}
              </Match>
              <Match when={profile() == null}>
                <p data-test="profile-load-error" role="alert" class="text-sm text-destructive-text">
                  Your profile could not be loaded. Check your connection and reload the page.
                </p>
              </Match>
            </Switch>
          </SettingsSection>

          <SettingsSection data-test="appearance-section" title="Appearance" icon={<Palette class={SETTINGS_SECTION_ICON} aria-hidden="true" />}>
            <ThemeChoice />
          </SettingsSection>

          <CharacterTabsSection />

          <Show when={user()}>
            {(signedIn) => <DeleteAccountSection userId={signedIn().uid} />}
          </Show>
        </div>
      </div>
    </Show>
  )
}
