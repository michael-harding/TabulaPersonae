import { axe } from "vitest-axe"

import { ImageLightbox } from "@/components/ui/image-lightbox"

import { render, screen, fireEvent, waitFor, cleanupPortals, finishClosing } from "../../test-utils"

const SRC = "https://images.example.com/map.png"

const renderLightbox = () =>
  render(() => (
    <ImageLightbox data-test="map" src={SRC} alt="" name="Phandalin map" class="w-full">
      <img data-test="map-thumbnail" src={SRC} alt="" />
    </ImageLightbox>
  ))

const openLightbox = async () => {
  renderLightbox()
  const trigger = screen.getByTestId("map-enlarge")
  trigger.focus()
  fireEvent.click(trigger)
  const lightbox = screen.getByTestId("map-lightbox")
  await waitFor(() => expect(lightbox).toContainElement(document.activeElement as HTMLElement))
  return { trigger, lightbox }
}

const expectClosedTo = async (lightbox: HTMLElement, trigger: HTMLElement) => {
  finishClosing(lightbox)
  await waitFor(() => expect(lightbox).not.toBeInTheDocument())
  await waitFor(() => expect(trigger).toHaveFocus())
}

describe("ImageLightbox", () => {
  beforeEach(() => cleanupPortals())

  it("wraps the thumbnail in a button named after the image, laid out by its classes", () => {
    renderLightbox()

    const trigger = screen.getByRole("button", { name: "Enlarge Phandalin map" })
    expect(trigger).toBe(screen.getByTestId("map-enlarge"))
    expect(trigger).toContainElement(screen.getByTestId("map-thumbnail"))
    expect(trigger).toHaveClass("w-full")
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("shows the image full size in a dialog titled after it, without sending the page's address", async () => {
    await openLightbox()

    expect(screen.getByRole("dialog", { name: "Phandalin map" })).toBe(screen.getByTestId("map-lightbox"))
    const image = screen.getByTestId("map-lightbox-image")
    expect(image).toHaveAttribute("src", SRC)
    expect(image).toHaveAttribute("referrerpolicy", "no-referrer")
  })

  it.each([
    { label: "the image", target: "map-lightbox-image" },
    { label: "the space around it", target: "map-lightbox" },
    { label: "the close button", target: "map-lightbox-close" },
  ])("closes on a click on $label, returning focus to the thumbnail", async ({ target }) => {
    const { trigger, lightbox } = await openLightbox()

    fireEvent.click(screen.getByTestId(target))

    await expectClosedTo(lightbox, trigger)
  })

  it("closes on Escape, returning focus to the thumbnail", async () => {
    const { trigger, lightbox } = await openLightbox()

    fireEvent.keyDown(lightbox, { key: "Escape" })

    await expectClosedTo(lightbox, trigger)
  })

  it("has no accessibility violations, closed or open", async () => {
    const { container } = renderLightbox()
    expect((await axe(container)).violations).toHaveLength(0)

    fireEvent.click(screen.getByTestId("map-enlarge"))
    expect((await axe(screen.getByTestId("map-lightbox"))).violations).toHaveLength(0)
  })
})
