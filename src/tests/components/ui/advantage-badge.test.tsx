import { axe } from "vitest-axe"

import { AdvantageBadge, AdvantageBadges } from "@/components/ui/advantage-badge"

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

describe("AdvantageBadges", () => {
  it("shows a badge for each kind, hidden from screen readers", () => {
    render(() => <AdvantageBadges data-test="attack" kinds={["advantage", "disadvantage"]} />)
    expect(screen.getByTestId("attack-advantage-badge")).toHaveTextContent("A")
    expect(screen.getByTestId("attack-disadvantage-badge")).toHaveTextContent("D")
    expect(screen.getByTestId("attack-advantage-badge")).toHaveAttribute("aria-hidden", "true")
  })

  it("shows nothing without kinds", () => {
    const { container } = render(() => <AdvantageBadges data-test="attack" kinds={undefined} />)
    expect(container).toHaveTextContent("")
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <AdvantageBadges data-test="attack" kinds={["advantage"]} />)
    expect((await axe(container)).violations).toHaveLength(0)
  })
})
