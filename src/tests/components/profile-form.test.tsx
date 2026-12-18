vi.mock("@/hooks/use-toast", async () => (await import("../mocks/toast")).toastModuleMock)

import { axe } from "vitest-axe"
import { createSignal } from "solid-js"

import ProfileForm from "@/components/profile-form"
import { useUserProfile } from "@/lib/user-profile-context"
import type { UserProfile, UserProfileField } from "@/lib/user-profile-types"

import { mockToast } from "../mocks/toast"
import { cleanup, fireEvent, render, screen, waitFor } from "../test-utils"
import { createMockUserProfile, makeUserProfile } from "../mocks/user-profile"

const mockUseUserProfile = vi.mocked(useUserProfile)

function setOnline(online: boolean) {
  Object.defineProperty(navigator, "onLine", { value: online, configurable: true })
}

/** As the real provider does, a save that succeeds shows up as the profile's new version. */
function renderForm(initial: UserProfile = makeUserProfile(), save: () => Promise<boolean> = async () => true) {
  const [profile, setProfile] = createSignal(initial)
  const saveProfile = vi.fn(async (changes: Partial<Record<UserProfileField, string>>) => {
    const saved = await save()
    if (saved) {
      const normalized = Object.fromEntries(Object.entries(changes).map(([field, value]) => [field, value.trim() || null]))
      setProfile((current) => ({ ...current, ...normalized }))
    }
    return saved
  })
  mockUseUserProfile.mockReturnValue(createMockUserProfile({ profile, saveProfile }))
  const result = render(() => <ProfileForm profile={profile()} />)
  return { ...result, saveProfile, setProfile }
}

const input = (field: UserProfileField) => screen.getByTestId(`profile-${field}-input`)
const type = (field: UserProfileField, value: string) => fireEvent.input(input(field), { target: { value } })

beforeEach(() => {
  vi.clearAllMocks()
  setOnline(true)
})

afterEach(() => {
  cleanup()
  setOnline(true)
})

describe("ProfileForm", () => {
  it("shows the saved display name, pronouns and Discord name, each labelled", () => {
    renderForm(makeUserProfile({ displayName: "Bilbo", pronouns: "he/him", discordName: "bilbo.b" }))

    expect(screen.getByLabelText("Display Name")).toHaveValue("Bilbo")
    expect(screen.getByLabelText("Pronouns")).toHaveValue("he/him")
    expect(screen.getByLabelText("Discord Name")).toHaveValue("bilbo.b")
  })

  it("says who sees each field", () => {
    renderForm()

    expect(input("displayName")).toHaveAccessibleDescription("The name the other players in your campaigns see.")
    expect(input("pronouns")).toHaveAccessibleDescription("Shown after your name to the other players in your campaigns.")
    expect(input("discordName")).toHaveAccessibleDescription("Only you can see this for now.")
  })

  it("limits each field to what the profile allows", () => {
    renderForm()

    for (const field of ["displayName", "pronouns", "discordName"] as const) expect(input(field)).toHaveAttribute("maxlength", "40")
    expect(input("displayName")).toHaveAttribute("autocomplete", "nickname")
  })

  it("keeps Save Profile enabled, and says so when there is nothing to save", async () => {
    const { saveProfile } = renderForm(makeUserProfile({ displayName: "Bilbo" }))
    expect(screen.getByTestId("profile-save")).toBeEnabled()

    type("displayName", "  Bilbo ")
    fireEvent.click(screen.getByTestId("profile-save"))

    await waitFor(() => expect(mockToast).toHaveBeenCalledExactlyOnceWith({ title: "No changes to save" }))
    expect(saveProfile).not.toHaveBeenCalled()
  })

  it("saves only the fields changed, and says so", async () => {
    const { saveProfile } = renderForm(makeUserProfile({ displayName: "Bilbo", discordName: "bilbo.b" }))

    type("pronouns", " he/him ")
    type("discordName", "")
    fireEvent.click(screen.getByTestId("profile-save"))

    await waitFor(() => expect(saveProfile).toHaveBeenCalledExactlyOnceWith({ pronouns: " he/him ", discordName: "" }))
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith({ title: "Profile saved" }))
    expect(input("pronouns")).toHaveValue("he/him")
    expect(input("discordName")).toHaveValue("")
  })

  it("follows a change saved elsewhere to a field not being edited, keeping the one being typed in", () => {
    const { setProfile } = renderForm(makeUserProfile({ displayName: "Bilbo" }))

    type("pronouns", "he/him")
    setProfile(makeUserProfile({ displayName: "Mad Baggins", pronouns: "they/them" }))

    expect(input("displayName")).toHaveValue("Mad Baggins")
    expect(input("pronouns")).toHaveValue("he/him")
  })

  it("refuses to save while offline, saying why", async () => {
    const { saveProfile } = renderForm()
    setOnline(false)

    type("displayName", "Frodo")
    fireEvent.click(screen.getByTestId("profile-save"))

    expect(await screen.findByRole("alert")).toHaveTextContent("You're offline. Reconnect to save your profile.")
    expect(saveProfile).not.toHaveBeenCalled()
    expect(input("displayName")).toHaveValue("Frodo")
  })

  it("keeps what was typed and says so when the save fails", async () => {
    renderForm(makeUserProfile(), async () => false)

    type("displayName", "Frodo")
    fireEvent.click(screen.getByTestId("profile-save"))

    expect(await screen.findByTestId("profile-save-error")).toHaveTextContent("Your profile could not be saved. Please try again.")
    expect(input("displayName")).toHaveValue("Frodo")
    expect(mockToast).not.toHaveBeenCalled()
  })

  it("ties a failed save to every field until the next attempt", async () => {
    let save = async () => false
    renderForm(makeUserProfile(), () => save())

    type("displayName", "Frodo")
    fireEvent.click(screen.getByTestId("profile-save"))
    await screen.findByTestId("profile-save-error")

    for (const field of ["displayName", "pronouns", "discordName"] as const) {
      expect(input(field)).toHaveAccessibleDescription(expect.stringContaining("Your profile could not be saved. Please try again."))
    }

    save = async () => true
    fireEvent.click(screen.getByTestId("profile-save"))
    await waitFor(() => expect(screen.queryByTestId("profile-save-error")).not.toBeInTheDocument())
    expect(input("displayName")).toHaveAccessibleDescription("The name the other players in your campaigns see.")
  })

  it("can't be sent again while saving", async () => {
    let finish!: (saved: boolean) => void
    const { saveProfile } = renderForm(makeUserProfile(), () => new Promise<boolean>((resolve) => { finish = resolve }))

    type("displayName", "Frodo")
    fireEvent.click(screen.getByTestId("profile-save"))
    expect(screen.getByTestId("profile-save")).toBeDisabled()
    fireEvent.click(screen.getByTestId("profile-save"))

    finish(true)
    await waitFor(() => expect(mockToast).toHaveBeenCalled())
    expect(saveProfile).toHaveBeenCalledOnce()
  })

  it("has no accessibility violations, or with an error showing", async () => {
    const { container } = renderForm()
    expect((await axe(container)).violations).toHaveLength(0)

    setOnline(false)
    type("displayName", "Frodo")
    fireEvent.click(screen.getByTestId("profile-save"))
    await screen.findByRole("alert")
    expect((await axe(container)).violations).toHaveLength(0)
  })
})
