import { axe } from "vitest-axe"

import { EntryCardsModule } from "@/components/campaign/entry-cards-module"
import { TAG_MAX_COUNT, TAG_MAX_LENGTH, type CampaignEntry, type CampaignEntryKind, type CampaignSession } from "@/lib/campaign-types"
import { subscribeToSessions, updateCampaign } from "@/network/campaign-storage"
import { preloadMarkdownEditor } from "@/components/ui/markdown-editor"

import { screen, fireEvent, within, waitFor, cleanupPortals, confirmClick, setMarkdown } from "../../test-utils"
import { renderCampaignModule, testCampaign } from "./render-campaign-module"

beforeAll(() => preloadMarkdownEditor())

const entry = (id: string, order: number, overrides: Partial<CampaignEntry> = {}): CampaignEntry =>
  ({ id, order, title: `NPC ${id}`, description: "", url: "", ally: false, antagonist: false, tags: [], ...overrides })

const session = (id: string, overrides: Partial<CampaignSession> = {}): CampaignSession =>
  ({ id, title: `Session ${id}`, date: "2026-12-01", body: "", npcIds: [], locationIds: [], groupIds: [], tags: [], ...overrides })

const renderKind = (
  kind: CampaignEntryKind,
  entries: CampaignEntry[],
  options: { readOnly?: boolean; sessions?: CampaignSession[]; overrides?: Parameters<typeof testCampaign>[0] } = {},
) => {
  vi.mocked(subscribeToSessions).mockImplementation((_id, callback) => {
    callback(options.sessions ?? [])
    return () => {}
  })
  return renderCampaignModule(
    () => <EntryCardsModule kind={kind} />,
    testCampaign({ [kind]: Object.fromEntries(entries.map((e) => [e.id, e])), ...options.overrides }),
    options,
  )
}

const renderNpcs = (npcs: CampaignEntry[], options: Parameters<typeof renderKind>[2] = {}) => renderKind("npcs", npcs, options)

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

  it.each(["npcs", "locations", "groups"] as const)("shows %s' URL as the card's image, full width above the title and cut off past 300px", (kind) => {
    renderKind(kind, [entry("a", 0, { url: "https://example.com/a.png" })])

    const image = screen.getByTestId(`${kind}-image-a`)
    expect(image).toHaveAttribute("src", "https://example.com/a.png")
    expect(image).toHaveAttribute("alt", "")
    expect(image).toHaveClass("w-full", "max-h-[300px]", "object-cover", "object-top")
    expect(screen.getByTestId(`${kind}-card-a`).firstElementChild).toBe(screen.getByTestId(`${kind}-image-a-enlarge`))
  })

  it.each([
    { kind: "npcs", title: "Gundren", name: "Enlarge Gundren image" },
    { kind: "locations", title: "Phandalin", name: "Enlarge Phandalin map" },
    { kind: "groups", title: "Zhentarim", name: "Enlarge Zhentarim image" },
  ] as const)("enlarges $kind' images, named after the entry", ({ kind, title, name }) => {
    renderKind(kind, [entry("a", 0, { title, url: "https://example.com/a.png" })])

    const trigger = screen.getByTestId(`${kind}-image-a-enlarge`)
    expect(trigger).toHaveAccessibleName(name)
    fireEvent.click(trigger)
    expect(screen.getByTestId(`${kind}-image-a-lightbox-image`)).toHaveAttribute("src", "https://example.com/a.png")
  })

  it.each(["npcs", "locations", "groups"] as const)("lays %s out in up to three columns", (kind) => {
    renderKind(kind, [entry("a", 0)])

    expect(screen.getByTestId(`${kind}-list`)).toHaveClass("grid", "sm:grid-cols-2", "lg:grid-cols-3")
  })

  it("lists links in one column", () => {
    renderKind("links", [entry("a", 0)])

    expect(screen.getByTestId("links-list")).not.toHaveClass("sm:grid-cols-2")
    expect(screen.getByTestId("links-list")).not.toHaveClass("lg:grid-cols-3")
  })

  it("shows no image for a link", () => {
    renderKind("links", [entry("a", 0, { url: "https://example.com/a.png" })])

    expect(screen.queryByTestId("links-image-a")).not.toBeInTheDocument()
  })

  it("shows no image without an https URL", () => {
    renderNpcs([entry("a", 0), entry("b", 1, { url: "http://example.com/b.png" })])

    expect(screen.queryByTestId("npcs-image-a")).not.toBeInTheDocument()
    expect(screen.queryByTestId("npcs-image-b")).not.toBeInTheDocument()
  })

  it("drops an image that fails to load, keeping the link", () => {
    renderNpcs([entry("a", 0, { url: "https://example.com/gundren" })])

    fireEvent.error(screen.getByTestId("npcs-image-a"))

    expect(screen.queryByTestId("npcs-image-a")).not.toBeInTheDocument()
    expect(screen.getByTestId("npcs-link-a")).toBeInTheDocument()
  })

  it("shows the URL full width in the edit form, following what is typed", () => {
    renderNpcs([entry("a", 0, { url: "https://example.com/a.png" })])

    fireEvent.click(screen.getByTestId("npcs-edit-a"))
    expect(screen.getByTestId("entry-image")).toHaveAttribute("src", "https://example.com/a.png")
    expect(screen.getByTestId("entry-image")).toHaveClass("w-full")

    fireEvent.input(screen.getByTestId("entry-url-input"), { target: { value: "https://example.com/b.png" } })
    expect(screen.getByTestId("entry-image")).toHaveAttribute("src", "https://example.com/b.png")

    fireEvent.input(screen.getByTestId("entry-url-input"), { target: { value: "" } })
    expect(screen.queryByTestId("entry-image")).not.toBeInTheDocument()
  })

  it("shows no image in a link's edit form", () => {
    renderKind("links", [entry("a", 0, { url: "https://example.com/a.png" })])

    fireEvent.click(screen.getByTestId("links-edit-a"))

    expect(screen.queryByTestId("entry-image")).not.toBeInTheDocument()
  })

  it("adds a group", () => {
    renderKind("groups", [])

    expect(screen.getByTestId("groups-module")).toHaveTextContent("No groups added yet.")
    fireEvent.click(screen.getByTestId("groups-add"))
    expect(screen.getByRole("heading", { name: "Add Group" })).toBeInTheDocument()
    fireEvent.input(screen.getByTestId("entry-title-input"), { target: { value: "Zhentarim" } })
    fireEvent.click(screen.getByTestId("entry-form-submit"))

    const [[, [change]]] = vi.mocked(updateCampaign).mock.calls
    expect(change).toMatchObject({ path: ["groups", expect.any(String)], value: { title: "Zhentarim", order: 0 } })
  })

  it("neither saves nor closes on Enter in a field", () => {
    renderNpcs([])

    fireEvent.click(screen.getByTestId("npcs-add"))
    for (const hook of ["entry-title-input", "entry-url-input"]) {
      expect(fireEvent.keyDown(screen.getByTestId(hook), { key: "Enter" })).toBe(false)
    }

    expect(updateCampaign).not.toHaveBeenCalled()
    expect(screen.getByTestId("entry-edit-dialog")).toBeInTheDocument()
  })

  it("adds an entry after the others", () => {
    renderNpcs([entry("a", 4)])

    fireEvent.click(screen.getByTestId("npcs-add"))
    fireEvent.input(screen.getByTestId("entry-title-input"), { target: { value: " Sildar " } })
    fireEvent.click(screen.getByTestId("entry-form-submit"))

    const [[, [change]]] = vi.mocked(updateCampaign).mock.calls
    expect(change).toMatchObject({ path: ["npcs", expect.any(String)], value: { title: "Sildar", order: 5, description: "", url: "", ally: false, antagonist: false } })
  })

  it("edits an entry, writing only that entry", () => {
    renderNpcs([entry("a", 0, { title: "Gundren" }), entry("b", 1)])

    fireEvent.click(screen.getByTestId("npcs-edit-a"))
    expect(screen.getByTestId("entry-title-input")).toHaveValue("Gundren")
    setMarkdown(screen.getByTestId("entry-description-input"), "Missing")
    fireEvent.click(screen.getByTestId("entry-form-submit"))

    expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["npcs", "a"], value: { ...entry("a", 0, { title: "Gundren" }), description: "Missing" } }], { isPublic: false })
  })

  it("marks an NPC as an ally and an antagonist", () => {
    renderNpcs([entry("a", 0)])

    fireEvent.click(screen.getByTestId("npcs-edit-a"))
    fireEvent.click(screen.getByRole("checkbox", { name: "Ally" }))
    fireEvent.click(screen.getByRole("checkbox", { name: "Antagonist" }))
    fireEvent.click(screen.getByTestId("entry-form-submit"))

    expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["npcs", "a"], value: { ...entry("a", 0), ally: true, antagonist: true } }], { isPublic: false })
  })

  it("starts the checkboxes from the NPC's marks", () => {
    renderNpcs([entry("a", 0, { ally: true })])

    fireEvent.click(screen.getByTestId("npcs-edit-a"))

    expect(screen.getByRole("checkbox", { name: "Ally" })).toBeChecked()
    expect(screen.getByRole("checkbox", { name: "Antagonist" })).not.toBeChecked()
  })

  it.each(["links", "locations", "groups"] as const)("offers no ally or antagonist checkboxes for %s", (kind) => {
    renderKind(kind, [])

    fireEvent.click(screen.getByTestId(`${kind}-add`))

    expect(screen.queryByRole("checkbox", { name: "Ally" })).not.toBeInTheDocument()
    expect(screen.queryByRole("checkbox", { name: "Antagonist" })).not.toBeInTheDocument()
  })

  it("shows an NPC's marks as chips", () => {
    renderNpcs([entry("a", 0, { ally: true }), entry("b", 1, { antagonist: true }), entry("c", 2)])

    expect(screen.getByTestId("npcs-ally-a")).toHaveTextContent("Ally")
    expect(screen.queryByTestId("npcs-antagonist-a")).not.toBeInTheDocument()
    expect(screen.getByTestId("npcs-antagonist-b")).toHaveTextContent("Antagonist")
    expect(screen.queryByTestId("npcs-ally-b")).not.toBeInTheDocument()
    expect(screen.queryByTestId("npcs-ally-c")).not.toBeInTheDocument()
    expect(screen.queryByTestId("npcs-antagonist-c")).not.toBeInTheDocument()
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

    expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["npcs", "a"], remove: true }], { isPublic: false })
  })

  it("can't be changed when read-only", () => {
    renderNpcs([entry("a", 0)], { readOnly: true })

    expect(screen.queryByTestId("npcs-add")).not.toBeInTheDocument()
    expect(screen.queryByTestId("npcs-edit-a")).not.toBeInTheDocument()
    expect(screen.queryByTestId("npcs-delete-a")).not.toBeInTheDocument()
  })

  it.each([
    ["npcs", "npcIds"],
    ["locations", "locationIds"],
    ["groups", "groupIds"],
  ] as const)("links %s to each session tagged with them, in the notes' order", (kind, field) => {
    renderKind(kind, [entry("a", 0), entry("b", 1)], {
      sessions: [session("2", { title: "The Cragmaw Hideout", [field]: ["a"] }), session("1", { title: "Goblin Arrows", [field]: ["a", "b"] })],
    })

    const links = within(screen.getByTestId(`${kind}-sessions-a`)).getAllByRole("link")
    expect(links.map((link) => link.textContent)).toEqual(["The Cragmaw Hideout", "Goblin Arrows"])
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/campaign/camp-1?tab=session-notes#session-notes-2",
      "/campaign/camp-1?tab=session-notes#session-notes-1",
    ])
    expect(within(screen.getByTestId(`${kind}-sessions-b`)).getAllByRole("link").map((link) => link.textContent)).toEqual(["Goblin Arrows"])
  })

  it("lists no sessions on a card tagged in none", () => {
    renderNpcs([entry("a", 0)], { sessions: [session("1", { locationIds: ["a"] })] })

    expect(screen.queryByTestId("npcs-sessions-a")).not.toBeInTheDocument()
  })

  it("names an untitled session", () => {
    renderNpcs([entry("a", 0)], { sessions: [session("1", { title: "", npcIds: ["a"] })] })

    expect(screen.getByRole("link", { name: "Untitled session" })).toBeInTheDocument()
  })

  it("names the sessions without linking them when no tab shows the notes", () => {
    renderNpcs([entry("a", 0)], {
      sessions: [session("1", { npcIds: ["a"] })],
      overrides: { tabConfig: { tabs: [{ id: "campaign", label: "Campaign", modules: ["npcs"] }] } },
    })

    expect(screen.getByTestId("npcs-sessions-a")).toHaveTextContent("Session 1")
    expect(within(screen.getByTestId("npcs-sessions-a")).queryByRole("link")).not.toBeInTheDocument()
  })

  it("doesn't read the session notes for links, which sessions aren't tagged with", () => {
    renderKind("links", [entry("a", 0)])

    expect(subscribeToSessions).not.toHaveBeenCalled()
  })

  describe("tags", () => {
    it("shows an entry's tags, which show everything with the tag when clicked", async () => {
      renderNpcs([entry("a", 0, { title: "Toblen", tags: ["Merchant"] })], {
        sessions: [session("1", { title: "At the inn", tags: ["merchant"] })],
        overrides: { locations: { inn: { ...entry("inn", 0, { title: "Stonehill Inn" }), tags: ["Merchant"] } } },
      })

      fireEvent.click(screen.getByTestId("npcs-a-tag-merchant"))

      const dialog = await screen.findByTestId("tag-search-dialog")
      expect(dialog).toHaveTextContent("Tagged “Merchant”")
      expect(within(dialog).getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
        ["Toblen", "/campaign/camp-1?tab=npcs-locations#npcs-a"],
        ["Stonehill Inn", "/campaign/camp-1?tab=npcs-locations#locations-inn"],
        ["At the inn", "/campaign/camp-1?tab=session-notes#session-notes-1"],
      ])
    })

    // Regression: each snapshot brought new results, and their links were made anew, losing the focus the modal
    // gave the first as it opened
    it("keeps the tag's list where it is as the session notes change", async () => {
      const listeners: ((sessions: CampaignSession[]) => void)[] = []
      renderNpcs([entry("a", 0, { title: "Toblen", tags: ["Merchant"] })])
      vi.mocked(subscribeToSessions).mockImplementation((_id, callback) => {
        listeners.push(callback)
        callback([session("1", { title: "At the inn", tags: ["Merchant"] })])
        return () => {}
      })
      fireEvent.click(screen.getByTestId("npcs-a-tag-merchant"))
      const link = within(await screen.findByTestId("tag-search-dialog")).getByRole("link", { name: "Toblen" })

      listeners.forEach((send) => send([session("1", { title: "At the Stonehill Inn", tags: ["Merchant"] })]))

      expect(within(screen.getByTestId("tag-search-dialog")).getByRole("link", { name: "Toblen" })).toBe(link)
      expect(screen.getByTestId("tag-search-session-1")).toHaveTextContent("At the Stonehill Inn")
    })

    it("closes the tag's list on following one of its links", async () => {
      renderNpcs([entry("a", 0, { title: "Toblen", tags: ["Merchant"] })])
      fireEvent.click(screen.getByTestId("npcs-a-tag-merchant"))

      fireEvent.click(within(await screen.findByTestId("tag-search-dialog")).getByRole("link", { name: "Toblen" }))

      await waitFor(() => expect(screen.queryByText("Tagged “Merchant”")).not.toBeInTheDocument())
    })

    it("shows the tags read-only too, where they still show what else has them", async () => {
      renderNpcs([entry("a", 0, { tags: ["Merchant"] })], { readOnly: true })

      fireEvent.click(screen.getByTestId("npcs-a-tag-merchant"))

      expect(await screen.findByTestId("tag-search-dialog")).toBeInTheDocument()
    })

    it("tags an entry in its form, offering the tags the campaign already uses", () => {
      renderNpcs([entry("a", 0), entry("b", 1, { tags: ["Merchant"] })], { sessions: [session("1", { tags: ["Caravan Route"] })] })

      fireEvent.click(screen.getByTestId("npcs-edit-a"))
      fireEvent.focus(screen.getByTestId("entry-tags-input"))
      expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Caravan Route", "Merchant"])
      fireEvent.click(screen.getByRole("option", { name: "Merchant" }))
      fireEvent.input(screen.getByTestId("entry-tags-input"), { target: { value: "Guide" } })
      fireEvent.keyDown(screen.getByTestId("entry-tags-input"), { key: "Enter" })
      fireEvent.click(screen.getByTestId("entry-form-submit"))

      expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["npcs", "a"], value: { ...entry("a", 0), tags: ["Merchant", "Guide"] } }], { isPublic: false })
    })

    it("saves a tag typed but not yet added along with the rest of the form", () => {
      renderNpcs([entry("a", 0, { tags: ["Guide"] })])

      fireEvent.click(screen.getByTestId("npcs-edit-a"))
      fireEvent.input(screen.getByTestId("entry-tags-input"), { target: { value: " Merchant " } })
      fireEvent.click(screen.getByTestId("entry-form-submit"))

      expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["npcs", "a"], value: { ...entry("a", 0), tags: ["Guide", "Merchant"] } }], { isPublic: false })
    })

    it("removes a tag in the form", () => {
      renderNpcs([entry("a", 0, { tags: ["Merchant", "Guide"] })])

      fireEvent.click(screen.getByTestId("npcs-edit-a"))
      fireEvent.click(screen.getByTestId("entry-tags-remove-Merchant"))
      fireEvent.click(screen.getByTestId("entry-form-submit"))

      expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["npcs", "a"], value: { ...entry("a", 0), tags: ["Guide"] } }], { isPublic: false })
    })

    it("limits a tag's length and how many an entry has", () => {
      renderNpcs([entry("a", 0), entry("b", 1, { tags: Array.from({ length: TAG_MAX_COUNT }, (_, i) => `Tag ${i}`) })])

      fireEvent.click(screen.getByTestId("npcs-edit-a"))
      expect(screen.getByTestId("entry-tags-input")).toHaveAttribute("maxLength", String(TAG_MAX_LENGTH))
      fireEvent.click(screen.getByTestId("entry-form-cancel"))
      fireEvent.click(screen.getByTestId("npcs-edit-b"))

      expect(screen.queryByTestId("entry-tags-input")).not.toBeInTheDocument()
    })

    it("reads the session notes for their tags only once a link's form opens", () => {
      renderKind("links", [entry("a", 0)])
      expect(subscribeToSessions).not.toHaveBeenCalled()

      fireEvent.click(screen.getByTestId("links-add"))

      expect(subscribeToSessions).toHaveBeenCalledWith("camp-1", expect.any(Function))
    })
  })

  it("says when there are none", () => {
    renderNpcs([])

    expect(screen.getByTestId("npcs-module")).toHaveTextContent("No NPCs added yet.")
  })

  it("has no accessibility violations", async () => {
    const { container } = renderNpcs(
      [entry("a", 0, { description: "Text", url: "https://example.com/a.png", ally: true, antagonist: true, tags: ["Merchant", "Caravan Route"] })],
      { sessions: [session("1", { npcIds: ["a"] }), session("2", { npcIds: ["a"] })] },
    )

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  it("has no accessibility violations in the edit form", async () => {
    renderNpcs([entry("a", 0, { url: "https://example.com/a.png", tags: ["Merchant"] }), entry("b", 1, { tags: ["Guide"] })])
    fireEvent.click(screen.getByTestId("npcs-edit-a"))
    fireEvent.focus(screen.getByTestId("entry-tags-input"))

    const results = await axe(screen.getByTestId("entry-edit-dialog"))
    expect(results.violations).toHaveLength(0)
  })
})
