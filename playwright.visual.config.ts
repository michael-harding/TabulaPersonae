import { defineConfig, devices } from "@playwright/test"

export default defineConfig({
  testDir: "tests/visual",
  snapshotDir: "tests/visual/__snapshots__",
  updateSnapshots: "missing",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  globalSetup: "./tests/visual/global-setup.ts",
  use: {
    baseURL: "http://localhost:5175",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          // Required on some Arch Linux setups when running without a sandbox
          args: ["--no-sandbox", "--disable-setuid-sandbox"],
        },
      },
    },
    {
      // Full pages, the modal shell and the overlays only (TESTING.md "Visual Regression Coverage"):
      // enough to catch an engine difference in page layout or in the shared overlays, without a
      // second copy of every baseline to review.
      name: "firefox",
      testMatch: ["pages.spec.ts", "campaign-pages.spec.ts", "themes.spec.ts", "public-share.spec.ts", "modal-shell.spec.ts", "overlays.spec.ts"],
      use: { ...devices["Desktop Firefox"] },
    },
  ],
  webServer: [
    {
      // Its own mode and port: the visual mode pins the footer's version (vite.config.ts), and a
      // separate port means an ordinary `pnpm dev` server, showing the real version, is never reused.
      command: "pnpm dev:visual",
      url: "http://localhost:5175",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      // Campaigns are seen only by a signed-in member, so their specs run against the Firebase Local
      // Emulator Suite as the e2e tests do (TESTING.md §5), on a visual-mode server of their own.
      command: "pnpm emulators",
      url: "http://127.0.0.1:8080/",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      // See playwright.config.ts: SIGTERM lets the CLI stop the Firestore emulator it started
      gracefulShutdown: { signal: "SIGTERM", timeout: 15_000 },
    },
    {
      command: "pnpm dev:visual-emulators",
      url: "http://localhost:5176",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
})
