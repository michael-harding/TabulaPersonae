import { createResource, createSignal, Show, Suspense } from "solid-js"
import QRCode from "qrcode"

import { cn, HOVER_ACCENT, TOUCH_TARGET } from "@/lib/utils"

interface ShareLinkProps {
  url: string
  /** The field's accessible name. */
  label: string
  /** The copy button's accessible name. */
  copyLabel: string
  qrAlt: string
  /** The prefix of the field's, button's and QR code's hooks. */
  "data-test": string
}

/** A link to give to someone: a read-only field, a copy button, and a QR code for a phone. */
export function ShareLink(props: ShareLinkProps) {
  const [qrDataUrl] = createResource(() => props.url, (url) => QRCode.toDataURL(url, { width: 160, margin: 1 }))
  const [copied, setCopied] = createSignal(false)
  let input: HTMLInputElement | undefined

  return (
    <div data-sem="share-link" class="space-y-3">
      <div class="flex items-center gap-2">
        {/* The label's padding makes the 36px field a 44px touch target (ACCESSIBILITY.md §13), and its
            negative margin keeps the row's height. An input can't take the ::after that TOUCH_TARGET uses. */}
        <label data-test={`${props["data-test"]}-field`} class="-my-1 flex min-w-0 flex-1 py-1" onClick={() => input?.select()}>
          <input
            ref={input}
            type="text"
            data-test={`${props["data-test"]}-input`}
            readOnly
            value={props.url}
            aria-label={props.label}
            class="min-w-0 flex-1 h-9 rounded-md border border-input bg-background px-3 text-xs text-muted-foreground select-all"
          />
        </label>
        <button
          type="button"
          data-test={`${props["data-test"]}-copy-button`}
          aria-label={props.copyLabel}
          class={cn(TOUCH_TARGET, HOVER_ACCENT, "h-9 px-3 rounded-md border text-xs transition-colors whitespace-nowrap")}
          onClick={() => {
            navigator.clipboard.writeText(props.url)
              .then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })
              .catch(() => {})
          }}
        >
          {copied() ? "Copied!" : "Copy link"}
        </button>
      </div>
      <Show when={qrDataUrl.error}>
        <p role="alert" class="text-xs text-destructive-text">Failed to generate QR code.</p>
      </Show>
      {/* Its own boundary, so that making the code doesn't put the whole page back to loading */}
      <Suspense>
        <Show when={qrDataUrl()}>
          <img
            data-test={`${props["data-test"]}-qr`}
            src={qrDataUrl()!}
            alt={props.qrAlt}
            width={160}
            height={160}
            class="rounded-md border"
          />
        </Show>
      </Suspense>
    </div>
  )
}
