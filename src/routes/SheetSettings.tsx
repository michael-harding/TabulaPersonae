import { Match, Switch } from "solid-js"
import { A, useNavigate, useParams } from "@solidjs/router"
import ChevronLeft from "lucide-solid/icons/chevron-left"
import Scroll from "lucide-solid/icons/scroll"

import { useCharacter } from "@/hooks/use-character"
import { useDocumentTitle } from "@/hooks/use-document-title"
import { useSheetBackground } from "@/hooks/use-sheet-background"
import { useSheetColor } from "@/hooks/use-sheet-color"
import { INLINE_LINK_TARGET } from "@/lib/utils"
import { LoadingScreen } from "@/components/loading-screen"
import { CharacterLoadError } from "@/components/character-load-error"
import { PageHeader } from "@/components/page-header"
import { SheetSettingsSections } from "@/components/sheet-settings"
import { SidebarMenu } from "@/components/sidebar-menu"
import { MENU_BUTTON_FLOATING } from "@/components/stats-bar"

export default function SheetSettings() {
  const params = useParams()
  const navigate = useNavigate()
  const { character, characters, isLoading, loadFailed, save } = useCharacter(() => params.id, (to) => navigate(to))

  const name = () => character()?.name || "Unnamed Character"
  useDocumentTitle(() => (character() ? `${name()} Sheet Settings` : null))
  useSheetColor(() => character()?.sheetColor)
  useSheetBackground(() => character()?.sheetBackground)

  return (
    <Switch
      fallback={<LoadingScreen data-sem="sheet-settings-route" message="Loading character..." />}
    >
      <Match when={!isLoading() && loadFailed()}>
        <CharacterLoadError data-sem="sheet-settings-route" />
      </Match>
      <Match when={!isLoading() && character()}>
        {(getChar) => (
          <div data-sem="sheet-settings-route" class="px-1">
            <SidebarMenu characters={characters()} currentCharacter={getChar()} class={MENU_BUTTON_FLOATING} />

            <div class="max-w-4xl mx-auto pb-8 space-y-6">
              <PageHeader
                class="px-3 md:px-0 min-[1600px]:pt-8"
                emblem={<Scroll data-test="sheet-settings-emblem" class="text-primary" strokeWidth={1} aria-hidden="true" />}
              >
                <div class="space-y-6">
                  <A href={`/character/${getChar().id}`} class={`-mx-2 -my-3 inline-flex min-h-11 items-center gap-1 px-2 text-sm ${INLINE_LINK_TARGET}`} data-test="back-to-character-link">
                    <ChevronLeft class="h-4 w-4" aria-hidden="true" />
                    Back to {name()}
                  </A>
                  <div>
                    <h1 class="text-2xl font-bold">Sheet Settings</h1>
                    <p class="text-sm text-muted-foreground mt-1">{name()}</p>
                  </div>
                </div>
              </PageHeader>

              <SheetSettingsSections character={getChar()} onUpdate={save} />
            </div>
          </div>
        )}
      </Match>
    </Switch>
  )
}
