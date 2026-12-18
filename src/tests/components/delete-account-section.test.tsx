vi.mock("@/lib/account-deletion", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/account-deletion")>(),
  deleteAccount: vi.fn(),
}))

const online = vi.hoisted(() => ({ value: true }))
vi.mock("@/hooks/use-online", () => ({ useOnline: () => () => online.value }))

import { axe } from "vitest-axe"

import DeleteAccountSection from "@/components/delete-account-section"
import { deleteAccount, type DeleteAccountResult } from "@/lib/account-deletion"
import { createDefaultCampaign, type Campaign } from "@/lib/campaign-types"
import { subscribeToMyCampaigns } from "@/network/campaign-storage"

import { cleanup, cleanupPortals, finishClosing, fireEvent, render, screen, waitFor } from "../test-utils"

const USER = "test-user"

// window.location.reload is non-configurable in jsdom by default — redefine once.
const reload = vi.fn()
Object.defineProperty(window, "location", {
  value: { ...window.location, reload },
  configurable: true,
  writable: true,
})

function campaign(name: string, ownerId: string): Campaign {
  return { ...createDefaultCampaign(ownerId, "Ann"), name, memberIds: [ownerId, USER] }
}

const owned = campaign("Lost Mine", USER)
const joined = campaign("Curse of Strahd", "u2")

function setNavigatorOnline(value: boolean) {
  Object.defineProperty(navigator, "onLine", { value, configurable: true })
}

beforeEach(() => {
  vi.clearAllMocks()
  online.value = true
  setNavigatorOnline(true)
  vi.mocked(subscribeToMyCampaigns).mockImplementation((_userId, callback) => {
    callback([joined, owned])
    return () => {}
  })
})

afterEach(() => {
  cleanup()
  cleanupPortals()
})

function openModal() {
  render(() => <DeleteAccountSection userId={USER} />)
  fireEvent.click(screen.getByTestId("delete-account-open"))
  return screen.getByRole("dialog", { name: "Delete Account" })
}

const submitButton = () => screen.getByTestId("delete-account-submit")
const typePassword = (value: string) => fireEvent.input(screen.getByTestId("delete-account-password-input"), { target: { value } })
const typeConfirmation = (value: string) => fireEvent.input(screen.getByTestId("delete-account-confirmation-input"), { target: { value } })

/** Fills in both fields and submits, with deleteAccount answering `result`. */
async function submitWith(result: DeleteAccountResult) {
  vi.mocked(deleteAccount).mockResolvedValue(result)
  openModal()
  typePassword("secret")
  typeConfirmation("DELETE")
  fireEvent.click(submitButton())
  await waitFor(() => expect(deleteAccount).toHaveBeenCalledWith(USER, "secret"))
}

describe("DeleteAccountSection", () => {
  it("warns on the page that deleting can't be undone, before anything is opened", () => {
    render(() => <DeleteAccountSection userId={USER} />)

    const section = screen.getByRole("region", { name: "Delete Account" })
    expect(section).toHaveTextContent("This can't be undone.")
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("opens a modal warning that it can't be undone, naming the campaigns deleted for every player", () => {
    const dialog = openModal()

    expect(screen.getByTestId("delete-account-warning")).toHaveTextContent("This can't be undone.")
    expect(screen.getByTestId("delete-account-owned-campaigns")).toHaveTextContent("Lost Mine")
    expect(dialog).not.toHaveTextContent("Curse of Strahd")
  })

  it("names no campaigns when the user owns none", () => {
    vi.mocked(subscribeToMyCampaigns).mockImplementation((_userId, callback) => {
      callback([joined])
      return () => {}
    })
    openModal()

    expect(screen.queryByTestId("delete-account-owned-campaigns")).not.toBeInTheDocument()
  })

  it("keeps Delete Account disabled until DELETE is typed, and says why", () => {
    openModal()
    expect(submitButton()).toBeDisabled()
    expect(submitButton()).toHaveAccessibleDescription("The Delete Account button turns on once you've typed DELETE.")

    typeConfirmation("delete")
    expect(submitButton()).toBeDisabled()

    typeConfirmation("DELETE")
    expect(submitButton()).toBeEnabled()
  })

  it("asks for the password before deleting anything", async () => {
    openModal()
    typeConfirmation("DELETE")
    fireEvent.click(submitButton())

    expect(await screen.findByTestId("form-error-summary")).toHaveTextContent("Password is required")
    expect(screen.getByTestId("delete-account-password-input")).toHaveAttribute("aria-invalid", "true")
    expect(deleteAccount).not.toHaveBeenCalled()
  })

  it("deletes the account with the password given, then reloads the page", async () => {
    let finish: (result: DeleteAccountResult) => void = () => {}
    vi.mocked(deleteAccount).mockReturnValue(new Promise((resolve) => { finish = resolve }))
    openModal()
    typePassword("secret")
    typeConfirmation("DELETE")
    fireEvent.click(submitButton())

    expect(deleteAccount).toHaveBeenCalledWith(USER, "secret")
    expect(submitButton()).toHaveTextContent("Deleting…")
    expect(submitButton()).toBeDisabled()
    expect(screen.getByTestId("delete-account-cancel")).toBeDisabled()
    expect(screen.getByTestId("delete-account-status")).toHaveTextContent("Deleting your account…")

    finish("deleted")
    await waitFor(() => expect(reload).toHaveBeenCalled())
  })

  it("can't be closed while the account is being deleted", async () => {
    vi.mocked(deleteAccount).mockReturnValue(new Promise(() => {}))
    const dialog = openModal()
    typePassword("secret")
    typeConfirmation("DELETE")
    fireEvent.click(submitButton())

    fireEvent.click(screen.getByTestId("modal-close"))

    expect(dialog).not.toHaveAttribute("data-closed")
  })

  it.each([
    ["wrong-password", "Incorrect password."],
    ["too-many-attempts", "Too many failed attempts. Please try again later."],
    ["reauth-failed", "Your password could not be checked, and nothing was deleted. Check your connection and try again."],
  ] as const)("says so and lets the user try again after %s", async (result, message) => {
    await submitWith(result)

    expect(await screen.findByTestId("delete-account-error")).toHaveTextContent(message)
    expect(screen.getByTestId("delete-account-password-input")).toHaveFocus()
    expect(submitButton()).toBeEnabled()
    expect(reload).not.toHaveBeenCalled()
  })

  it("offers to reload after a failure part way, and reloads when closed", async () => {
    await submitWith("failed")

    expect(await screen.findByTestId("delete-account-error")).toHaveTextContent("Reload the page, then try again to finish.")
    expect(screen.getByTestId("delete-account-reload")).toHaveFocus()
    expect(screen.queryByTestId("delete-account-submit")).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId("modal-close"))
    expect(reload).toHaveBeenCalled()
  })

  it("starts empty each time it opens", () => {
    const dialog = openModal()
    typePassword("secret")
    typeConfirmation("DELETE")
    fireEvent.click(screen.getByTestId("delete-account-cancel"))
    finishClosing(dialog)
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId("delete-account-open"))

    expect(screen.getByTestId("delete-account-password-input")).toHaveValue("")
    expect(screen.getByTestId("delete-account-confirmation-input")).toHaveValue("")
  })

  it("can't be opened offline", () => {
    online.value = false
    render(() => <DeleteAccountSection userId={USER} />)

    expect(screen.getByTestId("delete-account-open")).toBeDisabled()
    expect(screen.getByTestId("delete-account-offline")).toHaveTextContent("Reconnect to delete your account.")
  })

  it("refuses to start while the browser reports no connection", async () => {
    openModal()
    setNavigatorOnline(false)
    typePassword("secret")
    typeConfirmation("DELETE")
    fireEvent.click(submitButton())

    expect(await screen.findByTestId("delete-account-error")).toHaveTextContent("You're offline. Reconnect to delete your account.")
    expect(deleteAccount).not.toHaveBeenCalled()
  })

  it("has no accessibility violations, closed or open", async () => {
    const { container } = render(() => <DeleteAccountSection userId={USER} />)
    expect((await axe(container)).violations).toHaveLength(0)

    fireEvent.click(screen.getByTestId("delete-account-open"))
    expect((await axe(screen.getByRole("dialog"))).violations).toHaveLength(0)
  })
})
