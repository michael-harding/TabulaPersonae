import { hashTargetId, isAppPath, isHttpsUrl, redirectAfterSignIn } from "@/lib/url-utils"

describe("isHttpsUrl", () => {
  it.each([
    "https://example.com",
    "https://example.com/map.png?size=2",
    "  https://example.com  ",
  ])("accepts %s", (value) => {
    expect(isHttpsUrl(value)).toBe(true)
  })

  it.each([
    ["undefined", undefined],
    ["blank", "   "],
    ["http", "http://example.com"],
    ["a script", "javascript:alert(1)"],
    ["a data URL", "data:text/html,<p>hi</p>"],
    ["a path", "/share/abc"],
    ["not a URL", "example dot com"],
  ])("refuses %s", (_label, value) => {
    expect(isHttpsUrl(value)).toBe(false)
  })
})

describe("isAppPath", () => {
  it.each(["/share/abc", "/campaign/c1?tab=players", "/"])("accepts %s", (value) => {
    expect(isAppPath(value)).toBe(true)
  })

  it.each([
    ["another site, protocol-relative", "//evil.example"],
    ["another site, with a backslash", "/\\evil.example"],
    ["a full URL", "https://example.com/share/abc"],
    ["a relative path", "share/abc"],
    ["a script", "javascript:alert(1)"],
  ])("refuses %s", (_label, value) => {
    expect(isAppPath(value)).toBe(false)
  })
})

describe("redirectAfterSignIn", () => {
  it("returns to a page of this app, keeping its query and hash", () => {
    expect(redirectAfterSignIn("/campaign/c1?tab=players#npcs-n1")).toBe("/campaign/c1?tab=players#npcs-n1")
  })

  it.each([
    ["missing", undefined],
    ["repeated", ["/campaign/c1", "/campaign/c2"]],
    ["another site", "https://evil.example/phish"],
    ["another site, protocol-relative", "//evil.example"],
    ["another site, with a backslash", "/\\evil.example"],
    ["a script", "javascript:alert(1)"],
  ])("goes home when the redirect is %s", (_label, raw) => {
    expect(redirectAfterSignIn(raw)).toBe("/")
  })
})

describe("hashTargetId", () => {
  it("decodes the id a hash names", () => {
    expect(hashTargetId("#npcs-%C3%A9")).toBe("npcs-é")
  })

  it("takes a malformed escape as typed instead of throwing", () => {
    expect(hashTargetId("#%E0%A4%A")).toBe("%E0%A4%A")
  })
})
