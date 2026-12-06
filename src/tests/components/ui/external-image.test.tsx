import { axe } from "vitest-axe"
import { createSignal } from "solid-js"

import { ExternalImage } from "@/components/ui/external-image"

import { render, screen, fireEvent } from "../../test-utils"

const URL_A = "https://images.example.com/a.png"
const URL_B = "https://images.example.com/b.png"

describe("ExternalImage", () => {
  it("shows an https image without sending the sheet's address", () => {
    render(() => <ExternalImage data-test="image" src={URL_A} alt="Map of the realm" />)
    const image = screen.getByTestId("image")
    expect(image).toHaveAttribute("src", URL_A)
    expect(image).toHaveAccessibleName("Map of the realm")
    expect(image).toHaveAttribute("referrerpolicy", "no-referrer")
  })

  it.each([
    { label: "no link", src: "" },
    { label: "an http link", src: "http://images.example.com/a.png" },
    { label: "text that is not a link", src: "my picture" },
  ])("shows the fallback for $label", ({ src }) => {
    render(() => <ExternalImage data-test="image" src={src} alt="" fallback={<span data-test="fallback" />} />)
    expect(screen.queryByTestId("image")).not.toBeInTheDocument()
    expect(screen.getByTestId("fallback")).toBeInTheDocument()
  })

  it("shows the fallback when the image fails to load, and a corrected link again", () => {
    const [src, setSrc] = createSignal(URL_A)
    render(() => <ExternalImage data-test="image" src={src()} alt="" fallback={<span data-test="fallback" />} />)
    fireEvent.error(screen.getByTestId("image"))
    expect(screen.queryByTestId("image")).not.toBeInTheDocument()
    expect(screen.getByTestId("fallback")).toBeInTheDocument()

    setSrc(URL_B)
    expect(screen.getByTestId("image")).toHaveAttribute("src", URL_B)
  })

  it("tries a failed image again once the connection is back", () => {
    render(() => <ExternalImage data-test="image" src={URL_A} alt="" fallback={<span data-test="fallback" />} />)
    fireEvent.error(screen.getByTestId("image"))
    expect(screen.queryByTestId("image")).not.toBeInTheDocument()

    window.dispatchEvent(new Event("online"))
    expect(screen.getByTestId("image")).toHaveAttribute("src", URL_A)
  })

  it("has no accessibility violations", async () => {
    const { container } = render(() => <ExternalImage src={URL_A} alt="Map of the realm" />)
    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
