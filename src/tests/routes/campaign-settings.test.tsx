vi.mock("@/network/firebase-storage", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/network/firebase-storage")>(),
  ...(await import("../mocks/campaign-user-settings")).campaignUserSettingsMock,
}))
vi.mock("@/lib/theme", () => ({ theme: () => "system", setTheme: vi.fn(), setSheetTone: vi.fn() }))
vi.mock("@/hooks/use-toast", async () => (await import("../mocks/toast")).toastModuleMock)

const online = vi.hoisted(() => ({ value: null as null | (() => boolean) }))
vi.mock("@/hooks/use-online", () => ({ useOnline: () => () => online.value?.() ?? true }))

import { axe } from "vitest-axe"

import { useAuth } from "@/lib/auth-context"
import CampaignSettingsRoute from "@/routes/CampaignSettings"
import { createDefaultCampaign, createCampaignCharacter, type Campaign } from "@/lib/campaign-types"
import { deleteCampaign, removeMember, setCampaignPublic, subscribeToCampaign, updateCampaign } from "@/network/campaign-storage"
import { forgetCampaignOpened } from "@/network/firebase-storage"

import { render, screen, fireEvent, waitFor, cleanupPortals, confirmClick } from "../test-utils"
import { mockNavigate } from "../mocks/router"
import { createMockAuth, createTestUser } from "../mocks/auth"

const bosCard = { ...createCampaignCharacter(0, "u2"), id: "card-bo" }

/** Owned by the test user, with Bo as a second member. */
function campaignWith(overrides: Partial<Campaign> = {}): Campaign {
  return {
    ...createDefaultCampaign("test-user", "Ann"),
    id: "test-id",
    name: "Lost Mine",
    memberIds: ["test-user", "u2"],
    members: { "u2": { displayName: "Bo", pronouns: "", joinedAt: 2000, contacts: [] }, "test-user": { displayName: "Ann", pronouns: "", joinedAt: 1000, contacts: [] } },
    characters: { [bosCard.id]: bosCard },
    ...overrides,
  }
}

/** Bo's view: the owner is u2. */
const asPlayer = () => campaignWith({ ownerId: "u2", members: { "u2": { displayName: "Bo", pronouns: "", joinedAt: 1000, contacts: [] }, "test-user": { displayName: "Ann", pronouns: "", joinedAt: 2000, contacts: [] } } })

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

  it("links back to the campaign", () => {
    renderSettings()

    expect(screen.getByTestId("back-to-campaign-link")).toHaveAttribute("href", "/campaign/test-id")
  })

  it("shows the campaign's map beside the heading, hidden from screen readers", () => {
    renderSettings()

    expect(screen.getByTestId("campaign-settings-emblem")).toHaveAttribute("aria-hidden", "true")
  })

  describe("as the owner", () => {
    it("deletes the campaign and goes home", async () => {
      renderSettings()

      confirmClick(screen.getByTestId("delete-campaign-button"))

      await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"))
      expect(deleteCampaign).toHaveBeenCalledWith("test-id")
      expect(forgetCampaignOpened).toHaveBeenCalledWith("test-id", "test-user")
      expect(screen.queryByTestId("leave-campaign-button")).not.toBeInTheDocument()
    })
  })

  describe("as a player", () => {
    it("can't delete the campaign", () => {
      renderSettings(asPlayer())

      expect(screen.queryByTestId("delete-campaign-button")).not.toBeInTheDocument()
    })

    it("leaves, taking their character cards, and goes home", async () => {
      const mine = { ...createCampaignCharacter(1, "test-user"), id: "card-ann" }
      renderSettings({ ...asPlayer(), characters: { [bosCard.id]: bosCard, [mine.id]: mine } })

      confirmClick(screen.getByTestId("leave-campaign-button"))

      await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"))
      expect(updateCampaign).toHaveBeenCalledWith("test-id", [{ path: ["characters", "card-ann"], remove: true }], { isPublic: false })
      expect(removeMember).toHaveBeenCalledWith("test-id", "test-user")
      expect(forgetCampaignOpened).toHaveBeenCalledWith("test-id", "test-user")
    })

    it("stays when leaving fails", async () => {
      vi.mocked(removeMember).mockResolvedValueOnce(false)
      renderSettings(asPlayer())

      confirmClick(screen.getByTestId("leave-campaign-button"))

      await waitFor(() => expect(removeMember).toHaveBeenCalled())
      expect(mockNavigate).not.toHaveBeenCalled()
      expect(forgetCampaignOpened).not.toHaveBeenCalled()
    })
  })

  describe("name", () => {
    const nameInput = () => screen.getByTestId("campaign-settings-name-input")
    const renameButton = () => screen.getByTestId("campaign-settings-rename-button")

    it("shows the campaign's name, with nothing to save until it is changed", () => {
      renderSettings()

      expect(nameInput()).toHaveValue("Lost Mine")
      expect(renameButton()).toBeDisabled()
    })

    it("renames the campaign for everyone, without the spaces around the name", () => {
      renderSettings()

      fireEvent.input(nameInput(), { target: { value: "  Curse of Strahd " } })
      fireEvent.click(renameButton())

      expect(updateCampaign).toHaveBeenCalledWith("test-id", [{ path: ["name"], value: "Curse of Strahd" }], { isPublic: false })
    })

    it("lets a player rename it too", () => {
      renderSettings(asPlayer())

      fireEvent.input(nameInput(), { target: { value: "Curse of Strahd" } })
      fireEvent.submit(nameInput())

      expect(updateCampaign).toHaveBeenCalledWith("test-id", [{ path: ["name"], value: "Curse of Strahd" }], { isPublic: false })
    })

    it("refuses a blank name and says why", () => {
      renderSettings()

      fireEvent.input(nameInput(), { target: { value: "   " } })
      fireEvent.click(renameButton())

      expect(updateCampaign).not.toHaveBeenCalled()
      expect(nameInput()).toHaveAttribute("aria-invalid", "true")
      expect(screen.getByTestId("campaign-name-section")).toHaveTextContent("Campaign Name is required")
    })

    it("saves nothing when only spaces were added around the name", () => {
      renderSettings()

      fireEvent.input(nameInput(), { target: { value: " Lost Mine " } })
      fireEvent.submit(nameInput())

      expect(updateCampaign).not.toHaveBeenCalled()
    })
  })

  it("saves the tab layout for everyone", () => {
    renderSettings()

    fireEvent.click(screen.getByTestId("tab-toggle-players"))
    fireEvent.click(screen.getByTestId("add-module-players-links"))

    const [[, [change]]] = vi.mocked(updateCampaign).mock.calls
    expect(change.path).toEqual(["tabConfig"])
    expect(change).toHaveProperty("value.tabs.2.modules", ["players", "characters", "initiative", "links"])
  })

  describe("colors", () => {
    it("saves a preset campaign color for everyone", async () => {
      renderSettings()

      fireEvent.click(screen.getByRole("button", { name: "Blue theme color" }))

      await waitFor(() => expect(updateCampaign).toHaveBeenCalledWith("test-id", [{ path: ["sheetColor"], value: "#3b82f6" }], { isPublic: false }))
    })

    it("saves a preset background for everyone", async () => {
      renderSettings()

      fireEvent.click(screen.getByRole("button", { name: "Parchment background color" }))

      await waitFor(() => expect(updateCampaign).toHaveBeenCalledWith("test-id", [{ path: ["sheetBackground"], value: "#f8f1e3" }], { isPublic: false }))
    })

    it("shows a color dragged in the picker at once, and saves only where it settles", async () => {
      renderSettings()
      const picker = screen.getByTestId("sheet-color-custom-input")

      for (const color of ["#100000", "#200000", "#300000"]) fireEvent.input(picker, { target: { value: color } })

      expect(screen.getByLabelText("Custom theme color, selected")).toBeInTheDocument()
      expect(document.body).toHaveAttribute("data-sheet-color")
      expect(updateCampaign).not.toHaveBeenCalled()
      await waitFor(() => expect(updateCampaign).toHaveBeenCalledWith("test-id", [{ path: ["sheetColor"], value: "#300000" }], { isPublic: false }))
      expect(updateCampaign).toHaveBeenCalledOnce()
    })

    it("shows the campaign's colors as selected", () => {
      renderSettings(campaignWith({ sheetColor: "#ef4444", sheetBackground: "#030303" }))

      expect(screen.getByRole("button", { name: "Red theme color" })).toHaveAttribute("aria-pressed", "true")
      expect(screen.getByRole("button", { name: "Black background color" })).toHaveAttribute("aria-pressed", "true")
    })

    it("resets each color to the theme's own", async () => {
      renderSettings(campaignWith({ sheetColor: "#ef4444", sheetBackground: "#030303" }))

      fireEvent.click(screen.getByRole("button", { name: "Reset campaign color" }))
      fireEvent.click(screen.getByRole("button", { name: "Reset background color" }))

      await waitFor(() => {
        expect(updateCampaign).toHaveBeenCalledWith("test-id", [{ path: ["sheetColor"], value: "" }], { isPublic: false })
        expect(updateCampaign).toHaveBeenCalledWith("test-id", [{ path: ["sheetBackground"], value: "" }], { isPublic: false })
      })
    })

    it("offers no reset while the campaign has the theme's colors", () => {
      renderSettings()

      expect(screen.queryByTestId("sheet-color-reset-button")).not.toBeInTheDocument()
      expect(screen.queryByTestId("sheet-background-reset-button")).not.toBeInTheDocument()
    })

    it("shows the page in the campaign's colors", () => {
      renderSettings(campaignWith({ sheetColor: "#ef4444" }))

      expect(document.body).toHaveAttribute("data-sheet-color")
    })
  })

  describe("public sharing", () => {
    const shareSwitch = () => screen.queryByTestId("switch-button-campaign-share-switch")
    const shareUrl = () => screen.queryByTestId("campaign-share-url-input")

    it("lets the owner share the campaign", () => {
      const campaign = campaignWith()
      renderSettings(campaign)

      expect(shareUrl()).not.toBeInTheDocument()
      fireEvent.click(shareSwitch()!)

      expect(setCampaignPublic).toHaveBeenCalledWith(expect.objectContaining({ id: "test-id", isPublic: false }), true)
    })

    it("shows a shared campaign's public link, and lets the owner stop sharing", () => {
      renderSettings(campaignWith({ isPublic: true }))

      expect(shareUrl()).toHaveValue(`${window.location.origin}/share/campaign/test-id`)
      fireEvent.click(shareSwitch()!)

      expect(setCampaignPublic).toHaveBeenCalledWith(expect.objectContaining({ id: "test-id" }), false)
    })

    describe("by an owner whose email address isn't verified", () => {
      beforeEach(() => {
        vi.mocked(useAuth).mockReturnValue(createMockAuth({ user: () => createTestUser(), emailVerified: () => false }))
      })

      afterEach(() => {
        vi.mocked(useAuth).mockReset()
      })

      it("does not offer to start sharing, and says why", () => {
        renderSettings(campaignWith())

        expect(shareSwitch()).not.toBeInTheDocument()
        expect(screen.getByTestId("campaign-sharing-unverified")).toHaveTextContent("Verify your email to share characters and use campaigns.")
      })

      it("still lets a shared campaign stop", () => {
        renderSettings(campaignWith({ isPublic: true }))

        expect(screen.queryByTestId("campaign-sharing-unverified")).not.toBeInTheDocument()
        fireEvent.click(shareSwitch()!)

        expect(setCampaignPublic).toHaveBeenCalledWith(expect.objectContaining({ id: "test-id" }), false)
      })
    })

    it("shows a player the public link, but not the switch", () => {
      renderSettings({ ...asPlayer(), isPublic: true })

      expect(shareSwitch()).not.toBeInTheDocument()
      expect(screen.getByTestId("campaign-sharing-section")).toHaveTextContent("Only the campaign's owner can change this.")
      expect(shareUrl()).toHaveValue(`${window.location.origin}/share/campaign/test-id`)
    })
  })

  describe("offline", () => {
    beforeEach(() => {
      online.value = () => false
    })

    it("can't change anything", () => {
      renderSettings()

      expect(screen.getByTestId("campaign-settings-offline")).toBeInTheDocument()
      expect(screen.getByTestId("delete-campaign-button")).toBeDisabled()
      expect(screen.queryByTestId("campaign-settings-name-input")).not.toBeInTheDocument()
      expect(screen.queryByTestId("add-tab-button")).not.toBeInTheDocument()
      expect(screen.queryByTestId("sheet-color-swatches")).not.toBeInTheDocument()
      expect(screen.queryByTestId("switch-button-campaign-share-switch")).not.toBeInTheDocument()
    })
  })

  describe("saved by a newer app", () => {
    it("says so, asking for a refresh rather than a reconnection", () => {
      renderSettings(campaignWith({ schemaVersion: "99.0.0" }))

      expect(screen.getByTestId("campaign-newer-app-banner")).toHaveTextContent("can't be edited here")
      expect(screen.queryByTestId("campaign-settings-offline")).not.toBeInTheDocument()
      expect(screen.queryByTestId("campaign-settings-name-input")).not.toBeInTheDocument()
      expect(screen.getByText("Refresh to update the app and rename the campaign.")).toBeInTheDocument()
      expect(screen.getByText("Refresh to update the app and change sharing.")).toBeInTheDocument()
      expect(screen.queryByText(/Reconnect to/)).not.toBeInTheDocument()
    })
  })

  it("asks for a reconnection offline", () => {
    online.value = () => false
    renderSettings()

    expect(screen.getByText("Reconnect to change the tabs.")).toBeInTheDocument()
    expect(screen.queryByTestId("campaign-newer-app-banner")).not.toBeInTheDocument()
  })

  it("has no accessibility violations", async () => {
    const { container } = renderSettings()

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
