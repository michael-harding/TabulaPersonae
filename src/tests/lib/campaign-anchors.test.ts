import { anchorHref, entryAnchor, partyItemAnchor, sessionAnchor } from "@/lib/campaign-anchors"
import { createDefaultCampaign } from "@/lib/campaign-types"

const campaign = { ...createDefaultCampaign("u1", "Ann"), id: "camp-1" }

describe("anchors", () => {
  it("names an entry's card by its kind and id", () => {
    expect(entryAnchor("npcs", "n1")).toBe("npcs-n1")
  })

  it("names a session's notes by its id", () => {
    expect(sessionAnchor("s1")).toBe("session-notes-s1")
  })

  it("names a party item by its id", () => {
    expect(partyItemAnchor("i1")).toBe("party-item-i1")
  })
})

describe("anchorHref", () => {
  it("leads to the first tab showing the module, then the element", () => {
    expect(anchorHref("/campaign/camp-1", campaign, "session-notes", "session-notes-s1")).toBe("/campaign/camp-1?tab=session-notes#session-notes-s1")
  })

  it("escapes the tab's id", () => {
    const tabConfig = { tabs: [{ id: "notes & more", label: "Notes", modules: ["session-notes" as const] }] }

    expect(anchorHref("/campaign/camp-1", { ...campaign, tabConfig }, "session-notes", "x")).toBe("/campaign/camp-1?tab=notes%20%26%20more#x")
  })

  it("is null when no tab shows the module", () => {
    const tabConfig = { tabs: [{ id: "campaign", label: "Campaign", modules: ["npcs" as const] }] }

    expect(anchorHref("/campaign/camp-1", { ...campaign, tabConfig }, "session-notes", "x")).toBeNull()
  })
})
