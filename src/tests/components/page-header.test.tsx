import { axe } from "vitest-axe"

import { PageHeader } from "@/components/page-header"

import { render, screen } from "../test-utils"

describe("PageHeader", () => {
  it("shows the emblem and the heading", () => {
    render(() => (
      <PageHeader emblem={<img data-test="emblem" src="/logo.svg" alt="" />}>
        <h1>Settings</h1>
      </PageHeader>
    ))
    expect(screen.getByTestId("emblem")).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument()
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => (
      <PageHeader emblem={<img src="/logo.svg" alt="" />}>
        <h1>Settings</h1>
      </PageHeader>
    ))
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
