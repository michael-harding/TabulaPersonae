import { For } from "solid-js"

import { useToast, type ToasterToast } from "@/hooks/use-toast"
import { Toast, ToastClose, ToastDescription, ToastTitle } from "@/components/ui/toast"

// Newest at the anchored edge: the top of a phone screen, the bottom corner of a wider one
const STACK = "flex flex-col-reverse sm:flex-col"

export function Toaster() {
  const { toasts, dismiss } = useToast()
  const failures = () => toasts().filter((t) => t.variant === "destructive")
  const others = () => toasts().filter((t) => t.variant !== "destructive")

  const renderToast = (t: ToasterToast) => (
    <Toast variant={t.variant} class="mb-2" data-test={`toast-${t.id}`}>
      <div class="grid gap-1">
        {t.title && <ToastTitle>{t.title}</ToastTitle>}
        {t.description && <ToastDescription>{t.description}</ToastDescription>}
      </div>
      <ToastClose onDismiss={() => dismiss(t.id)} />
    </Toast>
  )

  // Toasts don't take focus, so they are announced through live regions that exist before a toast is added
  // (WCAG 4.1.3, ACCESSIBILITY.md §12). Naming the section makes it a landmark, so that toasts stay
  // reachable.
  return (
    <section
      data-sem="toaster"
      aria-label="Notifications"
      class={`pointer-events-none fixed top-0 z-[100] ${STACK} max-h-screen w-full p-4 sm:bottom-0 sm:right-0 sm:top-auto md:max-w-[420px]`}
    >
      <div data-sem="toaster-failures" aria-live="assertive" class={STACK}>
        <For each={failures()}>{renderToast}</For>
      </div>
      <div data-sem="toaster-messages" aria-live="polite" class={STACK}>
        <For each={others()}>{renderToast}</For>
      </div>
    </section>
  )
}
