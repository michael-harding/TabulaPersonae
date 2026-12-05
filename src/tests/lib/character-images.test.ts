import { isImageUrl, portraitShape } from "@/lib/character-images"
import { createDefaultCharacter } from "@/lib/character-types"

describe("isImageUrl", () => {
  it.each([
    "https://example.com/portrait.png",
    "https://cdn.example.com/a/b.webp?size=large#top",
    "  https://example.com/padded.jpg  ",
  ])("accepts the https link %s", (value) => {
    expect(isImageUrl(value)).toBe(true)
  })

  it.each([
    { label: "an empty value", value: "" },
    { label: "undefined", value: undefined },
    { label: "plain text", value: "my portrait" },
    { label: "a link with no scheme", value: "example.com/portrait.png" },
    { label: "an http link", value: "http://example.com/portrait.png" },
    { label: "a javascript: link", value: "javascript:alert(1)" },
    { label: "a data: link", value: "data:image/png;base64,iVBORw0KGgo=" },
    { label: "a scheme with no host", value: "https://" },
  ])("rejects $label", ({ value }) => {
    expect(isImageUrl(value)).toBe(false)
  })
})

describe("portraitShape", () => {
  it("is round for a character saved before portraits existed", () => {
    const legacy = createDefaultCharacter()
    delete legacy.portraitShape
    expect(portraitShape(legacy)).toBe("round")
  })

  it.each(["round", "square"] as const)("keeps a stored %s shape", (shape) => {
    expect(portraitShape({ ...createDefaultCharacter(), portraitShape: shape })).toBe(shape)
  })
})
