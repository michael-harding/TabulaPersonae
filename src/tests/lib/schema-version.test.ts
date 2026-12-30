import { compareSchemaVersions, isNewerMajor, parseSchemaVersion, UNVERSIONED } from "@/lib/schema-version"

describe("parseSchemaVersion", () => {
  it("keeps a major.minor.patch version", () => {
    expect(parseSchemaVersion("12.0.3")).toBe("12.0.3")
  })

  it.each([undefined, null, 1, "", "1.0", "1.0.0-beta", " 1.0.0", "v1.0.0"])("reads %j as unversioned", (value) => {
    expect(parseSchemaVersion(value)).toBe(UNVERSIONED)
  })
})

describe("compareSchemaVersions", () => {
  it.each([
    ["0.0.0", "1.0.0", -1],
    ["1.0.0", "1.0.0", 0],
    ["1.2.0", "1.10.0", -1],
    ["2.0.0", "1.9.9", 1],
    ["1.0.10", "1.0.9", 1],
  ])("orders %s against %s by number, not as text", (a, b, sign) => {
    expect(Math.sign(compareSchemaVersions(a, b))).toBe(sign)
  })
})

describe("isNewerMajor", () => {
  it.each([
    ["2.0.0", "1.4.2", true],
    ["1.9.0", "1.0.0", false],
    ["1.0.0", "1.0.0", false],
    ["0.0.0", "1.0.0", false],
  ])("is %s newer in its major version than %s: %s", (stored, current, expected) => {
    expect(isNewerMajor(stored, current)).toBe(expected)
  })
})
