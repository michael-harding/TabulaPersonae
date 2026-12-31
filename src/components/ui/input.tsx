import { ComponentProps, splitProps } from "solid-js"

import { cn } from "@/lib/utils"

export function Input(props: ComponentProps<"input">) {
  const [local, others] = splitProps(props, ["class"])
  return (
    <input
      // Chrome on Android capitalizes sentences by default and Firefox doesn't; this makes them agree
      autocapitalize="sentences"
      data-sem="input"
      class={cn(
        "flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive md:text-sm",
        local.class
      )}
      {...others}
    />
  )
}
