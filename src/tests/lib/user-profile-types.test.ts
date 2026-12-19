import { normalizeProfileText, parseUserProfile } from "@/lib/user-profile-types"

describe("normalizeProfileText", () => {
  it("trims surrounding whitespace and keeps the inside as typed", () => {
    expect(normalizeProfileText("  Bilbo  Baggins \n")).toBe("Bilbo  Baggins")
  })

  it.each(["", "   "])("gives null, meaning no display name, for %j", (value) => {
    expect(normalizeProfileText(value)).toBeNull()
  })
})

const NOTHING_SET = { displayName: null, pronouns: null, discordName: null }

describe("parseUserProfile", () => {
  it("reads each stored field, trimmed", () => {
    expect(parseUserProfile({ displayName: " Bilbo ", pronouns: "he/him ", discordName: " bilbo.baggins" }))
      .toEqual({ displayName: "Bilbo", pronouns: "he/him", discordName: "bilbo.baggins" })
  })

  it("ignores fields it does not know, such as those a newer app version adds", () => {
    expect(parseUserProfile({ displayName: "Bilbo", ringBearer: true })).toEqual({ ...NOTHING_SET, displayName: "Bilbo" })
  })

  it.each(["pronouns", "discordName"] as const)("has no %s when it is missing, blank or not text", (field) => {
    for (const value of [undefined, null, "   ", 42]) {
      expect(parseUserProfile({ [field]: value })).toEqual(NOTHING_SET)
    }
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
    expect(parseUserProfile(raw)).toEqual(NOTHING_SET)
  })
})
