import { axe } from "vitest-axe"

import { byInitiative, InitiativeModule, resetEntries } from "@/components/campaign/initiative-module"
import { createCampaignCharacter, type InitiativeEntry } from "@/lib/campaign-types"
import { updateCampaign } from "@/network/campaign-storage"

import { screen, fireEvent, cleanupPortals, confirmClick } from "../../test-utils"
import { renderCampaignModule, testCampaign } from "./render-campaign-module"

const row = (id: string, order: number, initiative: number | null = null): InitiativeEntry =>
  ({ id, order, name: `Name ${id}`, initiative, campaignCharacterId: null })

function renderTracker(rows: InitiativeEntry[], savedNames: string[] = [], options: { readOnly?: boolean } = {}) {
  return renderCampaignModule(
    () => <InitiativeModule />,
    testCampaign({ initiative: { entries: Object.fromEntries(rows.map((r) => [r.id, r])), savedNames } }),
    options,
  )
}

const writes = () => vi.mocked(updateCampaign).mock.lastCall?.[1]

describe("byInitiative", () => {
  it("puts the highest first, rows without a number last, and keeps ties in their order", () => {
    const sorted = byInitiative([row("a", 0, 10), row("b", 1, null), row("c", 2, 15), row("d", 3, 10)])

    expect(sorted.map((r) => r.id)).toEqual(["c", "a", "d", "b"])
  })
})

describe("resetEntries", () => {
  it("has a row for each player card with a character, in the cards' order", () => {
    const cards = [
      { ...createCampaignCharacter(1, "u2", { characterName: "Sildar" }), id: "p2" },
      { ...createCampaignCharacter(0, "test-user", { characterName: "Tordek" }), id: "p1" },
      { ...createCampaignCharacter(2, "u3"), id: "p3" },
    ]
    const entries = Object.values(resetEntries(testCampaign({ characters: Object.fromEntries(cards.map((p) => [p.id, p])) })))

    expect(entries.map(({ name, order, campaignCharacterId, initiative }) => ({ name, order, campaignCharacterId, initiative }))).toEqual([
      { name: "Tordek", order: 0, campaignCharacterId: "p1", initiative: null },
      { name: "Sildar", order: 1, campaignCharacterId: "p2", initiative: null },
    ])
  })
})

describe("InitiativeModule", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
  })

  it("lists the rows in their order", () => {
    renderTracker([row("b", 1), row("a", 0)])

    expect(screen.getAllByTestId(/^initiative-name-/).map((el) => el.textContent)).toEqual(["Name a", "Name b"])
  })

  it("sorts the rows when a number is entered", () => {
    renderTracker([row("a", 0, 12), row("b", 1, 8)])

    fireEvent.input(screen.getByTestId("initiative-value-b"), { target: { value: "17" } })
    fireEvent.blur(screen.getByTestId("initiative-value-b"))

    expect(writes()).toEqual([
      { path: ["initiative", "entries", "b", "initiative"], value: 17 },
      { path: ["initiative", "entries", "b", "order"], value: 0 },
      { path: ["initiative", "entries", "a", "order"], value: 1 },
    ])
  })

  it("shows another player's number", () => {
    const { receive } = renderTracker([row("a", 0, 12)])

    receive(testCampaign({ initiative: { entries: { a: row("a", 0, 18) }, savedNames: [] } }))

    expect(screen.getByTestId("initiative-value-a")).toHaveValue("18")
  })

  it("keeps a number being typed when another player changes the tracker", () => {
    const { receive } = renderTracker([row("a", 0, 12), row("b", 1)])
    const input = screen.getByTestId("initiative-value-b")
    fireEvent.focus(input)
    fireEvent.input(input, { target: { value: "9" } })

    receive(testCampaign({ initiative: { entries: { a: row("a", 0, 14), b: row("b", 1) }, savedNames: [] } }))

    expect(screen.getByTestId("initiative-value-b")).toBe(input)
    expect(input).toHaveValue("9")
  })

  it("clears a number left blank", () => {
    renderTracker([row("a", 0, 12)])

    fireEvent.input(screen.getByTestId("initiative-value-a"), { target: { value: " " } })
    fireEvent.keyDown(screen.getByTestId("initiative-value-a"), { key: "Enter" })

    expect(writes()).toEqual([{ path: ["initiative", "entries", "a", "initiative"], value: null }])
  })

  it("moves a row by hand", () => {
    renderTracker([row("a", 0), row("b", 1), row("c", 2)])

    fireEvent.click(screen.getByTestId("initiative-move-earlier-c"))

    expect(writes()).toEqual([
      { path: ["initiative", "entries", "c", "order"], value: 1 },
      { path: ["initiative", "entries", "b", "order"], value: 2 },
    ])
  })

  it("removes a row with a single click", () => {
    renderTracker([row("a", 0)])

    fireEvent.click(screen.getByTestId("initiative-remove-a"))

    expect(writes()).toEqual([{ path: ["initiative", "entries", "a"], remove: true }])
  })

  it("adds a name, saving it to pick again", () => {
    renderTracker([row("a", 3)])

    fireEvent.input(screen.getByTestId("initiative-new-name"), { target: { value: " Goblin " } })
    fireEvent.keyDown(screen.getByTestId("initiative-new-name"), { key: "Enter" })

    expect(writes()).toEqual([
      { path: ["initiative", "entries", expect.any(String)], value: expect.objectContaining({ name: "Goblin", order: 4, initiative: null, campaignCharacterId: null }) },
      { path: ["initiative", "savedNames"], addToList: ["Goblin"] },
    ])
    expect(screen.getByTestId("initiative-new-name")).toHaveValue("")
  })

  it("doesn't save a name twice", () => {
    renderTracker([], ["Goblin"])

    fireEvent.input(screen.getByTestId("initiative-new-name"), { target: { value: "Goblin" } })
    fireEvent.blur(screen.getByTestId("initiative-new-name"))
    fireEvent.click(screen.getByTestId("initiative-add"))

    expect(writes()).toHaveLength(1)
  })

  it("offers the saved names", () => {
    renderTracker([], ["Goblin", "Bugbear"])

    fireEvent.focus(screen.getByTestId("initiative-new-name"))

    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Goblin", "Bugbear"])
  })

  it("removes a saved name", () => {
    renderTracker([], ["Goblin", "Bugbear"])

    fireEvent.click(screen.getByTestId("initiative-saved-names-toggle"))
    fireEvent.click(screen.getByTestId("initiative-saved-names-remove-Goblin"))

    expect(writes()).toEqual([{ path: ["initiative", "savedNames"], removeFromList: ["Goblin"] }])
  })

  it("resets to the player's characters on a second click", () => {
    renderCampaignModule(() => <InitiativeModule />, testCampaign({
      characters: { p1: { ...createCampaignCharacter(0, "test-user", { characterName: "Tordek" }), id: "p1" } },
      initiative: { entries: { a: row("a", 0, 5) }, savedNames: [] },
    }))

    confirmClick(screen.getByTestId("initiative-reset"))

    const [change] = writes() ?? []
    expect(change).toMatchObject({ path: ["initiative", "entries"] })
    expect(Object.values((change as { value: Record<string, InitiativeEntry> }).value).map((e) => e.name)).toEqual(["Tordek"])
  })

  it("shows the order without controls when read-only", () => {
    renderTracker([row("a", 0, 12)], [], { readOnly: true })

    expect(screen.getByTestId("initiative-value-a")).toHaveTextContent("12")
    expect(screen.queryByTestId("initiative-remove-a")).not.toBeInTheDocument()
    expect(screen.queryByTestId("initiative-new-name")).not.toBeInTheDocument()
    expect(screen.queryByTestId("initiative-reset")).not.toBeInTheDocument()
  })

  it("has no accessibility violations", async () => {
    const { container } = renderTracker([row("a", 0, 12), row("b", 1)], ["Goblin"])
    fireEvent.click(screen.getByTestId("initiative-saved-names-toggle"))

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
