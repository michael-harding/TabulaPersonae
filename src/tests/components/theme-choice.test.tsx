import { axe } from "vitest-axe"

import ThemeChoice from "@/components/theme-choice"
import { setTheme, type Theme } from "@/lib/theme"

import { cleanup, fireEvent, render, screen } from "../test-utils"

// A real signal behind the mocked theme, so the choice follows a change as the real module does
vi.mock("@/lib/theme", async () => {
  const { createSignal } = await import("solid-js")
  const [theme, setThemeSignal] = createSignal<Theme>("system")
  return { theme, setTheme: vi.fn((value: Theme) => setThemeSignal(value)) }
})

afterEach(() => {
  cleanup()
  setTheme("system")
  vi.clearAllMocks()
})

describe("ThemeChoice", () => {
  it("offers light, dark, warm light, warm dark and system as one group, with the current theme chosen", () => {
    render(() => <ThemeChoice />)

    const group = screen.getByRole("group", { name: "Theme" })
    expect(group).toBeInTheDocument()
    expect(screen.getByRole("radio", { name: "Light" })).not.toBeChecked()
    expect(screen.getByRole("radio", { name: "Dark" })).not.toBeChecked()
    expect(screen.getByRole("radio", { name: "Warm Light" })).not.toBeChecked()
    expect(screen.getByRole("radio", { name: "Warm Dark" })).not.toBeChecked()
    expect(screen.getByRole("radio", { name: "System" })).toBeChecked()
  })

  it.each(["light", "dark", "warm-light", "warm-dark"] as const)("applies %s when chosen, and can go back to the system's", (choice) => {
    render(() => <ThemeChoice />)

    fireEvent.click(screen.getByTestId(`theme-option-${choice}`))
    expect(setTheme).toHaveBeenLastCalledWith(choice)
    expect(screen.getByTestId(`theme-option-${choice}`)).toBeChecked()

    fireEvent.click(screen.getByTestId("theme-option-system"))
    expect(setTheme).toHaveBeenLastCalledWith("system")
    expect(screen.getByTestId("theme-option-system")).toBeChecked()
  })

  it("says the choice is kept on this device", () => {
    render(() => <ThemeChoice />)
    expect(screen.getByText(/Saved on this device/)).toBeInTheDocument()
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <ThemeChoice />)
    expect((await axe(container)).violations).toHaveLength(0)
  })
})
