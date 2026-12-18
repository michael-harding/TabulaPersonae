import { toast } from "@/hooks/use-toast"
import { freshenCalculatedFields } from "@/lib/character-import-reconciliation"
import type { Character } from "@/lib/character-types"

const timestamp = () => new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)

function download(data: unknown, filename: string, description: string) {
  try {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }))
    const link = document.createElement("a")
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    toast({ title: "Export Successful", description })
  } catch (error) {
    toast({ title: "Export Failed", description: "Failed to export", variant: "destructive" })
    console.error("Export error:", error)
  }
}

/** Downloads one character as a JSON file, named after it, that Import Character reads back. */
export function exportCharacter(character: Character) {
  const fresh = freshenCalculatedFields(character)
  const name = fresh.name || "character"
  download(fresh, `${name}-${timestamp()}.json`, `Exported ${name} successfully!`)
}

/** Downloads every character in one JSON file that Import Character reads back. */
export function exportAllCharacters(characters: Character[]) {
  download(characters.map(freshenCalculatedFields), `all-characters-${timestamp()}.json`, `Exported ${characters.length} characters successfully!`)
}
