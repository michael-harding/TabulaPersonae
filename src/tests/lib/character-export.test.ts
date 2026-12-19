vi.mock("@/hooks/use-toast", async () => (await import("../mocks/toast")).toastModuleMock)

import { exportAllCharacters, exportCharacter } from "@/lib/character-export"
import { createDefaultCharacter, type Character } from "@/lib/character-types"

import { mockToast } from "../mocks/toast"

const gandalf: Character = { ...createDefaultCharacter(), id: "id-1", name: "Gandalf" }
const aragorn: Character = { ...createDefaultCharacter(), id: "id-2", name: "Aragorn" }

// jsdom cannot download, so these capture what is handed to the browser: the Blob given to createObjectURL and the
// filename on the link clicked
let blobs: Blob[] = []
let filenames: string[] = []
const readBlob = (blob: Blob) => new Promise<string>((resolve) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result))
  reader.readAsText(blob)
})
const exportedJson = async () => JSON.parse(await readBlob(blobs[0]))

beforeEach(() => {
  vi.clearAllMocks()
  blobs = []
  filenames = []
  globalThis.URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => {
    if (blob instanceof Blob) blobs.push(blob)
    return "blob:fake"
  })
  globalThis.URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    filenames.push(this.download)
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("exportCharacter", () => {
  it("downloads the character alone, in a file named after it, and says so", async () => {
    exportCharacter(gandalf)

    expect(filenames).toHaveLength(1)
    expect(filenames[0]).toMatch(/^Gandalf-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.json$/)
    expect(await exportedJson()).toMatchObject({ id: "id-1", name: "Gandalf" })
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:fake")
    expect(mockToast).toHaveBeenCalledExactlyOnceWith({ title: "Export Successful", description: "Exported Gandalf successfully!" })
  })

  it("names the file and the message for an unnamed character", () => {
    exportCharacter({ ...gandalf, name: "" })

    expect(filenames[0]).toMatch(/^character-.*\.json$/)
    expect(mockToast).toHaveBeenCalledWith({ title: "Export Successful", description: "Exported character successfully!" })
  })

  it("refreshes a stale calculated field in the file", async () => {
    // Stored AC of 99 is stale: the default character's calculated AC is 10 and the toggle says calculated
    exportCharacter({ ...gandalf, armorClass: 99, useCalculatedArmorClass: true })

    expect((await exportedJson()).armorClass).toBe(10)
  })

  it("reports the failure, and logs it, when the file cannot be produced", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {})
    const failure = new Error("blob URLs are blocked")
    globalThis.URL.createObjectURL = vi.fn(() => { throw failure })

    exportCharacter(gandalf)

    expect(mockToast).toHaveBeenCalledExactlyOnceWith({ title: "Export Failed", description: "Failed to export", variant: "destructive" })
    expect(consoleError).toHaveBeenCalledWith("Export error:", failure)
  })
})

describe("exportAllCharacters", () => {
  it("downloads every character in one file, and says how many", async () => {
    exportAllCharacters([gandalf, aragorn])

    expect(filenames[0]).toMatch(/^all-characters-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.json$/)
    expect((await exportedJson()).map((c: Character) => c.name)).toEqual(["Gandalf", "Aragorn"])
    expect(mockToast).toHaveBeenCalledExactlyOnceWith({ title: "Export Successful", description: "Exported 2 characters successfully!" })
  })

  it("refreshes stale calculated fields in the file", async () => {
    exportAllCharacters([{ ...gandalf, armorClass: 99, useCalculatedArmorClass: true }])

    expect((await exportedJson())[0].armorClass).toBe(10)
  })
})
