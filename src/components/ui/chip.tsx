import { cva, type VariantProps } from "class-variance-authority"
import { ComponentProps, splitProps } from "solid-js"

import { cn } from "@/lib/utils"

// `interactive` hover styles are keyed off `group-hover` because the control is the 44px box around the pill
// (see ChipButton), not the pill itself. The `removable` variants hover with a destructive border, for a
// chip whose click removes its value.
const chipVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        destructive: "border-transparent bg-destructive text-destructive-foreground",
        // green-700 in both themes: lighter greens fall below 4.5:1 against white text
        success: "border-transparent bg-green-700 text-white",
        outline: "text-foreground",
        removableSecondary: "border-transparent bg-secondary text-secondary-foreground",
        removableOutline: "text-foreground",
      },
      interactive: {
        true: "",
        false: "",
      },
    },
    compoundVariants: [
      { variant: "default", interactive: true, class: "group-hover:border-primary" },
      { variant: "secondary", interactive: true, class: "group-hover:border-secondary-foreground" },
      { variant: "destructive", interactive: true, class: "group-hover:border-destructive" },
      { variant: "success", interactive: true, class: "group-hover:border-green-700" },
      { variant: "removableSecondary", interactive: true, class: "group-hover:border-destructive" },
      { variant: "removableOutline", interactive: true, class: "group-hover:border-destructive group-hover:bg-accent group-hover:text-accent-foreground" },
      { variant: "outline", interactive: true, class: "group-hover:border-accent-foreground group-hover:bg-accent group-hover:text-accent-foreground" },
    ],
    defaultVariants: {
      variant: "default",
    },
  }
)

export type ChipVariant = NonNullable<VariantProps<typeof chipVariants>["variant"]>

export type ChipProps = ComponentProps<"span"> & Pick<VariantProps<typeof chipVariants>, "variant">

export function Chip(props: ChipProps) {
  const [local, others] = splitProps(props, ["class", "variant"])
  return (
    <span data-sem="chip" class={cn(chipVariants({ variant: local.variant }), local.class)} {...others} />
  )
}

export { chipVariants }
