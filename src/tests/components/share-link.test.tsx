import { axe } from "vitest-axe"

import { ShareLink } from "@/components/share-link"

import { cleanup, fireEvent, render, screen } from "../test-utils"

const URL_SHARED = "https://example.com/share/abc"

const renderShareLink = () =>
  render(() => <ShareLink data-test="share" url={URL_SHARED} label="Share URL" copyLabel="Copy share link" qrAlt="QR code for share link" />)

afterEach(() => {
  cleanup()
})

describe("ShareLink", () => {
  it("shows the link in a read-only field named by its label", () => {
    renderShareLink()

    const field = screen.getByRole("textbox", { name: "Share URL" })
    expect(field).toHaveValue(URL_SHARED)
    expect(field).toHaveAttribute("readonly")
  })

  it("selects the whole link when the field is tapped", () => {
    renderShareLink()
    const field = screen.getByTestId<HTMLInputElement>("share-input")

    fireEvent.click(field)
    expect(field.selectionStart).toBe(0)
    expect(field.selectionEnd).toBe(URL_SHARED.length)
  })

  // The label's padding is the part of the touch target outside the field
  it("selects the whole link when the space around the field is tapped", () => {
    renderShareLink()
    const field = screen.getByTestId<HTMLInputElement>("share-input")

    fireEvent.click(screen.getByTestId("share-field"))
    expect(field.selectionStart).toBe(0)
    expect(field.selectionEnd).toBe(URL_SHARED.length)
  })

  it("has no accessibility violations", async () => {
    const { container } = renderShareLink()
    expect((await axe(container)).violations).toHaveLength(0)
  })
})
