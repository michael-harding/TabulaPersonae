import { createSignal, createUniqueId, For, Match, Show, Switch, type JSX } from "solid-js"
import { Dynamic } from "solid-js/web"
import { A } from "@solidjs/router"
import PanelLeftOpen from "lucide-solid/icons/panel-left-open"
import Settings from "lucide-solid/icons/settings"
import Users from "lucide-solid/icons/users"
import Upload from "lucide-solid/icons/upload"
import Download from "lucide-solid/icons/download"
import Moon from "lucide-solid/icons/moon"
import Sun from "lucide-solid/icons/sun"
import Monitor from "lucide-solid/icons/monitor"
import LogOut from "lucide-solid/icons/log-out"
import LogIn from "lucide-solid/icons/log-in"
import MapIcon from "lucide-solid/icons/map"
import FileText from "lucide-solid/icons/file-text"
import ClipboardCopy from "lucide-solid/icons/clipboard-copy"
import History from "lucide-solid/icons/history"
import Sword from "lucide-solid/icons/sword"

import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/modal"
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger, DRAWER_TOGGLE } from "@/components/ui/drawer"
import { Button, buttonVariants } from "@/components/ui/button"
import { Collapsible, CollapsibleChevron, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { SharingSection, SheetSettingsSection, SIDEBAR_HEADING } from "@/components/sheet-settings"
import { SidebarAccount } from "@/components/sidebar-account"
import { theme, setTheme } from "@/lib/theme"
import { useAuth } from "@/lib/auth-context"
import { useUnsavedChanges } from "@/lib/unsaved-changes-context"
import { hasUnsyncedChanges } from "@/network/firebase-storage"
import { hasLocalDataAwaitingUpload } from "@/lib/local-user-data"
import { useRecentCampaigns } from "@/hooks/use-recent-campaigns"
import { useToast } from "@/hooks/use-toast"
import { parsePdfCharacterSheet, mergeWithDefault } from "@/lib/pdf-parser"
import { reconcileImportedCharacter, reconcileImportedCharacters, freshenCalculatedFields } from "@/lib/character-import-reconciliation"
import { migrateCharacter, migrateCharacters } from "@/lib/character-migrations"
import { distinguishImportedNames } from "@/lib/character-names"
import type { Character } from "@/lib/character-types"
import { AI_IMPORT_PROMPT } from "@/lib/ai-import-prompt"
import { cn, HOVER_ACCENT } from "@/lib/utils"

const ROW =
  "flex min-h-11 w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0"
// The bar tells the current page from a hovered row, which has the same background
const CURRENT_PAGE =
  "aria-[current=page]:bg-accent aria-[current=page]:font-semibold aria-[current=page]:text-accent-foreground aria-[current=page]:shadow-[inset_3px_0_0_var(--primary)]"
const GROUP = "flex flex-col gap-0.5 border-t p-2"

const RECENT_CHARACTERS_SHOWN = 5
const RECENT_CAMPAIGNS_SHOWN = 3

function SidebarLink(props: { href: string; "data-test": string; onFollow: () => void; children: JSX.Element }) {
  const handleClick = (event: MouseEvent & { currentTarget: HTMLAnchorElement }) => {
    const opensElsewhere = event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
    // The router would navigate to the same page again, which on a sheet asks about unsaved changes
    if (event.currentTarget.getAttribute("aria-current") === "page" && !opensElsewhere) event.preventDefault()
    props.onFollow()
  }
  return (
    <A href={props.href} data-sem="sidebar-link" data-test={props["data-test"]} class={cn(ROW, CURRENT_PAGE)} onClick={handleClick}>
      {props.children}
    </A>
  )
}

/** Rendered only while the sidebar is open, so that other pages don't listen to every campaign the user is in. */
function RecentCampaigns(props: { onFollow: () => void }) {
  const headingId = createUniqueId()
  const campaigns = useRecentCampaigns(RECENT_CAMPAIGNS_SHOWN)
  return (
    <Show when={campaigns().length > 0}>
      <nav aria-labelledby={headingId} class={GROUP}>
        <h3 id={headingId} class={cn(SIDEBAR_HEADING, "px-2 py-2")}>
          <History class="h-4 w-4 text-primary" aria-hidden="true" />
          Recent Campaigns
        </h3>
        <For each={campaigns()}>
          {(campaign) => (
            <SidebarLink href={`/campaign/${campaign.id}`} data-test={`sidebar-recent-campaign-${campaign.id}`} onFollow={props.onFollow}>
              <MapIcon aria-hidden="true" />
              <span class="truncate">{campaign.name || "Unnamed Campaign"}</span>
            </SidebarLink>
          )}
        </For>
      </nav>
    </Show>
  )
}

interface SidebarMenuProps {
  /** The most recently saved first. */
  characters: Character[]
  /**
   * Resolves whether every character was saved, telling the user itself when one was not. Given only on the
   * character list: importing from another page would seem to change that page.
   */
  onImport?: (characters: Character[]) => Promise<boolean>
  currentCharacter?: Character
  onUpdateCharacter?: (character: Character) => void
  /**
   * For the character sheet, whose background can decide light or dark itself, leaving the toggle without
   * effect.
   */
  hideThemeToggle?: boolean
  /** On a campaign's pages, for the link to its settings. */
  campaignId?: string
  class?: string
}

export function SidebarMenu(props: SidebarMenuProps) {
  const { user, logout } = useAuth()
  const { toast } = useToast()
  const [isOpen, setIsOpen] = createSignal(false)
  // A modal waits until the closing sidebar has handed focus back to the menu button (see onCloseAutoFocus).
  // Opened sooner, that hand-back would pull focus out of it.
  let afterClose: (() => void) | undefined
  const closeThen = (next: () => void) => {
    afterClose = next
    setIsOpen(false)
  }
  // Reopening before the close finishes drops the action chosen. Otherwise a later, unrelated close would
  // run it, signing the user out unasked.
  const handleOpenChange = (open: boolean) => {
    if (open) afterClose = undefined
    setIsOpen(open)
  }
  const handleDrawerCloseAutoFocus = () => {
    const next = afterClose
    afterClose = undefined
    // After the drawer's own focus hand-back, which follows this handler
    if (next) queueMicrotask(next)
  }
  const [isImportOpen, setIsImportOpen] = createSignal(false)
  const [isPdfParsing, setIsPdfParsing] = createSignal(false)
  const [isAiPromptShown, setIsAiPromptShown] = createSignal(false)
  // "failed" means the device's data could not be removed, so the user is still signed in. Kept apart from
  // whether the dialog is open, so that its text stays put while it animates closed.
  const [signOutDialog, setSignOutDialog] = createSignal<"unsynced" | "failed">("unsynced")
  const [isSignOutDialogOpen, setIsSignOutDialogOpen] = createSignal(false)
  const showSignOutDialog = (kind: "unsynced" | "failed") => {
    setSignOutDialog(kind)
    setIsSignOutDialogOpen(true)
  }
  // After a failed sign-out Firestore is already shut down (see logout in auth-context.tsx), so nothing can
  // be read or saved until the page reloads
  const handleSignOutDialogOpenChange = (open: boolean) => {
    if (!open && signOutDialog() === "failed") window.location.reload()
    else setIsSignOutDialogOpen(open)
  }
  let fileInputRef!: HTMLInputElement
  let pdfInputRef!: HTMLInputElement

  const dateStr = () => new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)

  const makeDownload = (content: string, filename: string) => {
    const dataBlob = new Blob([content], { type: "application/json" })
    const url = URL.createObjectURL(dataBlob)
    const link = document.createElement("a")
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const handleExport = () => {
    try {
      if (props.currentCharacter) {
        const char = freshenCalculatedFields(props.currentCharacter)
        makeDownload(JSON.stringify(char, null, 2), `${char.name || "character"}-${dateStr()}.json`)
        toast({ title: "Export Successful", description: `Exported ${char.name || "character"} successfully!` })
      } else {
        const chars = props.characters.map(freshenCalculatedFields)
        makeDownload(JSON.stringify(chars, null, 2), `all-characters-${dateStr()}.json`)
        toast({ title: "Export Successful", description: `Exported ${chars.length} characters successfully!` })
      }
    } catch (error) {
      toast({ title: "Export Failed", description: "Failed to export", variant: "destructive" })
      console.error("Export error:", error)
    }
  }

  // The dialog doesn't wait for the save: offline, it stays pending until the server answers (see
  // notifyIfFailed)
  const confirmWhenSaved = (saved: Promise<boolean>, confirmation: { title: string; description: string }) => {
    saved.then((succeeded) => {
      if (succeeded) toast(confirmation)
    })
  }

  const prepareImport = (characters: Character[]) => distinguishImportedNames(characters, props.characters)

  const handleFileImport = (event: Event) => {
    const file = (event.target as HTMLInputElement).files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target?.result as string)
        if (Array.isArray(data)) {
          const valid = data.filter((c) => c && typeof c === "object" && c.id && c.name != null)
          if (valid.length === 0) {
            toast({ title: "Import Failed", description: "No valid characters found in file", variant: "destructive" })
            return
          }
          const reconciled = prepareImport(reconcileImportedCharacters(migrateCharacters(valid)))
          confirmWhenSaved(props.onImport!(reconciled), {
            title: "Import Successful",
            description: `Imported ${reconciled.length} characters successfully!`,
          })
        } else if (data && typeof data === "object" && data.id) {
          const [reconciled] = prepareImport([reconcileImportedCharacter(migrateCharacter(data))])
          confirmWhenSaved(props.onImport!([reconciled]), {
            title: "Import Successful",
            description: `Imported ${reconciled.name || "character"} successfully!`,
          })
        } else {
          toast({ title: "Import Failed", description: "Invalid character file format", variant: "destructive" })
        }
        setIsImportOpen(false)
      } catch {
        toast({ title: "Import Failed", description: "Failed to parse character file", variant: "destructive" })
      }
    }
    reader.readAsText(file)
    if (fileInputRef) fileInputRef.value = ""
  }

  const handlePdfImport = async (event: Event) => {
    const file = (event.target as HTMLInputElement).files?.[0]
    if (!file) return
    setIsPdfParsing(true)
    try {
      const parsed = await parsePdfCharacterSheet(file)
      const merged = mergeWithDefault(parsed)
      const [character] = prepareImport([reconcileImportedCharacter(migrateCharacter(merged))])
      confirmWhenSaved(props.onImport!([character]), {
        title: "PDF Import Successful",
        description: `Imported ${character.name || "character"} from PDF!`,
      })
      setIsImportOpen(false)
    } catch (error) {
      toast({ title: "PDF Import Failed", description: "Could not parse the PDF. Make sure it's a D&D Beyond character sheet.", variant: "destructive" })
      console.error("PDF import error:", error)
    } finally {
      setIsPdfParsing(false)
      if (pdfInputRef) pdfInputRef.value = ""
    }
  }

  // The clipboard is missing outside a secure context and can be refused, so a failed copy opens
  // the prompt for the user to copy by hand.
  const copyAiPrompt = () => {
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(AI_IMPORT_PROMPT))
      .then(() => toast({ title: "Prompt copied", description: "Paste it into your chatbot, along with photos of your sheet." }))
      .catch(() => {
        setIsAiPromptShown(true)
        toast({ title: "Could not copy the prompt", description: "Select the prompt below and copy it yourself.", variant: "destructive" })
      })
  }

  const themeIcon = () => {
    switch (theme()) {
      case "dark": return Moon
      case "light": return Sun
      default: return Monitor
    }
  }

  const signOutNow = async () => {
    try {
      await logout()
      window.location.reload()
    } catch {
      // logout has already logged the error
      showSignOutDialog("failed")
    }
  }

  // Signing in and out both reload the page, which would lose the sheet's unsaved edits
  const unsavedChanges = useUnsavedChanges()

  // Signing out removes the user's data from this device, including anything the account has not received
  // yet
  const handleSignOut = () => closeThen(() => unsavedChanges.confirm(async () => {
    if (hasLocalDataAwaitingUpload() || await hasUnsyncedChanges()) {
      showSignOutDialog("unsynced")
    } else {
      await signOutNow()
    }
  }))

  const handleBackToLogin = () => closeThen(() => unsavedChanges.confirm(backToLogin))

  const backToLogin = async () => {
    localStorage.removeItem("dnd-skip-auth")
    try {
      await logout()
    } catch {
      // logout has already logged the error. Leaving guest mode goes ahead regardless: signing
      // out removes nothing of a guest's, so there is nothing half-done to stay and report.
    }
    window.location.reload()
  }

  const recentHeadingId = createUniqueId()
  const recentCharacters = () => {
    const recent = props.characters.slice(0, RECENT_CHARACTERS_SHOWN)
    const current = props.currentCharacter
    if (current == null) return recent
    if (!recent.some((c) => c.id === current.id)) return [current, ...recent]
    // `characters` was loaded with the sheet, so its copy misses a name changed since
    return recent.map((c) => (c.id === current.id ? current : c))
  }

  const exportLabel = () =>
    props.currentCharacter
      ? `Export ${props.currentCharacter.name || "Character"}`
      : "Export All Characters"

  return (
    <>
      <Drawer open={isOpen()} onOpenChange={handleOpenChange}>
        <DrawerTrigger
          data-sem="sidebar-menu-trigger"
          data-test="sidebar-menu-trigger"
          aria-label="Open menu"
          // Must match the drawer's close button, which opens over it
          class={cn(DRAWER_TOGGLE, props.class)}
        >
          <PanelLeftOpen aria-hidden="true" />
        </DrawerTrigger>
        <DrawerContent data-test="sidebar-menu" onCloseAutoFocus={handleDrawerCloseAutoFocus}>
          <DrawerHeader data-test="sidebar-menu-header">
            <DrawerTitle class="sr-only">Menu</DrawerTitle>
            <SidebarAccount />
          </DrawerHeader>

          <nav aria-label="Main" class={GROUP}>
            <SidebarLink href="/" data-test="sidebar-all-characters-link" onFollow={() => setIsOpen(false)}>
              <Users aria-hidden="true" />
              Characters/Campaigns
            </SidebarLink>
            <SidebarLink href="/settings/tabs" data-test="sidebar-tab-settings-link" onFollow={() => setIsOpen(false)}>
              <Settings aria-hidden="true" />
              Tab Settings
            </SidebarLink>
            <Show when={props.campaignId}>
              {(campaignId) => (
                <SidebarLink href={`/campaign/${campaignId()}/settings`} data-test="sidebar-campaign-settings-link" onFollow={() => setIsOpen(false)}>
                  <Settings aria-hidden="true" />
                  Campaign Settings
                </SidebarLink>
              )}
            </Show>
          </nav>

          <RecentCampaigns onFollow={() => setIsOpen(false)} />

          <Show when={recentCharacters().length > 0}>
            <nav aria-labelledby={recentHeadingId} class={GROUP}>
              <h3 id={recentHeadingId} class={cn(SIDEBAR_HEADING, "px-2 py-2")}>
                <History class="h-4 w-4 text-primary" aria-hidden="true" />
                Recent Characters
              </h3>
              <For each={recentCharacters()}>
                {(character) => (
                  <SidebarLink
                    href={`/character/${character.id}`}
                    data-test={`sidebar-recent-character-${character.id}`}
                    onFollow={() => setIsOpen(false)}
                  >
                    <Sword aria-hidden="true" />
                    <span class="truncate">{character.name || "Unnamed Character"}</span>
                  </SidebarLink>
                )}
              </For>
            </nav>
          </Show>

          <div class={GROUP}>
            <Show when={props.onImport}>
              <button type="button" class={ROW} onClick={() => closeThen(() => setIsImportOpen(true))}>
                <Upload aria-hidden="true" />
                Import Character
              </button>
            </Show>
            <button type="button" class={ROW} onClick={() => { setIsOpen(false); handleExport() }}>
              <Download aria-hidden="true" />
              <span class="truncate">{exportLabel()}</span>
            </button>
            <Show when={!props.hideThemeToggle}>
              <button type="button" class={ROW} onClick={() => setTheme(theme() === "dark" ? "light" : "dark")}>
                <Dynamic component={themeIcon()} aria-hidden="true" data-test={`theme-icon-${theme()}`} />
                Toggle Theme
              </button>
            </Show>
          </div>

          <Show when={props.currentCharacter && props.onUpdateCharacter}>
            <SheetSettingsSection character={props.currentCharacter!} onUpdate={(c) => props.onUpdateCharacter!(c)} />
            <SharingSection character={props.currentCharacter!} onUpdate={(c) => props.onUpdateCharacter!(c)} />
          </Show>

          <div class={cn(GROUP, "mt-auto")}>
            {user() ? (
              <button type="button" class={ROW} onClick={handleSignOut}>
                <LogOut aria-hidden="true" />
                Sign Out
              </button>
            ) : (
              <button type="button" class={ROW} onClick={handleBackToLogin}>
                <LogIn aria-hidden="true" />
                Back to Login
              </button>
            )}
          </div>
        </DrawerContent>
      </Drawer>

      <Modal open={isImportOpen()} onOpenChange={setIsImportOpen}>
        <ModalContent data-test="import-dialog">
          <ModalHeader>
            <ModalTitle>Import Characters</ModalTitle>
          </ModalHeader>
          <div class="space-y-4">
            <p class="text-sm text-muted-foreground">
              Select a JSON file containing character data to import. You can import single characters or multiple characters at once.
            </p>
            <div class="flex flex-col gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={handleFileImport}
                class="hidden"
                id="header-character-import"
                data-test="import-json-input"
              />
              <label for="header-character-import" class={buttonVariants({ class: "w-full gap-2 cursor-pointer" })}>
                <FileText class="h-4 w-4" aria-hidden="true" />
                Choose JSON File
              </label>
              <div class="flex items-center gap-2 my-1">
                <span class="flex-1 border-t" />
                <span class="text-xs uppercase text-muted-foreground">Or import from PDF</span>
                <span class="flex-1 border-t" />
              </div>
              <p data-test="import-pdf-notice" class="text-sm text-muted-foreground">
                PDF import is a best effort and may not accurately interpret character sheet details.
              </p>
              <input
                ref={pdfInputRef}
                type="file"
                accept=".pdf"
                onChange={handlePdfImport}
                class="hidden"
                id="header-character-pdf-import"
                data-test="import-pdf-input"
              />
              <label
                for="header-character-pdf-import"
                class={buttonVariants({ variant: "outline", class: `w-full gap-2 cursor-pointer ${isPdfParsing() ? "opacity-50 pointer-events-none" : ""}` })}
              >
                <FileText class="h-4 w-4" aria-hidden="true" />
                {isPdfParsing() ? "Parsing PDF…" : "Choose PDF File (D&D Beyond)"}
              </label>
              <div class="flex items-center gap-2 my-1">
                <span class="flex-1 border-t" />
                <span class="text-xs uppercase text-muted-foreground">Or use an AI chatbot</span>
                <span class="flex-1 border-t" />
              </div>
              <p data-test="import-ai-notice" class="text-sm text-muted-foreground">
                For a handwritten or printed sheet: copy this prompt into an AI chatbot that accepts photos, attach
                photos of your sheet, then choose the JSON file it gives you. Chatbots can misread handwriting, so
                check the character after importing it.
              </p>
              <Button data-test="import-ai-copy-prompt" variant="outline" class="w-full" onClick={copyAiPrompt}>
                <ClipboardCopy aria-hidden="true" />
                Copy Chatbot Prompt
              </Button>
              <Collapsible open={isAiPromptShown()} onOpenChange={setIsAiPromptShown}>
                <CollapsibleTrigger
                  data-test="import-ai-prompt-toggle"
                  class={cn("flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm font-medium text-muted-foreground transition-colors", HOVER_ACCENT)}
                >
                  <CollapsibleChevron />
                  View prompt
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <pre
                    data-test="import-ai-prompt"
                    role="region"
                    aria-label="Chatbot prompt"
                    tabindex="0"
                    class="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted p-3 text-xs text-white"
                  >
                    {AI_IMPORT_PROMPT}
                  </pre>
                </CollapsibleContent>
              </Collapsible>
            </div>
          </div>
        </ModalContent>
      </Modal>

      <Modal open={isSignOutDialogOpen()} onOpenChange={handleSignOutDialogOpenChange}>
        <ModalContent data-test="sign-out-dialog">
          <Switch>
            <Match when={signOutDialog() === "unsynced"}>
              <ModalHeader>
                <ModalTitle>Sign out and lose unsynced changes?</ModalTitle>
                <ModalDescription>
                  Some changes on this device have not reached your account yet. Signing out removes all of your data
                  from this device, so those changes will be lost.
                </ModalDescription>
              </ModalHeader>
              <ModalFooter>
                <Button data-test="sign-out-cancel" variant="outline" onClick={() => setIsSignOutDialogOpen(false)}>Cancel</Button>
                <Button data-test="sign-out-discard" variant="destructive" onClick={signOutNow}>Sign out and discard changes</Button>
              </ModalFooter>
            </Match>
            <Match when={signOutDialog() === "failed"}>
              <ModalHeader>
                <ModalTitle>Sign-out did not finish</ModalTitle>
                <ModalDescription>
                  Your offline data could not be removed from this device, so you are still signed in. Close any
                  other TabulaPersonae tabs, reload this page, and sign out again.
                </ModalDescription>
              </ModalHeader>
              <ModalFooter>
                <Button data-test="sign-out-reload" onClick={() => window.location.reload()}>Reload</Button>
              </ModalFooter>
            </Match>
          </Switch>
        </ModalContent>
      </Modal>
    </>
  )
}
