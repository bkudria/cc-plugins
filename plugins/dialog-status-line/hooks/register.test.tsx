import { expect, test } from 'claude-code/testing'
import type { Engine, FoundElement } from 'claude-code/testing'

const PLUGIN = 'dialog-status-line'

const QUESTION = {
  plugin: PLUGIN,
  component: 'AskUserQuestion' as const,
  props: { tool: 'AskUserQuestion', questions: [] as unknown[] },
}

const ESC = '\x1b'
const POWERLINE_ARROW = ''
const NBSP = '\xa0'

// The shape a powerline status line prints: truecolor segments joined by
// arrow glyphs, padded with no-break spaces.
const POWERLINE =
  `${ESC}[0m${ESC}[38;2;0;0;0m${ESC}[48;2;252;233;79m${NBSP}13%${NBSP}⣿⣷⣀${NBSP}${ESC}[49m${ESC}[39m` +
  `${ESC}[38;2;252;233;79m${ESC}[48;2;138;226;52m${POWERLINE_ARROW}${ESC}[39m${ESC}[49m` +
  `${ESC}[38;2;0;0;0m${ESC}[48;2;138;226;52m${NBSP}Opus${NBSP}5.5${NBSP}${ESC}[49m${ESC}[39m` +
  `${ESC}[38;2;138;226;52m${POWERLINE_ARROW}${ESC}[39m\n`

function usageAt(percent: number, tokens: number, window = 200_000) {
  return () => ({
    value: { startedAt: 0, context: { percent, tokens, window }, rateLimits: [] },
  })
}

async function drawStatusLine($: Engine, text: string | null) {
  const ui = await $.ui.mount({
    plugin: PLUGIN,
    surface: 'terminal',
    component: 'StatusLine',
    props: { text, isManaged: false, isWorking: false, maxRows: 1, columns: 120 },
  })
  await ui.drawn()
  await ui.unmount()
}

async function spans(ui: { findAll: (q: { type: string }) => Promise<FoundElement[]> }) {
  const texts = await ui.findAll({ type: 'Text' })

  return texts
    .filter(t => t.children.every(c => typeof c === 'string'))
    .map(t => ({ text: t.text, ...t.props }))
}

test('the question dialog shows the status line, colors and all', async ($, on) => {
  on('session.usage', usageAt(13, 26_800))
  await drawStatusLine($, POWERLINE)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...QUESTION, surface })

    expect(await ui.find({ key: 'meter' })).toBeUndefined()
    expect(await spans(ui)).toEqual([
      { text: `${NBSP}13%${NBSP}⣿⣷⣀${NBSP}`, color: '#000000', backgroundColor: '#fce94f' },
      { text: POWERLINE_ARROW, color: '#fce94f', backgroundColor: '#8ae234' },
      { text: `${NBSP}Opus${NBSP}5.5${NBSP}`, color: '#000000', backgroundColor: '#8ae234' },
      { text: POWERLINE_ARROW, color: '#8ae234' },
    ])
    await expect(ui.drawn()).resolves.toBeDefined()
    await ui.unmount()
  }
})

test('named, bright, 256-color and bold styles carry over', async ($, on) => {
  on('session.usage', usageAt(13, 26_800))
  await drawStatusLine(
    $,
    `${ESC}[31mred${ESC}[0m ${ESC}[1;92mok${ESC}[22m${ESC}[39m ${ESC}[38;5;208morange${ESC}[0m ${ESC}[48;5;244mgray${ESC}[0m`,
  )

  const ui = await $.ui.mount({ ...QUESTION, surface: 'terminal' })

  expect(await spans(ui)).toEqual([
    { text: 'red', color: 'red' },
    { text: ' ' },
    { text: 'ok', color: 'greenBright', bold: true },
    { text: ' ' },
    { text: 'orange', color: '#ff8700' },
    { text: ' ' },
    { text: 'gray', backgroundColor: '#808080' },
  ])
  await ui.unmount()
})

test('each line of a multi-line status line is its own row', async ($, on) => {
  on('session.usage', usageAt(13, 26_800))
  await drawStatusLine($, 'first\nsecond\n')

  const ui = await $.ui.mount({ ...QUESTION, surface: 'terminal' })

  expect((await ui.find({ key: 'status-line-0' }))?.text).toBe('first')
  expect((await ui.find({ key: 'status-line-1' }))?.text).toBe('second')
  expect(await ui.find({ key: 'status-line-2' })).toBeUndefined()
  await ui.unmount()
})

test('a permission dialog gets the status line as plain text', async ($, on) => {
  const notices: { tool_use_id: string; text: string | undefined }[] = []
  on('session.usage', usageAt(13, 26_800))
  on('ui.notice', (_, e) => {
    notices.push(e)

    return { value: undefined }
  })
  on('tool.call', () => ({ result: {} }))
  await drawStatusLine($, POWERLINE)

  await $.tool.call({ tool: 'Bash', command: 'ls', tool_use_id: 'toolu_1' })

  expect(notices).toEqual([{ tool_use_id: 'toolu_1', text: '13% ⣿⣷⣀ Opus 5.5' }])
})

test('without status line text, the question dialog falls back to the meter', async ($, on) => {
  on('session.usage', usageAt(13, 26_800))
  await drawStatusLine($, POWERLINE)
  await drawStatusLine($, null)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...QUESTION, surface })

    const meter = await ui.find({ key: 'meter' })
    expect(meter?.text).toBe(' 13% ⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣷⣀⣀⣀⣀⣀⣀⣀ · 27k/200k ')
    await expect(ui.drawn()).resolves.toBeDefined()
    await ui.unmount()
  }
})

test('the meter changes color at 10, 15 and 20 percent', async ($, on) => {
  const cases: [number, string][] = [
    [0, 'greenBright'],
    [9, 'greenBright'],
    [10, 'yellowBright'],
    [15, 'yellow'],
    [20, 'redBright'],
    [100, 'redBright'],
  ]

  let current = 0
  on('session.usage', () => usageAt(current, 1000)())
  await drawStatusLine($, null)

  for (const [percent, color] of cases) {
    current = percent
    const ui = await $.ui.mount({ ...QUESTION, surface: 'terminal' })

    const meter = await ui.find({ type: 'Text', text: /%/ })
    expect([percent, meter?.props.backgroundColor]).toEqual([percent, color])
    await ui.unmount()
  }
})

test('the meter bar fills 15 cells at 20% and all 20 at 100%', async ($, on) => {
  const cases: [number, string][] = [
    [0, '⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀'],
    [20, '⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣀⣀⣀⣀⣀'],
    [100, '⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿'],
  ]

  let current = 0
  on('session.usage', () => usageAt(current, 1000)())
  await drawStatusLine($, null)

  for (const [percent, bar] of cases) {
    current = percent
    const ui = await $.ui.mount({ ...QUESTION, surface: 'terminal' })

    expect((await ui.find({ key: 'meter' }))?.text).toContain(` ${percent}% ${bar} `)
    await ui.unmount()
  }
})

test('a million-token window reads as 1M', async ($, on) => {
  on('session.usage', usageAt(25, 250_000, 1_000_000))
  await drawStatusLine($, null)

  const ui = await $.ui.mount({ ...QUESTION, surface: 'terminal' })

  expect((await ui.find({ key: 'meter' }))?.text).toContain(' · 250k/1M ')
  await ui.unmount()
})

test('with neither status line text nor a reading, the question dialog is the engine\'s alone', async ($, on) => {
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200_000 }, rateLimits: [] },
  }))
  await drawStatusLine($, null)

  const ui = await $.ui.mount({ ...QUESTION, surface: 'terminal' })

  expect(await ui.find({ key: 'meter' })).toBeUndefined()
  expect(await ui.find({ key: 'status-line-0' })).toBeUndefined()
  await ui.unmount()
})

test('without status line text, a permission dialog gets the meter as a notice', async ($, on) => {
  const notices: { tool_use_id: string; text: string | undefined }[] = []
  on('session.usage', usageAt(42, 84_000))
  on('ui.notice', (_, e) => {
    notices.push(e)

    return { value: undefined }
  })
  on('tool.call', () => ({ result: {} }))
  await drawStatusLine($, null)

  await $.tool.call({ tool: 'Bash', command: 'ls', tool_use_id: 'toolu_1' })

  expect(notices).toEqual([
    { tool_use_id: 'toolu_1', text: 'Context 42% ⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣆⣀⣀⣀ · 84k/200k' },
  ])
})

test('the question tool gets no notice, since its dialog draws the line', async ($, on) => {
  const notices: unknown[] = []
  on('session.usage', usageAt(42, 84_000))
  on('ui.notice', (_, e) => {
    notices.push(e)

    return { value: undefined }
  })
  on('tool.call', () => ({ result: {} }))

  await $.tool.call({ tool: 'AskUserQuestion', questions: [], tool_use_id: 'toolu_2' })

  expect(notices).toEqual([])
})
