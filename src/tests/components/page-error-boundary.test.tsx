const online = vi.hoisted(() => ({ value: true }))
vi.mock("@/hooks/use-online", () => ({ useOnline: () => () => online.value }))

import { createSignal, Show } from "solid-js"
import { axe } from "vitest-axe"

import { PageErrorBoundary } from "@/components/page-error-boundary"

import { render, screen, fireEvent } from "../test-utils"

// A boundary goes back to the page once the address changes, so the location here is one the tests can change
const [pathname, setPathname] = createSignal("/campaign/c1/settings")
vi.mock("@solidjs/router", () => ({
  useLocation: () => ({ get pathname() { return pathname() } }),
}))

/** Fails as a page does whose code couldn't be downloaded. */
function UnloadablePage(): never {
  throw new TypeError("Failed to fetch dynamically imported module")
}

function renderPage() {
  return render(() => (
    <PageErrorBoundary>
      <Show when={pathname() === "/campaign/c1/settings"} fallback={<p data-test="other-page">Campaign</p>}>
        <UnloadablePage />
      </Show>
    </PageErrorBoundary>
  ))
}

describe("PageErrorBoundary", () => {
  beforeEach(() => {
    online.value = true
    setPathname("/campaign/c1/settings")
    vi.spyOn(console, "error").mockImplementation(() => {})
  })

  it("shows its page as usual", () => {
    render(() => <PageErrorBoundary><p data-test="page">Page</p></PageErrorBoundary>)

    expect(screen.getByTestId("page")).toBeInTheDocument()
    expect(screen.queryByTestId("page-error")).not.toBeInTheDocument()
  })

  it("says the page couldn't be opened offline, instead of leaving it blank", () => {
    online.value = false
    renderPage()

    expect(screen.getByRole("alert")).toHaveTextContent("Offline: this page can't be opened")
    expect(screen.getByTestId("page-error-back-button")).toBeInTheDocument()
    // Reloading offline would only bring the browser's own offline page
    expect(screen.queryByTestId("page-error-reload-button")).not.toBeInTheDocument()
  })

  it("offers to reload online", () => {
    renderPage()

    expect(screen.getByRole("alert")).toHaveTextContent("This page couldn't be shown")
    expect(screen.getByTestId("page-error-reload-button")).toBeInTheDocument()
  })

  it("goes back", () => {
    const back = vi.spyOn(window.history, "back").mockImplementation(() => {})
    renderPage()

    fireEvent.click(screen.getByTestId("page-error-back-button"))

    expect(back).toHaveBeenCalledOnce()
  })

  it("shows the next page once the address changes", () => {
    renderPage()

    setPathname("/campaign/c1")

    expect(screen.getByTestId("other-page")).toBeInTheDocument()
    expect(screen.queryByTestId("page-error")).not.toBeInTheDocument()
  })

  it("logs what went wrong", () => {
    renderPage()

    expect(console.error).toHaveBeenCalledWith("Page failed to show:", expect.any(TypeError))
  })

  it("has no accessibility violations", async () => {
    const { container } = renderPage()

    expect((await axe(container)).violations).toHaveLength(0)
  })
})
