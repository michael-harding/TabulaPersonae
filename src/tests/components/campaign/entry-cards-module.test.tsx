import { axe } from "vitest-axe"

import { EntryCardsModule } from "@/components/campaign/entry-cards-module"
import type { CampaignEntry } from "@/lib/campaign-types"
import { updateCampaign } from "@/network/campaign-storage"

import { screen, fireEvent, within, cleanupPortals, confirmClick } from "../../test-utils"
import { renderCampaignModule, testCampaign } from "./render-campaign-module"

const entry = (id: string, order: number, overrides: Partial<CampaignEntry> = {}): CampaignEntry =>
  ({ id, order, title: `NPC ${id}`, description: "", url: "", ...overrides })

const renderNpcs = (npcs: CampaignEntry[], options: { readOnly?: boolean } = {}) =>
  renderCampaignModule(
    () => <EntryCardsModule kind="npcs" />,
    testCampaign({ npcs: Object.fromEntries(npcs.map((npc) => [npc.id, npc])) }),
    options,
  )

describe("EntryCardsModule", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
  })

  it("lists the entries in their order", () => {
    renderNpcs([entry("b", 1, { title: "Sildar" }), entry("a", 0, { title: "Gundren" })])

    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Gundren", "Sildar"])
  })

  it("gives each card an anchor for links to it", () => {
    renderNpcs([entry("a", 0)])

    expect(screen.getByTestId("npcs-card-a")).toHaveAttribute("id", "npcs-a")
  })

  it("shows the description as markdown and the link opening in a new tab", () => {
    renderNpcs([entry("a", 0, { description: "A *dwarf*", url: "https://example.com/gundren" })])

    const card = screen.getByTestId("npcs-card-a")
    expect(card.querySelector("em")).toHaveTextContent("dwarf")
    expect(screen.getByTestId("npcs-link-a")).toHaveAttribute("target", "_blank")
    expect(screen.getByTestId("npcs-link-a")).toHaveAttribute("href", "https://example.com/gundren")
  })

  it("hides empty fields", () => {
    renderNpcs([entry("a", 0)])

    expect(screen.queryByTestId("npcs-link-a")).not.toBeInTheDocument()
    expect(within(screen.getByTestId("npcs-card-a")).queryByRole("paragraph")).not.toBeInTheDocument()
  })

  it("shows a link that isn't https as text", () => {
    renderNpcs([entry("a", 0, { url: "javascript:alert(1)" })])

    expect(screen.getByTestId("npcs-link-a").tagName).toBe("SPAN")
  })

  it("adds an entry after the others", () => {
    renderNpcs([entry("a", 4)])

    fireEvent.click(screen.getByTestId("npcs-add"))
    fireEvent.input(screen.getByTestId("entry-title-input"), { target: { value: " Sildar " } })
    fireEvent.click(screen.getByTestId("entry-form-submit"))

    const [[, [change]]] = vi.mocked(updateCampaign).mock.calls
    expect(change).toMatchObject({ path: ["npcs", expect.any(String)], value: { title: "Sildar", order: 5, description: "", url: "" } })
  })

  it("edits an entry, writing only that entry", () => {
    renderNpcs([entry("a", 0, { title: "Gundren" }), entry("b", 1)])

    fireEvent.click(screen.getByTestId("npcs-edit-a"))
    expect(screen.getByTestId("entry-title-input")).toHaveValue("Gundren")
    fireEvent.input(screen.getByTestId("entry-description-input"), { target: { value: "Missing" } })
    fireEvent.click(screen.getByTestId("entry-form-submit"))

    expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["npcs", "a"], value: { ...entry("a", 0, { title: "Gundren" }), description: "Missing" } }])
  })

  it("needs a title and an https link", () => {
    renderNpcs([])

    fireEvent.click(screen.getByTestId("npcs-add"))
    fireEvent.input(screen.getByTestId("entry-url-input"), { target: { value: "example.com" } })
    fireEvent.click(screen.getByTestId("entry-form-submit"))

    expect(screen.getByTestId("entry-title-input")).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByTestId("entry-url-input")).toHaveAttribute("aria-invalid", "true")
    expect(updateCampaign).not.toHaveBeenCalled()
  })

  it("deletes an entry on a second click", () => {
    renderNpcs([entry("a", 0)])

    confirmClick(screen.getByTestId("npcs-delete-a"))

    expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["npcs", "a"], remove: true }])
  })

  it("can't be changed when read-only", () => {
    renderNpcs([entry("a", 0)], { readOnly: true })

    expect(screen.queryByTestId("npcs-add")).not.toBeInTheDocument()
    expect(screen.queryByTestId("npcs-edit-a")).not.toBeInTheDocument()
    expect(screen.queryByTestId("npcs-delete-a")).not.toBeInTheDocument()
  })

  it("says when there are none", () => {
    renderNpcs([])

    expect(screen.getByTestId("npcs-module")).toHaveTextContent("No NPCs added yet.")
  })

  it("has no accessibility violations", async () => {
    const { container } = renderNpcs([entry("a", 0, { description: "Text", url: "https://example.com" })])

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  it("has no accessibility violations in the edit form", async () => {
    renderNpcs([entry("a", 0)])
    fireEvent.click(screen.getByTestId("npcs-edit-a"))

    const results = await axe(screen.getByTestId("entry-edit-dialog"))
    expect(results.violations).toHaveLength(0)
  })
})
