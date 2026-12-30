import { createMemo, createSignal, Show, type JSX } from "solid-js"

import { useCampaignSessions } from "@/hooks/use-campaign-sessions"
import { useCampaign, useLoadedCampaign } from "@/lib/campaign-context"
import { taggedWith } from "@/lib/campaign-search"
import { Modal, ModalContent, ModalDescription, ModalHeader, ModalTitle } from "@/components/ui/modal"

import { CampaignSearchResults } from "./campaign-search-results"

/** Everything in the campaign with a tag, listed as the Search module lists its results. */
function TagSearchModal(props: { tag: string | null; onClose: () => void }) {
  const { campaignId } = useCampaign()
  const campaign = useLoadedCampaign()
  // Only while open: a card's tags don't need the session notes until one is clicked
  const sessions = useCampaignSessions(() => (props.tag == null ? null : campaignId()))
  const results = createMemo(() => (props.tag == null ? [] : taggedWith(campaign(), sessions(), props.tag)))

  return (
    <Modal open={props.tag != null} onOpenChange={(open) => { if (!open) props.onClose() }}>
      <ModalContent data-test="tag-search-dialog" class="max-w-lg">
        <Show when={props.tag}>
          {(tag) => (
            <>
              <ModalHeader>
                <ModalTitle>Tagged “{tag()}”</ModalTitle>
                <ModalDescription>Everything in the campaign with this tag.</ModalDescription>
              </ModalHeader>
              <CampaignSearchResults results={results()} hook="tag-search" onNavigate={props.onClose} />
            </>
          )}
        </Show>
      </ModalContent>
    </Modal>
  )
}

/** Showing what else has a tag, with the modal to show it in, which the caller places. */
export function useTagSearch(): { show: (tag: string) => void; modal: JSX.Element } {
  // null: closed
  const [tag, setTag] = createSignal<string | null>(null)
  return {
    show: (next) => setTag(next),
    modal: <TagSearchModal tag={tag()} onClose={() => setTag(null)} />,
  }
}
