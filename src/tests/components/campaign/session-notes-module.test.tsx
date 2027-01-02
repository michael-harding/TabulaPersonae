import { createSignal } from "solid-js"
import { axe } from "vitest-axe"
import userEvent from "@testing-library/user-event"

import { SessionNotesModule, today } from "@/components/campaign/session-notes-module"
import { PublicCampaignProvider } from "@/lib/campaign-context"
import { SESSION_TITLE_MAX_LENGTH, TAG_MAX_COUNT, type CampaignEntry, type CampaignSession } from "@/lib/campaign-types"
import { ReadOnlyProvider } from "@/lib/read-only-context"
import { changeSessionList, createSession, deleteSession, saveSession, subscribeToSessions, updateCampaign } from "@/network/campaign-storage"
import { preloadMarkdownEditor } from "@/components/ui/markdown-editor"

import { render, screen, fireEvent, waitFor, cleanupPortals, confirmClick, markdownOf, setMarkdown } from "../../test-utils"
import { renderCampaignModule, testCampaign } from "./render-campaign-module"

// The shared router mock in setup.tsx returns a fixed location; following a link to a session needs a hash that
// can change, so this file backs it with a signal the tests drive.
const [hash, setHash] = createSignal("")
vi.mock("@solidjs/router", async () => {
  const { mockNavigate, mockUseBeforeLeave, MockA } = await import("../../mocks/router")
  return {
    useNavigate: () => mockNavigate,
    useBeforeLeave: mockUseBeforeLeave,
    useSearchParams: () => [{}, vi.fn()],
    useLocation: () => ({ pathname: "/", search: "", get hash() { return hash() }, state: null, key: "" }),
    A: MockA,
  }
})

beforeAll(() => preloadMarkdownEditor())

const session = (id: string, overrides: Partial<CampaignSession> = {}): CampaignSession =>
  ({ id, title: `Session ${id}`, date: "2026-12-01", body: "", npcIds: [], locationIds: [], groupIds: [], tags: [], ...overrides })

const npc = (id: string, title: string): CampaignEntry => ({ id, order: 0, title, description: `About ${title}.`, url: "", ally: false, antagonist: false, tags: [] })

const campaign = testCampaign({
  npcs: { gundren: npc("gundren", "Gundren"), sildar: npc("sildar", "Sildar"), halia: { ...npc("halia", "Halia"), url: "https://example.com/halia.png" } },
  locations: { phandalin: npc("phandalin", "Phandalin") },
  groups: { zhentarim: npc("zhentarim", "Zhentarim"), harpers: npc("harpers", "Harpers") },
})

function renderNotes(sessions: CampaignSession[], options: { readOnly?: boolean } = {}) {
  let send: (next: CampaignSession[]) => void = () => {}
  vi.mocked(subscribeToSessions).mockImplementation((_id, callback) => {
    send = callback
    callback(sessions)
    return () => {}
  })
  const result = renderCampaignModule(() => <SessionNotesModule />, campaign, options)
  return { ...result, receive: (next: CampaignSession[]) => send(next) }
}

const open = (id: string) => fireEvent.click(screen.getByTestId(`session-toggle-${id}`))
const switchMode = (id: string) => fireEvent.click(screen.getByTestId(`session-mode-toggle-${id}`))
const editHeading = (id: string) => fireEvent.click(screen.getByTestId(`session-heading-toggle-${id}`))
const finishHeading = (id: string) => fireEvent.click(screen.getByTestId(`session-heading-done-${id}`))

describe("SessionNotesModule", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
    localStorage.clear()
    setHash("")
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("lists the sessions as they arrive, newest first", () => {
    renderNotes([session("2", { title: "The Cragmaw Hideout" }), session("1", { title: "Goblin Arrows" })])

    expect(screen.getAllByTestId(/^session-title-\d$/).map((el) => el.textContent)).toEqual(["The Cragmaw Hideout", "Goblin Arrows"])
  })

  it("adds a session dated today, open to write in", () => {
    renderNotes([session("1")])

    fireEvent.click(screen.getByTestId("session-add"))

    const [[campaignId, { id, ...fields }]] = vi.mocked(createSession).mock.calls
    expect(campaignId).toBe("camp-1")
    expect(fields).toEqual({ title: "Session 2", date: today(), body: "", npcIds: [], locationIds: [], groupIds: [], tags: [] })
    expect(saveSession).not.toHaveBeenCalled()
    expect(JSON.parse(localStorage.getItem("dnd-collapsible-sessions-camp-1") ?? "[]")).toEqual([id])
  })

  it("shows a new session's title and date as inputs, so the player sees they can be changed", () => {
    const { receive } = renderNotes([session("1")])

    fireEvent.click(screen.getByTestId("session-add"))
    const [[, added]] = vi.mocked(createSession).mock.calls
    receive([added, session("1")])

    expect(screen.getByTestId(`session-title-input-${added.id}`)).toHaveValue("Session 2")
    expect(screen.getByTestId(`session-date-input-${added.id}`)).toHaveValue(today())
    open("1")
    expect(screen.queryByTestId("session-title-input-1")).not.toBeInTheDocument()
  })

  it("keeps a session open across visits", () => {
    localStorage.setItem("dnd-collapsible-sessions-camp-1", JSON.stringify(["1"]))
    renderNotes([session("1")])

    expect(screen.getByTestId("session-body-input-1")).toBeVisible()
  })

  it("opens notes already written to read, formatted", () => {
    renderNotes([session("1", { body: "Met **Sildar**" })])
    open("1")

    expect(screen.getByTestId("session-notes-view-1").querySelector("strong")).toHaveTextContent("Sildar")
    expect(screen.queryByTestId("session-body-input-1")).not.toBeInTheDocument()
    expect(screen.queryByTestId("session-title-input-1")).not.toBeInTheDocument()
    expect(screen.getByTestId("session-mode-toggle-1")).toHaveAccessibleName("Edit notes")
  })

  it("opens a session with no notes yet, as a new one is, to write in", () => {
    renderNotes([session("1")])
    open("1")

    expect(screen.getByTestId("session-body-input-1")).toBeVisible()
    expect(screen.queryByTestId("session-notes-view-1")).not.toBeInTheDocument()
    expect(screen.getByTestId("session-mode-toggle-1")).toHaveAccessibleName("Read notes")
  })

  it("puts the switch on the notes label's line", () => {
    renderNotes([session("1")])
    open("1")

    expect(screen.getByText("Notes", { selector: "label" }).parentElement).toContainElement(screen.getByTestId("session-mode-toggle-1"))
  })

  it("switches between reading and editing, showing what was typed and keeping focus on the switch", () => {
    renderNotes([session("1")])
    open("1")
    setMarkdown(screen.getByTestId("session-body-input-1"), "Met **Sildar**")

    switchMode("1")

    expect(screen.queryByTestId("session-body-input-1")).not.toBeInTheDocument()
    expect(screen.getByTestId("session-notes-view-1").querySelector("strong")).toHaveTextContent("Sildar")
    expect(screen.getByTestId("session-mode-toggle-1")).toHaveFocus()
    expect(screen.getByTestId("session-mode-toggle-1")).toHaveAccessibleName("Edit notes")

    switchMode("1")

    expect(markdownOf(screen.getByTestId("session-body-input-1"))).toBe("Met **Sildar**")
    expect(screen.queryByTestId("session-title-input-1")).not.toBeInTheDocument()
    expect(screen.getByTestId("session-mode-toggle-1")).toHaveFocus()
  })

  describe("title and date", () => {
    it("shows them beside the trigger, not in it, which is named for the session", () => {
      renderNotes([session("1", { title: "Goblin Arrows" })])

      const trigger = screen.getByTestId("session-toggle-1")
      expect(trigger).not.toContainElement(screen.getByTestId("session-title-1"))
      expect(trigger).toHaveAccessibleName("Goblin Arrows")
      expect(trigger).toHaveAttribute("aria-expanded", "false")
    })

    it("can be edited only once the session is open", () => {
      renderNotes([session("1")])
      expect(screen.queryByTestId("session-heading-toggle-1")).not.toBeInTheDocument()

      open("1")

      expect(screen.getByTestId("session-heading-toggle-1")).toHaveAccessibleName("Edit title and date")
    })

    it("switches to inputs, focusing the title, and back, focusing the edit button", () => {
      renderNotes([session("1", { title: "Goblin Arrows", date: "2026-12-01" })])
      open("1")

      editHeading("1")

      expect(screen.getByTestId("session-title-input-1")).toHaveFocus()
      expect(screen.getByLabelText("Title")).toHaveValue("Goblin Arrows")
      expect(screen.getByLabelText("Date")).toHaveValue("2026-12-01")
      expect(screen.queryByTestId("session-title-1")).not.toBeInTheDocument()
      expect(screen.queryByTestId("session-heading-toggle-1")).not.toBeInTheDocument()
      expect(screen.getByTestId("session-heading-done-1")).toHaveAccessibleName("Done editing title and date")

      finishHeading("1")

      expect(screen.queryByTestId("session-title-input-1")).not.toBeInTheDocument()
      expect(screen.getByTestId("session-title-1")).toHaveTextContent("Goblin Arrows")
      expect(screen.getByTestId("session-heading-toggle-1")).toHaveFocus()
    })

    it("are edited apart from the notes, whichever way the notes show", () => {
      renderNotes([session("1", { body: "Met Sildar" })])
      open("1")
      editHeading("1")

      switchMode("1")
      expect(screen.getByTestId("session-body-input-1")).toBeVisible()
      expect(screen.getByTestId("session-title-input-1")).toBeVisible()

      switchMode("1")
      expect(screen.getByTestId("session-notes-view-1")).toBeVisible()
      expect(screen.getByTestId("session-title-input-1")).toBeVisible()
    })

    it("saves a new title, showing it in the header once done", async () => {
      renderNotes([session("1")])
      open("1")
      editHeading("1")
      const title = screen.getByTestId("session-title-input-1")

      fireEvent.focusIn(title)
      fireEvent.input(title, { target: { value: "Goblin Arrows" } })
      fireEvent.focusOut(title)

      await waitFor(() => expect(saveSession).toHaveBeenCalledWith("camp-1", "1", expect.objectContaining({ title: "Goblin Arrows" })))
      finishHeading("1")
      expect(screen.getByTestId("session-title-1")).toHaveTextContent("Goblin Arrows")
      expect(screen.getByTestId("session-toggle-1")).toHaveAccessibleName("Goblin Arrows")
    })

    it("keeps what the player is typing in the title, and says another player changed it too", () => {
      const { receive } = renderNotes([session("1")])
      open("1")
      editHeading("1")
      const title = screen.getByTestId("session-title-input-1")
      fireEvent.focusIn(title)
      fireEvent.input(title, { target: { value: "Mine" } })

      receive([session("1", { title: "From Bo" })])

      expect(title).toHaveValue("Mine")
      expect(screen.getByTestId("session-conflict-1")).toBeInTheDocument()
    })

    it("saves what was typed when Done is clicked while focus is still in a field", async () => {
      renderNotes([session("1")])
      open("1")
      editHeading("1")
      const title = screen.getByTestId("session-title-input-1")
      fireEvent.focusIn(title)
      fireEvent.input(title, { target: { value: "Goblin Arrows" } })

      finishHeading("1")

      await waitFor(() => expect(saveSession).toHaveBeenCalledWith("camp-1", "1", expect.objectContaining({ title: "Goblin Arrows" })))
    })

    it("stops editing them when the session is collapsed, saving what was typed", async () => {
      renderNotes([session("1")])
      open("1")
      editHeading("1")
      const title = screen.getByTestId("session-title-input-1")
      fireEvent.focusIn(title)
      fireEvent.input(title, { target: { value: "Goblin Arrows" } })

      open("1")

      await waitFor(() => expect(saveSession).toHaveBeenCalledWith("camp-1", "1", expect.objectContaining({ title: "Goblin Arrows" })))
      open("1")
      expect(screen.queryByTestId("session-title-input-1")).not.toBeInTheDocument()
      expect(screen.getByTestId("session-title-1")).toHaveTextContent("Goblin Arrows")
    })

    describe("a new date", () => {
      const order = () => screen.getAllByTestId(/^session-\d$/).map((el) => el.dataset.test)

      it("keeps the session in its place while the date is edited, moving it once done with focus on the edit button", () => {
        const { receive } = renderNotes([session("2", { date: "2026-12-10" }), session("1", { date: "2026-12-01" })])
        open("1")
        editHeading("1")
        const date = screen.getByTestId("session-date-input-1")
        date.focus()
        fireEvent.input(date, { target: { value: "2026-12-20" } })

        receive([session("1", { date: "2026-12-20" }), session("2", { date: "2026-12-10" })])

        expect(order()).toEqual(["session-2", "session-1"])
        expect(date).toHaveFocus()

        finishHeading("1")

        expect(order()).toEqual(["session-1", "session-2"])
        expect(screen.getByTestId("session-heading-toggle-1")).toHaveFocus()
      })

      it("moves the session when Done saves the date, keeping focus on the edit button", async () => {
        const { receive } = renderNotes([session("2", { date: "2026-12-10" }), session("1", { date: "2026-12-01" })])
        open("1")
        editHeading("1")
        const date = screen.getByTestId("session-date-input-1")
        fireEvent.focusIn(date)
        fireEvent.input(date, { target: { value: "2026-12-20" } })

        finishHeading("1")
        await waitFor(() => expect(saveSession).toHaveBeenCalledWith("camp-1", "1", expect.objectContaining({ date: "2026-12-20" })))
        expect(order()).toEqual(["session-2", "session-1"])

        receive([session("1", { date: "2026-12-20" }), session("2", { date: "2026-12-10" })])

        expect(order()).toEqual(["session-1", "session-2"])
        expect(screen.getByTestId("session-heading-toggle-1")).toHaveFocus()
      })

      it("moves the session once it is collapsed", () => {
        const { receive } = renderNotes([session("2", { date: "2026-12-10" }), session("1", { date: "2026-12-01" })])
        open("1")
        editHeading("1")
        fireEvent.input(screen.getByTestId("session-date-input-1"), { target: { value: "2026-12-20" } })
        receive([session("1", { date: "2026-12-20" }), session("2", { date: "2026-12-10" })])

        open("1")

        expect(order()).toEqual(["session-1", "session-2"])
      })

      it("adds a session where it sorts while another holds its place", () => {
        const { receive } = renderNotes([session("2", { date: "2026-12-10" }), session("1", { date: "2026-12-01" })])
        open("1")
        editHeading("1")
        fireEvent.input(screen.getByTestId("session-date-input-1"), { target: { value: "2026-12-20" } })

        receive([session("1", { date: "2026-12-20" }), session("3", { date: "2026-12-15" }), session("2", { date: "2026-12-10" })])

        expect(order()).toEqual(["session-3", "session-2", "session-1"])
      })
    })

    it("keeps focus where it was when another player's date moves the sessions", () => {
      const { receive } = renderNotes([session("2", { date: "2026-12-10" }), session("1", { date: "2026-12-01" })])
      open("1")
      const toggle = screen.getByTestId("session-mode-toggle-1")
      toggle.focus()

      receive([session("1", { date: "2026-12-01" }), session("2", { date: "2026-11-01" })])

      expect(screen.getAllByTestId(/^session-\d$/).map((el) => el.dataset.test)).toEqual(["session-1", "session-2"])
      expect(toggle).toHaveFocus()
    })

    it("can't be edited when read-only", () => {
      renderNotes([session("1", { body: "Met Sildar" })], { readOnly: true })
      open("1")

      expect(screen.queryByTestId("session-heading-toggle-1")).not.toBeInTheDocument()
    })
  })

  it("has no switch when read-only", () => {
    renderNotes([session("1", { body: "Met Sildar" })], { readOnly: true })
    open("1")

    expect(screen.queryByTestId("session-mode-toggle-1")).not.toBeInTheDocument()
  })

  it("saves the notes once typing pauses", async () => {
    vi.useFakeTimers()
    renderNotes([session("1")])
    open("1")

    setMarkdown(screen.getByTestId("session-body-input-1"), "Met Sildar")
    expect(screen.getByTestId("session-save-status-1")).toHaveTextContent("Unsaved changes")
    expect(saveSession).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1500)

    expect(saveSession).toHaveBeenCalledWith("camp-1", "1", { title: "Session 1", date: "2026-12-01", body: "Met Sildar" })
    expect(screen.getByTestId("session-save-status-1")).toHaveTextContent("Saved")
  })

  it("saves at once when the session loses focus", async () => {
    renderNotes([session("1")])
    open("1")
    const body = screen.getByTestId("session-body-input-1")

    fireEvent.focusIn(body)
    setMarkdown(body, "Met Sildar")
    fireEvent.focusOut(body)

    await waitFor(() => expect(saveSession).toHaveBeenCalledWith("camp-1", "1", expect.objectContaining({ body: "Met Sildar" })))
  })

  it("saves at once on Ctrl+S, instead of opening the browser's Save dialog", async () => {
    vi.useFakeTimers()
    renderNotes([session("1")])
    open("1")
    const body = screen.getByTestId("session-body-input-1")

    setMarkdown(body, "Met Sildar")
    const notCancelled = fireEvent.keyDown(body.querySelector(".cm-content")!, { key: "s", ctrlKey: true })
    await vi.advanceTimersByTimeAsync(0)

    expect(notCancelled).toBe(false)
    expect(saveSession).toHaveBeenCalledWith("camp-1", "1", expect.objectContaining({ body: "Met Sildar" }))
  })

  it.each([
    ["Ctrl+Shift+S", { ctrlKey: true, shiftKey: true }],
    ["Ctrl+Alt+S", { ctrlKey: true, altKey: true }],
  ])("leaves %s to the browser", (_, modifiers) => {
    renderNotes([session("1")])
    open("1")

    const notCancelled = fireEvent.keyDown(screen.getByTestId("session-body-input-1").querySelector(".cm-content")!, { key: "S", ...modifiers })

    expect(notCancelled).toBe(true)
  })

  it("leaves Ctrl+S to the browser when read-only, where there is nothing to save", () => {
    renderNotes([session("1", { body: "Met Sildar" })], { readOnly: true })
    open("1")

    const notCancelled = fireEvent.keyDown(screen.getByTestId("session-1").querySelector("p")!, { key: "s", ctrlKey: true })

    expect(notCancelled).toBe(true)
  })

  it("limits the title to what the server accepts", () => {
    renderNotes([session("1")])
    open("1")
    editHeading("1")

    expect(screen.getByTestId("session-title-input-1")).toHaveAttribute("maxLength", String(SESSION_TITLE_MAX_LENGTH))
  })

  it("limits the date to a year the server accepts, and doesn't save a longer one", async () => {
    vi.useFakeTimers()
    renderNotes([session("1")])
    open("1")
    editHeading("1")
    const date = screen.getByTestId("session-date-input-1")
    expect(date).toHaveAttribute("max", "9999-12-31")

    fireEvent.input(date, { target: { value: "20255-06-01" } })
    await vi.advanceTimersByTimeAsync(1500)

    expect(saveSession).not.toHaveBeenCalled()
    expect(screen.getByTestId("session-save-status-1")).toHaveTextContent("")
  })

  it("keeps the date while what is typed in it isn't a date yet, like 31 November", async () => {
    vi.useFakeTimers()
    renderNotes([session("1", { date: "2026-12-31" })])
    open("1")
    editHeading("1")
    const date = screen.getByTestId("session-date-input-1")
    Object.defineProperty(date, "validity", { value: { badInput: true } })

    fireEvent.input(date, { target: { value: "" } })
    await vi.advanceTimersByTimeAsync(1500)

    expect(saveSession).not.toHaveBeenCalled()
    finishHeading("1")
    expect(screen.getByTestId("session-title-1").nextElementSibling).toHaveTextContent("2026")
  })

  it("saves a date that was cleared", async () => {
    vi.useFakeTimers()
    renderNotes([session("1", { date: "2026-12-31" })])
    open("1")
    editHeading("1")

    fireEvent.input(screen.getByTestId("session-date-input-1"), { target: { value: "" } })
    await vi.advanceTimersByTimeAsync(1500)

    expect(saveSession).toHaveBeenCalledWith("camp-1", "1", expect.objectContaining({ date: "" }))
  })

  it("keeps notes that couldn't be saved when the session changes again", async () => {
    vi.mocked(saveSession).mockResolvedValueOnce(false)
    const { receive } = renderNotes([session("1", { body: "Old" })])
    open("1")
    switchMode("1")
    const body = screen.getByTestId("session-body-input-1")
    fireEvent.focusIn(body)
    setMarkdown(body, "Met Sildar")
    fireEvent.focusOut(body)
    await waitFor(() => expect(screen.getByTestId("session-save-status-1")).toHaveTextContent("Couldn't save these notes"))

    // The player's own tag: the saved notes are still the old ones
    receive([session("1", { body: "Old", npcIds: ["gundren"] })])
    expect(markdownOf(body)).toBe("Met Sildar")
    expect(screen.queryByTestId("session-conflict-1")).not.toBeInTheDocument()

    receive([session("1", { body: "From Bo", npcIds: ["gundren"] })])
    expect(markdownOf(body)).toBe("Met Sildar")
    expect(screen.getByTestId("session-conflict-1")).toBeInTheDocument()
  })

  it("says the notes weren't saved, without blaming the connection, when the save is refused", async () => {
    vi.mocked(saveSession).mockResolvedValueOnce(false)
    renderNotes([session("1")])
    open("1")
    const body = screen.getByTestId("session-body-input-1")

    fireEvent.focusIn(body)
    setMarkdown(body, "Met Sildar")
    fireEvent.focusOut(body)

    await waitFor(() => expect(screen.getByTestId("session-save-status-1")).toHaveTextContent("Couldn't save these notes"))
    expect(screen.getByTestId("session-save-status-1")).not.toHaveTextContent("connection")
  })

  it("shows another player's change while focus is on the switch", () => {
    const { receive } = renderNotes([session("1", { body: "Old" })])
    open("1")
    switchMode("1")
    expect(screen.getByTestId("session-mode-toggle-1")).toHaveFocus()

    receive([session("1", { body: "From Bo" })])

    expect(markdownOf(screen.getByTestId("session-body-input-1"))).toBe("From Bo")
    expect(screen.queryByTestId("session-conflict-1")).not.toBeInTheDocument()
  })

  it("shows another player's change while the notes are being read, and saves it as the base of the next edit", async () => {
    const { receive } = renderNotes([session("1", { body: "Old" })])
    open("1")
    screen.getByTestId("session-mode-toggle-1").focus()

    receive([session("1", { body: "From Bo" })])

    expect(screen.getByTestId("session-notes-view-1")).toHaveTextContent("From Bo")
    expect(screen.queryByTestId("session-conflict-1")).not.toBeInTheDocument()

    editHeading("1")
    const title = screen.getByTestId("session-title-input-1")
    fireEvent.focusIn(title)
    fireEvent.input(title, { target: { value: "Renamed" } })
    fireEvent.focusOut(title)

    await waitFor(() => expect(saveSession).toHaveBeenCalledWith("camp-1", "1", expect.objectContaining({ title: "Renamed", body: "From Bo" })))
  })

  it("shows another player's change once the player leaves the notes without changing them", () => {
    const { receive } = renderNotes([session("1", { body: "Old" })])
    open("1")
    switchMode("1")
    const body = screen.getByTestId("session-body-input-1")
    fireEvent.focusIn(body)

    receive([session("1", { body: "From Bo" })])
    expect(markdownOf(body)).toBe("Old")

    fireEvent.focusOut(body)

    expect(markdownOf(screen.getByTestId("session-body-input-1"))).toBe("From Bo")
    expect(screen.queryByTestId("session-conflict-1")).not.toBeInTheDocument()
  })

  it("shows another player's change while a tag is being added", () => {
    const { receive } = renderNotes([session("1", { body: "Old" })])
    open("1")
    fireEvent.focusIn(screen.getByTestId("session-npcs-1"))

    receive([session("1", { body: "From Bo" })])

    expect(screen.getByTestId("session-notes-view-1")).toHaveTextContent("From Bo")
  })

  it("keeps what the player is typing, and says another player changed it too", () => {
    const { receive } = renderNotes([session("1", { body: "Old" })])
    open("1")
    switchMode("1")
    const body = screen.getByTestId("session-body-input-1")
    fireEvent.focusIn(body)
    setMarkdown(body, "Mine")

    receive([session("1", { body: "From Bo" })])

    expect(screen.getByTestId("session-body-input-1")).toBe(body)
    expect(markdownOf(body)).toBe("Mine")
    expect(screen.getByTestId("session-conflict-1")).toBeInTheDocument()
  })

  it("gives each session an anchor for links to it", () => {
    renderNotes([session("1")])

    expect(screen.getByTestId("session-1")).toHaveAttribute("id", "session-notes-1")
  })

  describe("followed from a link to a session", () => {
    const scrollIntoView = vi.fn()

    beforeEach(() => {
      Element.prototype.scrollIntoView = scrollIntoView
    })

    afterEach(() => {
      // jsdom has none
      delete (Element.prototype as Partial<Element>).scrollIntoView
    })

    it("opens and scrolls to the session the link names, once the notes arrive", async () => {
      setHash("#session-notes-1")
      const { receive } = renderNotes([])

      receive([session("2"), session("1")])

      expect(screen.getByTestId("session-body-input-1")).toBeVisible()
      expect(screen.queryByTestId("session-body-input-2")).not.toBeInTheDocument()
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" }))
      expect(scrollIntoView.mock.contexts).toContain(screen.getByTestId("session-1"))
    })

    it("opens the session another link names", () => {
      renderNotes([session("1"), session("2")])

      setHash("#session-notes-2")

      expect(screen.getByTestId("session-body-input-2")).toBeVisible()
    })

    it("leaves the sessions alone for a link to anything else", () => {
      setHash("#npcs-1")
      renderNotes([session("1")])

      expect(screen.queryByTestId("session-body-input-1")).not.toBeInTheDocument()
    })
  })

  it("links each tag to its card on the tab that shows it", () => {
    renderNotes([session("1", { npcIds: ["gundren"], locationIds: ["phandalin"], groupIds: ["zhentarim"] })])
    open("1")

    expect(screen.getByRole("link", { name: "Gundren" })).toHaveAttribute("href", "/campaign/camp-1?tab=npcs-locations#npcs-gundren")
    expect(screen.getByRole("link", { name: "Phandalin" })).toHaveAttribute("href", "/campaign/camp-1?tab=npcs-locations#locations-phandalin")
    expect(screen.getByRole("link", { name: "Zhentarim" })).toHaveAttribute("href", "/campaign/camp-1?tab=npcs-locations#groups-zhentarim")
  })

  it("links each tag to its card on the public page when shown there", () => {
    vi.mocked(subscribeToSessions).mockImplementation((_id, callback) => {
      callback([session("1", { npcIds: ["gundren"] })])
      return () => {}
    })
    render(() => (
      <PublicCampaignProvider campaign={campaign}>
        <ReadOnlyProvider value={() => true}><SessionNotesModule /></ReadOnlyProvider>
      </PublicCampaignProvider>
    ))
    open("1")

    expect(screen.getByRole("link", { name: "Gundren" })).toHaveAttribute("href", "/share/campaign/camp-1?tab=npcs-locations#npcs-gundren")
  })

  it("shows each tagged NPC, location and group as a card with its description", () => {
    renderNotes([session("1", { npcIds: ["gundren"], locationIds: ["phandalin"], groupIds: ["zhentarim"] })])
    open("1")

    expect(screen.getByTestId("session-npcs-1-card-gundren")).toHaveTextContent("About Gundren.")
    expect(screen.getByTestId("session-locations-1-card-phandalin")).toHaveTextContent("About Phandalin.")
    expect(screen.getByTestId("session-groups-1-card-zhentarim")).toHaveTextContent("About Zhentarim.")
  })

  it("shows a tagged card's image as a strip on its left", () => {
    renderNotes([session("1", { npcIds: ["halia"] })])
    open("1")

    const card = screen.getByTestId("session-npcs-1-card-halia")
    const image = screen.getByTestId("session-npcs-1-image-halia")
    expect(card).toHaveClass("flex")
    expect(image).toHaveAttribute("src", "https://example.com/halia.png")
    expect(card.firstElementChild).toContainElement(image)
    expect(card.firstElementChild).toHaveClass("w-1/4")
    expect(screen.getByTestId("session-npcs-1-image-halia-enlarge")).toContainElement(image)
  })

  it("keeps the strip for a tagged card without an image, so the titles line up", () => {
    renderNotes([session("1", { npcIds: ["gundren"] })])
    open("1")

    const card = screen.getByTestId("session-npcs-1-card-gundren")
    expect(screen.queryByTestId("session-npcs-1-image-gundren")).not.toBeInTheDocument()
    expect(card.firstElementChild).toHaveClass("w-1/4")
    expect(card.firstElementChild?.querySelector("svg")).not.toBeNull()
  })

  // Untagging leaves the NPC itself in place, so it needs no second click
  it("removes a tag at once, keeping the NPC", () => {
    renderNotes([session("1", { npcIds: ["gundren", "sildar"] })])
    open("1")

    fireEvent.click(screen.getByTestId("session-npcs-1-remove-gundren"))

    expect(changeSessionList).toHaveBeenCalledWith("camp-1", "1", "npcIds", { removeFromList: ["gundren"] })
    expect(updateCampaign).not.toHaveBeenCalled()
  })

  it("edits a tagged NPC from the session", () => {
    renderNotes([session("1", { npcIds: ["gundren"] })])
    open("1")

    fireEvent.click(screen.getByTestId("session-npcs-1-edit-gundren"))
    fireEvent.input(screen.getByTestId("entry-title-input"), { target: { value: "Gundren Rockseeker" } })
    fireEvent.click(screen.getByTestId("entry-form-submit"))

    const [[, [change]]] = vi.mocked(updateCampaign).mock.calls
    expect(change).toEqual({ path: ["npcs", "gundren"], value: expect.objectContaining({ id: "gundren", title: "Gundren Rockseeker" }) })
  })

  it("tags an existing NPC", async () => {
    const user = userEvent.setup()
    renderNotes([session("1", { npcIds: ["gundren"] })])
    open("1")

    await user.click(screen.getByTestId("session-npcs-1-add"))
    await user.click(await screen.findByRole("menuitem", { name: "Sildar" }))

    expect(changeSessionList).toHaveBeenCalledWith("camp-1", "1", "npcIds", { addToList: ["sildar"] })
  })

  it("tags a new NPC, adding its card", async () => {
    const user = userEvent.setup()
    renderNotes([session("1")])
    open("1")

    await user.click(screen.getByTestId("session-npcs-1-add"))
    await user.click(await screen.findByRole("menuitem", { name: "New…" }))
    await user.type(await screen.findByRole("textbox", { name: "New NPC" }), "Glasstaff{Enter}")

    const [[, [change]]] = vi.mocked(updateCampaign).mock.calls
    expect(change).toMatchObject({ path: ["npcs", expect.any(String)], value: { title: "Glasstaff" } })
    const id = (change as { path: string[] }).path[1]
    expect(changeSessionList).toHaveBeenCalledWith("camp-1", "1", "npcIds", { addToList: [id] })
  })

  it("tags an existing group", async () => {
    const user = userEvent.setup()
    renderNotes([session("1", { groupIds: ["zhentarim"] })])
    open("1")

    await user.click(screen.getByTestId("session-groups-1-add"))
    await user.click(await screen.findByRole("menuitem", { name: "Harpers" }))

    expect(changeSessionList).toHaveBeenCalledWith("camp-1", "1", "groupIds", { addToList: ["harpers"] })
  })

  it("tags a new group, adding its card", async () => {
    const user = userEvent.setup()
    renderNotes([session("1")])
    open("1")

    await user.click(screen.getByTestId("session-groups-1-add"))
    await user.click(await screen.findByRole("menuitem", { name: "New…" }))
    await user.type(await screen.findByRole("textbox", { name: "New group" }), "Lords' Alliance{Enter}")

    const [[, [change]]] = vi.mocked(updateCampaign).mock.calls
    expect(change).toMatchObject({ path: ["groups", expect.any(String)], value: { title: "Lords' Alliance" } })
    const id = (change as { path: string[] }).path[1]
    expect(changeSessionList).toHaveBeenCalledWith("camp-1", "1", "groupIds", { addToList: [id] })
  })

  it("removes a group tag at once, keeping the group", () => {
    renderNotes([session("1", { groupIds: ["zhentarim", "harpers"] })])
    open("1")

    fireEvent.click(screen.getByTestId("session-groups-1-remove-zhentarim"))

    expect(changeSessionList).toHaveBeenCalledWith("camp-1", "1", "groupIds", { removeFromList: ["zhentarim"] })
    expect(updateCampaign).not.toHaveBeenCalled()
  })

  describe("tags", () => {
    const tagged = testCampaign({ npcs: { gundren: { ...npc("gundren", "Gundren"), tags: ["Merchant"] } } })
    const renderTagged = (sessions: CampaignSession[], options: { readOnly?: boolean } = {}) => {
      vi.mocked(subscribeToSessions).mockImplementation((_id, callback) => {
        callback(sessions)
        return () => {}
      })
      return renderCampaignModule(() => <SessionNotesModule />, tagged, options)
    }
    const typeTag = (text: string) => {
      fireEvent.click(screen.getByTestId("session-1-tag-editor-add"))
      fireEvent.input(screen.getByTestId("session-1-tag-editor-input"), { target: { value: text } })
    }

    it("tags a session with one the campaign already uses, offered as it is typed", () => {
      renderTagged([session("1")])
      open("1")

      typeTag("mer")
      fireEvent.click(screen.getByRole("option", { name: "Merchant" }))

      expect(changeSessionList).toHaveBeenCalledWith("camp-1", "1", "tags", { addToList: ["Merchant"] })
    })

    it("tags a session with a new tag", () => {
      renderTagged([session("1")])
      open("1")

      typeTag("Caravan Route")
      fireEvent.keyDown(screen.getByTestId("session-1-tag-editor-input"), { key: "Enter" })
      expect(changeSessionList).toHaveBeenLastCalledWith("camp-1", "1", "tags", { addToList: ["Caravan Route"] })
    })

    it("uses an existing tag's spelling for the same text typed in another case", () => {
      renderTagged([session("1")])
      open("1")

      typeTag("merchant")
      fireEvent.keyDown(screen.getByTestId("session-1-tag-editor-input"), { key: "Enter" })

      expect(changeSessionList).toHaveBeenCalledWith("camp-1", "1", "tags", { addToList: ["Merchant"] })
    })

    it("removes a tag at once after Edit", () => {
      renderTagged([session("1", { tags: ["Inn", "Merchant"] })])
      open("1")

      fireEvent.click(screen.getByTestId("session-1-tag-editor-edit"))
      fireEvent.click(screen.getByTestId("session-1-tag-editor-remove-Inn"))

      expect(changeSessionList).toHaveBeenCalledWith("camp-1", "1", "tags", { removeFromList: ["Inn"] })
      expect(saveSession).not.toHaveBeenCalled()
    })

    it("can't add more tags than the server accepts", () => {
      renderTagged([session("1", { tags: Array.from({ length: TAG_MAX_COUNT }, (_, i) => `Tag ${i}`) })])
      open("1")

      expect(screen.queryByTestId("session-1-tag-editor-add")).not.toBeInTheDocument()
    })

    it.each([
      ["a member", false],
      ["read-only", true],
    ])("shows everything else with a tag when one is clicked, %s", async (_who, readOnly) => {
      renderTagged([session("1", { tags: ["Merchant"] })], { readOnly })
      open("1")

      fireEvent.click(screen.getByRole("button", { name: "Merchant: show everything tagged" }))

      const dialog = await screen.findByTestId("tag-search-dialog")
      expect(dialog).toHaveTextContent("Tagged “Merchant”")
      expect(screen.getByTestId("tag-search-npcs-gundren")).toHaveTextContent("Gundren")
      expect(screen.getByTestId("tag-search-session-1")).toHaveTextContent("Session 1")
      expect(saveSession).not.toHaveBeenCalled()
    })

    it("has no tag controls read-only, and no Tags label without tags", () => {
      renderTagged([session("1", { tags: ["Merchant"] }), session("2")], { readOnly: true })
      open("1")
      open("2")

      expect(screen.queryByTestId("session-1-tag-editor-add")).not.toBeInTheDocument()
      expect(screen.queryByTestId("session-1-tag-editor-edit")).not.toBeInTheDocument()
      expect(screen.queryByTestId("session-2-tag-editor")).not.toBeInTheDocument()
    })

    it("shows a tagged NPC's tags on its card, which show what else has them", async () => {
      renderTagged([session("1", { npcIds: ["gundren"] })])
      open("1")

      fireEvent.click(screen.getByTestId("session-npcs-1-gundren-tag-merchant"))

      expect(await screen.findByTestId("tag-search-npcs-gundren")).toBeInTheDocument()
    })
  })

  it("deletes a session on a second click", () => {
    renderNotes([session("1")])
    open("1")

    confirmClick(screen.getByTestId("session-delete-1"))

    expect(deleteSession).toHaveBeenCalledWith("camp-1", "1")
  })

  it("shows the notes as markdown when read-only", () => {
    renderNotes([session("1", { body: "Met **Sildar**" })], { readOnly: true })
    open("1")

    expect(screen.queryByTestId("session-body-input-1")).not.toBeInTheDocument()
    expect(screen.getByTestId("session-1").querySelector("strong")).toHaveTextContent("Sildar")
    expect(screen.queryByTestId("session-add")).not.toBeInTheDocument()
  })

  it("shows the tagged NPCs' cards without their buttons when read-only", () => {
    renderNotes([session("1", { npcIds: ["gundren"] })], { readOnly: true })
    open("1")

    expect(screen.getByTestId("session-npcs-1-card-gundren")).toHaveTextContent("About Gundren.")
    expect(screen.queryByTestId("session-npcs-1-edit-gundren")).not.toBeInTheDocument()
    expect(screen.queryByTestId("session-npcs-1-remove-gundren")).not.toBeInTheDocument()
  })

  it("has no accessibility violations", async () => {
    const { container } = renderNotes([
      session("1", { npcIds: ["gundren"], groupIds: ["zhentarim"], tags: ["Caravan Route"] }),
      session("2", { body: "Met **Sildar**" }),
    ])
    open("1")
    open("2")
    editHeading("1")

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
