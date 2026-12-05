import { axe } from "vitest-axe"

import { CharacterPortrait } from "@/components/character-portrait"
import { createDefaultCharacter, type Character } from "@/lib/character-types"

import { render, screen } from "../test-utils"

const PORTRAIT = "https://images.example.com/portrait.png"

const makeCharacter = (overrides: Partial<Character> = {}): Character => ({
  ...createDefaultCharacter(),
  name: "Thalia",
  portraitUrl: PORTRAIT,
  ...overrides,
})

describe("CharacterPortrait", () => {
  it("fills a circle by default, cropping what overflows", () => {
    const character = makeCharacter()
    delete character.portraitShape
    render(() => <CharacterPortrait data-test="portrait" character={character} alt="" class="h-12 w-12" />)
    const portrait = screen.getByTestId("portrait")
    expect(portrait).toHaveAttribute("src", PORTRAIT)
    expect(portrait).toHaveClass("rounded-full", "object-cover", "h-12", "w-12")
  })

  it("fills a square when the character's portrait is square", () => {
    render(() => <CharacterPortrait data-test="portrait" character={makeCharacter({ portraitShape: "square" })} alt="" class="h-12 w-12" />)
    const portrait = screen.getByTestId("portrait")
    expect(portrait).toHaveClass("rounded-none", "object-cover")
    expect(portrait).not.toHaveClass("rounded-full")
  })

  it("shows the fallback when the character has no portrait", () => {
    render(() => (
      <CharacterPortrait
        data-test="portrait"
        character={makeCharacter({ portraitUrl: "" })}
        alt=""
        class="h-12 w-12"
        fallback={<span data-test="fallback" />}
      />
    ))
    expect(screen.queryByTestId("portrait")).not.toBeInTheDocument()
    expect(screen.getByTestId("fallback")).toBeInTheDocument()
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <CharacterPortrait character={makeCharacter()} alt="Portrait of Thalia" class="h-12 w-12" />)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
