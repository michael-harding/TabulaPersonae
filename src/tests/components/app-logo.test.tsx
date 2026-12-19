import { axe } from "vitest-axe"

import { AppLogo } from "@/components/app-logo"

import { render, screen } from "../test-utils"

describe("AppLogo", () => {
  it("shows the logo at the given size", () => {
    render(() => <AppLogo data-test="logo" size={48} />)
    const logo = screen.getByTestId("logo")
    expect(logo).toHaveAttribute("src", "/logo.svg")
    expect(logo).toHaveAttribute("width", "48")
    expect(logo).toHaveAttribute("height", "48")
  })

  it("is decorative, so screen readers skip it", () => {
    render(() => <AppLogo data-test="logo" size={48} />)
    expect(screen.getByTestId("logo")).toHaveAttribute("alt", "")
    expect(screen.queryByRole("img")).not.toBeInTheDocument()
  })

  it("keeps the classes it is given", () => {
    render(() => <AppLogo data-test="logo" size={48} class="mx-auto animate-pulse" />)
    expect(screen.getByTestId("logo")).toHaveClass("mx-auto", "animate-pulse")
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <AppLogo size={64} />)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
