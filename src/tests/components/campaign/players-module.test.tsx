vi.mock("@/hooks/use-toast", async () => (await import("../../mocks/toast")).toastModuleMock)

import { axe } from "vitest-axe"

import { PlayersModule } from "@/components/campaign/players-module"
import { CAMPAIGN_INVITE_DAYS, CAMPAIGN_MAX_PLAYERS, PLAYER_MAX_CONTACTS, createCampaignCharacter, createCampaignPlayer, type Campaign } from "@/lib/campaign-types"
import { PRONOUNS_MAX_LENGTH } from "@/lib/user-profile-types"
import { removeMember, renewInvite, updateCampaign } from "@/network/campaign-storage"

import { mockToast } from "../../mocks/toast"
import { screen, fireEvent, within, waitFor, cleanupPortals, confirmClick } from "../../test-utils"
import { renderCampaignModule, testCampaign } from "./render-campaign-module"

const DAY = 24 * 60 * 60 * 1000
const bosCard = { ...createCampaignCharacter(0, "u2"), id: "card-bo" }

/** Owned by the test user, with Bo as a second member and an invite made an hour ago. */
function campaignWith(overrides: Partial<Campaign> = {}): Campaign {
  return testCampaign({
    memberIds: ["test-user", "u2"],
    members: { "u2": { displayName: "Bo", pronouns: "", joinedAt: 2000, contacts: [] }, "test-user": { displayName: "Ann", pronouns: "", joinedAt: 1000, contacts: [] } },
    invite: { token: "token-1", createdAt: Date.now() - 60 * 60 * 1000 },
    characters: { [bosCard.id]: bosCard },
    ...overrides,
  })
}

/** Bo's view: the owner is u2. */
const asPlayer = () => campaignWith({ ownerId: "u2", members: { "u2": { displayName: "Bo", pronouns: "", joinedAt: 1000, contacts: [] }, "test-user": { displayName: "Ann", pronouns: "", joinedAt: 2000, contacts: [] } } })

const renderPlayers = (campaign = campaignWith(), options: { readOnly?: boolean } = {}) =>
  renderCampaignModule(() => <PlayersModule />, campaign, options)

const cleo = { ...createCampaignPlayer(0, { name: "Cleo", contacts: [{ label: "Phone", value: "555-0101" }] }), id: "pl-cleo" }

const lastChanges = () => vi.mocked(updateCampaign).mock.calls.at(-1)?.[1]

function typeContact(index: number, label: string, value: string) {
  const labelInput = screen.getByTestId(`campaign-player-contact-label-${index}`)
  fireEvent.input(labelInput, { target: { value: label } })
  fireEvent.blur(labelInput)
  fireEvent.input(screen.getByTestId(`campaign-player-contact-value-${index}`), { target: { value } })
}

describe("PlayersModule", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
  })

  it("lists the owner first, then the players in the order they joined", () => {
    renderPlayers(asPlayer())

    const rows = within(screen.getByTestId("players-module")).getAllByRole("listitem")
    expect(rows.map((row) => row.textContent)).toEqual(["BoOwner", "AnnYou"])
  })

  describe("the invite link", () => {
    it("carries the campaign's token, and says when it expires", () => {
      const createdAt = Date.UTC(2026, 11, 1, 12)
      vi.useFakeTimers({ now: createdAt + DAY, toFake: ["Date"] })
      renderPlayers(campaignWith({ invite: { token: "token-1", createdAt } }))
      vi.useRealTimers()

      expect(screen.getByTestId("campaign-invite-url-input")).toHaveValue(`${window.location.origin}/campaign/camp-1?invite=token-1`)
      const expiry = new Date(createdAt + CAMPAIGN_INVITE_DAYS * DAY).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
      expect(screen.getByTestId("campaign-invite-expiry")).toHaveTextContent(`Expires ${expiry}`)
    })

    it("is offered before the server has stamped its time", () => {
      renderPlayers(campaignWith({ invite: { token: "token-1", createdAt: null } }))

      expect(screen.getByTestId("campaign-invite-url-input")).toHaveValue(`${window.location.origin}/campaign/camp-1?invite=token-1`)
      expect(screen.queryByTestId("campaign-invite-expiry")).not.toBeInTheDocument()
    })

    it("isn't offered once expired", () => {
      renderPlayers(campaignWith({ invite: { token: "token-1", createdAt: Date.now() - (CAMPAIGN_INVITE_DAYS + 1) * DAY } }), { readOnly: true })

      expect(screen.queryByTestId("campaign-invite-url-input")).not.toBeInTheDocument()
      expect(screen.getByTestId("campaign-invite-renewing")).toBeInTheDocument()
    })

    it("stops being offered when it expires while the page is open, though no new one has arrived", async () => {
      vi.useFakeTimers()
      renderPlayers(campaignWith({ invite: { token: "token-1", createdAt: Date.now() - CAMPAIGN_INVITE_DAYS * DAY + 60_000 } }), { readOnly: true })
      expect(screen.getByTestId("campaign-invite-url-input")).toBeInTheDocument()

      await vi.advanceTimersByTimeAsync(60_000)
      vi.useRealTimers()

      expect(screen.queryByTestId("campaign-invite-url-input")).not.toBeInTheDocument()
      expect(screen.getByTestId("campaign-invite-renewing")).toBeInTheDocument()
    })

    it("is offered to every player", () => {
      renderPlayers(asPlayer())

      expect(screen.getByTestId("campaign-invite-url-input")).toBeInTheDocument()
    })

    it("can be refreshed by the owner while still valid", async () => {
      renderPlayers()

      confirmClick(screen.getByTestId("campaign-invite-refresh"))

      await waitFor(() => expect(renewInvite).toHaveBeenCalledWith("camp-1", { token: expect.any(String), createdAt: null }))
      expect(vi.mocked(renewInvite).mock.calls[0][1].token).not.toBe("token-1")
    })

    it("can't be refreshed by a player", () => {
      renderPlayers(asPlayer())

      expect(screen.queryByTestId("campaign-invite-refresh")).not.toBeInTheDocument()
    })

    it("can't be refreshed when read-only", () => {
      renderPlayers(campaignWith(), { readOnly: true })

      expect(screen.queryByTestId("campaign-invite-refresh")).not.toBeInTheDocument()
    })
  })

  describe("as the owner", () => {
    it("removes a player, then their character cards", async () => {
      renderPlayers()

      confirmClick(screen.getByTestId("campaign-member-remove-u2"))

      await waitFor(() => expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["characters", "card-bo"], remove: true }], { isPublic: false }))
      expect(removeMember).toHaveBeenCalledWith("camp-1", "u2")
      expect(vi.mocked(removeMember).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(updateCampaign).mock.invocationCallOrder[0])
    })

    it("keeps the player's cards when the player couldn't be removed", async () => {
      vi.mocked(removeMember).mockResolvedValueOnce(false)
      renderPlayers()

      confirmClick(screen.getByTestId("campaign-member-remove-u2"))

      await waitFor(() => expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: "Player not removed" })))
      expect(updateCampaign).not.toHaveBeenCalled()
    })

    it("says so when the player was removed but their cards weren't", async () => {
      vi.mocked(updateCampaign).mockResolvedValueOnce(false)
      renderPlayers()

      confirmClick(screen.getByTestId("campaign-member-remove-u2"))

      await waitFor(() => expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: "Character cards not removed" })))
      expect(mockToast).toHaveBeenCalledOnce()
    })

    it("can't remove themselves", () => {
      renderPlayers()

      expect(screen.queryByTestId("campaign-member-remove-test-user")).not.toBeInTheDocument()
    })

    it("can't remove anyone when read-only", () => {
      renderPlayers(campaignWith(), { readOnly: true })

      expect(screen.queryByTestId("campaign-member-remove-u2")).not.toBeInTheDocument()
    })
  })

  describe("players without an account", () => {
    it("are listed after the members, with their contacts", () => {
      renderPlayers(campaignWith({ players: { [cleo.id]: cleo } }))

      const rows = within(screen.getByTestId("players-module")).getAllByRole("listitem")
      expect(rows.at(-1)).toBe(screen.getByTestId("campaign-player-pl-cleo"))
      expect(rows.at(-1)).toHaveTextContent("Cleo")
      expect(rows.at(-1)).toHaveTextContent("No account")
      expect(screen.getByTestId("campaign-player-contacts-pl-cleo")).toHaveTextContent("Phone555-0101")
    })

    it("can be added by any member, with contacts, leaving out blank rows", async () => {
      renderPlayers(asPlayer())

      fireEvent.click(screen.getByTestId("players-add"))
      fireEvent.input(screen.getByTestId("campaign-player-name-input"), { target: { value: " Dev " } })
      fireEvent.input(screen.getByTestId("campaign-player-pronouns-input"), { target: { value: " they/them " } })
      fireEvent.click(screen.getByTestId("campaign-player-contact-add"))
      typeContact(0, "Discord", " dev#42 ")
      fireEvent.click(screen.getByTestId("campaign-player-contact-add"))
      fireEvent.click(screen.getByTestId("campaign-player-form-submit"))

      await waitFor(() => expect(lastChanges()).toEqual([{
        path: ["players", expect.any(String)],
        value: { id: expect.any(String), order: 0, name: "Dev", pronouns: "they/them", contacts: [{ label: "Discord", value: "dev#42" }] },
      }]))
    })

    it("neither save nor close on Enter in a field", () => {
      renderPlayers()

      fireEvent.click(screen.getByTestId("players-add"))
      fireEvent.click(screen.getByTestId("campaign-player-contact-add"))
      for (const hook of ["campaign-player-name-input", "campaign-player-contact-value-0"]) {
        expect(fireEvent.keyDown(screen.getByTestId(hook), { key: "Enter" })).toBe(false)
      }

      expect(updateCampaign).not.toHaveBeenCalled()
      expect(screen.getByTestId("campaign-player-form-submit")).toBeInTheDocument()
    })

    it("need a name, and a label and value for each contact", () => {
      renderPlayers()

      fireEvent.click(screen.getByTestId("players-add"))
      fireEvent.click(screen.getByTestId("campaign-player-contact-add"))
      fireEvent.input(screen.getByTestId("campaign-player-contact-value-0"), { target: { value: "dev#42" } })
      fireEvent.click(screen.getByTestId("campaign-player-form-submit"))

      expect(screen.getByTestId("campaign-player-name-input")).toHaveAttribute("aria-invalid", "true")
      expect(screen.getByTestId("campaign-player-contact-label-0")).toHaveAttribute("aria-invalid", "true")
      expect(screen.getByTestId("campaign-player-contact-value-0")).not.toHaveAttribute("aria-invalid")
      expect(updateCampaign).not.toHaveBeenCalled()
    })

    it("are edited writing only what changed", async () => {
      renderPlayers(campaignWith({ players: { [cleo.id]: cleo } }))

      fireEvent.click(screen.getByTestId("campaign-player-edit-pl-cleo"))
      expect(screen.getByTestId("campaign-player-contact-value-0")).toHaveValue("555-0101")
      fireEvent.click(screen.getByTestId("campaign-player-contact-remove-0"))
      fireEvent.click(screen.getByTestId("campaign-player-form-submit"))

      await waitFor(() => expect(lastChanges()).toEqual([{ path: ["players", "pl-cleo", "contacts"], value: [] }]))
    })

    it("show their pronouns after their name, and none when they have none", () => {
      const dev = { ...createCampaignPlayer(1, { name: "Dev" }), id: "pl-dev" }
      renderPlayers(campaignWith({ players: { [cleo.id]: { ...cleo, pronouns: "she/her" }, [dev.id]: dev } }))

      expect(screen.getByTestId("campaign-player-pronouns-pl-cleo")).toHaveTextContent("(she/her)")
      expect(screen.queryByTestId("campaign-player-pronouns-pl-dev")).not.toBeInTheDocument()
    })

    it("have their pronouns edited, writing only the pronouns", async () => {
      renderPlayers(campaignWith({ players: { [cleo.id]: { ...cleo, pronouns: "she/her" } } }))

      fireEvent.click(screen.getByTestId("campaign-player-edit-pl-cleo"))
      expect(screen.getByTestId("campaign-player-pronouns-input")).toHaveValue("she/her")
      fireEvent.input(screen.getByTestId("campaign-player-pronouns-input"), { target: { value: "she/they" } })
      fireEvent.click(screen.getByTestId("campaign-player-form-submit"))

      await waitFor(() => expect(lastChanges()).toEqual([{ path: ["players", "pl-cleo", "pronouns"], value: "she/they" }]))
    })

    it("can't be given pronouns longer than a profile's", () => {
      renderPlayers()

      fireEvent.click(screen.getByTestId("players-add"))
      fireEvent.input(screen.getByTestId("campaign-player-name-input"), { target: { value: "Dev" } })
      fireEvent.input(screen.getByTestId("campaign-player-pronouns-input"), { target: { value: "x".repeat(PRONOUNS_MAX_LENGTH + 1) } })
      fireEvent.click(screen.getByTestId("campaign-player-form-submit"))

      expect(screen.getByTestId("campaign-player-pronouns-input")).toHaveAttribute("aria-invalid", "true")
      expect(updateCampaign).not.toHaveBeenCalled()
    })

    it("are deleted on a second click", () => {
      renderPlayers(campaignWith({ players: { [cleo.id]: cleo } }))

      confirmClick(screen.getByTestId("campaign-player-delete-pl-cleo"))

      expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["players", "pl-cleo"], remove: true }], { isPublic: false })
    })

    it("can't be added past the limit", () => {
      const players = Object.fromEntries(Array.from({ length: CAMPAIGN_MAX_PLAYERS }, (_, index) => {
        const player = createCampaignPlayer(index, { name: `P${index}` })
        return [player.id, player]
      }))
      renderPlayers(campaignWith({ players }))

      expect(screen.getByTestId("players-add")).toBeDisabled()
      expect(screen.getByTestId("players-full")).toBeInTheDocument()
    })

    it("have at most the contacts allowed", () => {
      renderPlayers()

      fireEvent.click(screen.getByTestId("players-add"))
      for (let i = 0; i < PLAYER_MAX_CONTACTS; i++) fireEvent.click(screen.getByTestId("campaign-player-contact-add"))

      expect(screen.getByTestId("campaign-player-contact-add")).toBeDisabled()
      expect(screen.getByTestId("campaign-player-contacts-full")).toBeInTheDocument()
    })

    it("can't be changed when read-only", () => {
      renderPlayers(campaignWith({ players: { [cleo.id]: cleo } }), { readOnly: true })

      expect(screen.queryByTestId("players-add")).not.toBeInTheDocument()
      expect(screen.queryByTestId("campaign-player-edit-pl-cleo")).not.toBeInTheDocument()
      expect(screen.queryByTestId("campaign-player-delete-pl-cleo")).not.toBeInTheDocument()
    })
  })

  it("shows a member's pronouns after their name", () => {
    renderPlayers(campaignWith({
      members: {
        "test-user": { displayName: "Ann", pronouns: "", joinedAt: 1000, contacts: [] },
        "u2": { displayName: "Bo", pronouns: "he/him", joinedAt: 2000, contacts: [] },
      },
    }))

    expect(screen.getByTestId("campaign-member-pronouns-u2")).toHaveTextContent("(he/him)")
    expect(screen.queryByTestId("campaign-member-pronouns-test-user")).not.toBeInTheDocument()
  })

  describe("a member's contacts", () => {
    it("are shown under their name", () => {
      renderPlayers(campaignWith({
        members: {
          "test-user": { displayName: "Ann", pronouns: "", joinedAt: 1000, contacts: [] },
          "u2": { displayName: "Bo", pronouns: "", joinedAt: 2000, contacts: [{ label: "Email", value: "bo@example.com" }] },
        },
      }))

      expect(screen.getByTestId("campaign-member-contacts-u2")).toHaveTextContent("Emailbo@example.com")
      expect(screen.queryByTestId("campaign-member-contacts-test-user")).not.toBeInTheDocument()
    })

    it("are edited by the member alone, without a name or pronouns to type", async () => {
      renderPlayers()

      expect(screen.queryByTestId("campaign-member-edit-u2")).not.toBeInTheDocument()
      fireEvent.click(screen.getByTestId("campaign-member-edit-test-user"))
      expect(screen.queryByTestId("campaign-player-name-input")).not.toBeInTheDocument()
      expect(screen.queryByTestId("campaign-player-pronouns-input")).not.toBeInTheDocument()
      expect(screen.getByTestId("campaign-player-profile-hint")).toHaveTextContent("Your name and pronouns come from your Profile Settings.")
      fireEvent.click(screen.getByTestId("campaign-player-contact-add"))
      typeContact(0, "Email", "ann@example.com")
      fireEvent.click(screen.getByTestId("campaign-player-form-submit"))

      await waitFor(() => expect(updateCampaign).toHaveBeenCalledWith(
        "camp-1",
        [{ path: ["members", "test-user", "contacts"], value: [{ label: "Email", value: "ann@example.com" }] }],
        { isPublic: false },
      ))
    })

    it("aren't saved when unchanged", () => {
      renderPlayers()

      fireEvent.click(screen.getByTestId("campaign-member-edit-test-user"))
      fireEvent.click(screen.getByTestId("campaign-player-form-submit"))

      expect(updateCampaign).not.toHaveBeenCalled()
    })

    it("can't be edited when read-only", () => {
      renderPlayers(campaignWith(), { readOnly: true })

      expect(screen.queryByTestId("campaign-member-edit-test-user")).not.toBeInTheDocument()
    })
  })

  it("lets a player remove nobody", () => {
    renderPlayers(asPlayer())

    expect(screen.queryByTestId("campaign-member-remove-u2")).not.toBeInTheDocument()
  })

  it("has no accessibility violations", async () => {
    const { container } = renderPlayers(campaignWith({ players: { [cleo.id]: cleo } }))

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  it("has no accessibility violations in the player form, with its errors showing", async () => {
    renderPlayers(campaignWith({ players: { [cleo.id]: cleo } }))

    fireEvent.click(screen.getByTestId("campaign-player-edit-pl-cleo"))
    fireEvent.click(screen.getByTestId("campaign-player-contact-add"))
    fireEvent.input(screen.getByTestId("campaign-player-contact-value-1"), { target: { value: "x" } })
    fireEvent.click(screen.getByTestId("campaign-player-form-submit"))

    const results = await axe(screen.getByTestId("campaign-player-edit-dialog"))
    expect(results.violations).toHaveLength(0)
  })
})
