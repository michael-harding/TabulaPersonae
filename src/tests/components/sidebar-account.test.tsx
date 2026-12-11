import { axe } from "vitest-axe"
import userEvent from "@testing-library/user-event"
import { createSignal } from "solid-js"

import { SidebarAccount } from "@/components/sidebar-account"
import { useAuth } from "@/lib/auth-context"
import { useUserProfile } from "@/lib/user-profile-context"

import { cleanup, render, screen, waitFor } from "../test-utils"
import { createMockAuth, createTestUser } from "../mocks/auth"
import { createMockUserProfile } from "../mocks/user-profile"

vi.mock("@/lib/auth-context", () => ({
  useAuth: vi.fn(),
}))

const mockUseAuth = vi.mocked(useAuth)
const mockUseUserProfile = vi.mocked(useUserProfile)

// null: no display name set
function signedIn(initialName: string | null, save: (name: string) => Promise<boolean> = async () => true) {
  const [displayName, setDisplayName] = createSignal<string | null>(initialName)
  // As the real provider does, a save that succeeds shows up as the profile's new version
  const saveDisplayName = vi.fn(async (name: string) => {
    const saved = await save(name)
    if (saved) setDisplayName(name.trim() || null)
    return saved
  })
  mockUseAuth.mockReturnValue(createMockAuth({ user: () => createTestUser({ email: "user@test.com" }) }))
  mockUseUserProfile.mockReturnValue(createMockUserProfile({ displayName, saveDisplayName }))
  return { saveDisplayName }
}

function setOnline(online: boolean) {
  Object.defineProperty(navigator, "onLine", { value: online, configurable: true })
}

async function startEditing() {
  const user = userEvent.setup()
  render(() => <SidebarAccount />)
  await user.click(screen.getByTestId("sidebar-display-name-edit"))
  return user
}

beforeEach(() => {
  vi.clearAllMocks()
  setOnline(true)
  signedIn(null)
})

afterEach(() => {
  cleanup()
  setOnline(true)
})

describe("SidebarAccount — showing the account", () => {
  it("names the account by its email until a display name is set, and offers to set one", () => {
    render(() => <SidebarAccount />)

    expect(screen.getByTestId("sidebar-menu-account")).toHaveTextContent("user@test.com")
    expect(screen.queryByTestId("sidebar-menu-email")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Set display name" })).toBeInTheDocument()
  })

  it("names the account by its display name, with the email beneath it", () => {
    signedIn("Bilbo")
    render(() => <SidebarAccount />)

    expect(screen.getByTestId("sidebar-menu-account")).toHaveTextContent("Bilbo")
    expect(screen.getByTestId("sidebar-menu-account")).toHaveAttribute("title", "Bilbo")
    expect(screen.getByTestId("sidebar-menu-email")).toHaveTextContent("user@test.com")
    expect(screen.getByTestId("sidebar-menu-email")).toHaveAttribute("title", "user@test.com")
    expect(screen.getByRole("button", { name: "Edit display name" })).toBeInTheDocument()
  })

  it("says Not Logged In, with nothing to edit, without an account", () => {
    mockUseAuth.mockReturnValue(createMockAuth({ user: () => null, skipAuth: () => true }))
    render(() => <SidebarAccount />)

    expect(screen.getByTestId("sidebar-menu-account")).toHaveTextContent("Not Logged In")
    expect(screen.queryByTestId("sidebar-display-name-edit")).not.toBeInTheDocument()
  })

  it("does not move focus when the menu first shows the account", () => {
    render(() => <SidebarAccount />)
    expect(screen.getByTestId("sidebar-display-name-edit")).not.toHaveFocus()
  })

  it("makes the edit button a 44px touch target", () => {
    render(() => <SidebarAccount />)
    expect(screen.getByTestId("sidebar-display-name-edit")).toHaveClass("h-11", "w-11")
  })

  it("has no accessibility violations", async () => {
    signedIn("Bilbo")
    const { container } = render(() => <SidebarAccount />)
    expect((await axe(container)).violations).toHaveLength(0)
  })
})

describe("SidebarAccount — editing the display name", () => {
  it("turns the name into a field holding the current name, focused and selected", async () => {
    signedIn("Bilbo")
    await startEditing()

    const input = screen.getByLabelText("Display name")
    expect(input).toHaveValue("Bilbo")
    expect(input).not.toBeRequired()
    expect(input).toHaveAttribute("placeholder", "Display name")
    expect(input).toHaveAttribute("maxlength", "40")
    expect(input).toHaveAttribute("autocomplete", "nickname")
    expect(input).toHaveFocus()
    expect((input as HTMLInputElement).selectionStart).toBe(0)
    expect((input as HTMLInputElement).selectionEnd).toBe(5)
  })

  it("adds no label or legend above the field, so the header keeps its layout", async () => {
    await startEditing()
    expect(screen.queryByTestId("required-legend")).not.toBeInTheDocument()
    expect((screen.getByTestId("sidebar-display-name-input") as HTMLInputElement).labels).toHaveLength(0)
  })

  it("starts empty for an account with no display name", async () => {
    await startEditing()
    expect(screen.getByLabelText("Display name")).toHaveValue("")
  })

  it("makes Save and Cancel 44px touch targets", async () => {
    await startEditing()
    expect(screen.getByRole("button", { name: "Save display name" })).toHaveClass("h-11", "w-11")
    expect(screen.getByRole("button", { name: "Cancel editing display name" })).toHaveClass("h-11", "w-11")
  })

  it("saves the new name, shows it, and returns focus to the edit button", async () => {
    const { saveDisplayName } = signedIn("Bilbo")
    const user = await startEditing()

    await user.clear(screen.getByLabelText("Display name"))
    await user.type(screen.getByLabelText("Display name"), "Frodo")
    await user.click(screen.getByRole("button", { name: "Save display name" }))

    expect(saveDisplayName).toHaveBeenCalledExactlyOnceWith("Frodo")
    expect(await screen.findByTestId("sidebar-menu-account")).toHaveTextContent("Frodo")
    expect(screen.getByRole("button", { name: "Edit display name" })).toHaveFocus()
  })

  it("saves on Enter", async () => {
    const { saveDisplayName } = signedIn(null)
    const user = await startEditing()

    await user.type(screen.getByLabelText("Display name"), "Frodo{Enter}")

    expect(saveDisplayName).toHaveBeenCalledExactlyOnceWith("Frodo")
    expect(await screen.findByTestId("sidebar-menu-account")).toHaveTextContent("Frodo")
  })

  it.each([
    { label: "the Cancel button", cancel: (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole("button", { name: "Cancel editing display name" })) },
    { label: "Escape", cancel: (user: ReturnType<typeof userEvent.setup>) => user.keyboard("{Escape}") },
  ])("discards the change on $label and returns focus to the edit button", async ({ cancel }) => {
    const { saveDisplayName } = signedIn("Bilbo")
    const user = await startEditing()

    await user.type(screen.getByLabelText("Display name"), "-typo")
    await cancel(user)

    expect(saveDisplayName).not.toHaveBeenCalled()
    expect(screen.getByTestId("sidebar-menu-account")).toHaveTextContent("Bilbo")
    expect(screen.getByRole("button", { name: "Edit display name" })).toHaveFocus()

    await user.click(screen.getByRole("button", { name: "Edit display name" }))
    expect(screen.getByLabelText("Display name")).toHaveValue("Bilbo")
  })

  it("removes the display name when saved blank, naming the account by its email again", async () => {
    const { saveDisplayName } = signedIn("Bilbo")
    const user = await startEditing()

    await user.clear(screen.getByLabelText("Display name"))
    await user.click(screen.getByRole("button", { name: "Save display name" }))

    expect(saveDisplayName).toHaveBeenCalledExactlyOnceWith("")
    expect(await screen.findByTestId("sidebar-menu-account")).toHaveTextContent("user@test.com")
    expect(screen.queryByTestId("sidebar-menu-email")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Set display name" })).toHaveFocus()
  })

  it("does not try to save offline, and says to reconnect", async () => {
    const { saveDisplayName } = signedIn("Bilbo")
    const user = await startEditing()
    setOnline(false)

    await user.type(screen.getByLabelText("Display name"), "!")
    await user.click(screen.getByRole("button", { name: "Save display name" }))

    expect(saveDisplayName).not.toHaveBeenCalled()
    expect(screen.getByRole("alert")).toHaveTextContent("You're offline. Reconnect to save your display name.")
    expect(screen.getByLabelText("Display name")).toHaveAccessibleDescription("You're offline. Reconnect to save your display name.")
    expect(screen.getByLabelText("Display name")).toHaveValue("Bilbo!")
  })

  it("keeps the typed name and says so when the save fails, then saves on a retry", async () => {
    let succeed = false
    const { saveDisplayName } = signedIn("Bilbo", async () => succeed)
    const user = await startEditing()

    await user.clear(screen.getByLabelText("Display name"))
    await user.type(screen.getByLabelText("Display name"), "Frodo")
    await user.click(screen.getByRole("button", { name: "Save display name" }))

    expect(await screen.findByRole("alert")).toHaveTextContent("Your display name could not be saved. Please try again.")
    expect(screen.getByLabelText("Display name")).toHaveValue("Frodo")
    expect(screen.getByLabelText("Display name")).toHaveAccessibleDescription("Your display name could not be saved. Please try again.")

    succeed = true
    await user.click(screen.getByRole("button", { name: "Save display name" }))

    expect(saveDisplayName).toHaveBeenCalledTimes(2)
    expect(await screen.findByTestId("sidebar-menu-account")).toHaveTextContent("Frodo")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("disables Save while a save is in progress", async () => {
    let finish!: (saved: boolean) => void
    signedIn("Bilbo", () => new Promise<boolean>((resolve) => { finish = resolve }))
    const user = await startEditing()

    await user.click(screen.getByRole("button", { name: "Save display name" }))
    expect(screen.getByRole("button", { name: "Save display name" })).toBeDisabled()

    finish(true)
    await waitFor(() => expect(screen.queryByLabelText("Display Name")).not.toBeInTheDocument())
  })

  it("has no accessibility violations while editing, or while showing an error", async () => {
    const user = await startEditing()
    const container = screen.getByTestId("sidebar-display-name-input").closest("form")!
    expect((await axe(container)).violations).toHaveLength(0)

    setOnline(false)
    await user.click(screen.getByRole("button", { name: "Save display name" }))
    expect(screen.getByRole("alert")).toBeInTheDocument()
    expect((await axe(container)).violations).toHaveLength(0)
  })
})
