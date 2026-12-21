import { axe } from "vitest-axe"

import CharacterTabsSection from "@/components/character-tabs-section"
import { useTabConfig } from "@/lib/tab-config-context"
import type { UserTabConfig } from "@/lib/tab-config-types"

import { cleanup, cleanupPortals, fireEvent, render, screen } from "../test-utils"

const mockUseTabConfig = vi.mocked(useTabConfig)

const CONFIG: UserTabConfig = {
  tabs: [{ id: "tab-combat", label: "Combat", modules: ["actions", "skills"] }],
}

function renderSection() {
  const saveTabConfig = vi.fn().mockResolvedValue(undefined)
  mockUseTabConfig.mockReturnValue({ tabConfig: () => CONFIG, tabConfigLoaded: () => true, saveTabConfig })
  const result = render(() => <CharacterTabsSection />)
  return { ...result, saveTabConfig }
}

afterEach(() => {
  cleanup()
  cleanupPortals()
})

describe("CharacterTabsSection", () => {
  it("shows the user's character sheet tabs under its own heading", () => {
    renderSection()

    const section = screen.getByRole("region", { name: "Character Sheet Tabs" })
    expect(section).toContainElement(screen.getByTestId("tab-row-tab-combat"))
    expect(screen.getByTestId("remove-module-tab-combat-actions")).toHaveAccessibleName(/Actions & Attacks/)
  })

  it("offers every character module the tab doesn't already have", () => {
    renderSection()

    expect(screen.getByTestId("add-module-tab-combat-spells")).toHaveTextContent("Spells")
    expect(screen.queryByTestId("add-module-tab-combat-actions")).not.toBeInTheDocument()
  })

  it("saves a change to the user's tab config", () => {
    const { saveTabConfig } = renderSection()

    fireEvent.click(screen.getByTestId("add-module-tab-combat-spells"))

    expect(saveTabConfig).toHaveBeenCalledWith({
      tabs: [{ id: "tab-combat", label: "Combat", modules: ["actions", "skills", "spells"] }],
    })
  })

  it("has no accessibility violations", async () => {
    const { container } = renderSection()
    expect((await axe(container)).violations).toHaveLength(0)
  })
})
