import { axe } from "vitest-axe"

import TermsOfUse from "@/routes/TermsOfUse"

import { cleanup, render, screen } from "../test-utils"

afterEach(() => {
  cleanup()
})

describe("TermsOfUse page", () => {
  it("renders the page heading", () => {
    render(() => <TermsOfUse />)
    expect(screen.getByRole("heading", { name: /terms of use/i, level: 1 })).toBeInTheDocument()
  })

  it("renders a link back to auth", () => {
    render(() => <TermsOfUse />)
    const link = screen.getByRole("link", { name: /back/i })
    expect(link).toBeInTheDocument()
    expect(link).toHaveAttribute("href", "/auth")
  })

  // ACCESSIBILITY.md §13
  it("makes the link back a 44px-tall touch target", () => {
    render(() => <TermsOfUse />)
    expect(screen.getByRole("link", { name: /back/i })).toHaveClass("inline-flex", "min-h-11")
  })

  it("renders the substantive body content", () => {
    render(() => <TermsOfUse />)
    expect(screen.getByRole("heading", { name: /use of the app/i })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: /prohibited conduct/i })).toBeInTheDocument()
    expect(screen.getByText(/you retain ownership of any character data you create/i)).toBeInTheDocument()
  })

  it("prohibits illegal, violent, hateful and self-harm content", () => {
    render(() => <TermsOfUse />)
    expect(screen.getByRole("heading", { name: /content standards/i, level: 2 })).toBeInTheDocument()
    expect(screen.getByText(/is illegal, or depicts or facilitates illegal activity/i)).toBeInTheDocument()
    expect(screen.getByText(/promotes, threatens, or incites real-world violence/i)).toBeInTheDocument()
    expect(screen.getByText(/promotes hatred of, or harassment against/i)).toBeInTheDocument()
    expect(screen.getByText(/promotes, encourages, or instructs self-harm/i)).toBeInTheDocument()
  })

  it("allows mature content, forbids explicit content, and restricts mature content to adults", () => {
    render(() => <TermsOfUse />)
    expect(screen.getByRole("heading", { name: /mature and explicit content/i })).toBeInTheDocument()
    expect(screen.getByText(/mature content is allowed/i)).toBeInTheDocument()
    expect(screen.getByText(/explicit content is not allowed/i)).toBeInTheDocument()
    expect(screen.getByText(/anyone under the age of\s+majority where they live/i)).toBeInTheDocument()
  })

  it("warns that illegal content may be reported to authorities", () => {
    render(() => <TermsOfUse />)
    expect(screen.getByText(/may be reported to law enforcement or other appropriate authorities/i)).toBeInTheDocument()
  })

  it("limits shared content to what the user has the right to share", () => {
    render(() => <TermsOfUse />)
    expect(screen.getByText(/only use and share content that you own or have the right to use and share/i)).toBeInTheDocument()
  })

  it("sends questions to the repository's GitHub issues in a new tab", () => {
    render(() => <TermsOfUse />)
    const link = screen.getByRole("link", { name: /opening an issue on github/i })
    expect(link).toHaveAttribute("href", "https://github.com/michael-harding/TabulaPersonae/issues")
    expect(link).toHaveAttribute("target", "_blank")
  })
})

describe("TermsOfUse page — accessibility", () => {
  it("has no accessibility violations", async () => {
    const { container } = render(() => <TermsOfUse />)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
