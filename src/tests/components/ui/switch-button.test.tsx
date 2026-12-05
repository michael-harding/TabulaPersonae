import { axe } from "vitest-axe"

import { SwitchButton } from "@/components/ui/switch-button"

import { render, screen, fireEvent } from "../../test-utils"

describe("SwitchButton", () => {
  it("renders both option labels", () => {
    render(() => <SwitchButton optionA="2014" optionB="2024" value="2024" onChange={vi.fn()} />)
    expect(screen.getByText("2014")).toBeInTheDocument()
    expect(screen.getByText("2024")).toBeInTheDocument()
  })

  // ACCESSIBILITY.md §13: the options are drawn 24px tall, so each gets an invisible 44×44 hit area
  it("gives each option a 44×44 touch target without changing its drawn size", () => {
    render(() => <SwitchButton optionA="2014" optionB="2024" value="2024" onChange={vi.fn()} />)
    for (const option of ["2014", "2024"]) {
      expect(screen.getByText(option)).toHaveClass("h-6", "after:h-11", "after:w-11")
    }
  })

  it("checkbox is unchecked when value matches optionA", () => {
    render(() => <SwitchButton optionA="2014" optionB="2024" value="2014" onChange={vi.fn()} id="test-switch" />)
    expect(screen.getByRole("checkbox", { name: /2014 2024/i })).not.toBeChecked()
  })

  it("checkbox is checked when value matches optionB", () => {
    render(() => <SwitchButton optionA="2014" optionB="2024" value="2024" onChange={vi.fn()} id="test-switch" />)
    expect(screen.getByRole("checkbox", { name: /2014 2024/i })).toBeChecked()
  })

  it("calls onChange with optionA when toggled from optionB", () => {
    const onChange = vi.fn()
    render(() => <SwitchButton optionA="2014" optionB="2024" value="2024" onChange={onChange} id="test-switch" />)
    fireEvent.click(screen.getByRole("checkbox", { name: /2014 2024/i }))
    expect(onChange).toHaveBeenCalledWith("2014")
  })

  it("calls onChange with optionB when toggled from optionA", () => {
    const onChange = vi.fn()
    render(() => <SwitchButton optionA="2014" optionB="2024" value="2014" onChange={onChange} id="test-switch" />)
    fireEvent.click(screen.getByRole("checkbox", { name: /2014 2024/i }))
    expect(onChange).toHaveBeenCalledWith("2024")
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <SwitchButton optionA="2014" optionB="2024" value="2024" onChange={vi.fn()} id="test-switch" />)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
