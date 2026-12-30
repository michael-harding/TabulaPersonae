import { axe } from "vitest-axe"

import { CampaignSettingModule } from "@/components/campaign/campaign-setting-module"
import { updateCampaign } from "@/network/campaign-storage"
import { preloadMarkdownEditor } from "@/components/ui/markdown-editor"

import { screen, fireEvent, waitFor, setMarkdown } from "../../test-utils"
import { renderCampaignModule, testCampaign } from "./render-campaign-module"

beforeAll(() => preloadMarkdownEditor())

const renderModule = (overrides: Parameters<typeof testCampaign>[0] = {}, options: { readOnly?: boolean } = {}) =>
  renderCampaignModule(() => <CampaignSettingModule />, testCampaign(overrides), options)

describe("CampaignSettingModule", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("shows the setting as markdown", () => {
    renderModule({ setting: "The **Sword Coast**" })

    expect(screen.getByTestId("campaign-setting-module").querySelector("strong")).toHaveTextContent("Sword Coast")
  })

  it("gives the module an anchor for links to it", () => {
    renderModule()

    expect(screen.getByTestId("campaign-setting-module")).toHaveAttribute("id", "campaign-setting")
  })

  it("says when there is no setting yet", () => {
    renderModule()

    expect(screen.getByTestId("campaign-setting-module")).toHaveTextContent("No setting written yet.")
  })

  it("shows the highlight image above the title", () => {
    renderModule({ highlightImageUrl: "https://images.example.com/coast.png" })

    expect(screen.getByTestId("campaign-highlight-image")).toHaveAttribute("src", "https://images.example.com/coast.png")
    expect(screen.getByTestId("campaign-highlight-image-enlarge")).toHaveAccessibleName(`Enlarge ${testCampaign().name} highlight image`)
  })

  it("saves only the fields that changed", async () => {
    renderModule({ setting: "Old" })

    fireEvent.click(screen.getByTestId("campaign-setting-module-edit"))
    setMarkdown(screen.getByTestId("campaign-setting-input"), "New")
    fireEvent.click(screen.getByTestId("campaign-setting-module-save"))

    await waitFor(() => expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["setting"], value: "New" }], { isPublic: false }))
  })

  it("keeps another player's change to a field this form didn't change", async () => {
    const { receive } = renderModule({ setting: "Old" })

    fireEvent.click(screen.getByTestId("campaign-setting-module-edit"))
    receive(testCampaign({ setting: "Old", name: "Renamed elsewhere" }))
    setMarkdown(screen.getByTestId("campaign-setting-input"), "New")
    fireEvent.click(screen.getByTestId("campaign-setting-module-save"))

    await waitFor(() => expect(updateCampaign).toHaveBeenCalledWith("camp-1", [{ path: ["setting"], value: "New" }], { isPublic: false }))
  })

  it("needs a campaign name", () => {
    renderModule()

    fireEvent.click(screen.getByTestId("campaign-setting-module-edit"))
    fireEvent.input(screen.getByTestId("campaign-name-input"), { target: { value: " " } })
    fireEvent.click(screen.getByTestId("campaign-setting-module-save"))

    expect(screen.getByTestId("campaign-name-input")).toHaveAttribute("aria-invalid", "true")
    expect(updateCampaign).not.toHaveBeenCalled()
  })

  it("needs the image to be an https link", () => {
    renderModule()

    fireEvent.click(screen.getByTestId("campaign-setting-module-edit"))
    fireEvent.input(screen.getByTestId("campaign-highlight-image-url-input"), { target: { value: "http://example.com/a.png" } })
    fireEvent.click(screen.getByTestId("campaign-setting-module-save"))

    expect(screen.getByTestId("campaign-highlight-image-url-input")).toHaveAttribute("aria-invalid", "true")
  })

  it("can't be edited when read-only", () => {
    renderModule({}, { readOnly: true })

    expect(screen.queryByTestId("campaign-setting-module-edit")).not.toBeInTheDocument()
  })

  it("has no accessibility violations while editing", async () => {
    const { container } = renderModule({ setting: "Text" })
    fireEvent.click(screen.getByTestId("campaign-setting-module-edit"))

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })

  it("has no accessibility violations", async () => {
    const { container } = renderModule({ setting: "Text" })

    const results = await axe(container)
    expect(results.violations).toHaveLength(0)
  })
})
