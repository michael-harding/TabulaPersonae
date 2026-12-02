import { axe } from "vitest-axe"

import { AdvantageBadge } from "@/components/ui/advantage-badge"

import { render, screen } from "../../test-utils"

describe("AdvantageBadge", () => {
  it("shows A for advantage, filled green", () => {
    render(() => <AdvantageBadge data-test="badge" kind="advantage" />)
    const badge = screen.getByTestId("badge")
    expect(badge).toHaveTextContent("A")
    expect(badge).toHaveClass("bg-green-600", "text-white")
  })

  it("shows D for disadvantage, filled with the destructive colour", () => {
    render(() => <AdvantageBadge data-test="badge" kind="disadvantage" />)
    const badge = screen.getByTestId("badge")
    expect(badge).toHaveTextContent("D")
    expect(badge).toHaveClass("bg-destructive", "text-destructive-foreground")
  })

  it("draws only an outline when not filled", () => {
    render(() => <AdvantageBadge data-test="badge" kind="advantage" filled={false} />)
    const badge = screen.getByTestId("badge")
    expect(badge).toHaveClass("border", "border-foreground")
    expect(badge).not.toHaveClass("bg-green-600")
  })

  it("passes other attributes through", () => {
    render(() => <AdvantageBadge data-test="badge" kind="disadvantage" aria-hidden="true" />)
    expect(screen.getByTestId("badge")).toHaveAttribute("aria-hidden", "true")
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => (
      <>
        <AdvantageBadge kind="advantage" />
        <AdvantageBadge kind="disadvantage" filled={false} />
      </>
    ))
    expect((await axe(container)).violations).toHaveLength(0)
  })
})
