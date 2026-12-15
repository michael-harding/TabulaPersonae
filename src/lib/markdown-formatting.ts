import { EditorSelection, type ChangeSpec, type EditorState, type Line, type SelectionRange, type StateCommand } from "@codemirror/state"
import { ensureSyntaxTree, syntaxTree } from "@codemirror/language"

type SyntaxNode = ReturnType<ReturnType<typeof syntaxTree>["resolveInner"]>

// A command can run before the background parse reaches the selection, and these notes are short
function treeOf(state: EditorState) {
  return ensureSyntaxTree(state, state.doc.length, 200) ?? syntaxTree(state)
}

/** The innermost node of this kind whose content, between its markers, holds the whole range. */
function enclosingNode(state: EditorState, range: SelectionRange, name: string): SyntaxNode | null {
  const tree = treeOf(state)
  for (const side of [1, -1] as const) {
    for (let node: SyntaxNode | null = tree.resolveInner(range.from, side); node != null; node = node.parent) {
      if (node.name !== name) continue
      const open = node.firstChild
      const close = node.lastChild
      if (open == null || close == null) continue
      const holdsContent = open.to <= range.from && range.to <= close.from
      const isWhole = node.from === range.from && node.to === range.to
      if (holdsContent || isWhole) return node
    }
  }
  return null
}

// Heading, quote and list markup at the start of a line, which inline formatting goes after
const BLOCK_PREFIX = /^\s*(?:#{1,6}\s+|>\s?|[-*+]\s+|\d+[.)]\s+)*/

function selectedLines(state: EditorState, range: SelectionRange): Line[] {
  const lines: Line[] = []
  const last = state.doc.lineAt(range.to).number
  for (let number = state.doc.lineAt(range.from).number; number <= last; number++) lines.push(state.doc.line(number))
  return lines
}

function toggleInline(marker: string, nodeName: string): StateCommand {
  return ({ state, dispatch }) => {
    const transaction = state.changeByRange((range) => {
      const existing = enclosingNode(state, range, nodeName)
      if (existing != null) {
        const open = existing.firstChild!
        const close = existing.lastChild!
        const changes = [
          { from: open.from, to: open.to },
          { from: close.from, to: close.to },
        ]
        const removed = state.changes(changes)
        return { changes, range: EditorSelection.range(removed.mapPos(range.anchor), removed.mapPos(range.head)) }
      }

      if (range.empty) {
        const word = state.wordAt(range.head)
        if (word == null) {
          return {
            changes: { from: range.head, insert: marker + marker },
            range: EditorSelection.cursor(range.head + marker.length),
          }
        }
        return {
          changes: [
            { from: word.from, insert: marker },
            { from: word.to, insert: marker },
          ],
          range: EditorSelection.cursor(range.head + marker.length),
        }
      }

      const segments: { from: number; to: number }[] = []
      for (const line of selectedLines(state, range)) {
        let from = Math.max(range.from, line.from + BLOCK_PREFIX.exec(line.text)![0].length)
        let to = Math.min(range.to, line.to)
        while (from < to && /\s/.test(state.doc.sliceString(from, from + 1))) from++
        while (to > from && /\s/.test(state.doc.sliceString(to - 1, to))) to--
        if (from < to) segments.push({ from, to })
      }
      if (segments.length === 0) return { range }
      const changes = segments.flatMap((segment) => [
        { from: segment.from, insert: marker },
        { from: segment.to, insert: marker },
      ])
      if (segments.length === 1) {
        const [segment] = segments
        return {
          changes,
          range: EditorSelection.range(segment.from + marker.length, segment.to + marker.length),
        }
      }
      const added = state.changes(changes)
      return { changes, range: EditorSelection.range(added.mapPos(range.from, -1), added.mapPos(range.to, 1)) }
    })
    dispatch(state.update(transaction, { scrollIntoView: true, userEvent: "input.format" }))
    return true
  }
}

export const toggleBold: StateCommand = toggleInline("**", "StrongEmphasis")
export const toggleItalic: StateCommand = toggleInline("*", "Emphasis")
export const toggleStrikethrough: StateCommand = toggleInline("~~", "Strikethrough")

/** Every line any selection touches, once each, leaving out blank ones unless all are blank. */
function linesToPrefix(state: EditorState): Line[] {
  const byNumber = new Map<number, Line>()
  for (const range of state.selection.ranges) {
    for (const line of selectedLines(state, range)) byNumber.set(line.number, line)
  }
  const lines = [...byNumber.values()].sort((a, b) => a.number - b.number)
  const filled = lines.filter((line) => line.text.trim() !== "")
  return filled.length > 0 ? filled : lines
}

function applyLineChanges(state: EditorState, dispatch: Parameters<StateCommand>[0]["dispatch"], specs: ChangeSpec[]) {
  const changes = state.changes(specs)
  // A caret at the start of a line moves past the markup put there
  dispatch(state.update({ changes, selection: state.selection.map(changes, 1), scrollIntoView: true, userEvent: "input.format" }))
  return true
}

const HEADING = /^(#{1,6})\s+/
const NEXT_HEADING_LEVEL = [1, 2, 3, 0, 0, 0, 0]

export const cycleHeading: StateCommand = ({ state, dispatch }) => {
  const lines = linesToPrefix(state)
  const level = NEXT_HEADING_LEVEL[HEADING.exec(lines[0].text)?.[1].length ?? 0]
  const insert = level === 0 ? "" : `${"#".repeat(level)} `
  return applyLineChanges(
    state,
    dispatch,
    lines.map((line) => ({ from: line.from, to: line.from + (HEADING.exec(line.text)?.[0].length ?? 0), insert }))
  )
}

const BULLET = /^(\s*)[-*+]\s+/
const NUMBERED = /^(\s*)\d+[.)]\s+/

function toggleList(own: RegExp, other: RegExp, markup: (index: number) => string): StateCommand {
  return ({ state, dispatch }) => {
    const lines = linesToPrefix(state)
    if (lines.every((line) => own.test(line.text))) {
      return applyLineChanges(
        state,
        dispatch,
        lines.map((line) => {
          const [whole, indent] = own.exec(line.text)!
          return { from: line.from + indent.length, to: line.from + whole.length }
        })
      )
    }
    return applyLineChanges(
      state,
      dispatch,
      lines.map((line, index) => {
        const match = own.exec(line.text) ?? other.exec(line.text)
        const indent = match?.[1] ?? /^\s*/.exec(line.text)![0]
        return { from: line.from + indent.length, to: line.from + (match?.[0].length ?? indent.length), insert: markup(index) }
      })
    )
  }
}

export const toggleBulletList: StateCommand = toggleList(BULLET, NUMBERED, () => "- ")
export const toggleNumberedList: StateCommand = toggleList(NUMBERED, BULLET, (index) => `${index + 1}. `)

const QUOTE = /^>\s?/

export const toggleQuote: StateCommand = ({ state, dispatch }) => {
  const lines = linesToPrefix(state)
  const quoted = lines.every((line) => QUOTE.test(line.text))
  return applyLineChanges(
    state,
    dispatch,
    lines.map((line) =>
      quoted ? { from: line.from, to: line.from + QUOTE.exec(line.text)![0].length } : { from: line.from, insert: "> " }
    )
  )
}

const URL_PLACEHOLDER = "url"

function insertLinkMarkup(prefix: string, nodeName: string, textPlaceholder: string): StateCommand {
  return ({ state, dispatch }) => {
    const transaction = state.changeByRange((range) => {
      const address = enclosingAddress(state, range, nodeName)
      if (address != null) {
        const start = address.from + address.insert.indexOf(URL_PLACEHOLDER)
        return address.insert === ""
          ? { range: EditorSelection.range(address.from, address.to) }
          : { changes: { from: address.from, insert: address.insert }, range: EditorSelection.range(start, start + URL_PLACEHOLDER.length) }
      }

      const text = range.empty ? textPlaceholder : state.sliceDoc(range.from, range.to)
      const insert = `${prefix}[${text}](${URL_PLACEHOLDER})`
      const textStart = range.from + prefix.length + 1
      const urlStart = textStart + text.length + 2
      return {
        changes: { from: range.from, to: range.to, insert },
        range: range.empty
          ? EditorSelection.range(textStart, textStart + text.length)
          : EditorSelection.range(urlStart, urlStart + URL_PLACEHOLDER.length),
      }
    })
    dispatch(state.update(transaction, { scrollIntoView: true, userEvent: "input.format" }))
    return true
  }
}

/**
 * Where the address goes in the link or image the range is in, null if it isn't in one: the address to select, or,
 * with `insert`, the markup to add for it. A reference link (`[text][ref]`) has its reference instead, and
 * text in brackets alone (`[text]`) is a link without one yet.
 */
function enclosingAddress(state: EditorState, range: SelectionRange, nodeName: string): { from: number; to: number; insert: string } | null {
  for (let node: SyntaxNode | null = treeOf(state).resolveInner(range.from, 1); node != null; node = node.parent) {
    if (node.name !== nodeName || node.from > range.from || range.to > node.to) continue
    const url = node.getChild("URL")
    if (url != null) return { from: url.from, to: url.to, insert: "" }
    const label = node.getChild("LinkLabel")
    if (label != null) return { from: label.from + 1, to: label.to - 1, insert: "" }
    const openParen = node.getChildren("LinkMark").find((mark) => state.sliceDoc(mark.from, mark.to) === "(")
    return openParen != null
      ? { from: openParen.to, to: openParen.to, insert: URL_PLACEHOLDER }
      : { from: node.to, to: node.to, insert: `(${URL_PLACEHOLDER})` }
  }
  return null
}

export const insertLink: StateCommand = insertLinkMarkup("", "Link", "link text")
export const insertImage: StateCommand = insertLinkMarkup("!", "Image", "image description")

const TABLE_HEADING = "Column 1"
const TABLE = `| ${TABLE_HEADING} | Column 2 |\n| --- | --- |\n|  |  |`

// A table runs on until a blank line, so it is kept apart from the text before and after it
export const insertTable: StateCommand = ({ state, dispatch }) => {
  const line = state.doc.lineAt(state.selection.main.to)
  const isBlank = line.text.trim() === ""
  const next = line.number < state.doc.lines ? state.doc.line(line.number + 1) : null
  const before = isBlank ? "" : "\n\n"
  const after = next != null && next.text.trim() !== "" ? "\n" : ""
  const from = isBlank ? line.from : line.to
  const headingStart = from + before.length + 2
  dispatch(
    state.update({
      changes: { from, to: line.to, insert: before + TABLE + after },
      selection: EditorSelection.range(headingStart, headingStart + TABLE_HEADING.length),
      scrollIntoView: true,
      userEvent: "input.format",
    })
  )
  return true
}
