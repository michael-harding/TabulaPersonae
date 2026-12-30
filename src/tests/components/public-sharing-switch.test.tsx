import { createSignal } from "solid-js"
import { axe } from "vitest-axe"

import { PublicSharingSwitch } from "@/components/public-sharing-switch"
import { useAuth } from "@/lib/auth-context"

import { cleanup, fireEvent, render, screen, waitFor } from "../test-utils"
import { createMockAuth, createTestUser } from "../mocks/auth"

const ID = "test-share-switch"
const REASON = "test-sharing-unverified"

const shareSwitch = () => screen.queryByTestId(`switch-button-${ID}`)
const reason = () => screen.queryByTestId(REASON)

/** The switch with its sharing kept in a signal, as a page's saved character or campaign is. */
function renderSwitch(initiallyPublic: boolean) {
  const [isPublic, setIsPublic] = createSignal(initiallyPublic)
  const onChange = vi.fn(setIsPublic)
  const { container } = render(() => <PublicSharingSwitch id={ID} isPublic={isPublic()} onChange={onChange} unverifiedTestId={REASON} />)
  return { container, onChange, setIsPublic }
}

function signInAs(emailVerified: boolean) {
  vi.mocked(useAuth).mockReturnValue(createMockAuth({ user: () => createTestUser(), emailVerified: () => emailVerified }))
}

afterEach(() => {
  cleanup()
  vi.mocked(useAuth).mockReset()
})

describe("PublicSharingSwitch", () => {
  it("lets a verified account start and stop sharing", () => {
    signInAs(true)
    const { onChange } = renderSwitch(false)

    fireEvent.click(shareSwitch()!)
    expect(onChange).toHaveBeenLastCalledWith(true)
    fireEvent.click(shareSwitch()!)
    expect(onChange).toHaveBeenLastCalledWith(false)
    expect(shareSwitch()).toBeInTheDocument()
  })

  it("does not offer an unverified account to start sharing, and says why", () => {
    signInAs(false)
    renderSwitch(false)

    expect(shareSwitch()).not.toBeInTheDocument()
    expect(reason()).toHaveTextContent("Verify your email to share characters and use campaigns.")
  })

  it("lets an unverified account stop sharing, then moves focus to the reason that replaces the switch", async () => {
    signInAs(false)
    const { onChange } = renderSwitch(true)
    shareSwitch()!.focus()

    fireEvent.click(shareSwitch()!)

    expect(onChange).toHaveBeenCalledWith(false)
    await waitFor(() => expect(document.activeElement).toBe(reason()))
  })

  it("leaves focus alone when sharing stops elsewhere, as on another device", async () => {
    signInAs(false)
    const { setIsPublic } = renderSwitch(true)
    const elsewhere = document.createElement("button")
    document.body.append(elsewhere)
    elsewhere.focus()

    setIsPublic(false)

    await waitFor(() => expect(reason()).toBeInTheDocument())
    expect(document.activeElement).toBe(elsewhere)
    elsewhere.remove()
  })

  it("has no accessibility violations in either state", async () => {
    signInAs(false)
    const { container } = renderSwitch(true)
    expect((await axe(container)).violations).toHaveLength(0)

    fireEvent.click(shareSwitch()!)
    await waitFor(() => expect(reason()).toBeInTheDocument())
    expect((await axe(container)).violations).toHaveLength(0)
  })
})
