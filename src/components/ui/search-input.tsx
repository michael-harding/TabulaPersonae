import { Show } from "solid-js"
import Search from "lucide-solid/icons/search"
import X from "lucide-solid/icons/x"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tooltip } from "@/components/ui/tooltip"

interface SearchInputProps {
  /** What is searched, in lower case, such as "spells". */
  subject: string
  value: string
  onChange: (value: string) => void
  "data-test": string
}

export function SearchInput(props: SearchInputProps) {
  let inputRef!: HTMLInputElement
  const clearLabel = () => `Clear ${props.subject} search`

  const clear = () => {
    props.onChange("")
    // The button is removed along with the text, which would drop focus to the page
    inputRef.focus()
  }

  // The border is the wrapper's, so that the button can sit beside the input rather than over it, where it
  // would cover part of the input's touch target
  return (
    <div
      data-sem="search-input"
      data-test={`${props["data-test"]}-field`}
      class="relative flex h-11 w-full items-center rounded-md border border-input bg-background ring-offset-background has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring has-[input:focus-visible]:ring-offset-2"
    >
      <Search class="pointer-events-none absolute left-[11px] top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        ref={inputRef}
        data-test={props["data-test"]}
        // Named without a visible label: the magnifying glass and placeholder already say what the field is for
        aria-label={`Search ${props.subject}`}
        placeholder={`Search ${props.subject}...`}
        value={props.value}
        onInput={(e) => props.onChange(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && props.value !== "") {
            e.preventDefault()
            clear()
          }
        }}
        class="min-w-0 flex-1 border-0 bg-transparent pl-10 focus-visible:ring-0 focus-visible:ring-offset-0"
      />
      <Show when={props.value !== ""}>
        <Tooltip content={clearLabel()}>
          <Button
            data-test={`${props["data-test"]}-clear`}
            variant="ghost"
            size="bareIcon"
            class="text-muted-foreground hover:bg-transparent hover:text-foreground"
            aria-label={clearLabel()}
            onClick={clear}
          >
            <X class="h-4 w-4" aria-hidden="true" />
          </Button>
        </Tooltip>
      </Show>
    </div>
  )
}
