export type SpanStyle = {
  color?: string
  backgroundColor?: string
  bold?: boolean
  dimColor?: boolean
  italic?: boolean
  underline?: boolean
  inverse?: boolean
  strikethrough?: boolean
}

export type Span = { text: string; style: SpanStyle }

const NAMES = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white']
const CUBE = [0, 95, 135, 175, 215, 255]

// SGR runs; OSC sequences (an OSC 8 link) and any other escape are dropped.
const ESCAPE = /\x1b\[([0-9;]*)m|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b\[[0-9;?]*[A-Za-z]|\x1b./g

// Powerline separators and caps, which read as stray glyphs without color.
const POWERLINE = /[-]/g

function hex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map(n => n.toString(16).padStart(2, '0')).join('')}`
}

function named(index: number, isBright: boolean): string | undefined {
  const name = NAMES[index]

  return name === undefined ? undefined : isBright ? `${name}Bright` : name
}

function palette256(n: number): string | undefined {
  if (n < 8) return named(n, false)
  if (n < 16) return named(n - 8, true)
  if (n < 232) {
    const i = n - 16
    const level = (k: number) => CUBE[k] ?? 0

    return hex(level(Math.floor(i / 36)), level(Math.floor(i / 6) % 6), level(i % 6))
  }
  if (n < 256) {
    const gray = 8 + 10 * (n - 232)

    return hex(gray, gray, gray)
  }

  return undefined
}

// Reads an extended color (`5;n` or `2;r;g;b`) at codes[at], returning the
// color and how many codes it took.
function extendedColor(codes: number[], at: number): [string | undefined, number] {
  const kind = codes[at]
  if (kind === 5) return [palette256(codes[at + 1] ?? -1), 2]
  if (kind === 2) {
    const [r = 0, g = 0, b = 0] = codes.slice(at + 1, at + 4)

    return [hex(r, g, b), 4]
  }

  return [undefined, 0]
}

function applySgr(style: SpanStyle, params: string): SpanStyle {
  const codes = params === '' ? [0] : params.split(';').map(p => (p === '' ? 0 : Number(p)))
  let next: SpanStyle = { ...style }

  for (let i = 0; i < codes.length; i++) {
    const code = codes[i] ?? 0

    if (code === 0) next = {}
    else if (code === 1) next.bold = true
    else if (code === 2) next.dimColor = true
    else if (code === 3) next.italic = true
    else if (code === 4) next.underline = true
    else if (code === 7) next.inverse = true
    else if (code === 9) next.strikethrough = true
    else if (code === 22) {
      delete next.bold
      delete next.dimColor
    } else if (code === 23) delete next.italic
    else if (code === 24) delete next.underline
    else if (code === 27) delete next.inverse
    else if (code === 29) delete next.strikethrough
    else if (code >= 30 && code <= 37) next.color = named(code - 30, false)
    else if (code >= 90 && code <= 97) next.color = named(code - 90, true)
    else if (code === 39) delete next.color
    else if (code >= 40 && code <= 47) next.backgroundColor = named(code - 40, false)
    else if (code >= 100 && code <= 107) next.backgroundColor = named(code - 100, true)
    else if (code === 49) delete next.backgroundColor
    else if (code === 38 || code === 48) {
      const [color, taken] = extendedColor(codes, i + 1)
      if (color !== undefined) {
        if (code === 38) next.color = color
        else next.backgroundColor = color
      }
      i += taken
    }
  }

  for (const key of Object.keys(next) as (keyof SpanStyle)[]) {
    if (next[key] === undefined) delete next[key]
  }

  return next
}

function isSameStyle(a: SpanStyle, b: SpanStyle): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof SpanStyle>

  return [...keys].every(key => a[key] === b[key])
}

function lines(text: string): string[] {
  return text.replace(/\n+$/, '').split('\n')
}

function styledLine(line: string, initial: SpanStyle): [Span[], SpanStyle] {
  const spans: Span[] = []
  let style = initial
  let at = 0

  const push = (text: string) => {
    if (text === '') return
    const last = spans[spans.length - 1]
    if (last !== undefined && isSameStyle(last.style, style)) last.text += text
    else spans.push({ text, style })
  }

  for (const match of line.matchAll(ESCAPE)) {
    push(line.slice(at, match.index))
    if (match[1] !== undefined) style = applySgr(style, match[1])
    at = match.index + match[0].length
  }
  push(line.slice(at))

  return [spans, style]
}

// The status line as rows of styled spans, one row a line; a line with no
// visible text is left out.
export function styledLines(text: string): Span[][] {
  const rows: Span[][] = []
  let style: SpanStyle = {}

  for (const line of lines(text)) {
    const [spans, after] = styledLine(line, style)
    style = after
    if (spans.some(span => span.text.trim() !== '')) rows.push(spans)
  }

  return rows
}

// The status line as plain lines: no escapes, no powerline glyphs, runs of
// spaces (no-break ones included) folded to one.
export function plainLines(text: string): string[] {
  return lines(text)
    .map(line =>
      line
        .replace(ESCAPE, '')
        .replace(POWERLINE, ' ')
        .replace(/[\s\xa0]+/g, ' ')
        .trim(),
    )
    .filter(line => line !== '')
}
