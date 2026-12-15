import { Show } from "solid-js"
import User from "lucide-solid/icons/user"

import { useAuth } from "@/lib/auth-context"
import { useUserProfile } from "@/lib/user-profile-context"

/** The signed-in account at the top of the sidebar menu. Its profile is edited on the Profile Settings page. */
export function SidebarAccount() {
  const { user } = useAuth()
  const { displayName } = useUserProfile()
  // null: the account signed in with a provider that gave no email
  const email = () => user()?.email ?? null
  const primary = () => (user() ? (displayName() ?? email() ?? "Signed In") : "Not Logged In")

  return (
    <div data-sem="sidebar-account" class="flex min-w-0 flex-1 items-center gap-2">
      <User class="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div class="min-w-0 flex-1">
        <p data-test="sidebar-menu-account" title={primary()} class="truncate text-sm text-muted-foreground">
          {primary()}
        </p>
        <Show when={displayName() != null && email()}>
          {(shownEmail) => (
            <p data-test="sidebar-menu-email" title={shownEmail()} class="truncate text-xs text-muted-foreground">
              {shownEmail()}
            </p>
          )}
        </Show>
      </div>
    </div>
  )
}
