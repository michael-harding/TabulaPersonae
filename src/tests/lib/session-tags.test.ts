import type { CampaignSession } from "@/lib/campaign-types"
import { isSessionTagKind, sessionsTagging } from "@/lib/session-tags"

const session = (id: string, overrides: Partial<CampaignSession> = {}): CampaignSession =>
  ({ id, title: "", date: "2026-12-01", body: "", npcIds: [], locationIds: [], groupIds: [], tags: [], ...overrides })

describe("isSessionTagKind", () => {
  it("is true for the kinds a session is tagged with, and not for links", () => {
    expect(["npcs", "locations", "groups", "links"].map((kind) => isSessionTagKind(kind as never))).toEqual([true, true, true, false])
  })
})

describe("sessionsTagging", () => {
  it("keeps the sessions tagged with the entry, in their order, looking only at its kind's tags", () => {
    const sessions = [session("3", { npcIds: ["a"] }), session("2", { locationIds: ["a"] }), session("1", { npcIds: ["b", "a"] })]

    expect(sessionsTagging(sessions, "npcs", "a").map((s) => s.id)).toEqual(["3", "1"])
    expect(sessionsTagging(sessions, "locations", "a").map((s) => s.id)).toEqual(["2"])
    expect(sessionsTagging(sessions, "groups", "a")).toEqual([])
  })
})
