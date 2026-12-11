import { normalizeDisplayName, parseUserProfile } from "@/lib/user-profile-types"

describe("normalizeDisplayName", () => {
  it("trims surrounding whitespace and keeps the inside as typed", () => {
    expect(normalizeDisplayName("  Bilbo  Baggins \n")).toBe("Bilbo  Baggins")
  })

  it.each(["", "   "])("gives null, meaning no display name, for %j", (value) => {
    expect(normalizeDisplayName(value)).toBeNull()
  })
})

describe("parseUserProfile", () => {
  it("reads a stored display name, trimmed", () => {
    expect(parseUserProfile({ displayName: " Bilbo " })).toEqual({ displayName: "Bilbo" })
  })

  it("ignores fields it does not know, such as those a newer app version adds", () => {
    expect(parseUserProfile({ displayName: "Bilbo", pronouns: "he/him" })).toEqual({ displayName: "Bilbo" })
  })

  it.each([
    { label: "no document", raw: null },
    { label: "undefined", raw: undefined },
    { label: "a non-object", raw: "Bilbo" },
    { label: "no display name", raw: {} },
    { label: "a null display name", raw: { displayName: null } },
    { label: "a display name that is not text", raw: { displayName: 42 } },
    { label: "a blank display name", raw: { displayName: "   " } },
  ])("has no display name for $label", ({ raw }) => {
    expect(parseUserProfile(raw)).toEqual({ displayName: null })
  })
})
