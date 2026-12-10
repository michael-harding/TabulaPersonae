import { axe } from "vitest-axe"

import { CharactersModule } from "@/components/campaign/characters-module"
import { CAMPAIGN_MAX_CHARACTERS, characterSnapshot, createCampaignCharacter, type CampaignCharacter } from "@/lib/campaign-types"
import { createDefaultCharacter, type Character } from "@/lib/character-types"
import { useUserProfile } from "@/lib/user-profile-context"
import { updateCampaign } from "@/network/campaign-storage"

import { screen, fireEvent, within, waitFor, cleanupPortals, confirmClick } from "../../test-utils"
import { createMockUserProfile } from "../../mocks/user-profile"
import { mockStorageManager } from "../../mocks/storage-manager"
import { renderCampaignModule, testCampaign } from "./render-campaign-module"

const tordek: Character = {
  ...createDefaultCharacter(), id: "char-1", name: "Tordek", class: "Fighter", subclass: "Champion", level: 5,
  background: "Soldier", isPublic: true,
}

const card = (id: string, fields: Partial<CampaignCharacter> = {}): CampaignCharacter => ({ ...createCampaignCharacter(0, fields), id })

function renderCharacters(cards: CampaignCharacter[], options: { readOnly?: boolean } = {}) {
  return renderCampaignModule(
    () => <CharactersModule />,
    testCampaign({ characters: Object.fromEntries(cards.map((p, order) => [p.id, { ...p, order }])) }),
    options,
  )
}

const lastWrite = () => vi.mocked(updateCampaign).mock.lastCall?.[1][0]

describe("CharactersModule", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    cleanupPortals()
    mockStorageManager.getCharacters.mockResolvedValue([tordek])
    vi.mocked(useUserProfile).mockReturnValue(createMockUserProfile({ displayName: () => "Ann" }))
  })

  describe("a card", () => {
    it("shows the player's name as a smaller heading under the character's", () => {
      renderCharacters([card("p1", { playerName: "Ann", characterName: "Tordek" })])

      expect(screen.getByTestId("campaign-character-name-p1").tagName).toBe("H2")
      expect(screen.getByTestId("campaign-character-player-name-p1").tagName).toBe("H3")
    })

    it("makes the player's name the heading when there is no character", () => {
      renderCharacters([card("p1", { playerName: "Ann" })])

      expect(screen.getByTestId("campaign-character-player-name-p1").tagName).toBe("H2")
    })

    it("shows the class, subclass, level, background and Discord name", () => {
      renderCharacters([card("p1", { className: "Fighter", subclass: "Champion", level: 5, background: "Soldier", discordName: "ann#1" })])

      expect(screen.getByTestId("campaign-character-class-p1")).toHaveTextContent("Fighter (Champion) · Level 5 · Soldier")
      expect(screen.getByTestId("campaign-character-discord-p1")).toHaveTextContent("Discord: ann#1")
    })

    it("hides empty fields", () => {
      renderCharacters([card("p1", { playerName: "Ann" })])

      for (const hook of ["campaign-character-name-p1", "campaign-character-class-p1", "campaign-character-discord-p1", "campaign-character-portrait-p1", "campaign-character-sheet-link-p1", "campaign-character-backstory-link-p1"]) {
        expect(screen.queryByTestId(hook)).not.toBeInTheDocument()
      }
    })

    it("links a typed-in card's sheet and backstory, opening in a new tab", () => {
      renderCharacters([card("p1", { characterSheetUrl: "https://dndbeyond.example/1", backstoryUrl: "https://docs.example/b" })])

      expect(screen.getByTestId("campaign-character-sheet-link-p1")).toHaveAttribute("href", "https://dndbeyond.example/1")
      expect(screen.getByTestId("campaign-character-sheet-link-p1")).toHaveAttribute("target", "_blank")
      expect(screen.getByTestId("campaign-character-backstory-link-p1")).toHaveAttribute("href", "https://docs.example/b")
    })

    it("links a shared linked character's sheet and backstory", () => {
      renderCharacters([card("p1", { characterId: "char-1", characterIsPublic: true })])

      expect(screen.getByTestId("campaign-character-sheet-link-p1")).toHaveAttribute("href", "/share/char-1")
      expect(screen.getByTestId("campaign-character-backstory-link-p1")).toHaveAttribute("href", "/share/char-1?tab=default-character")
    })

    it("has no links for a linked character that isn't shared", () => {
      renderCharacters([card("p1", { characterId: "char-1", characterIsPublic: false, characterSheetUrl: "https://old.example" })])

      expect(screen.queryByTestId("campaign-character-sheet-link-p1")).not.toBeInTheDocument()
      expect(screen.queryByTestId("campaign-character-backstory-link-p1")).not.toBeInTheDocument()
    })

    it("shows the portrait", () => {
      renderCharacters([card("p1", { portraitUrl: "https://images.example.com/p.png" })])

      expect(screen.getByTestId("campaign-character-portrait-p1")).toHaveAttribute("src", "https://images.example.com/p.png")
    })
  })

  it("adds a typed-in character card", async () => {
    renderCharacters([])

    fireEvent.click(screen.getByTestId("characters-add"))
    fireEvent.input(screen.getByTestId("campaign-character-player-name-input"), { target: { value: " Bo " } })
    fireEvent.input(screen.getByTestId("campaign-character-level-input"), { target: { value: "3" } })
    fireEvent.click(screen.getByTestId("campaign-character-form-submit"))

    await waitFor(() => expect(lastWrite()).toMatchObject({ path: ["characters", expect.any(String)], value: { playerName: "Bo", level: 3, userId: null } }))
  })

  it("adds the user's own card linked to their character", async () => {
    renderCharacters([])

    fireEvent.click(screen.getByTestId("characters-add-mine"))
    const modal = screen.getByRole("dialog")
    expect(within(modal).getByTestId("campaign-character-player-name-input")).toHaveValue("Ann")
    fireEvent.click(await within(modal).findByRole("combobox", { name: "Your Character" }))
    fireEvent.click(within(modal).getByRole("option", { name: /Tordek/ }))
    expect(within(modal).getByTestId("campaign-character-linked-summary")).toHaveTextContent("Tordek")
    fireEvent.click(within(modal).getByTestId("campaign-character-form-submit"))

    await waitFor(() => expect(lastWrite()).toMatchObject({
      value: { userId: "test-user", characterId: "char-1", playerName: "Ann", ...characterSnapshot(tordek) },
    }))
  })

  it("doesn't offer the user's characters on another player's card", async () => {
    renderCharacters([card("p1", { userId: "u2", playerName: "Bo" })])

    fireEvent.click(screen.getByTestId("campaign-character-edit-p1"))

    await waitFor(() => expect(mockStorageManager.getCharacters).toHaveBeenCalled())
    expect(within(screen.getByRole("dialog")).queryByRole("combobox", { name: "Your Character" })).not.toBeInTheDocument()
  })

  it("edits a card, keeping its place", async () => {
    renderCharacters([card("p1", { playerName: "Ann" }), card("p2", { playerName: "Bo" })])

    fireEvent.click(screen.getByTestId("campaign-character-edit-p2"))
    fireEvent.input(screen.getByTestId("campaign-character-discord-input"), { target: { value: "bo#2" } })
    fireEvent.click(screen.getByTestId("campaign-character-form-submit"))

    await waitFor(() => expect(lastWrite()).toMatchObject({ path: ["characters", "p2"], value: { id: "p2", order: 1, playerName: "Bo", discordName: "bo#2" } }))
  })

  it("checks the level and links of a typed-in card", () => {
    renderCharacters([])

    fireEvent.click(screen.getByTestId("characters-add"))
    fireEvent.input(screen.getByTestId("campaign-character-level-input"), { target: { value: "2.5" } })
    fireEvent.input(screen.getByTestId("campaign-character-characterSheetUrl-input"), { target: { value: "ftp://x" } })
    fireEvent.click(screen.getByTestId("campaign-character-form-submit"))

    expect(screen.getByTestId("campaign-character-level-input")).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByTestId("campaign-character-characterSheetUrl-input")).toHaveAttribute("aria-invalid", "true")
    expect(updateCampaign).not.toHaveBeenCalled()
  })

  it("deletes a card on a second click", () => {
    renderCharacters([card("p1", { playerName: "Ann" })])

    confirmClick(screen.getByTestId("campaign-character-delete-p1"))

    expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["characters", "p1"], remove: true }])
  })

  it.each([
    ["typed-in", {}, "Delete Ann", "Confirm Delete Ann"],
    ["linked", { characterId: "char-1" }, "Remove Ann", "Confirm Remove Ann"],
  ])("names removing a %s card", (_, fields, name, confirmName) => {
    renderCharacters([card("p1", { playerName: "Ann", ...fields })])
    const button = screen.getByTestId("campaign-character-delete-p1")

    expect(button).toHaveAccessibleName(name)
    fireEvent.click(button)
    expect(button).toHaveAccessibleName(confirmName)
  })

  it("can't add more cards than the limit", () => {
    renderCharacters(Array.from({ length: CAMPAIGN_MAX_CHARACTERS }, (_, i) => card(`p${i}`, { playerName: `P${i}` })))

    expect(screen.getByTestId("characters-add")).toBeDisabled()
    expect(screen.getByTestId("characters-add-mine")).toBeDisabled()
    expect(screen.getByTestId("characters-full")).toBeInTheDocument()
  })

  it("can't be changed when read-only", () => {
    renderCharacters([card("p1", { playerName: "Ann" })], { readOnly: true })

    expect(screen.queryByTestId("characters-add")).not.toBeInTheDocument()
    expect(screen.queryByTestId("campaign-character-edit-p1")).not.toBeInTheDocument()
    expect(screen.queryByTestId("campaign-character-delete-p1")).not.toBeInTheDocument()
  })

  it("has no accessibility violations", async () => {
    const { container } = renderCharacters([
      card("p1", { playerName: "Ann", characterName: "Tordek", className: "Fighter", discordName: "ann", characterSheetUrl: "https://x.example" }),
      card("p2", { playerName: "Bo" }),
    ])

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  it.each([
    ["typed in", "characters-add"],
    ["linked", "characters-add-mine"],
  ])("has no accessibility violations in the %s form", async (_, button) => {
    renderCharacters([])
    fireEvent.click(screen.getByTestId(button))
    await within(screen.getByRole("dialog")).findByRole("combobox", { name: "Your Character" })

    const results = await axe(screen.getByTestId("campaign-character-edit-dialog"))
    expect(results.violations).toHaveLength(0)
  })
})
