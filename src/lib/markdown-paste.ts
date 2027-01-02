import { EditorView } from "@codemirror/view"

interface Marks {
  bold: boolean
  italic: boolean
  strike: boolean
}

type MarkName = keyof Marks

const MARK_ORDER: MarkName[] = ["bold", "italic", "strike"]
const MARKERS: Record<MarkName, string> = { bold: "**", italic: "*", strike: "~~" }
const NO_MARKS: Marks = { bold: false, italic: false, strike: false }

type Token =
  | { kind: "text"; text: string; marks: Marks }
  | { kind: "markdown"; text: string; marks: Marks }
  | { kind: "break" }
  | { kind: "link-start"; marks: Marks }
  | { kind: "link-end"; url: string }

type ListBlock = { kind: "list"; ordered: boolean; start: number; items: Block[][] }

type Block =
  | { kind: "paragraph"; tokens: Token[] }
  | { kind: "heading"; level: number; tokens: Token[] }
  | ListBlock
  | { kind: "quote"; blocks: Block[] }
  | { kind: "code"; text: string }
  | { kind: "rule" }
  | { kind: "table"; rows: Token[][][] }

/** A paragraph Word marks as a list item, with its bullet or number written out as text. */
interface WordListItem {
  list: string
  level: number
  ordered: boolean
  tokens: Token[]
}

const SKIPPED = new Set([
  "head",
  "script",
  "style",
  "noscript",
  "template",
  "svg",
  "math",
  "iframe",
  "object",
  "embed",
  "canvas",
  "video",
  "audio",
  "button",
  "input",
  "select",
  "textarea",
])

// The table elements are here for a table laid out with tables inside it, which is a layout, not data
const BLOCKS = new Set([
  "address",
  "article",
  "aside",
  "caption",
  "center",
  "dd",
  "details",
  "dialog",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "header",
  "hgroup",
  "li",
  "main",
  "nav",
  "p",
  "section",
  "summary",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
])

const CODE = new Set(["code", "kbd", "samp", "tt"])

function styleOf(element: Element): Map<string, string> {
  const style = new Map<string, string>()
  for (const declaration of (element.getAttribute("style") ?? "").split(";")) {
    const colon = declaration.indexOf(":")
    if (colon === -1) continue
    const value = declaration.slice(colon + 1).replace(/!important/i, "")
    style.set(declaration.slice(0, colon).trim().toLowerCase(), value.trim().toLowerCase())
  }
  return style
}

// A style on the element wins over its tag: Google Docs wraps all it copies in <b style="font-weight:normal">
function marksOf(element: Element, style: Map<string, string>, inherited: Marks): Marks {
  const tag = element.localName
  const marks = { ...inherited }
  if (tag === "b" || tag === "strong") marks.bold = true
  if (tag === "i" || tag === "em") marks.italic = true
  if (tag === "s" || tag === "strike" || tag === "del") marks.strike = true

  const weight = style.get("font-weight")
  if (weight != null) marks.bold = weight === "bold" || weight === "bolder" || Number(weight) >= 600
  const fontStyle = style.get("font-style")
  if (fontStyle != null) marks.italic = fontStyle === "italic" || fontStyle.startsWith("oblique")
  const decoration = style.get("text-decoration-line") ?? style.get("text-decoration")
  if (decoration != null && decoration.includes("line-through")) marks.strike = true
  return marks
}

/** Null when the address is not one of these kinds, or can't be read without a page to resolve it against. */
function safeUrl(raw: string | null, protocols: string[]): string | null {
  const url = (raw ?? "").trim()
  let protocol: string
  try {
    protocol = new URL(url).protocol
  } catch {
    // Not a whole address; URL.canParse would say so without throwing, but Safari 16 lacks it
    return null
  }
  if (!protocols.includes(protocol)) return null
  return url.replace(/[\s()<>|]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`)
}

function codeSpan(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length))
  const fence = "`".repeat(longest + 1)
  const padding = text.startsWith("`") || text.endsWith("`") ? " " : ""
  return `${fence}${padding}${text}${padding}${fence}`
}

function hasContent(tokens: Token[]): boolean {
  return tokens.some((token) => token.kind === "markdown" || (token.kind === "text" && token.text.trim() !== ""))
}

class BlockCollector {
  readonly blocks: Block[] = []
  private tokens: Token[] = []
  // Null unless the last block is a list of Word's list paragraphs, which the next one may continue
  private wordList: { id: string; levels: { level: number; list: ListBlock }[] } | null = null

  token(token: Token) {
    this.tokens.push(token)
  }

  flush() {
    const tokens = this.tokens
    this.tokens = []
    if (hasContent(tokens)) this.add({ kind: "paragraph", tokens })
  }

  add(block: Block) {
    this.flush()
    this.wordList = null
    this.blocks.push(block)
  }

  wordListItem(item: WordListItem) {
    if (!hasContent(item.tokens)) return
    this.flush()
    if (this.wordList == null || this.wordList.id !== item.list) {
      const list: ListBlock = { kind: "list", ordered: item.ordered, start: 1, items: [] }
      this.add(list)
      this.wordList = { id: item.list, levels: [{ level: item.level, list }] }
    }
    const levels = this.wordList.levels
    while (levels.length > 1 && item.level < levels[levels.length - 1].level) levels.pop()
    let current = levels[levels.length - 1]
    if (item.level > current.level) {
      const nested: ListBlock = { kind: "list", ordered: item.ordered, start: 1, items: [] }
      const parent = current.list.items.at(-1)
      if (parent == null) current.list.items.push([nested])
      else parent.push(nested)
      current = { level: item.level, list: nested }
      levels.push(current)
    }
    current.list.items.push([{ kind: "paragraph", tokens: item.tokens }])
  }
}

function blocksOf(nodes: Iterable<Node>, marks: Marks): Block[] {
  const collector = new BlockCollector()
  for (const node of nodes) walk(node, collector, marks)
  collector.flush()
  return collector.blocks
}

function flatten(blocks: Block[]): Token[] {
  const tokens: Token[] = []
  for (const block of blocks) {
    if (tokens.length > 0) tokens.push({ kind: "break" })
    switch (block.kind) {
      case "paragraph":
      case "heading":
        tokens.push(...block.tokens)
        break
      case "list":
        tokens.push(...flatten(block.items.flat()))
        break
      case "quote":
        tokens.push(...flatten(block.blocks))
        break
      case "code":
        tokens.push({ kind: "text", text: block.text, marks: NO_MARKS })
        break
      case "table":
        for (const cell of block.rows.flat()) tokens.push({ kind: "break" }, ...cell)
        break
      case "rule":
        break
    }
  }
  return tokens
}

function inlineTokensOf(element: Element, marks: Marks): Token[] {
  return flatten(blocksOf(element.childNodes, marks))
}

function listOf(element: Element, marks: Marks): ListBlock {
  const items: Block[][] = []
  for (const child of element.childNodes) {
    const tag = child.nodeType === Node.ELEMENT_NODE ? (child as Element).localName : ""
    if (tag === "li") {
      items.push(blocksOf(child.childNodes, marks))
    } else if (tag === "ul" || tag === "ol") {
      // Google Docs puts a nested list straight in its parent list, after the item it belongs under
      const nested = listOf(child as Element, marks)
      const previous = items.at(-1)
      if (previous == null) items.push([nested])
      else previous.push(nested)
    } else {
      const blocks = blocksOf([child], marks)
      if (blocks.length > 0) items.push(blocks)
    }
  }
  const start = Number.parseInt(element.getAttribute("start") ?? "", 10)
  return { kind: "list", ordered: element.localName === "ol", start: Number.isNaN(start) ? 1 : start, items }
}

function tableOf(table: Element, marks: Marks): Block {
  const rows = [...table.querySelectorAll("tr")].map((row) =>
    [...row.children].filter((cell) => cell.localName === "td" || cell.localName === "th").map((cell) => inlineTokensOf(cell, marks))
  )
  return { kind: "table", rows }
}

function isWordListMarker(element: Element): boolean {
  return styleOf(element).get("mso-list") === "ignore"
}

function wordListItemOf(element: Element, msoList: string, marks: Marks): WordListItem | null {
  const level = /level(\d+)/.exec(msoList)
  if (level == null) return null
  const marker = [...element.querySelectorAll("[style]")].find(isWordListMarker)?.textContent ?? ""
  return {
    list: /lfo(\d+)/.exec(msoList)?.[1] ?? msoList,
    level: Number(level[1]),
    ordered: /^\s*(\d+|[a-z]+)[.)]/i.test(marker),
    tokens: inlineTokensOf(element, marks),
  }
}

function walk(node: Node, into: BlockCollector, inherited: Marks) {
  if (node.nodeType === Node.TEXT_NODE) {
    into.token({ kind: "text", text: node.textContent ?? "", marks: inherited })
    return
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return

  const element = node as Element
  const tag = element.localName
  const style = styleOf(element)
  if (SKIPPED.has(tag) || style.get("display") === "none" || isWordListMarker(element)) return
  const marks = marksOf(element, style, inherited)
  const children = () => {
    for (const child of element.childNodes) walk(child, into, marks)
  }

  const heading = /^h([1-6])$/.exec(tag)
  if (heading != null) {
    into.add({ kind: "heading", level: Number(heading[1]), tokens: inlineTokensOf(element, marks) })
    return
  }

  switch (tag) {
    case "br":
      into.token({ kind: "break" })
      return
    case "img": {
      const url = safeUrl(element.getAttribute("src"), ["https:"])
      if (url == null) return
      const alt = (element.getAttribute("alt") ?? "").replace(/[\\[\]]/g, "\\$&")
      into.token({ kind: "markdown", text: `![${alt}](${url})`, marks })
      return
    }
    case "a": {
      const url = safeUrl(element.getAttribute("href"), ["http:", "https:", "mailto:"])
      if (url == null) return children()
      into.token({ kind: "link-start", marks })
      children()
      into.token({ kind: "link-end", url })
      return
    }
    case "ul":
    case "ol":
      into.add(listOf(element, marks))
      return
    case "blockquote":
      into.add({ kind: "quote", blocks: blocksOf(element.childNodes, marks) })
      return
    case "pre":
      into.add({ kind: "code", text: (element.textContent ?? "").replace(/\n$/, "") })
      return
    case "hr":
      into.add({ kind: "rule" })
      return
    case "table":
      if (element.querySelector("table") == null) {
        into.add(tableOf(element, marks))
        return
      }
      break
    case "p": {
      const msoList = style.get("mso-list")
      const item = msoList == null ? null : wordListItemOf(element, msoList, marks)
      if (item != null) {
        into.wordListItem(item)
        return
      }
      break
    }
  }

  if (CODE.has(tag)) {
    const text = (element.textContent ?? "").replace(/\s+/g, " ").trim()
    if (text !== "") into.token({ kind: "markdown", text: codeSpan(text), marks })
    return
  }

  if (BLOCKS.has(tag)) into.flush()
  children()
  if (BLOCKS.has(tag)) into.flush()
}

const WORD_CHARACTER = /^[\p{L}\p{N}]$/u

function escapeText(text: string): string {
  return text
    .replace(/[\\`*[\]~|]/g, "\\$&")
    // An underscore inside a word can't start or end emphasis. Safari before 16.4 has no lookbehind for this
    .replace(/_/g, (underscore, offset: number, whole: string) =>
      WORD_CHARACTER.test(whole.charAt(offset - 1)) && WORD_CHARACTER.test(whole.charAt(offset + 1)) ? underscore : "\\_"
    )
    .replace(/<(?=[A-Za-z/!?])/g, "\\<")
    .replace(/&(?=#?\w+;)/g, "\\&")
}

/** Escapes what would start a heading, quote, list, rule or setext heading at the start of a line. */
function escapeLineStart(line: string): string {
  if (/^(#{1,6}(\s|$)|>|[-+](\s|$)|[-=][-=\s]*$)/.test(line)) return `\\${line}`
  return line.replace(/^(\d{1,9})([.)])(?=\s|$)/, "$1\\$2")
}

function serializeInline(tokens: Token[], lineBreak: "\n" | " "): string {
  let out = ""
  const open: MarkName[] = []
  let afterSpace = true
  // Null outside a link; inside one, where its text starts and how many marks were open around it
  let link: { start: number; depth: number } | null = null

  // Markdown needs a closing marker straight after the text, so white space moves out past it
  const closeTo = (depth: number) => {
    if (open.length <= depth) return
    const trailing = /\s*$/.exec(out)?.[0] ?? ""
    out = out.slice(0, out.length - trailing.length)
    while (open.length > depth) out += MARKERS[open.pop()!]
    out += trailing
  }

  const closeUnwanted = (marks: Marks): MarkName[] => {
    let wanted = MARK_ORDER.filter((mark) => marks[mark])
    // A mark opened outside a link can't close inside it
    if (link != null) wanted = [...new Set([...open.slice(0, link.depth), ...wanted])]
    let kept = 0
    while (kept < open.length && wanted.includes(open[kept])) kept++
    closeTo(kept)
    return wanted
  }

  const write = (text: string, marks: Marks) => {
    for (const mark of closeUnwanted(marks)) {
      if (open.includes(mark)) continue
      out += MARKERS[mark]
      open.push(mark)
    }
    out += text
  }

  for (const token of tokens) {
    switch (token.kind) {
      case "text": {
        let text = token.text.replace(/\s+/g, " ")
        if (afterSpace) text = text.replace(/^ /, "")
        if (text === "") break
        if (text === " ") {
          out += text
        } else {
          if (text.startsWith(" ")) out += " "
          write(escapeText(text.trimStart()), token.marks)
        }
        afterSpace = text.endsWith(" ")
        break
      }
      case "markdown":
        write(token.text, token.marks)
        afterSpace = false
        break
      case "break":
        if (lineBreak === " " || link != null) {
          if (!afterSpace) out += " "
        } else {
          out = out.replace(/ +$/, "") + "\n"
        }
        afterSpace = true
        break
      case "link-start":
        if (link != null) break
        closeUnwanted(token.marks)
        link = { start: out.length, depth: open.length }
        out += "["
        break
      case "link-end": {
        if (link == null) break
        closeTo(link.depth)
        if (out.slice(link.start + 1).trim() === "") {
          out = out.slice(0, link.start)
        } else {
          const trailing = /\s*$/.exec(out)?.[0] ?? ""
          out = `${out.slice(0, out.length - trailing.length)}](${token.url})${trailing}`
        }
        link = null
        break
      }
    }
  }
  closeTo(0)
  return out.replace(/ +\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim()
}

function indent(text: string, width: number): string {
  return text
    .split("\n")
    .map((line, index) => (index === 0 || line === "" ? line : " ".repeat(width) + line))
    .join("\n")
}

function serializeBlocks(blocks: Block[], separator: string): string {
  return blocks
    .map(serializeBlock)
    .filter((text) => text !== "")
    .join(separator)
}

function serializeBlock(block: Block): string {
  switch (block.kind) {
    case "paragraph":
      return serializeInline(block.tokens, "\n").split("\n").map(escapeLineStart).join("\n")
    case "heading": {
      // A heading shows bold anyway
      const tokens = block.tokens.map((token) => ("marks" in token ? { ...token, marks: { ...token.marks, bold: false } } : token))
      const text = serializeInline(tokens, " ")
      return text === "" ? "" : `${"#".repeat(block.level)} ${text}`
    }
    case "list":
      return block.items
        .map((item) => serializeBlocks(item, "\n"))
        .filter((text) => text !== "")
        .map((text, index) => {
          const marker = block.ordered ? `${block.start + index}. ` : "- "
          return marker + indent(text, marker.length)
        })
        .join("\n")
    case "quote": {
      const text = serializeBlocks(block.blocks, "\n\n")
      if (text === "") return ""
      return text
        .split("\n")
        .map((line) => (line === "" ? ">" : `> ${line}`))
        .join("\n")
    }
    case "code": {
      if (block.text.trim() === "") return ""
      const longest = Math.max(2, ...(block.text.match(/`+/g) ?? []).map((run) => run.length))
      const fence = "`".repeat(longest + 1)
      return `${fence}\n${block.text}\n${fence}`
    }
    case "rule":
      return "---"
    case "table": {
      const rows = block.rows.map((row) => row.map((cell) => serializeInline(cell, " ")))
      const width = Math.max(0, ...rows.map((row) => row.length))
      if (width === 0) return ""
      const line = (cells: string[]) => `| ${Array.from({ length: width }, (_, index) => cells[index] ?? "").join(" | ")} |`
      const [header, ...body] = rows
      return [line(header), line(Array<string>(width).fill("---")), ...body.map(line)].join("\n")
    }
  }
}

function isFormatted(block: Block): boolean {
  if (block.kind !== "paragraph") return true
  return block.tokens.some(
    (token) =>
      token.kind === "markdown" ||
      token.kind === "link-start" ||
      (token.kind === "text" && token.text.trim() !== "" && MARK_ORDER.some((mark) => token.marks[mark]))
  )
}

/**
 * The Markdown for copied HTML, or null when it has no formatting its plain text lacks: that text is then
 * pasted as it is, so Markdown copied from a text editor isn't escaped.
 */
export function htmlToMarkdown(html: string): string | null {
  // DOMParser builds a document that is never shown: its scripts don't run and its images don't load,
  // so this is not the HTML injection CONSTITUTION.md §10.2 forbids
  const parsed = new DOMParser().parseFromString(html, "text/html")
  const blocks = blocksOf(parsed.body.childNodes, NO_MARKS)
  if (!blocks.some(isFormatted)) return null
  const markdown = serializeBlocks(blocks, "\n\n")
  return markdown === "" ? null : markdown
}

/** Pastes formatted text, as from a document or web page, as Markdown. Ctrl+Shift+V pastes only its text. */
export const pasteFormattedText = EditorView.domEventHandlers({
  paste(event, view) {
    const markdown = htmlToMarkdown(event.clipboardData?.getData("text/html") ?? "")
    if (markdown == null) return false
    event.preventDefault()
    view.dispatch({ ...view.state.replaceSelection(markdown), scrollIntoView: true, userEvent: "input.paste" })
    return true
  },
})
