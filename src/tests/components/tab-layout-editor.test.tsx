import { axe } from "vitest-axe"

import { TabLayoutEditor, type TabLayoutModule } from "@/components/tab-layout-editor"
import type { TabConfig } from "@/lib/tab-config-types"

import { render, screen, fireEvent } from "../test-utils"

type CampaignModule = "npcs" | "links" | "players"

const MODULES: TabLayoutModule<CampaignModule>[] = [
  { id: "npcs", label: "NPCs" },
  { id: "links", label: "Links" },
  { id: "players", label: "Players" },
]

function renderEditor(tabs: TabConfig<CampaignModule>[]) {
  const onSave = vi.fn()
  const result = render(() => <TabLayoutEditor tabs={tabs} modules={MODULES} onSave={onSave} />)
  return { ...result, onSave }
}

describe("TabLayoutEditor", () => {
  it("offers only the modules it is given that the tab doesn't already have", () => {
    renderEditor([{ id: "campaign", label: "Campaign", modules: ["npcs"] }])

    expect(screen.queryByTestId("add-module-campaign-npcs")).not.toBeInTheDocument()
    expect(screen.getByTestId("add-module-campaign-links")).toHaveTextContent("Links")
    expect(screen.getByTestId("add-module-campaign-players")).toHaveTextContent("Players")
  })

  it("names each module on a tab by its label", () => {
    renderEditor([{ id: "campaign", label: "Campaign", modules: ["npcs", "links"] }])

    expect(screen.getByTestId("remove-module-campaign-npcs")).toHaveAccessibleName(/NPCs/)
  })

  it("saves the tabs with a module added", () => {
    const { onSave } = renderEditor([{ id: "campaign", label: "Campaign", modules: ["npcs"] }])

    fireEvent.click(screen.getByTestId("add-module-campaign-links"))

    expect(onSave).toHaveBeenCalledWith([{ id: "campaign", label: "Campaign", modules: ["npcs", "links"] }])
  })

  it("saves the tabs with a module removed on a single click", () => {
    const { onSave } = renderEditor([{ id: "campaign", label: "Campaign", modules: ["npcs", "links"] }])

    fireEvent.click(screen.getByRole("button", { name: "Remove NPCs" }))

    expect(onSave).toHaveBeenCalledWith([{ id: "campaign", label: "Campaign", modules: ["links"] }])
  })

  it("has no accessibility violations", async () => {
    const { container } = renderEditor([{ id: "campaign", label: "Campaign", modules: ["npcs"] }])

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
