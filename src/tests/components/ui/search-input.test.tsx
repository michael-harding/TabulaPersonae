import { createSignal } from "solid-js"
import { axe } from "vitest-axe"
import userEvent from "@testing-library/user-event"

import { SearchInput } from "@/components/ui/search-input"

import { render, screen, cleanupPortals } from "../../test-utils"

function renderSearch(initial = "") {
  const [value, setValue] = createSignal(initial)
  const result = render(() => <SearchInput data-test="search" subject="spells" value={value()} onChange={setValue} />)
  return { ...result, value }
}

describe("SearchInput", () => {
  beforeEach(() => {
    cleanupPortals()
  })

  it("is named and prompted by what it searches", () => {
    renderSearch()
    expect(screen.getByRole("textbox", { name: "Search spells" })).toHaveAttribute("placeholder", "Search spells...")
  })

  it("offers the clear button only while there is text", async () => {
    const { value } = renderSearch()
    expect(screen.queryByRole("button", { name: "Clear spells search" })).not.toBeInTheDocument()
    await userEvent.type(screen.getByTestId("search"), "fire")
    expect(value()).toBe("fire")
    expect(screen.getByRole("button", { name: "Clear spells search" })).toBeInTheDocument()
  })

  it("clears the text and returns focus to the input", async () => {
    const { value } = renderSearch("fire")
    await userEvent.click(screen.getByTestId("search-clear"))
    expect(value()).toBe("")
    expect(screen.getByTestId("search")).toHaveValue("")
    expect(screen.getByTestId("search")).toHaveFocus()
    expect(screen.queryByTestId("search-clear")).not.toBeInTheDocument()
  })

  it("clears from the keyboard", async () => {
    const { value } = renderSearch("fire")
    screen.getByTestId("search").focus()
    await userEvent.tab()
    expect(screen.getByTestId("search-clear")).toHaveFocus()
    await userEvent.keyboard("{Enter}")
    expect(value()).toBe("")
    expect(screen.getByTestId("search")).toHaveFocus()
  })

  it("clears with Escape, keeping focus in the input", async () => {
    const { value } = renderSearch("fire")
    await userEvent.click(screen.getByTestId("search"))
    await userEvent.keyboard("{Escape}")
    expect(value()).toBe("")
    expect(screen.getByTestId("search")).toHaveValue("")
    expect(screen.getByTestId("search")).toHaveFocus()
  })

  it.each(["", "fire"])("has no accessibility violations with the text %j", async (text) => {
    const { container } = renderSearch(text)
    expect((await axe(container)).violations).toHaveLength(0)
  })
})
