import { Match, Switch } from "solid-js"
import { A, useNavigate, useParams } from "@solidjs/router"
import ChevronLeft from "lucide-solid/icons/chevron-left"

import { useCharacter } from "@/hooks/use-character"
import { useDocumentTitle } from "@/hooks/use-document-title"
import { useSheetBackground } from "@/hooks/use-sheet-background"
import { useSheetColor } from "@/hooks/use-sheet-color"
import { INLINE_LINK_TARGET } from "@/lib/utils"
import { CharacterLoadError } from "@/components/character-load-error"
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
      fallback={
        <div data-sem="sheet-settings-route" class="flex flex-1 items-center justify-center">
          <p role="status" class="text-muted-foreground">Loading character...</p>
        </div>
      }
    >
      <Match when={!isLoading() && loadFailed()}>
        <CharacterLoadError data-sem="sheet-settings-route" />
      </Match>
      <Match when={!isLoading() && character()}>
        {(getChar) => (
          <div data-sem="sheet-settings-route">
            <SidebarMenu characters={characters()} currentCharacter={getChar()} class={MENU_BUTTON_FLOATING} />

            {/* Below md the column reaches the left edge, where the floating menu button would cover the Back
                link */}
            <div class="max-w-2xl mx-auto px-4 pt-16 pb-8 md:pt-8 space-y-6">
              <A href={`/character/${getChar().id}`} class={`-mx-2 -my-3 inline-flex min-h-11 items-center gap-1 px-2 text-sm ${INLINE_LINK_TARGET}`} data-test="back-to-character-link">
                <ChevronLeft class="h-4 w-4" aria-hidden="true" />
                Back to {name()}
              </A>

              <div>
                <h1 class="text-2xl font-bold">Sheet Settings</h1>
                <p class="text-sm text-muted-foreground mt-1">{name()}</p>
              </div>

              <SheetSettingsSections character={getChar()} onUpdate={save} />
            </div>
          </div>
        )}
      </Match>
    </Switch>
  )
}
