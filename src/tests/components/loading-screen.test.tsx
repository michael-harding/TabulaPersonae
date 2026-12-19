import { axe } from "vitest-axe"

import { LoadingScreen } from "@/components/loading-screen"

import { render, screen } from "../test-utils"

describe("LoadingScreen", () => {
  it("announces what is loading", () => {
    render(() => <LoadingScreen message="Loading character..." />)
    expect(screen.getByRole("status")).toHaveTextContent("Loading character...")
  })

  it("pulses the app logo", () => {
    render(() => <LoadingScreen data-test="loading" message="Loading character..." />)
    const logo = screen.getByTestId("loading-logo")
    expect(logo).toHaveAttribute("src", "/logo.svg")
    expect(logo).toHaveClass("animate-pulse")
  })

  it("has no heading, which a page shows only once it has loaded", () => {
    render(() => <LoadingScreen message="Loading campaign..." />)
    expect(screen.queryByRole("heading")).not.toBeInTheDocument()
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <LoadingScreen message="Loading your characters..." />)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
