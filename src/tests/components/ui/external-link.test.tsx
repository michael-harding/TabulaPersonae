import { axe } from "vitest-axe"

import { ExternalLink } from "@/components/ui/external-link"

import { render, screen } from "../../test-utils"

describe("ExternalLink", () => {
  it("opens an https link in a new tab, without telling it where the user came from", () => {
    render(() => <ExternalLink href="https://example.com/wiki" data-test="wiki-link">Wiki</ExternalLink>)

    const link = screen.getByTestId("wiki-link")
    expect(link.tagName).toBe("A")
    expect(link).toHaveAttribute("href", "https://example.com/wiki")
    expect(link).toHaveAttribute("target", "_blank")
    expect(link).toHaveAttribute("rel", "noopener noreferrer")
  })

  it("says that it opens in a new tab", () => {
    render(() => <ExternalLink href="https://example.com" data-test="wiki-link">Wiki</ExternalLink>)

    expect(screen.getByRole("link", { name: "Wiki (opens in a new tab)" })).toBeInTheDocument()
  })

  it("links to a page of this app", () => {
    render(() => <ExternalLink href="/share/abc" data-test="sheet-link">Sheet</ExternalLink>)

    expect(screen.getByTestId("sheet-link")).toHaveAttribute("href", "/share/abc")
  })

  it.each([
    ["a script", "javascript:alert(1)"],
    ["plain http", "http://example.com"],
    ["another site, protocol-relative", "//evil.example"],
    ["nothing", ""],
  ])("shows %s as plain text rather than a link", (_label, href) => {
    render(() => <ExternalLink href={href} data-test="entry-link">Somewhere</ExternalLink>)

    expect(screen.queryByRole("link")).not.toBeInTheDocument()
    expect(screen.getByTestId("entry-link")).toHaveTextContent("Somewhere")
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <ExternalLink href="https://example.com" data-test="wiki-link">Wiki</ExternalLink>)

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
