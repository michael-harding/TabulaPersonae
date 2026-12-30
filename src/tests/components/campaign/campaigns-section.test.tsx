vi.mock("@/lib/auth-context", () => ({ useAuth: vi.fn() }))
vi.mock("@/network/firebase-storage", () => ({
  subscribeToHiddenCampaignIds: vi.fn(() => () => {}),
  setCampaignHidden: vi.fn(() => Promise.resolve(true)),
  forgetCampaignOpened: vi.fn(() => Promise.resolve(true)),
}))

import { axe } from "vitest-axe"

import { CampaignsSection } from "@/components/campaign/campaigns-section"
import { useAuth } from "@/lib/auth-context"
import { createDefaultCampaign, type Campaign } from "@/lib/campaign-types"
import { sheetColorShades } from "@/lib/sheet-color"
import { useUserProfile } from "@/lib/user-profile-context"
import { createCampaign, deleteCampaign, subscribeToMyCampaigns } from "@/network/campaign-storage"
import { forgetCampaignOpened, setCampaignHidden, subscribeToHiddenCampaignIds } from "@/network/firebase-storage"

import { render, screen, fireEvent, within, waitFor, cleanupPortals, confirmClick } from "../../test-utils"
import { createMockAuth, createTestUser } from "../../mocks/auth"
import { mockNavigate } from "../../mocks/router"
import { createMockUserProfile } from "../../mocks/user-profile"

function campaign(id: string, name: string, overrides: Partial<Campaign> = {}): Campaign {
  return { ...createDefaultCampaign("test-user", "Ann"), id, name, ...overrides }
}

// Like Firestore, reports this device's own change to the listener straight away
function storeHiddenIds(initial: string[]) {
  const hidden = new Set(initial)
  let listener: (ids: string[]) => void = () => {}
  vi.mocked(subscribeToHiddenCampaignIds).mockImplementation((_uid, callback) => {
    listener = callback
    callback([...hidden])
    return () => {}
  })
  vi.mocked(setCampaignHidden).mockImplementation((campaignId, isHidden) => {
    if (isHidden) hidden.add(campaignId)
    else hidden.delete(campaignId)
    listener([...hidden])
    return Promise.resolve(true)
  })
}

function renderSection(
  campaigns: Campaign[] = [],
  auth: Parameters<typeof createMockAuth>[0] = { user: () => createTestUser() },
  hiddenIds: string[] = [],
) {
  const mockAuth = createMockAuth(auth)
  vi.mocked(useAuth).mockReturnValue(mockAuth)
  vi.mocked(subscribeToMyCampaigns).mockImplementation((_uid, callback) => {
    callback([...campaigns])
    return () => {}
  })
  storeHiddenIds(hiddenIds)
  return { ...render(() => <CampaignsSection />), mockAuth }
}

describe("CampaignsSection", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
    vi.mocked(useUserProfile).mockReturnValue(createMockUserProfile({ displayName: () => "Ann" }))
  })

  describe("with an email address that isn't verified", () => {
    const unverified = { user: () => createTestUser(), emailVerified: () => false }

    it("does not offer to create or join a campaign, and says why", () => {
      renderSection([], unverified)

      expect(screen.queryByTestId("new-campaign-button")).not.toBeInTheDocument()
      expect(screen.queryByTestId("join-campaign-open-button")).not.toBeInTheDocument()
      expect(screen.getByTestId("campaigns-unverified")).toHaveTextContent("Verify your email to share characters and use campaigns.")
    })

    it("still lists the campaigns already joined", () => {
      renderSection([{ ...createDefaultCampaign("test-user", "Ann"), id: "c1", name: "Lost Mine" }], unverified)

      expect(screen.getByTestId("campaign-card-c1")).toHaveTextContent("Lost Mine")
    })

    it("has no accessibility violations", async () => {
      const { container } = renderSection([], unverified)
      expect((await axe(container)).violations).toHaveLength(0)
    })
  })

  it("says nothing about verifying to a verified account", () => {
    renderSection()

    expect(screen.queryByTestId("campaigns-unverified")).not.toBeInTheDocument()
  })

  it("asks a guest to sign in, and back to the list afterwards", () => {
    const { mockAuth } = renderSection([], { skipAuth: () => true })

    fireEvent.click(screen.getByTestId("campaigns-sign-in-button"))

    expect(mockAuth.leaveGuestMode).toHaveBeenCalledWith("/")
    expect(screen.queryByTestId("new-campaign-button")).not.toBeInTheDocument()
  })

  it("lists the user's campaigns by name", () => {
    renderSection([campaign("b", "Storm King"), campaign("a", "Lost Mine")])

    const names = screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)
    expect(names).toEqual(["Lost Mine", "Storm King"])
  })

  it("links each card to its campaign", () => {
    renderSection([campaign("a", "Lost Mine")])

    expect(within(screen.getByTestId("campaign-card-a")).getByRole("link")).toHaveAttribute("href", "/campaign/a")
  })

  it("says how many players there are and the user's role", () => {
    renderSection([
      campaign("a", "Lost Mine", { memberIds: ["test-user", "u2"] }),
      campaign("b", "Storm King", { ownerId: "u2" }),
    ])

    expect(screen.getByTestId("campaign-card-a")).toHaveTextContent("2 players · Owner")
    expect(screen.getByTestId("campaign-card-b")).toHaveTextContent("1 player · Player")
  })

  it("shows the highlight image", () => {
    renderSection([campaign("a", "Lost Mine", { highlightImageUrl: "https://images.example.com/map.png" })])

    expect(screen.getByTestId("campaign-card-image-a")).toHaveAttribute("src", "https://images.example.com/map.png")
  })

  it("shows each card in its campaign's color", () => {
    renderSection([campaign("a", "Lost Mine", { sheetColor: "#ef4444" }), campaign("b", "Storm King")])

    expect(screen.getByTestId("campaign-card-a")).toHaveAttribute("data-sheet-color")
    expect(screen.getByTestId("campaign-card-a").style.getPropertyValue("--sheet-primary-light")).toBe(sheetColorShades("#ef4444")!.light)
    expect(screen.getByTestId("campaign-card-b")).not.toHaveAttribute("data-sheet-color")
  })

  it("lets only the owner delete a campaign", () => {
    renderSection([campaign("a", "Lost Mine"), campaign("b", "Storm King", { ownerId: "u2" })])

    confirmClick(screen.getByTestId("delete-campaign-button-a"))

    expect(deleteCampaign).toHaveBeenCalledWith("a")
    expect(screen.queryByTestId("delete-campaign-button-b")).not.toBeInTheDocument()
  })

  it("forgets when a deleted campaign was opened, for the sidebar's recent campaigns", async () => {
    renderSection([campaign("a", "Lost Mine")])

    confirmClick(screen.getByTestId("delete-campaign-button-a"))

    await waitFor(() => expect(forgetCampaignOpened).toHaveBeenCalledWith("a", "test-user"))
  })

  it("keeps when a campaign was opened if deleting it fails", async () => {
    vi.mocked(deleteCampaign).mockResolvedValueOnce(false)
    renderSection([campaign("a", "Lost Mine")])

    confirmClick(screen.getByTestId("delete-campaign-button-a"))

    await waitFor(() => expect(deleteCampaign).toHaveBeenCalled())
    expect(forgetCampaignOpened).not.toHaveBeenCalled()
  })

  describe("Hidden campaigns", () => {
    const signedIn = { user: () => createTestUser() }
    const shownNames = () => within(screen.getByTestId("campaigns-shown")).getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)

    it("hides a campaign for this user, on any campaign they belong to", () => {
      renderSection([campaign("a", "Lost Mine"), campaign("b", "Storm King", { ownerId: "u2" })])

      fireEvent.click(screen.getByTestId("campaign-visibility-button-b"))

      expect(setCampaignHidden).toHaveBeenCalledWith("b", true, "test-user")
      expect(shownNames()).toEqual(["Lost Mine"])
    })

    it("names the campaign on the button", () => {
      renderSection([campaign("a", "Lost Mine"), campaign("b", "Storm King")], signedIn, ["b"])
      fireEvent.click(screen.getByTestId("hidden-campaigns-toggle"))

      expect(screen.getByTestId("campaign-visibility-button-a")).toHaveAccessibleName("Hide Lost Mine")
      expect(screen.getByTestId("campaign-visibility-button-b")).toHaveAccessibleName("Show Storm King")
    })

    it("keeps hidden campaigns in a section that starts collapsed and says how many there are", () => {
      renderSection([campaign("a", "Lost Mine"), campaign("b", "Storm King"), campaign("c", "Tomb")], signedIn, ["b", "c"])

      const toggle = screen.getByTestId("hidden-campaigns-toggle")
      expect(toggle).toHaveTextContent("Hidden campaigns (2)")
      expect(toggle).toHaveAttribute("aria-expanded", "false")
      expect(screen.queryByTestId("campaign-card-b")).not.toBeInTheDocument()

      fireEvent.click(toggle)

      expect(screen.getByTestId("campaign-card-b")).toBeInTheDocument()
      expect(screen.getByTestId("campaign-card-c")).toBeInTheDocument()
      expect(shownNames()).toEqual(["Lost Mine"])
    })

    it("shows a hidden campaign again", () => {
      renderSection([campaign("a", "Lost Mine"), campaign("b", "Storm King")], signedIn, ["b"])
      fireEvent.click(screen.getByTestId("hidden-campaigns-toggle"))

      fireEvent.click(screen.getByTestId("campaign-visibility-button-b"))

      expect(setCampaignHidden).toHaveBeenCalledWith("b", false, "test-user")
      expect(shownNames()).toEqual(["Lost Mine", "Storm King"])
      expect(screen.queryByTestId("hidden-campaigns-toggle")).not.toBeInTheDocument()
    })

    it("has no hidden section while nothing is hidden", () => {
      renderSection([campaign("a", "Lost Mine")])

      expect(screen.queryByTestId("hidden-campaigns-toggle")).not.toBeInTheDocument()
    })

    it("says so when every campaign is hidden", () => {
      renderSection([campaign("a", "Lost Mine")], signedIn, ["a"])

      expect(screen.getByText("All your campaigns are hidden.")).toBeInTheDocument()
      expect(screen.queryByText("You aren't in any campaigns yet.")).not.toBeInTheDocument()
    })

    it("moves focus to the hidden section when the card goes into it collapsed", () => {
      renderSection([campaign("a", "Lost Mine"), campaign("b", "Storm King")])
      const button = screen.getByTestId("campaign-visibility-button-a")
      button.focus()

      fireEvent.click(button)

      expect(screen.getByTestId("hidden-campaigns-toggle")).toHaveFocus()
    })

    it("keeps focus on the card's button when the card stays in view", () => {
      renderSection([campaign("a", "Lost Mine"), campaign("b", "Storm King")], signedIn, ["b"])
      fireEvent.click(screen.getByTestId("hidden-campaigns-toggle"))

      fireEvent.click(screen.getByTestId("campaign-visibility-button-a"))
      expect(screen.getByTestId("campaign-visibility-button-a")).toHaveFocus()

      fireEvent.click(screen.getByTestId("campaign-visibility-button-b"))
      expect(screen.getByTestId("campaign-visibility-button-b")).toHaveFocus()
    })

    it("has no accessibility violations with the section open", async () => {
      const { container } = renderSection([campaign("a", "Lost Mine"), campaign("b", "Storm King", { ownerId: "u2" })], signedIn, ["b"])
      fireEvent.click(screen.getByTestId("hidden-campaigns-toggle"))

      const results = await axe(container)
      expect(results.violations).toHaveLength(0)
    })
  })

  describe("New Campaign", () => {
    it("creates the campaign and opens it", () => {
      renderSection()

      fireEvent.click(screen.getByTestId("new-campaign-button"))
      fireEvent.input(screen.getByTestId("new-campaign-name-input"), { target: { value: " Lost Mine " } })
      fireEvent.click(screen.getByTestId("new-campaign-create"))

      const [[created]] = vi.mocked(createCampaign).mock.calls
      expect(created).toMatchObject({ name: "Lost Mine", ownerId: "test-user", members: { "test-user": { displayName: "Ann" } } })
      expect(mockNavigate).toHaveBeenCalledWith(`/campaign/${created.id}`)
    })

    it("needs a name", () => {
      renderSection()

      fireEvent.click(screen.getByTestId("new-campaign-button"))
      fireEvent.click(screen.getByTestId("new-campaign-create"))

      expect(screen.getByTestId("new-campaign-name-input")).toHaveAttribute("aria-invalid", "true")
      expect(createCampaign).not.toHaveBeenCalled()
    })

    it("asks for a display name when the account has none", () => {
      vi.mocked(useUserProfile).mockReturnValue(createMockUserProfile())
      renderSection()

      fireEvent.click(screen.getByTestId("new-campaign-button"))
      fireEvent.input(screen.getByTestId("member-display-name-input"), { target: { value: "Bo" } })
      fireEvent.input(screen.getByTestId("new-campaign-name-input"), { target: { value: "Lost Mine" } })
      fireEvent.click(screen.getByTestId("new-campaign-create"))

      expect(createCampaign).toHaveBeenCalledWith(expect.objectContaining({ members: { "test-user": expect.objectContaining({ displayName: "Bo" }) } }))
    })

    it("has no accessibility violations", async () => {
      renderSection()
      fireEvent.click(screen.getByTestId("new-campaign-button"))

      const results = await axe(screen.getByTestId("new-campaign-dialog"))
      expect(results.violations).toHaveLength(0)
    })
  })

  describe("Join Campaign", () => {
    it("opens the campaign from its invite link, keeping the token", () => {
      renderSection()

      fireEvent.click(screen.getByTestId("join-campaign-open-button"))
      fireEvent.input(screen.getByTestId("join-campaign-invite-input"), { target: { value: "https://tabulapersonae.app/campaign/abc-123?invite=t1" } })
      fireEvent.click(screen.getByTestId("join-campaign-continue"))

      expect(mockNavigate).toHaveBeenCalledWith("/campaign/abc-123?invite=t1")
    })

    it.each([
      ["a link elsewhere", "https://example.com/elsewhere"],
      ["a campaign id", "abc-123"],
      ["a link without a token", "https://tabulapersonae.app/campaign/abc-123"],
    ])("refuses %s", (_, invite) => {
      renderSection()

      fireEvent.click(screen.getByTestId("join-campaign-open-button"))
      fireEvent.input(screen.getByTestId("join-campaign-invite-input"), { target: { value: invite } })
      fireEvent.click(screen.getByTestId("join-campaign-continue"))

      expect(screen.getByTestId("join-campaign-invite-input")).toHaveAttribute("aria-invalid", "true")
      expect(mockNavigate).not.toHaveBeenCalled()
    })

    it("has no accessibility violations", async () => {
      renderSection()
      fireEvent.click(screen.getByTestId("join-campaign-open-button"))

      const results = await axe(screen.getByTestId("join-campaign-dialog"))
      expect(results.violations).toHaveLength(0)
    })
  })

  it("has no accessibility violations", async () => {
    const { container } = renderSection([campaign("a", "Lost Mine"), campaign("b", "Storm King", { ownerId: "u2" })])

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
