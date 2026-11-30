import { axe } from "vitest-axe"

import { GroupBox } from "@/components/ui/group-box"

import { render, screen } from "../../test-utils"

describe("GroupBox", () => {
  it("exposes its children as a group named by its aria-label", () => {
    render(() => <GroupBox aria-label="Attack Roll"><input aria-label="Attack Bonus" /></GroupBox>)
    const group = screen.getByRole("group", { name: "Attack Roll" })
    expect(group).toContainElement(screen.getByRole("textbox", { name: "Attack Bonus" }))
  })

  it("is tinted and ruled above and below with rounded ends, with no side borders", () => {
    render(() => <GroupBox data-test="group" />)
    const group = screen.getByTestId("group")
    expect(group).toHaveClass("border-y", "rounded-lg", "py-2", "bg-tint")
    const sideBorders = [...group.classList].filter((c) => /^(border|border-[lrx](-.+)?)$/.test(c))
    expect(sideBorders).toEqual([])
  })

  it("pads its sides by 2px and takes it back with a negative margin, so the fields line up with the form", () => {
    render(() => <GroupBox data-test="group" />)
    const group = screen.getByTestId("group")
    expect(group).toHaveClass("px-0.5", "-mx-0.5")
  })

  it("forwards a custom class and DOM attributes", () => {
    render(() => <GroupBox data-test="group" class="my-group" id="group-1" />)
    const group = screen.getByTestId("group")
    expect(group).toHaveClass("my-group", "border-y")
    expect(group).toHaveAttribute("id", "group-1")
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <GroupBox aria-label="Saving Throw"><label>Ability <input /></label></GroupBox>)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  it("sets no data-test of its own, so repeated instances never share a selector", () => {
    const { container } = render(() => <GroupBox />)
    expect(container.querySelector("[data-test]")).toBeNull()
  })
})
