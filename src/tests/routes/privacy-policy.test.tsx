import { axe } from "vitest-axe"

import PrivacyPolicy from "@/routes/PrivacyPolicy"

import { cleanup, render, screen } from "../test-utils"

afterEach(() => {
  cleanup()
})

describe("PrivacyPolicy page", () => {
  it("renders the page heading", () => {
    render(() => <PrivacyPolicy />)
    expect(screen.getByRole("heading", { name: /privacy policy/i, level: 1 })).toBeInTheDocument()
  })

  it("renders a link back to auth", () => {
    render(() => <PrivacyPolicy />)
    const link = screen.getByRole("link", { name: /back/i })
    expect(link).toBeInTheDocument()
    expect(link).toHaveAttribute("href", "/auth")
  })

  // ACCESSIBILITY.md §13
  it("makes the link back a 44px-tall touch target", () => {
    render(() => <PrivacyPolicy />)
    expect(screen.getByRole("link", { name: /back/i })).toHaveClass("inline-flex", "min-h-11")
  })

  it("renders the substantive body content", () => {
    render(() => <PrivacyPolicy />)
    expect(screen.getByRole("heading", { name: /using without an account/i })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: /information collected for account holders/i })).toBeInTheDocument()
    expect(screen.getByText(/all character data is stored exclusively in your browser's local storage/i)).toBeInTheDocument()
  })

  it("discloses possible automated and AI moderation", () => {
    render(() => <PrivacyPolicy />)
    expect(screen.getByRole("heading", { name: /content moderation/i, level: 2 })).toBeInTheDocument()
    expect(screen.getByText(/may use automated tools, including AI-based moderation services/i)).toBeInTheDocument()
  })

  it("discloses that illegal content may be shared with authorities", () => {
    render(() => <PrivacyPolicy />)
    expect(screen.getByText(/may be shared with law enforcement or other appropriate authorities/i)).toBeInTheDocument()
  })

  it("sends questions to the repository's GitHub issues in a new tab", () => {
    render(() => <PrivacyPolicy />)
    const link = screen.getByRole("link", { name: /opening an issue on github/i })
    expect(link).toHaveAttribute("href", "https://github.com/michael-harding/TabulaPersonae/issues")
    expect(link).toHaveAttribute("target", "_blank")
  })
})

describe("PrivacyPolicy page — accessibility", () => {
  it("has no accessibility violations", async () => {
    const { container } = render(() => <PrivacyPolicy />)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
