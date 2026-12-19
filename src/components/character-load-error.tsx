import { Button } from "@/components/ui/button"

/** In place of a page whose character couldn't be loaded (see useCharacter's loadFailed). */
export function CharacterLoadError(props: { "data-sem": string }) {
  return (
    <div data-sem={props["data-sem"]} class="flex flex-1 items-center justify-center p-4">
      <div class="space-y-4 text-center">
        <p role="alert" data-test="character-load-error" class="text-destructive-text">
          Your character could not be loaded. Check your connection and reload the page.
        </p>
        <Button data-test="character-load-reload" variant="outline" onClick={() => window.location.reload()}>Reload</Button>
      </div>
    </div>
  )
}
