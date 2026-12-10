import { createEffect, Match, Switch, type JSX, type ParentProps } from "solid-js"
import { useLocation, useNavigate } from "@solidjs/router"
import Scroll from "lucide-solid/icons/scroll"
import WifiOff from "lucide-solid/icons/wifi-off"
import TriangleAlert from "lucide-solid/icons/triangle-alert"
import LogIn from "lucide-solid/icons/log-in"
import Lock from "lucide-solid/icons/lock"

import { useAuth } from "@/lib/auth-context"
import { useCampaign } from "@/lib/campaign-context"
import { Button } from "@/components/ui/button"

import { JoinCampaignCard, useInviteToken } from "./join-campaign-card"

function Notice(props: ParentProps<{ icon: JSX.Element; title: string; "data-test": string }>) {
  return (
    <div data-sem="campaign-notice" data-test={props["data-test"]} class="flex flex-1 items-center justify-center bg-background p-4">
      <div class="max-w-md space-y-3 text-center">
        {props.icon}
        <h1 class="text-lg font-semibold">{props.title}</h1>
        {props.children}
      </div>
    </div>
  )
}

const ICON = "mx-auto h-12 w-12"

/**
 * Shows its children only once the campaign has loaded for a member. Otherwise it says why not: signed out,
 * a guest, offline with nothing cached, or not a member, who is offered to join if they came with an invite link.
 */
export function CampaignGate(props: ParentProps) {
  const { user, skipAuth, loading, leaveGuestMode } = useAuth()
  const { status, resubscribe } = useCampaign()
  const location = useLocation()
  const navigate = useNavigate()
  const inviteToken = useInviteToken()
  const here = () => `${location.pathname}${location.search}${location.hash}`
  const signedOut = () => !loading() && user() == null && !skipAuth()

  createEffect(() => {
    if (signedOut()) navigate(`/auth?redirect=${encodeURIComponent(here())}`, { replace: true })
  })

  const loadingNotice = (
    <Notice data-test="campaign-loading" title="Loading campaign..." icon={<Scroll class={`${ICON} animate-pulse text-primary`} aria-hidden="true" />} />
  )

  return (
    <Switch>
      <Match when={loading() || signedOut()}>{loadingNotice}</Match>
      <Match when={user() == null}>
        <Notice data-test="campaign-guest" title="Sign in to join this campaign" icon={<LogIn class={`${ICON} text-muted-foreground`} aria-hidden="true" />}>
          <p class="text-sm text-muted-foreground">Campaigns are shared between players' accounts, so they can't be used as a guest.</p>
          <Button data-test="campaign-sign-in-button" onClick={() => leaveGuestMode(here())}>Sign in</Button>
        </Notice>
      </Match>
      <Match when={status() === "loading"}>{loadingNotice}</Match>
      <Match when={status() === "offline"}>
        <Notice data-test="campaign-offline" title="Offline: can't load this campaign" icon={<WifiOff class={`${ICON} text-muted-foreground`} aria-hidden="true" />}>
          <p class="text-sm text-muted-foreground">It hasn't been opened on this device before. It loads once you're back online.</p>
        </Notice>
      </Match>
      <Match when={status() === "error"}>
        <Notice data-test="campaign-error" title="Couldn't load this campaign" icon={<TriangleAlert class={`${ICON} text-destructive`} aria-hidden="true" />}>
          <Button data-test="campaign-retry-button" variant="outline" onClick={resubscribe}>Try again</Button>
        </Notice>
      </Match>
      <Match when={status() === "denied" && inviteToken()}>
        {(token) => <JoinCampaignCard token={token()} />}
      </Match>
      <Match when={status() === "denied"}>
        <Notice data-test="campaign-denied" title="You aren't in this campaign" icon={<Lock class={`${ICON} text-muted-foreground`} aria-hidden="true" />}>
          <p class="text-sm text-muted-foreground">Ask a player in the campaign for its invite link.</p>
        </Notice>
      </Match>
      <Match when={status() === "loaded"}>{props.children}</Match>
    </Switch>
  )
}
