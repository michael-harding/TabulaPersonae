import { createSignal, For, Show } from "solid-js"
import { Dynamic } from "solid-js/web"
import Pencil from "lucide-solid/icons/pencil"
import Plus from "lucide-solid/icons/plus"
import Trash2 from "lucide-solid/icons/trash-2"
import UserRound from "lucide-solid/icons/user-round"
import Users from "lucide-solid/icons/users"

import { useMyCharacters } from "@/hooks/use-my-characters"
import { useAuth } from "@/lib/auth-context"
import { useCampaign, useLoadedCampaign } from "@/lib/campaign-context"
import { CAMPAIGN_MAX_PLAYER_ENTRIES, createPlayer, nextOrder, sortedEntries, type CampaignPlayer } from "@/lib/campaign-types"
import { publicSheetPath } from "@/lib/module-registry"
import { useReadOnly } from "@/lib/read-only-context"
import { useUserProfile } from "@/lib/user-profile-context"
import { cn, TOUCH_TARGET_BOX } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ConfirmButton } from "@/components/ui/confirm-button"
import { ExternalImage } from "@/components/ui/external-image"
import { ExternalLink } from "@/components/ui/external-link"
import { Tooltip } from "@/components/ui/tooltip"

import { PlayerEditModal, playerFields, type PlayerFields } from "./player-edit-modal"

/** A linked character's links are to its shared sheet, and only while it is shared. */
function sheetLinks(player: CampaignPlayer): { sheet: string; backstory: string } {
  if (player.characterId == null) return { sheet: player.characterSheetUrl, backstory: player.backstoryUrl }
  if (!player.characterIsPublic) return { sheet: "", backstory: "" }
  return { sheet: publicSheetPath(player.characterId), backstory: publicSheetPath(player.characterId, "notes") }
}

function classLine(player: CampaignPlayer): string {
  const className = [player.className, player.subclass && `(${player.subclass})`].filter(Boolean).join(" ")
  return [className, player.level != null && `Level ${player.level}`, player.background].filter(Boolean).join(" · ")
}

function PlayerCard(props: { player: CampaignPlayer; onEdit: () => void; onDelete: () => void }) {
  const isReadOnly = useReadOnly()
  const links = () => sheetLinks(props.player)
  const subject = () => props.player.characterName || props.player.playerName || "player"
  // Removing a linked card leaves the character itself alone, which "Delete" would suggest otherwise
  const linked = () => props.player.characterId != null

  return (
    <article data-test={`player-card-${props.player.id}`} class="flex gap-3 rounded-lg border p-3">
      <ExternalImage
        data-test={`player-portrait-${props.player.id}`}
        src={props.player.portraitUrl}
        alt=""
        class="h-16 w-16 shrink-0 rounded-md object-cover"
        loading="lazy"
      />
      <div class="min-w-0 flex-1 space-y-1">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <Show when={props.player.characterName}>
              <h2 data-test={`player-character-name-${props.player.id}`} class="font-semibold">{props.player.characterName}</h2>
            </Show>
            <Show when={props.player.playerName}>
              {/* A smaller heading than the character's, under it */}
              <Dynamic
                component={props.player.characterName ? "h3" : "h2"}
                data-test={`player-name-${props.player.id}`}
                class={props.player.characterName ? "text-sm text-muted-foreground" : "font-semibold"}
              >
                {props.player.playerName}
              </Dynamic>
            </Show>
          </div>
          <Show when={!isReadOnly()}>
            <div class="flex shrink-0 items-center">
              <Tooltip content="Edit player">
                <button
                  type="button"
                  data-test={`player-edit-${props.player.id}`}
                  aria-label={`Edit ${subject()}`}
                  onClick={() => props.onEdit()}
                  class={cn(TOUCH_TARGET_BOX, "text-muted-foreground hover:text-foreground")}
                >
                  <Pencil class="h-4 w-4" aria-hidden="true" />
                </button>
              </Tooltip>
              <Tooltip content={linked() ? "Remove from campaign" : "Delete player"}>
                <ConfirmButton
                  data-test={`player-delete-${props.player.id}`}
                  verb={linked() ? "Remove" : "Delete"}
                  subject={subject()}
                  variant="ghostDestructive"
                  size="bareIcon"
                  onConfirm={() => props.onDelete()}
                >
                  <Trash2 class="h-4 w-4" aria-hidden="true" />
                </ConfirmButton>
              </Tooltip>
            </div>
          </Show>
        </div>
        <Show when={classLine(props.player)}>
          {(line) => <p data-test={`player-class-${props.player.id}`} class="text-sm">{line()}</p>}
        </Show>
        <Show when={props.player.discordName}>
          <p data-test={`player-discord-${props.player.id}`} class="text-sm text-muted-foreground">Discord: {props.player.discordName}</p>
        </Show>
        <Show when={links().sheet || links().backstory}>
          <div class="flex flex-wrap gap-x-4 text-sm">
            <Show when={links().sheet}>
              <ExternalLink data-test={`player-sheet-link-${props.player.id}`} href={links().sheet}>Character Sheet</ExternalLink>
            </Show>
            <Show when={links().backstory}>
              <ExternalLink data-test={`player-backstory-link-${props.player.id}`} href={links().backstory}>Backstory</ExternalLink>
            </Show>
          </div>
        </Show>
      </div>
    </article>
  )
}

export function PlayersModule() {
  const { update } = useCampaign()
  const campaign = useLoadedCampaign()
  const { user } = useAuth()
  const { displayName } = useUserProfile()
  const isReadOnly = useReadOnly()
  const characters = useMyCharacters()
  const players = () => sortedEntries(campaign().players)
  const full = () => players().length >= CAMPAIGN_MAX_PLAYER_ENTRIES
  const userId = () => user()?.uid ?? ""
  // null: the modal is closed. `id` is null for a new card.
  const [editing, setEditing] = createSignal<{ id: string | null; fields: PlayerFields } | null>(null)

  const openAdd = (fields: Partial<PlayerFields> = {}) => setEditing({ id: null, fields: playerFields(createPlayer(0, fields)) })
  const openEdit = (player: CampaignPlayer) => setEditing({ id: player.id, fields: playerFields(player) })

  const save = (fields: PlayerFields) => {
    const current = editing()
    if (current == null) return
    const existing = current.id == null ? null : campaign().players[current.id]
    const player: CampaignPlayer = existing != null
      ? { ...existing, ...fields }
      : { ...createPlayer(nextOrder(campaign().players)), ...fields }
    void update([{ path: ["players", player.id], value: player }])
    setEditing(null)
  }

  return (
    <Card data-sem="players-module" data-test="players-module">
      <CardHeader>
        <CardTitle class="flex flex-wrap items-center gap-2">
          <span class="flex flex-1 items-center gap-2">
            <Users class="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            Players
          </span>
          <Show when={!isReadOnly()}>
            <div class="flex flex-wrap gap-2">
              <Button data-test="players-add-mine" variant="outline" size="sm" class="gap-1" disabled={full()}
                onClick={() => openAdd({ userId: userId(), playerName: displayName() ?? "" })}>
                <UserRound class="h-3 w-3" aria-hidden="true" />
                Add Me
              </Button>
              <Button data-test="players-add" variant="outline" size="sm" class="gap-1" disabled={full()} onClick={() => openAdd()}>
                <Plus class="h-3 w-3" aria-hidden="true" />
                Add Player
              </Button>
            </div>
          </Show>
        </CardTitle>
      </CardHeader>
      <CardContent class="space-y-2">
        <Show when={full() && !isReadOnly()}>
          <p data-test="players-full" class="text-sm text-muted-foreground">A campaign can have up to {CAMPAIGN_MAX_PLAYER_ENTRIES} player cards.</p>
        </Show>
        <Show when={players().length > 0} fallback={<p class="text-sm text-muted-foreground">No players added yet.</p>}>
          <For each={players()}>
            {(player) => (
              <PlayerCard
                player={player}
                onEdit={() => openEdit(player)}
                onDelete={() => void update([{ path: ["players", player.id], remove: true }])}
              />
            )}
          </For>
        </Show>
      </CardContent>
      <PlayerEditModal
        open={editing() != null}
        player={editing() && { fields: editing()!.fields, isNew: editing()!.id == null }}
        characters={characters()}
        userId={userId()}
        onSave={save}
        onCancel={() => setEditing(null)}
      />
    </Card>
  )
}
