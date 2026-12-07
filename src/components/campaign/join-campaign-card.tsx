import { createSignal, Show } from "solid-js"
import UserPlus from "lucide-solid/icons/user-plus"

import { useOnline } from "@/hooks/use-online"
import { useFormValidation } from "@/hooks/use-form-validation"
import { useAuth } from "@/lib/auth-context"
import { useCampaign } from "@/lib/campaign-context"
import { CAMPAIGN_MAX_MEMBERS, createPlayer } from "@/lib/campaign-types"
import { joinCampaign, updateCampaign } from "@/network/campaign-storage"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { FormErrorSummary } from "@/components/ui/form-validation"

import { MemberNameField, useMemberName } from "./member-name-field"

const REFUSED = `There is no campaign with this link, or it already has ${CAMPAIGN_MAX_MEMBERS} players.`
const FAILED = "Couldn't join the campaign. Check your connection and try again."

/** For a signed-in user who isn't a member. Knowing the link is the invitation. */
export function JoinCampaignCard() {
  const { user } = useAuth()
  const { campaignId, resubscribe } = useCampaign()
  const online = useOnline()
  const memberName = useMemberName()
  const validation = useFormValidation(() => [memberName.issue()])
  const [joining, setJoining] = createSignal(false)
  // null: no attempt has failed
  const [error, setError] = createSignal<string | null>(null)

  const join = async (event: Event) => {
    event.preventDefault()
    const uid = user()?.uid
    const name = memberName.name()
    if (!validation.validate() || uid == null || name == null) return
    setJoining(true)
    setError(null)
    const result = await joinCampaign(campaignId(), uid, name)
    setJoining(false)
    if (result !== "joined") {
      setError(result === "refused" ? REFUSED : FAILED)
      return
    }
    memberName.remember()
    // Its order is the time, so that it goes after the existing cards, which this user can't read yet
    const player = createPlayer(Date.now(), { userId: uid, playerName: name })
    void updateCampaign(campaignId(), [{ path: ["players", player.id], value: player }])
    resubscribe()
  }

  return (
    <div data-sem="join-campaign-card" class="flex flex-1 items-center justify-center p-4">
      <Card class="w-full max-w-md">
        <CardHeader>
          <CardTitle>
            <h1 class="flex items-center gap-2">
              <UserPlus class="h-5 w-5 text-primary" aria-hidden="true" />
              Join Campaign
            </h1>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form class="space-y-4" onSubmit={join} noValidate>
            <p class="text-sm text-muted-foreground">
              You've been invited to a campaign. Joining lets you see and edit it with the other players.
            </p>
            <FormErrorSummary validation={validation} />
            <MemberNameField memberName={memberName} validation={validation} />
            <Show when={error()}>
              {(message) => <p data-test="join-campaign-error" role="alert" class="text-sm text-destructive">{message()}</p>}
            </Show>
            <Show when={!online()}>
              <p data-test="join-campaign-offline" class="text-sm text-muted-foreground">Connect to the internet to join.</p>
            </Show>
            <Button data-test="join-campaign-button" type="submit" class="w-full" disabled={joining() || !online() || !memberName.ready()}>
              {joining() ? "Joining…" : "Join Campaign"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
