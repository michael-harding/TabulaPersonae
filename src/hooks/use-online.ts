import type { Accessor } from "solid-js"

import { createNetworkStatus } from "@/network/network-status"

/** Whether the browser reports a connection. It can while Firestore is still unreachable. */
export function useOnline(): Accessor<boolean> {
  const { status } = createNetworkStatus()
  return () => status() !== "offline"
}
