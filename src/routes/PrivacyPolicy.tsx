import { A } from "@solidjs/router"

import { PrivacyPolicyContent } from "@/components/legal/privacy-policy-content"
import { INLINE_LINK_TARGET } from "@/lib/utils"

export default function PrivacyPolicy() {
  return (
    <div data-sem="privacy-policy-route" class="max-w-2xl mx-auto px-4 py-8 space-y-6 text-sm text-foreground">
      <div>
        <A href="/auth" class={`${INLINE_LINK_TARGET} text-primary hover:underline text-xs`} data-test="back-to-auth-link">&larr; Back</A>
      </div>
      <h1 class="text-2xl font-bold">Privacy Policy</h1>
      <PrivacyPolicyContent context="page" />
    </div>
  )
}
