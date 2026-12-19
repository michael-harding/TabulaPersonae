import { createMemo, createResource, For, Show, Suspense, type JSX } from "solid-js"
import MapIcon from "lucide-solid/icons/map"

import { useLinkedCharacterRefresh } from "@/hooks/use-linked-character-refresh"
import { useMyCampaigns } from "@/hooks/use-my-campaigns"
import { useAuth } from "@/lib/auth-context"
import { publicCampaignPath, publicCampaignTabs, type Campaign } from "@/lib/campaign-types"
import type { Character } from "@/lib/character-types"
import { getPublicCampaign } from "@/network/campaign-storage"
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
  const myCampaigns = useMyCampaigns()
  const campaigns = createMemo(() => myCampaigns()
    .filter((campaign) => Object.values(campaign.characters).some((player) => player.characterId === props.character.id)))

  // The cards show a copy of the character, which only its owner can bring up to date. Every campaign, so that one
  // the character has been unlinked from is noticed too.
  useLinkedCharacterRefresh(myCampaigns, () => [props.character])

  return (
    <CampaignsCard>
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
              <CampaignTabLinks
                campaign={campaign}
                tabs={campaign.tabConfig.tabs}
                href={(tabId) => `/campaign/${campaign.id}?tab=${encodeURIComponent(tabId)}`}
              />
            )}
          </For>
        </Show>
      </Show>
    </CampaignsCard>
  )
}

function CampaignsCard(props: { children: JSX.Element }) {
  return (
    <Card data-sem="character-campaigns-module" data-test="character-campaigns-module">
      <CardHeader>
        <CardTitle class="flex items-center gap-2">
          <MapIcon class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          Campaigns
        </CardTitle>
      </CardHeader>
      <CardContent class="space-y-4">{props.children}</CardContent>
    </Card>
  )
}

function CampaignTabLinks(props: { campaign: Campaign; tabs: Campaign["tabConfig"]["tabs"]; href: (tabId: string) => string }) {
  return (
    <section data-test={`character-campaign-${props.campaign.id}`} class="space-y-1">
      <h2 class="font-semibold">{props.campaign.name || "Unnamed Campaign"}</h2>
      <ul class="flex flex-wrap gap-x-4 text-sm">
        <For each={props.tabs}>
          {(tab) => (
            <li>
              <ExternalLink data-test={`character-campaign-tab-${props.campaign.id}-${tab.id}`} href={props.href(tab.id)}>
                {tab.label}
              </ExternalLink>
            </li>
          )}
        </For>
      </ul>
    </section>
  )
}

/** On a shared sheet: the shared campaigns the character plays in, with a link to each of their public tabs. */
export function PublicCharacterCampaignsModule(props: { character: Character }) {
  const [campaigns] = createResource(() => props.character.campaignIds ?? [], async (ids) => {
    const found = await Promise.all(ids.map((id) => getPublicCampaign(id)))
    // The list can still name a campaign the character has since left
    return found
      .filter((campaign): campaign is Campaign => campaign != null
        && Object.values(campaign.characters).some((card) => card.characterId === props.character.id))
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  })

  return (
    <CampaignsCard>
      {/* Its own boundary, so that reading the campaigns doesn't put the whole sheet back to loading */}
      <Suspense>
        <Show when={campaigns()}>
          {(list) => (
            <Show when={list().length > 0} fallback={<p class="text-sm text-muted-foreground">Not in any shared campaigns.</p>}>
              <For each={list()}>
                {(campaign) => (
                  <CampaignTabLinks
                    campaign={campaign}
                    tabs={publicCampaignTabs(campaign.tabConfig)}
                    href={(tabId) => publicCampaignPath(campaign.id, tabId)}
                  />
                )}
              </For>
            </Show>
          )}
        </Show>
      </Suspense>
    </CampaignsCard>
  )
}
