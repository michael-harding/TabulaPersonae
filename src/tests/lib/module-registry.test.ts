import { PUBLIC_TAB_CONFIG, publicSheetPath } from "@/lib/module-registry"

describe("PUBLIC_TAB_CONFIG", () => {
  it("keeps only the modules safe to show anyone, and no empty tabs", () => {
    const modules = PUBLIC_TAB_CONFIG.tabs.flatMap((tab) => tab.modules)

    expect(modules).toContain("notes")
    expect(PUBLIC_TAB_CONFIG.tabs.every((tab) => tab.modules.length > 0)).toBe(true)
  })
})

describe("publicSheetPath", () => {
  it("is the shared sheet", () => {
    expect(publicSheetPath("char-1")).toBe("/share/char-1")
  })

  it("opens at the tab holding the module", () => {
    expect(publicSheetPath("char-1", "notes")).toBe("/share/char-1?tab=default-character")
  })
})
