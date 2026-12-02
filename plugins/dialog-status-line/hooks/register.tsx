import type { EngineInterface, Register, SessionContextUsage } from 'claude-code'

import { plainLines, styledLines } from './sgr'

// 20 braille cells, the first 20% of the window stretched over 15 of them,
// so the range where most work happens reads finely.
const WIDTH = 20
const LOW_PCT = 20
const LOW_CELLS = 15
const GLYPHS = [...'⣀⣄⣆⣇⣧⣷⣿']
const LEVELS = GLYPHS.length - 1
const EMPTY = '⣀'
const FULL = '⣿'
const HIGH_SLOPE = (WIDTH - LOW_CELLS) / (100 - LOW_PCT)
const A = (2 * LOW_CELLS) / LOW_PCT - HIGH_SLOPE
const B = HIGH_SLOPE / LOW_PCT - LOW_CELLS / (LOW_PCT * LOW_PCT)

function filledCells(percent: number): number {
  const p = Math.min(Math.max(percent, 0), 100)
  if (p >= 100) return WIDTH
  if (p < LOW_PCT) return A * p + B * p * p

  return LOW_CELLS + (p - LOW_PCT) * HIGH_SLOPE
}

function contextBar(percent: number): string {
  const x = filledCells(percent)
  const full = Math.floor(x)
  const partialRaw = Math.floor((x - full) * LEVELS)
  const partial = x > 0 && full === 0 && partialRaw === 0 ? 1 : partialRaw
  const filled = FULL.repeat(full)
  if (full >= WIDTH) return filled

  return filled + (GLYPHS[partial] ?? EMPTY) + EMPTY.repeat(WIDTH - 1 - full)
}

function contextColor(percent: number): string {
  if (percent >= 20) return 'redBright'
  if (percent >= 15) return 'yellow'
  if (percent >= 10) return 'yellowBright'

  return 'greenBright'
}

function tokenCount(n: number): string {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`

  return `${Math.round(n / 1000)}k`
}

function meterText({ percent, tokens, window }: SessionContextUsage & { percent: number }) {
  const fill = tokens === undefined ? '' : ` · ${tokenCount(tokens)}/${tokenCount(window)}`

  return `${percent}% ${contextBar(percent)}${fill}`
}

async function readContext($: EngineInterface) {
  const { context } = await $.session.usage()

  return context.percent === undefined ? undefined : { ...context, percent: context.percent }
}

export const register: Register = on => {
  // The status line's last output. The engine raises no event for it, only
  // the StatusLine drawing, and a render hook may not write $.state; after a
  // reload this is empty until the status line next draws.
  let statusLine: string | null = null

  on('ui.render', { component: 'StatusLine' }, ($, e, next) => {
    statusLine = e.props.text

    return next(e)
  })

  on('ui.render', { component: 'AskUserQuestion' }, async ($, e, next) => {
    const { Box, Text } = $.ui.resolve(e)
    const lines = statusLine === null ? [] : styledLines(statusLine)

    if (lines.length > 0) {
      return (
        <Box flexDirection="column">
          {lines.map((spans, row) => (
            <Box key={`status-line-${row}`}>
              <Text wrap="truncate-end">
                {spans.map(({ text, style }) => (
                  <Text {...style}>{text}</Text>
                ))}
              </Text>
            </Box>
          ))}
          {await next(e)}
        </Box>
      )
    }

    const context = await readContext($)
    if (context === undefined) return next(e)

    return (
      <Box flexDirection="column">
        <Box key="meter">
          <Text color="black" backgroundColor={contextColor(context.percent)}>
            {` ${meterText(context)} `}
          </Text>
        </Box>
        {await next(e)}
      </Box>
    )
  })

  on('tool.call', async ($, e, next) => {
    if (e.tool === 'AskUserQuestion' || e.tool_use_id === undefined) return next(e)

    const plain = statusLine === null ? [] : plainLines(statusLine)
    if (plain.length > 0) {
      $.ui.notice(e.tool_use_id, plain.join(' · '))

      return next(e)
    }

    const context = await readContext($)
    if (context !== undefined) $.ui.notice(e.tool_use_id, `Context ${meterText(context)}`)

    return next(e)
  })
}
