import { createRoot } from "solid-js"
import { createStore, reconcile } from "solid-js/store"

import { useModuleEdit } from "@/hooks/use-module-edit"
import { pickFields } from "@/lib/changes"
import { createDefaultCharacter, type Character } from "@/lib/character-types"
import { createUnsavedChangesGuard, UnsavedChangesProvider } from "@/lib/unsaved-changes-context"

function setup(toDraft: (c: Character) => Partial<Character>, resolve?: (draft: Partial<Character>) => Partial<Character>) {
  const [character, setCharacter] = createStore<Character>({ ...createDefaultCharacter(), name: "Aria", level: 3 })
  const onUpdate = vi.fn((next: Character) => setCharacter(reconcile(next)))
  let dispose = () => {}
  const edit = createRoot((d) => {
    dispose = d
    return useModuleEdit({ source: () => character, toDraft, resolve, onUpdate })
  })
  return { character, setCharacter, onUpdate, edit, dispose }
}

const nameAndLevel = (c: Character) => ({ name: c.name, level: c.level })

describe("useModuleEdit", () => {
  it("saves a change made in the form", () => {
    const { edit, onUpdate, character, dispose } = setup(nameAndLevel)
    edit.start()
    edit.setDraft((prev) => ({ ...prev, level: 4 }))
    edit.save()
    expect(onUpdate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: "Aria", level: 4 }))
    expect(edit.isEditing()).toBe(false)
    expect(character.level).toBe(4)
    dispose()
  })

  // Several modules can edit the same fields at once, and some fields also change outside the form
  it("leaves a form field it did not change as it is now, not as it was when editing began", () => {
    const { edit, onUpdate, setCharacter, dispose } = setup(nameAndLevel)
    edit.start()
    setCharacter("name", "Changed elsewhere")
    edit.setDraft((prev) => ({ ...prev, level: 4 }))
    edit.save()
    expect(onUpdate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: "Changed elsewhere", level: 4 }))
    dispose()
  })

  it("saves only the keys of a nested object that were changed", () => {
    const { edit, onUpdate, setCharacter, dispose } = setup((c) => ({ hitPoints: { ...c.hitPoints } }))
    setCharacter("hitPoints", { current: 10, maximum: 44, temporary: 0 })
    edit.start()
    setCharacter("hitPoints", "current", 44)
    edit.setDraft((prev) => ({ ...prev, hitPoints: { ...prev.hitPoints!, temporary: 5 } }))
    edit.save()
    expect(onUpdate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      hitPoints: { current: 44, maximum: 44, temporary: 5 },
    }))
    dispose()
  })

  // Resolving fills in a calculated value or a default, which differs from the stored one
  it("saves a resolved value that differs from the stored one", () => {
    const { edit, onUpdate, dispose } = setup(nameAndLevel, (draft) => ({ ...draft, proficiencyBonus: 9 }))
    edit.start()
    edit.save()
    expect(onUpdate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ proficiencyBonus: 9 }))
    dispose()
  })

  it("compares a later save with the last one, so a change made elsewhere in between is kept", () => {
    const { edit, onUpdate, setCharacter, character, dispose } = setup(nameAndLevel)
    edit.start()
    edit.setDraft((prev) => ({ ...prev, level: 4 }))
    edit.commit()
    expect(edit.isEditing()).toBe(true)
    setCharacter("level", 7)
    edit.save()
    expect(onUpdate).toHaveBeenCalledTimes(2)
    expect(character.level).toBe(7)
    dispose()
  })

  it("discards the form's changes on cancel", () => {
    const { edit, onUpdate, dispose } = setup(nameAndLevel)
    edit.start()
    edit.setDraft((prev) => ({ ...prev, level: 4 }))
    edit.cancel()
    expect(onUpdate).not.toHaveBeenCalled()
    expect(edit.isEditing()).toBe(false)
    expect(edit.draft().level).toBe(3)
    dispose()
  })

  it("applies the draft to the character only while editing", () => {
    const { edit, dispose } = setup(nameAndLevel)
    edit.setDraft((prev) => ({ ...prev, level: 9 }))
    expect(edit.merged().level).toBe(3)
    edit.start()
    edit.setDraft((prev) => ({ ...prev, level: 9 }))
    expect(edit.merged().level).toBe(9)
    dispose()
  })

  // The sheet swaps characters in place
  it("starts the draft over when the character is swapped for another", () => {
    const { edit, setCharacter, dispose } = setup(nameAndLevel)
    edit.start()
    edit.setDraft((prev) => ({ ...prev, name: "Unsaved" }))
    setCharacter(reconcile({ ...createDefaultCharacter(), id: "other", name: "Bram", level: 5 }))
    expect(edit.draft()).toEqual({ name: "Bram", level: 5 })
    dispose()
  })
})

describe("useModuleEdit with checks", () => {
  const nameRequired = (draft: Partial<Character>) => [!draft.name && { fieldId: "name", message: "Name is required" }]

  function setupChecked() {
    const [character, setCharacter] = createStore<Character>({ ...createDefaultCharacter(), name: "Aria", level: 3 })
    const onUpdate = vi.fn((next: Character) => setCharacter(reconcile(next)))
    let dispose = () => {}
    const edit = createRoot((d) => {
      dispose = d
      return useModuleEdit({ source: () => character, toDraft: nameAndLevel, check: nameRequired, onUpdate })
    })
    return { character, setCharacter, onUpdate, edit, dispose }
  }

  it.each([
    { label: "Save", act: (edit: ReturnType<typeof setupChecked>["edit"]) => edit.save() },
    { label: "saving without leaving the form", act: (edit: ReturnType<typeof setupChecked>["edit"]) => edit.commit() },
  ])("refuses $label while the draft has a problem, and shows it", ({ act }) => {
    const { edit, onUpdate, dispose } = setupChecked()
    edit.start()
    edit.setDraft((prev) => ({ ...prev, name: "" }))
    expect(edit.validation.issues()).toEqual([])
    act(edit)
    expect(onUpdate).not.toHaveBeenCalled()
    expect(edit.isEditing()).toBe(true)
    expect(edit.validation.issues()).toEqual([{ fieldId: "name", message: "Name is required" }])
    dispose()
  })

  it("clears the errors when editing starts again", () => {
    const { edit, dispose } = setupChecked()
    edit.start()
    edit.setDraft((prev) => ({ ...prev, name: "" }))
    edit.save()
    edit.cancel()
    edit.start()
    expect(edit.validation.issues()).toEqual([])
    dispose()
  })

  // The sheet swaps characters in place: a failed save on one says nothing about the next
  it("clears the errors when the character is swapped for another", () => {
    const { edit, setCharacter, dispose } = setupChecked()
    edit.start()
    edit.setDraft((prev) => ({ ...prev, name: "" }))
    edit.save()
    setCharacter(reconcile({ ...createDefaultCharacter(), id: "other", name: "", level: 5 }))
    expect(edit.validation.issues()).toEqual([])
    dispose()
  })

  it("has the sheet's guard keep the player in the form, and shows the errors once the question has gone", () => {
    const [character, setCharacter] = createStore<Character>({ ...createDefaultCharacter(), name: "Aria", level: 3 })
    const onUpdate = vi.fn((next: Character) => setCharacter(reconcile(next)))
    createRoot((dispose) => {
      const guard = createUnsavedChangesGuard()
      let edit!: ReturnType<typeof useModuleEdit<ReturnType<typeof nameAndLevel>>>
      UnsavedChangesProvider({
        value: guard,
        get children() {
          edit = useModuleEdit({ source: () => character, toDraft: nameAndLevel, check: nameRequired, onUpdate })
          return null
        },
      })
      edit.start()
      edit.setDraft((prev) => ({ ...prev, name: "" }))
      const proceed = vi.fn()
      guard.confirm(proceed)

      guard.answer("save")
      expect(onUpdate).not.toHaveBeenCalled()
      expect(edit.validation.issues()).toEqual([])
      guard.finish()
      expect(proceed).not.toHaveBeenCalled()
      expect(edit.isEditing()).toBe(true)
      expect(edit.validation.issues()).toEqual([{ fieldId: "name", message: "Name is required" }])
      dispose()
    })
  })
})

describe("useModuleEdit unsaved changes", () => {
  it("has none until a value in the form is changed, and none again once it is changed back", () => {
    const { edit, dispose } = setup(nameAndLevel)
    expect(edit.hasChanges()).toBe(false)
    edit.start()
    expect(edit.hasChanges()).toBe(false)
    edit.setDraft((prev) => ({ ...prev, level: 4 }))
    expect(edit.hasChanges()).toBe(true)
    edit.setDraft((prev) => ({ ...prev, level: 3 }))
    expect(edit.hasChanges()).toBe(false)
    dispose()
  })

  it("has none once the changes are saved, whether or not the form stays open", () => {
    const { edit, dispose } = setup(nameAndLevel)
    edit.start()
    edit.setDraft((prev) => ({ ...prev, level: 4 }))
    edit.commit()
    expect(edit.hasChanges()).toBe(false)
    edit.setDraft((prev) => ({ ...prev, name: "Bram" }))
    edit.save()
    expect(edit.hasChanges()).toBe(false)
    dispose()
  })

  it("has none once they are discarded", () => {
    const { edit, dispose } = setup(nameAndLevel)
    edit.start()
    edit.setDraft((prev) => ({ ...prev, level: 4 }))
    edit.cancel()
    expect(edit.hasChanges()).toBe(false)
    dispose()
  })

  // A change saved elsewhere (a rest, a control that saves at once) is not one made in the form
  it("does not count a change to the character made outside the form", () => {
    const { edit, setCharacter, dispose } = setup(nameAndLevel)
    edit.start()
    setCharacter("level", 7)
    expect(edit.hasChanges()).toBe(false)
    dispose()
  })

  // A form shows a field the character never had as empty (pickFields leaves it undefined)
  it("does not count a text or list field typed in and then emptied again", () => {
    const { edit, dispose } = setup((c) => pickFields(c, ["appearance", "languages"]))
    edit.start()
    edit.setDraft((prev) => ({ ...prev, appearance: "a" }))
    expect(edit.hasChanges()).toBe(true)
    edit.setDraft((prev) => ({ ...prev, appearance: "", languages: [] }))
    expect(edit.hasChanges()).toBe(false)
    dispose()
  })

  // toDraft can hand out the store's own objects (pickFields), which change with the character
  describe("with the character's own objects in the form", () => {
    const hitPoints = (c: Character) => ({ hitPoints: c.hitPoints })
    const setupHitPoints = () => {
      const result = setup(hitPoints)
      result.setCharacter("hitPoints", { current: 10, maximum: 20, temporary: 0 })
      return result
    }

    it("does not count a change made to such an object outside the form", () => {
      const { edit, setCharacter, dispose } = setupHitPoints()
      edit.start()
      setCharacter("hitPoints", "current", 4)
      expect(edit.hasChanges()).toBe(false)
      dispose()
    })

    it("has none once a copy edited in the form is changed back, though the original changed meanwhile", () => {
      const { edit, setCharacter, dispose } = setupHitPoints()
      edit.start()
      const asShown = { current: 10, maximum: 20, temporary: 0 }
      edit.setDraft(() => ({ hitPoints: { ...asShown, temporary: 5 } }))
      setCharacter("hitPoints", "current", 4)
      edit.setDraft(() => ({ hitPoints: asShown }))
      expect(edit.hasChanges()).toBe(false)
      dispose()
    })

    it("still counts a change made in the form after the original changed", () => {
      const { edit, setCharacter, dispose } = setupHitPoints()
      edit.start()
      edit.setDraft(() => ({ hitPoints: { current: 10, maximum: 20, temporary: 5 } }))
      setCharacter("hitPoints", "current", 4)
      expect(edit.hasChanges()).toBe(true)
      dispose()
    })
  })

  // A level up is saved at once, and its new level shown in the open form
  it("shows a value saved some other way in the form without counting or saving it again", () => {
    const { edit, onUpdate, setCharacter, character, dispose } = setup(nameAndLevel)
    edit.start()
    setCharacter("level", 5)
    edit.showSaved({ level: 5 })
    expect(edit.draft().level).toBe(5)
    expect(edit.hasChanges()).toBe(false)

    setCharacter("level", 6)
    edit.setDraft((prev) => ({ ...prev, name: "Bram" }))
    edit.save()
    expect(onUpdate).toHaveBeenCalledOnce()
    expect(character).toMatchObject({ name: "Bram", level: 6 })
    dispose()
  })

  it("lets the sheet's guard save the form's changes", () => {
    const [character, setCharacter] = createStore<Character>({ ...createDefaultCharacter(), name: "Aria", level: 3 })
    const onUpdate = vi.fn((next: Character) => setCharacter(reconcile(next)))
    createRoot((dispose) => {
      const guard = createUnsavedChangesGuard()
      let edit!: ReturnType<typeof useModuleEdit<ReturnType<typeof nameAndLevel>>>
      UnsavedChangesProvider({
        value: guard,
        get children() {
          edit = useModuleEdit({ source: () => character, toDraft: nameAndLevel, onUpdate })
          return null
        },
      })
      edit.start()
      edit.setDraft((prev) => ({ ...prev, level: 4 }))
      const proceed = vi.fn()
      guard.confirm(proceed)
      expect(guard.isAsking()).toBe(true)

      guard.answer("save")
      guard.finish()
      expect(proceed).toHaveBeenCalledOnce()
      expect(character.level).toBe(4)
      expect(edit.isEditing()).toBe(false)
      dispose()
    })
  })
})

// A campaign's modules edit the campaign the same way
describe("useModuleEdit with something other than a character", () => {
  it("saves only the fields that changed, onto the latest version", () => {
    const [campaign, setCampaign] = createStore({ id: "c1", name: "Lost Mine", setting: "Phandalin" })
    const onUpdate = vi.fn()
    let dispose = () => {}
    const edit = createRoot((d) => {
      dispose = d
      return useModuleEdit({ source: () => campaign, toDraft: (c) => ({ name: c.name, setting: c.setting }), onUpdate })
    })

    edit.start()
    setCampaign("name", "Renamed by another player")
    edit.setDraft((prev) => ({ ...prev, setting: "Neverwinter" }))
    edit.save()

    expect(onUpdate).toHaveBeenCalledExactlyOnceWith({ id: "c1", name: "Renamed by another player", setting: "Neverwinter" })
    dispose()
  })
})
