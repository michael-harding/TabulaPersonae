import { preloadMarkdownEditor } from "@/components/ui/markdown-editor"
import { usePreloadMarkdownEditor } from "@/hooks/use-preload-markdown-editor"

import { render, cleanup } from "../test-utils"

vi.mock("@/components/ui/markdown-editor", () => ({ preloadMarkdownEditor: vi.fn(() => Promise.resolve()) }))

function Page() {
  usePreloadMarkdownEditor()
  return null
}

describe("usePreloadMarkdownEditor", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it("loads the editor once the page has rendered, not while it renders", () => {
    render(() => <Page />)
    expect(preloadMarkdownEditor).not.toHaveBeenCalled()

    vi.runAllTimers()

    expect(preloadMarkdownEditor).toHaveBeenCalledOnce()
  })

  it("doesn't load it for a page left first", () => {
    render(() => <Page />)
    cleanup()

    vi.runAllTimers()

    expect(preloadMarkdownEditor).not.toHaveBeenCalled()
  })
})
