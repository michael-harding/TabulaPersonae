import { axe } from "vitest-axe"

import { CharactersModule } from "@/components/campaign/characters-module"
import { CAMPAIGN_MAX_CHARACTERS, characterSnapshot, createCampaignCharacter, PLAYER_NAME_MAX_LENGTH, type CampaignCharacter } from "@/lib/campaign-types"
import { createDefaultCharacter, type Character } from "@/lib/character-types"
import { useUserProfile } from "@/lib/user-profile-context"
import { updateCampaign } from "@/network/campaign-storage"

import { screen, fireEvent, within, waitFor, cleanupPortals, confirmClick } from "../../test-utils"
import { createMockUserProfile } from "../../mocks/user-profile"
import { mockStorageManager } from "../../mocks/storage-manager"
import { renderCampaignModule, testCampaign } from "./render-campaign-module"

const tordek: Character = {
  ...createDefaultCharacter(), id: "char-1", name: "Tordek", pronouns: "he/him", race: "Dwarf", class: "Fighter", subclass: "Champion",
  level: 5, background: "Soldier", isPublic: true,
}

/** The test user's, Ann's, unless another member's id is given. */
const card = (id: string, fields: Partial<CampaignCharacter> = {}): CampaignCharacter =>
  ({ ...createCampaignCharacter(0, fields.userId ?? "test-user", fields), id })

/** In a campaign of the test user, Ann, and Bo (u2). */
function renderCharacters(cards: CampaignCharacter[], options: { readOnly?: boolean } = {}) {
  return renderCampaignModule(
    () => <CharactersModule />,
    testCampaign({
      memberIds: ["test-user", "u2"],
      members: { "test-user": { displayName: "Ann", pronouns: "", joinedAt: 1000, contacts: [] }, "u2": { displayName: "Bo", pronouns: "", joinedAt: 2000, contacts: [] } },
      characters: Object.fromEntries(cards.map((p, order) => [p.id, { ...p, order }])),
    }),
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
    it("shows a linked card's player as the name in the campaign of the member who added it, as a smaller heading under the character's", () => {
      renderCharacters([card("p1", { userId: "u2", characterId: "char-9", characterName: "Tordek", playerName: "Old" })])

      expect(screen.getByTestId("campaign-character-name-p1").tagName).toBe("H2")
      expect(screen.getByTestId("campaign-character-player-name-p1")).toHaveTextContent("Bo")
      expect(screen.getByTestId("campaign-character-player-name-p1").tagName).toBe("H3")
    })

    it("shows a typed-in card's own player name rather than the member's", () => {
      renderCharacters([card("p1", { userId: "u2", characterName: "Tordek", playerName: "Dee" })])

      expect(screen.getByTestId("campaign-character-player-name-p1")).toHaveTextContent("Dee")
    })

    it("makes the player's name the heading when there is no character name", () => {
      renderCharacters([card("p1", { playerName: "Dee" })])

      expect(screen.getByTestId("campaign-character-player-name-p1").tagName).toBe("H2")
    })

    it("shows the character's pronouns beside its name", () => {
      renderCharacters([card("p1", { characterName: "Tordek", pronouns: "he/him" })])

      expect(screen.getByTestId("campaign-character-pronouns-p1")).toHaveTextContent("(he/him)")
    })

    it("shows the species, class, subclass, level and background", () => {
      renderCharacters([card("p1", { species: "Dwarf", className: "Fighter", subclass: "Champion", level: 5, background: "Soldier" })])

      expect(screen.getByTestId("campaign-character-class-p1")).toHaveTextContent("Dwarf Fighter (Champion) · Level 5 · Soldier")
    })

    it("hides empty fields", () => {
      renderCharacters([card("p1")])

      for (const hook of ["campaign-character-name-p1", "campaign-character-player-name-p1", "campaign-character-pronouns-p1", "campaign-character-class-p1", "campaign-character-portrait-p1", "campaign-character-sheet-link-p1", "campaign-character-backstory-link-p1"]) {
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
      expect(screen.getByTestId("campaign-character-portrait-p1-enlarge")).toHaveAccessibleName(/^Enlarge .+ portrait$/)
    })
  })

  it("adds a typed-in card as the user's own", async () => {
    renderCharacters([])

    fireEvent.click(screen.getByTestId("characters-add"))
    fireEvent.input(screen.getByTestId("campaign-character-playerName-input"), { target: { value: " Dee " } })
    fireEvent.input(screen.getByTestId("campaign-character-characterName-input"), { target: { value: " Sildar " } })
    fireEvent.input(screen.getByTestId("campaign-character-pronouns-input"), { target: { value: "he/him" } })
    fireEvent.input(screen.getByTestId("campaign-character-species-input"), { target: { value: "Human" } })
    fireEvent.input(screen.getByTestId("campaign-character-level-input"), { target: { value: "3" } })
    fireEvent.click(screen.getByTestId("campaign-character-form-submit"))

    await waitFor(() => expect(lastWrite()).toMatchObject({
      path: ["characters", expect.any(String)],
      value: { playerName: "Dee", characterName: "Sildar", pronouns: "he/him", species: "Human", level: 3, userId: "test-user" },
    }))
  })

  it("neither saves nor closes on Enter in a field", () => {
    renderCharacters([])

    fireEvent.click(screen.getByTestId("characters-add"))
    const dialog = screen.getByTestId("campaign-character-edit-dialog")
    const fields = within(dialog).getAllByRole("textbox")
    expect(fields.length).toBeGreaterThan(0)
    for (const field of fields) {
      expect(fireEvent.keyDown(field, { key: "Enter" })).toBe(false)
    }

    expect(updateCampaign).not.toHaveBeenCalled()
    expect(dialog).toBeInTheDocument()
  })

  it("starts a typed-in card with no player name, since its player may not be the member adding it", () => {
    renderCharacters([])

    fireEvent.click(screen.getByTestId("characters-add"))

    expect(screen.getByTestId("campaign-character-playerName-input")).toHaveValue("")
  })

  it("checks the length of a typed-in card's player name", () => {
    renderCharacters([])

    fireEvent.click(screen.getByTestId("characters-add"))
    fireEvent.input(screen.getByTestId("campaign-character-playerName-input"), { target: { value: "x".repeat(PLAYER_NAME_MAX_LENGTH + 1) } })
    fireEvent.click(screen.getByTestId("campaign-character-form-submit"))

    expect(screen.getByTestId("campaign-character-playerName-input")).toHaveAttribute("aria-invalid", "true")
    expect(updateCampaign).not.toHaveBeenCalled()
  })

  it("has no player name to type on a linked card", async () => {
    renderCharacters([])

    fireEvent.click(screen.getByTestId("characters-add"))
    const modal = screen.getByRole("dialog")
    fireEvent.click(await within(modal).findByRole("combobox", { name: "Your Character" }))
    fireEvent.click(within(modal).getByRole("option", { name: /Tordek/ }))

    expect(within(modal).queryByTestId("campaign-character-playerName-input")).not.toBeInTheDocument()
  })

  it("adds the user's own card linked to their character", async () => {
    renderCharacters([])

    fireEvent.click(screen.getByTestId("characters-add"))
    const modal = screen.getByRole("dialog")
    fireEvent.click(await within(modal).findByRole("combobox", { name: "Your Character" }))
    fireEvent.click(within(modal).getByRole("option", { name: /Tordek/ }))
    expect(within(modal).getByTestId("campaign-character-linked-summary")).toHaveTextContent("Tordek (he/him)")
    expect(within(modal).getByTestId("campaign-character-linked-summary")).toHaveTextContent("Level 5 · Dwarf Fighter (Champion) · Soldier")
    fireEvent.click(within(modal).getByTestId("campaign-character-form-submit"))

    await waitFor(() => expect(lastWrite()).toMatchObject({
      value: { userId: "test-user", characterId: "char-1", ...characterSnapshot(tordek) },
    }))
  })

  it("doesn't offer the user's characters on another player's card", async () => {
    renderCharacters([card("p1", { userId: "u2" })])

    fireEvent.click(screen.getByTestId("campaign-character-edit-p1"))

    await waitFor(() => expect(mockStorageManager.getCharacters).toHaveBeenCalled())
    expect(within(screen.getByRole("dialog")).queryByRole("combobox", { name: "Your Character" })).not.toBeInTheDocument()
  })

  it("edits another member's card, writing only the field changed", async () => {
    renderCharacters([card("p1"), card("p2", { userId: "u2", characterName: "Tordek" })])

    fireEvent.click(screen.getByTestId("campaign-character-edit-p2"))
    fireEvent.input(screen.getByTestId("campaign-character-className-input"), { target: { value: "Fighter" } })
    fireEvent.click(screen.getByTestId("campaign-character-form-submit"))

    await waitFor(() => expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["characters", "p2", "className"], value: "Fighter" }], { isPublic: false }))
  })

  it("keeps a change made to the card while its form was open", async () => {
    const typed = card("p1", { userId: "u2", characterName: "Tordek", level: 4 })
    const { receive } = renderCharacters([typed])

    fireEvent.click(screen.getByTestId("campaign-character-edit-p1"))
    receive(testCampaign({
      memberIds: ["test-user", "u2"],
      members: { "test-user": { displayName: "Ann", pronouns: "", joinedAt: 1000, contacts: [] }, "u2": { displayName: "Bo", pronouns: "", joinedAt: 2000, contacts: [] } },
      characters: { p1: { ...typed, level: 5 } },
    }))
    fireEvent.input(screen.getByTestId("campaign-character-className-input"), { target: { value: "Fighter" } })
    fireEvent.click(screen.getByTestId("campaign-character-form-submit"))

    await waitFor(() => expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["characters", "p1", "className"], value: "Fighter" }], { isPublic: false }))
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
    renderCharacters([card("p1")])

    confirmClick(screen.getByTestId("campaign-character-delete-p1"))

    expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["characters", "p1"], remove: true }], { isPublic: false })
  })

  it.each([
    ["typed-in", { playerName: "Ann" }, "Delete Ann", "Confirm Delete Ann"],
    ["linked", { characterId: "char-1" }, "Remove Ann", "Confirm Remove Ann"],
  ])("names removing a %s card", (_, fields, name, confirmName) => {
    renderCharacters([card("p1", fields)])
    const button = screen.getByTestId("campaign-character-delete-p1")

    expect(button).toHaveAccessibleName(name)
    fireEvent.click(button)
    expect(button).toHaveAccessibleName(confirmName)
  })

  it("can't add more cards than the limit", () => {
    renderCharacters(Array.from({ length: CAMPAIGN_MAX_CHARACTERS }, (_, i) => card(`p${i}`)))

    expect(screen.getByTestId("characters-add")).toBeDisabled()
    expect(screen.getByTestId("characters-full")).toBeInTheDocument()
  })

  it("can't be changed when read-only", () => {
    renderCharacters([card("p1")], { readOnly: true })

    expect(screen.queryByTestId("characters-add")).not.toBeInTheDocument()
    expect(screen.queryByTestId("campaign-character-edit-p1")).not.toBeInTheDocument()
    expect(screen.queryByTestId("campaign-character-delete-p1")).not.toBeInTheDocument()
  })

  it("has no accessibility violations", async () => {
    const { container } = renderCharacters([
      card("p1", { characterName: "Tordek", pronouns: "he/him", species: "Dwarf", className: "Fighter", playerName: "Dee", characterSheetUrl: "https://x.example" }),
      card("p2", { userId: "u2" }),
    ])

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  it("has no accessibility violations in the form", async () => {
    renderCharacters([])
    fireEvent.click(screen.getByTestId("characters-add"))
    await within(screen.getByRole("dialog")).findByRole("combobox", { name: "Your Character" })

    const results = await axe(screen.getByTestId("campaign-character-edit-dialog"))
    expect(results.violations).toHaveLength(0)
  })
})
