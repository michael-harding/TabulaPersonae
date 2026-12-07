import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js"
import MapIcon from "lucide-solid/icons/map"

import { useLinkedCharacterRefresh } from "@/hooks/use-linked-character-refresh"
import { useAuth } from "@/lib/auth-context"
import type { Campaign } from "@/lib/campaign-types"
import type { Character } from "@/lib/character-types"
import { subscribeToMyCampaigns } from "@/network/campaign-storage"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ExternalLink } from "@/components/ui/external-link"

interface CharacterCampaignsModuleProps {
  character: Character
  onUpdate: (character: Character) => void
}

/** The campaigns the character plays in, with a link to each of their tabs. */
export function CharacterCampaignsModule(props: CharacterCampaignsModuleProps) {
  const { user, leaveGuestMode } = useAuth()
  const [myCampaigns, setMyCampaigns] = createSignal<Campaign[]>([])
  createEffect(() => {
    const uid = user()?.uid
    setMyCampaigns([])
    if (uid == null) return
    onCleanup(subscribeToMyCampaigns(uid, setMyCampaigns))
  })
  const campaigns = createMemo(() => myCampaigns()
    .filter((campaign) => Object.values(campaign.players).some((player) => player.characterId === props.character.id))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)))

  // The cards show a copy of the character, which only its owner can bring up to date
  useLinkedCharacterRefresh(campaigns, () => [props.character])

  return (
    <Card data-sem="character-campaigns-module" data-test="character-campaigns-module">
      <CardHeader>
        <CardTitle class="flex items-center gap-2">
          <MapIcon class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          Campaigns
        </CardTitle>
      </CardHeader>
      <CardContent class="space-y-4">
        <Show
          when={user() != null}
          fallback={
            <div class="flex flex-wrap items-center gap-3">
              <p class="text-sm text-muted-foreground">Sign in to use campaigns.</p>
              <Button data-test="character-campaigns-sign-in" variant="outline" size="sm" onClick={() => leaveGuestMode(`/character/${props.character.id}`)}>
                Sign in
              </Button>
            </div>
          }
        >
          <Show
            when={campaigns().length > 0}
            fallback={
              <p class="text-sm text-muted-foreground">
                Not in any campaigns yet. Link this character from a campaign's Players module.
              </p>
            }
          >
            <For each={campaigns()}>
              {(campaign) => (
                <section data-test={`character-campaign-${campaign.id}`} class="space-y-1">
                  <h3 class="font-semibold">{campaign.name || "Unnamed Campaign"}</h3>
                  <ul class="flex flex-wrap gap-x-4 text-sm">
                    <For each={campaign.tabConfig.tabs}>
                      {(tab) => (
                        <li>
                          <ExternalLink data-test={`character-campaign-tab-${campaign.id}-${tab.id}`} href={`/campaign/${campaign.id}?tab=${encodeURIComponent(tab.id)}`}>
                            {tab.label}
                          </ExternalLink>
                        </li>
                      )}
                    </For>
                  </ul>
                </section>
              )}
            </For>
          </Show>
        </Show>
      </CardContent>
    </Card>
  )
}
