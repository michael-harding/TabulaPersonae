import { createContext, createEffect, createMemo, createSignal, onCleanup, untrack, useContext, type Accessor, type ParentProps } from "solid-js"
import { createStore, reconcile } from "solid-js/store"

import { useCampaignMigration } from "@/hooks/use-campaign-migration"
import { useInviteRenewal } from "@/hooks/use-invite-renewal"
import { useMemberProfileSync } from "@/hooks/use-member-profile-sync"
import { useOnline } from "@/hooks/use-online"
import { usePublicCopySync } from "@/hooks/use-public-copy-sync"
import { useAuth } from "@/lib/auth-context"
import { isFromNewerApp, migrateCampaign } from "@/lib/campaign-migrations"
import { notifyIfFailed } from "@/lib/save-feedback"
import { publicCampaignPath, type Campaign } from "@/lib/campaign-types"
import { subscribeToCampaign, updateCampaign, type CampaignChange } from "@/network/campaign-storage"

/**
 * - `offline`: nothing cached, and no connection to ask the server.
 * - `denied`: not a member, or no such campaign. The rules make the two look the same.
 */
export type CampaignStatus = "loading" | "loaded" | "offline" | "denied" | "error"

export interface CampaignContextValue {
  campaignId: Accessor<string>
  /** Null until loaded, and whenever the user can't read it. Brought up to this app's version of the data model. */
  campaign: Accessor<Campaign | null>
  status: Accessor<CampaignStatus>
  isOwner: Accessor<boolean>
  /**
   * A member with a connection, on an app that can read the campaign. Offline, edits would wait unseen by the
   * others, so the campaign is locked.
   */
  canEdit: Accessor<boolean>
  /** Saved by a newer version of the app, which this one can't read correctly, so it is locked until a refresh. */
  fromNewerApp: Accessor<boolean>
  /**
   * Applies the changes together, telling the user if they could not be saved. Shown at once, without waiting
   * for the server.
   */
  update: (changes: CampaignChange[]) => Promise<boolean>
  /** Listens again: Firestore stops a listener for good once it is refused, as before joining. */
  resubscribe: () => void
  /** The page showing the campaign, for links to its own tabs and cards: the members' page or the public one. */
  pagePath: Accessor<string>
}

const CampaignContext = createContext<CampaignContextValue>()

export function useCampaign() {
  const ctx = useContext(CampaignContext)
  if (!ctx) throw new Error("useCampaign must be used within a CampaignProvider")
  return ctx
}

/**
 * For a campaign module, which CampaignGate shows only once the campaign has loaded. Keeps the last version while
 * the gate is taking the module away, so that it never sees none.
 */
export function useLoadedCampaign(): Accessor<Campaign> {
  const { campaign } = useCampaign()
  const loaded = untrack(campaign)
  if (loaded == null) throw new Error("useLoadedCampaign must be used inside CampaignGate")
  return createMemo((last) => campaign() ?? last, loaded)
}

export function CampaignProvider(props: ParentProps<{ campaignId: string }>) {
  const { user } = useAuth()
  const online = useOnline()
  // Each snapshot brings new objects. Merged into a store by id, what didn't change stays the same object, so
  // lists over it keep their elements, and the local state in them (a name being typed, an open draft).
  // null: not loaded, or not readable
  const [state, setState] = createStore<{ campaign: Campaign | null }>({ campaign: null })
  const campaign = () => state.campaign
  // The campaign as stored, before it was migrated to show here. null: none loaded
  const [stored, setStored] = createSignal<Pick<Campaign, "id" | "schemaVersion"> | null>(null)
  const setCampaign = (next: Campaign | null) => {
    setStored(next == null ? null : { id: next.id, schemaVersion: next.schemaVersion })
    setState("campaign", next == null ? null : reconcile(migrateCampaign(next), { key: "id" }))
  }
  const [status, setStatus] = createSignal<CampaignStatus>("loading")
  const [subscription, setSubscription] = createSignal(0)
  // null: signed out
  const userId = createMemo(() => user()?.uid ?? null)

  createEffect(() => {
    subscription()
    const id = props.campaignId
    const uid = userId()
    setCampaign(null)
    setStatus("loading")
    if (uid == null) return
    onCleanup(subscribeToCampaign(id, (snapshot) => {
      switch (snapshot.status) {
        case "loaded":
          // A cached copy can outlive the membership, once the member has been removed elsewhere
          if (snapshot.campaign.memberIds.includes(uid)) {
            setCampaign(snapshot.campaign)
            setStatus("loaded")
          } else {
            setCampaign(null)
            setStatus("denied")
          }
          return
        case "missing":
          setCampaign(null)
          setStatus(snapshot.fromCache ? "offline" : "denied")
          return
        case "denied":
          setCampaign(null)
          setStatus("denied")
          return
        case "error":
          // The listener has stopped, so what is shown would no longer change
          setCampaign(null)
          setStatus("error")
      }
    }))
  })

  useInviteRenewal(campaign)
  useMemberProfileSync(campaign)
  usePublicCopySync(campaign)
  useCampaignMigration(stored)

  const fromNewerApp = () => {
    const current = campaign()
    return current != null && isFromNewerApp(current)
  }

  const isOwner = () => {
    const uid = userId()
    return uid != null && campaign()?.ownerId === uid
  }

  const update = (changes: CampaignChange[]) =>
    notifyIfFailed(updateCampaign(props.campaignId, changes, { isPublic: campaign()?.isPublic ?? false }), {
      title: "Campaign not saved",
      description: "Your latest change to the campaign could not be saved.",
    })

  const value: CampaignContextValue = {
    campaignId: () => props.campaignId,
    campaign,
    status,
    isOwner,
    canEdit: () => online() && campaign() != null && !fromNewerApp(),
    fromNewerApp,
    update,
    resubscribe: () => setSubscription((n) => n + 1),
    pagePath: () => `/campaign/${props.campaignId}`,
  }

  return <CampaignContext.Provider value={value}>{props.children}</CampaignContext.Provider>
}

/**
 * A shared campaign's public copy, as read once by anyone: loaded from the start, and never editable. Give it
 * migrated, as `migrateCampaign` returns it.
 */
export function PublicCampaignProvider(props: ParentProps<{ campaign: Campaign }>) {
  const value: CampaignContextValue = {
    campaignId: () => props.campaign.id,
    campaign: () => props.campaign,
    status: () => "loaded",
    isOwner: () => false,
    canEdit: () => false,
    fromNewerApp: () => isFromNewerApp(props.campaign),
    update: () => Promise.resolve(false),
    resubscribe: () => {},
    pagePath: () => publicCampaignPath(props.campaign.id),
  }
  return <CampaignContext.Provider value={value}>{props.children}</CampaignContext.Provider>
}
