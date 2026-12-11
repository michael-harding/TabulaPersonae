import { waitForEmulators } from "../e2e/emulator"

// Runs after the web servers have started (see playwright.visual.config.ts). Playwright waits for Firestore
// only; Auth can still be starting. Unlike the e2e setup this clears nothing: each campaign spec works under
// users and ids of its own, and an e2e run may be using the same emulators.
export default async function globalSetup(): Promise<void> {
  await waitForEmulators()
}
