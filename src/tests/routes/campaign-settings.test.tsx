vi.mock("@/lib/theme", () => ({ theme: () => "system", setTheme: vi.fn(), setSheetTone: vi.fn() }))
vi.mock("@/hooks/use-toast", async () => (await import("../mocks/toast")).toastModuleMock)

const online = vi.hoisted(() => ({ value: null as null | (() => boolean) }))
vi.mock("@/hooks/use-online", () => ({ useOnline: () => () => online.value?.() ?? true }))

import { axe } from "vitest-axe"

import CampaignSettingsRoute from "@/routes/CampaignSettings"
import { createDefaultCampaign, createCampaignCharacter, type Campaign } from "@/lib/campaign-types"
import { deleteCampaign, removeMember, subscribeToCampaign, updateCampaign } from "@/network/campaign-storage"

import { render, screen, fireEvent, waitFor, cleanupPortals, confirmClick } from "../test-utils"
import { mockNavigate } from "../mocks/router"

const bosCard = { ...createCampaignCharacter(0, "u2"), id: "card-bo" }

/** Owned by the test user, with Bo as a second member. */
function campaignWith(overrides: Partial<Campaign> = {}): Campaign {
  return {
    ...createDefaultCampaign("test-user", "Ann"),
    id: "test-id",
    name: "Lost Mine",
    memberIds: ["test-user", "u2"],
    members: { "u2": { displayName: "Bo", joinedAt: 2000 }, "test-user": { displayName: "Ann", joinedAt: 1000 } },
    characters: { [bosCard.id]: bosCard },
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

  it("links back to the campaign", () => {
    renderSettings()

    expect(screen.getByTestId("back-to-campaign-link")).toHaveAttribute("href", "/campaign/test-id")
  })

  describe("as the owner", () => {
    it("deletes the campaign and goes home", async () => {
      renderSettings()

      confirmClick(screen.getByTestId("delete-campaign-button"))

      await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith("/"))
      expect(deleteCampaign).toHaveBeenCalledWith("test-id")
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
      expect(updateCampaign).toHaveBeenCalledWith("test-id", [{ path: ["characters", "card-ann"], remove: true }])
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
    expect(change).toHaveProperty("value.tabs.1.modules", ["players", "characters", "initiative", "links"])
  })

  describe("colors", () => {
    it("saves a preset campaign color for everyone", async () => {
      renderSettings()

      fireEvent.click(screen.getByRole("button", { name: "Blue theme color" }))

      await waitFor(() => expect(updateCampaign).toHaveBeenCalledWith("test-id", [{ path: ["sheetColor"], value: "#3b82f6" }]))
    })

    it("saves a preset background for everyone", async () => {
      renderSettings()

      fireEvent.click(screen.getByRole("button", { name: "Parchment background color" }))

      await waitFor(() => expect(updateCampaign).toHaveBeenCalledWith("test-id", [{ path: ["sheetBackground"], value: "#f8f1e3" }]))
    })

    it("shows a color dragged in the picker at once, and saves only where it settles", async () => {
      renderSettings()
      const picker = screen.getByTestId("sheet-color-custom-input")

      for (const color of ["#100000", "#200000", "#300000"]) fireEvent.input(picker, { target: { value: color } })

      expect(screen.getByLabelText("Custom theme color, selected")).toBeInTheDocument()
      expect(document.body).toHaveAttribute("data-sheet-color")
      expect(updateCampaign).not.toHaveBeenCalled()
      await waitFor(() => expect(updateCampaign).toHaveBeenCalledWith("test-id", [{ path: ["sheetColor"], value: "#300000" }]))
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
        expect(updateCampaign).toHaveBeenCalledWith("test-id", [{ path: ["sheetColor"], value: "" }])
        expect(updateCampaign).toHaveBeenCalledWith("test-id", [{ path: ["sheetBackground"], value: "" }])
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

  describe("offline", () => {
    beforeEach(() => {
      online.value = () => false
    })

    it("can't change anything", () => {
      renderSettings()

      expect(screen.getByTestId("campaign-settings-offline")).toBeInTheDocument()
      expect(screen.getByTestId("delete-campaign-button")).toBeDisabled()
      expect(screen.queryByTestId("add-tab-button")).not.toBeInTheDocument()
      expect(screen.queryByTestId("sheet-color-swatches")).not.toBeInTheDocument()
    })
  })

  it("has no accessibility violations", async () => {
    const { container } = renderSettings()

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
