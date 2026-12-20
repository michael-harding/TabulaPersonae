import { createSignal, createEffect, createMemo, For, Show } from "solid-js"
import { useNavigate, A } from "@solidjs/router"
import Plus from "lucide-solid/icons/plus"
import Sword from "lucide-solid/icons/sword"
import Trash2 from "lucide-solid/icons/trash-2"

import { type Character, createDefaultCharacter } from "@/lib/character-types"
import { getEffectiveMaxHp, getEffectiveValue } from "@/lib/character-utils"
import { sheetColorAttributes } from "@/lib/sheet-color"
import { useStorageManager } from "@/lib/storage-manager"
import { APP_NAME_HEADING, cn, HOVER_ACCENT } from "@/lib/utils"
import { useAuth } from "@/lib/auth-context"
import { unlinkCharacterFromCampaigns } from "@/lib/campaign-links"
import { notifyIfFailed, saveImportedCharacters } from "@/lib/save-feedback"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { AppLogo } from "@/components/app-logo"
import { CampaignsSection } from "@/components/campaign/campaigns-section"
import { CharacterPortrait } from "@/components/character-portrait"
import { LoadingScreen } from "@/components/loading-screen"
import { PageHeader } from "@/components/page-header"
import { SidebarMenu } from "@/components/sidebar-menu"
import { MENU_BUTTON_FLOATING } from "@/components/stats-bar"

export default function Home() {
  const [characters, setCharacters] = createSignal<Character[]>([])
  const [isLoading, setIsLoading] = createSignal(true)
  const navigate = useNavigate()
  const { user, skipAuth, loading: authLoading } = useAuth()
  const storageManager = useStorageManager()

  const loadCharacters = () =>
    storageManager().getCharacters()
      .then((chars) => setCharacters(chars))
      .catch((err) => console.error("Failed to load characters:", err))

  createEffect(() => {
    if (authLoading()) return
    if (!user() && !skipAuth()) {
      navigate("/auth")
      return
    }
    setIsLoading(true)
    loadCharacters().finally(() => setIsLoading(false))
  })

  // None of these wait for the save before showing its result: offline, a signed-in user's write
  // stays pending until the server answers (see notifyIfFailed).
  const createNewCharacter = () => {
    const newCharacter = createDefaultCharacter()
    setCharacters((prev) => [...prev, newCharacter])
    notifyIfFailed(storageManager().saveCharacter(newCharacter), {
      title: "Character not saved",
      description: "The new character could not be saved.",
    })
    navigate(`/character/${newCharacter.id}`)
  }

  const handleImport = (toImport: Character[]) => {
    const { imported, saved } = saveImportedCharacters(toImport, storageManager().saveCharacter)
    setCharacters((prev) => [...prev, ...imported])
    if (imported.length > 0) navigate(`/character/${imported[0].id}`)
    return saved
  }

  const handleDeleteCharacter = async (characterId: string) => {
    const deleted = characters().find((c) => c.id === characterId)
    setCharacters((prev) => prev.filter((c) => c.id !== characterId))
    const succeeded = await notifyIfFailed(storageManager().deleteCharacter(characterId), {
      title: "Character not deleted",
      description: `${deleted?.name || "The character"} could not be deleted.`,
    })
    // It still exists, so show it again
    if (!succeeded) loadCharacters()
    const uid = user()?.uid
    if (succeeded && uid != null) void unlinkCharacterFromCampaigns(uid, characterId)
  }

  return (
    <Show
      when={!isLoading() && !authLoading()}
      fallback={<LoadingScreen data-sem="home-route" message="Loading your characters..." />}
    >
      <div data-sem="home-route" class="bg-background px-4 pb-4">
        <SidebarMenu characters={characters()} onImport={handleImport} class={MENU_BUTTON_FLOATING} />

        <div class="max-w-4xl mx-auto">
          <div class="text-center pb-12">
            <PageHeader
              class="mb-8  min-[1600px]:mb-16 min-[1600px]:mt-8 min-[1600px]:pt-16"
              emblem={<AppLogo data-test="home-logo" size={256} />}
            >
              <div class="md:text-left">
                <h1 class={`text-4xl font-bold mb-4 ${APP_NAME_HEADING}`}>TabulaPersonae</h1>
                <p class="text-xl text-muted-foreground">Create and manage your characters and campaigns</p>
              </div>
            </PageHeader>

            <div class="space-y-12">
            <CampaignsSection />

            <section data-sem="characters-section" aria-labelledby="characters-heading" class="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h2 id="characters-heading" class="text-left text-2xl font-semibold text-foreground">Characters</h2>
              <Show when={characters().length > 0}>
                <Button data-test="create-new-character-button" onClick={createNewCharacter} variant="outline" class="gap-2 bg-transparent">
                  <Plus class="h-4 w-4" aria-hidden="true" />
                  New Character
                </Button>
              </Show>
            </div>
            <Show
              when={characters().length > 0}
              fallback={
                <div class="space-y-4">
                  <p class="text-muted-foreground">
                    You don't have any characters yet. Create your first character to get started!
                  </p>
                  <Button data-test="create-first-character-button" onClick={createNewCharacter} size="lg" class="gap-2">
                    <Plus class="h-5 w-5" aria-hidden="true" />
                    Create Your First Character
                  </Button>
                </div>
              }
            >
              <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <For each={characters()}>
                    {(character) => {
                      const ac = createMemo(() => getEffectiveValue(character, "armorClass"))
                      return (
                      <Card
                        data-test={`character-card-${character.id}`}
                        class="cursor-pointer hover:shadow-lg transition-shadow relative group flex flex-col"
                        {...sheetColorAttributes(character.sheetColor)}
                      >
                        <ConfirmButton
                          data-test={`delete-character-button-${character.id}`}
                          variant="ghost"
                          size="icon"
                          verb="Delete"
                          subject={character.name || "character"}
                          class="absolute top-2 right-2 z-10 border border-transparent hover:border-input"
                          onClick={(e) => e.stopPropagation()}
                          onConfirm={() => handleDeleteCharacter(character.id)}
                        >
                          <Trash2 class="h-4 w-4" aria-hidden="true" />
                        </ConfirmButton>

                        {/* The name is large text, which needs only 3:1, so it keeps its sheet colour on the
                            hover highlight. The muted lines are small text, which needs 4.5:1, so they take
                            the accent's foreground. The link is its own group, not the Card's, because the
                            delete button sits outside it. */}
                        <A
                          href={`/character/${character.id}`}
                          class={cn("group/link block flex-1 rounded-[calc(var(--radius)-1px)] transition-colors", HOVER_ACCENT)}
                        >
                          <CharacterPortrait
                            data-test={`character-card-portrait-${character.id}`}
                            character={character}
                            alt=""
                            class="mx-auto mt-6 block h-24 w-24"
                            loading="lazy"
                          />
                          <CardHeader>
                            <CardTitle class="flex items-center gap-2 pr-8">
                              <Sword class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                              {character.name || "Unnamed Character"}
                            </CardTitle>
                          </CardHeader>
                          <CardContent>
                            <div class="space-y-2 text-sm text-muted-foreground group-hover/link:text-accent-foreground">
                              <p>Level {character.level} {character.race} {character.class}</p>
                              <p>HP: {character.hitPoints?.current ?? 0}/{getEffectiveMaxHp(character)}</p>
                              <p>AC: {ac()}</p>
                            </div>
                          </CardContent>
                        </A>
                      </Card>
                      )
                    }}
                  </For>
              </div>
            </Show>
            </section>
            </div>
          </div>
        </div>
      </div>
    </Show>
  )
}
