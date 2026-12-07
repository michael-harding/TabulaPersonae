vi.mock("@/lib/theme", () => ({ theme: () => "system", setTheme: vi.fn() }))
vi.mock("@/hooks/use-toast", async () => (await import("../mocks/toast")).toastModuleMock)

const online = vi.hoisted(() => ({ value: null as null | (() => boolean) }))
vi.mock("@/hooks/use-online", () => ({ useOnline: () => () => online.value?.() ?? true }))

import { axe } from "vitest-axe"

import CampaignSettingsRoute from "@/routes/CampaignSettings"
import { createDefaultCampaign, createPlayer, type Campaign } from "@/lib/campaign-types"
import { deleteCampaign, removeMember, renameMember, subscribeToCampaign, updateCampaign } from "@/network/campaign-storage"

import { render, screen, fireEvent, within, waitFor, cleanupPortals, confirmClick } from "../test-utils"
import { mockNavigate } from "../mocks/router"

const bosCard = { ...createPlayer(0, { userId: "u2", playerName: "Bo" }), id: "card-bo" }

/** Owned by the test user, with Bo as a second member. */
function campaignWith(overrides: Partial<Campaign> = {}): Campaign {
  return {
    ...createDefaultCampaign("test-user", "Ann"),
    id: "test-id",
    name: "Lost Mine",
    memberIds: ["test-user", "u2"],
    members: { "u2": { displayName: "Bo", joinedAt: 2000 }, "test-user": { displayName: "Ann", joinedAt: 1000 } },
    players: { [bosCard.id]: bosCard },
    ...overrides,
  }
}

/** Bo's view: the owner is u2. */
const asPlayer = () => campaignWith({ ownerId: "u2", members: { "u2": { displayName: "Bo", joinedAt: 1000 }, "test-user": { displayName: "Ann", joinedAt: 2000 } } })

function renderSettings(campaign: Campaign = campaignWith()) {
  vi.mocked(subscribeToCampaign).mockImplementation((_id, callback) => {
    callback({ status: "loaded", campaign, fromCache: false })
    return () => {}
  })
  return render(() => <CampaignSettingsRoute />)
}

describe("CampaignSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
    online.value = null
  })

  it("gives the invite link and the campaign id", () => {
    renderSettings()

    expect(screen.getByTestId("campaign-invite-url-input")).toHaveValue(`${window.location.origin}/campaign/test-id`)
    expect(screen.getByTestId("campaign-id")).toHaveTextContent("test-id")
  })

  it("links back to the campaign", () => {
    renderSettings()

    expect(screen.getByTestId("back-to-campaign-link")).toHaveAttribute("href", "/campaign/test-id")
  })

  it("lists the owner first, then the players in the order they joined", () => {
    renderSettings(asPlayer())

    const rows = within(screen.getByTestId("campaign-members-section")).getAllByRole("listitem")
    expect(rows.map((row) => row.textContent)).toEqual(["BoOwner", "AnnYou"])
  })

  describe("renaming yourself", () => {
    it("saves your new name", async () => {
      renderSettings()

      fireEvent.input(screen.getByTestId("campaign-member-name-input"), { target: { value: " Annie " } })
      fireEvent.click(screen.getByTestId("campaign-member-name-save"))

      await waitFor(() => expect(renameMember).toHaveBeenCalledWith("test-id", "test-user", "Annie"))
    })

    it("needs a name", () => {
      renderSettings()

      fireEvent.input(screen.getByTestId("campaign-member-name-input"), { target: { value: "  " } })
      fireEvent.click(screen.getByTestId("campaign-member-name-save"))

      expect(screen.getByTestId("campaign-member-name-input")).toHaveAttribute("aria-invalid", "true")
      expect(renameMember).not.toHaveBeenCalled()
    })
  })

  describe("as the owner", () => {
    it("removes a player and their cards", async () => {
      renderSettings()

      confirmClick(screen.getByTestId("campaign-member-remove-u2"))

      await waitFor(() => expect(removeMember).toHaveBeenCalledWith("test-id", "u2"))
      expect(updateCampaign).toHaveBeenCalledWith("test-id", [{ path: ["players", "card-bo"], remove: true }])
    })

    it("can't remove themselves", () => {
      renderSettings()

      expect(screen.queryByTestId("campaign-member-remove-test-user")).not.toBeInTheDocument()
    })

    it("deletes the campaign and goes home", async () => {
      renderSettings()

      confirmClick(screen.getByTestId("delete-campaign-button"))

      await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"))
      expect(deleteCampaign).toHaveBeenCalledWith("test-id")
      expect(screen.queryByTestId("leave-campaign-button")).not.toBeInTheDocument()
    })
  })

  describe("as a player", () => {
    it("can't remove anyone or delete the campaign", () => {
      renderSettings(asPlayer())

      expect(screen.queryByTestId("campaign-member-remove-u2")).not.toBeInTheDocument()
      expect(screen.queryByTestId("delete-campaign-button")).not.toBeInTheDocument()
    })

    it("leaves, taking their cards, and goes home", async () => {
      const mine = { ...createPlayer(1, { userId: "test-user" }), id: "card-ann" }
      renderSettings({ ...asPlayer(), players: { [bosCard.id]: bosCard, [mine.id]: mine } })

      confirmClick(screen.getByTestId("leave-campaign-button"))

      await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"))
      expect(updateCampaign).toHaveBeenCalledWith("test-id", [{ path: ["players", "card-ann"], remove: true }])
      expect(removeMember).toHaveBeenCalledWith("test-id", "test-user")
    })

    it("stays when leaving fails", async () => {
      vi.mocked(removeMember).mockResolvedValueOnce(false)
      renderSettings(asPlayer())

      confirmClick(screen.getByTestId("leave-campaign-button"))

      await waitFor(() => expect(removeMember).toHaveBeenCalled())
      expect(mockNavigate).not.toHaveBeenCalled()
    })
  })

  it("saves the tab layout for everyone", () => {
    renderSettings()

    fireEvent.click(screen.getByTestId("tab-toggle-players"))
    fireEvent.click(screen.getByTestId("add-module-players-links"))

    const [[, [change]]] = vi.mocked(updateCampaign).mock.calls
    expect(change.path).toEqual(["tabConfig"])
    expect(change).toHaveProperty("value.tabs.1.modules", ["players", "initiative", "links"])
  })

  describe("offline", () => {
    beforeEach(() => {
      online.value = () => false
    })

    it("can't change anything", () => {
      renderSettings()

      expect(screen.getByTestId("campaign-settings-offline")).toBeInTheDocument()
      expect(screen.getByTestId("campaign-member-name-input")).toBeDisabled()
      expect(screen.getByTestId("campaign-member-remove-u2")).toBeDisabled()
      expect(screen.getByTestId("delete-campaign-button")).toBeDisabled()
      expect(screen.queryByTestId("add-tab-button")).not.toBeInTheDocument()
    })
  })

  it("has no accessibility violations", async () => {
    const { container } = renderSettings()

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
