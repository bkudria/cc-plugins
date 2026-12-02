import { expect, test } from 'claude-code/testing'

const PLUGIN = 'dialog-context-meter'

const QUESTION = {
  plugin: PLUGIN,
  component: 'AskUserQuestion' as const,
  props: { tool: 'AskUserQuestion', questions: [] as unknown[] },
}

function usageAt(percent: number, tokens: number, window = 200_000) {
  return () => ({
    value: { startedAt: 0, context: { percent, tokens, window }, rateLimits: [] },
  })
}

test('the question dialog gets the meter, its own drawing kept', async ($, on) => {
  on('session.usage', usageAt(13, 26_800))

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...QUESTION, surface })

    const meter = await ui.find({ key: 'meter' })
    expect(meter?.text).toBe(' 13% ⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣷⣀⣀⣀⣀⣀⣀⣀ · 27k/200k ')
    await expect(ui.drawn()).resolves.toBeDefined()
    await ui.unmount()
  }
})

test('the meter changes color at the status line thresholds', async ($, on) => {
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

  for (const [percent, color] of cases) {
    current = percent
    const ui = await $.ui.mount({ ...QUESTION, surface: 'terminal' })

    const meter = await ui.find({ type: 'Text', text: /%/ })
    expect([percent, meter?.props.backgroundColor]).toEqual([percent, color])
    await ui.unmount()
  }
})

test('the bar follows the status line: 15 cells at 20%, full at 100%', async ($, on) => {
  const cases: [number, string][] = [
    [0, '⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀⣀'],
    [20, '⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣀⣀⣀⣀⣀'],
    [100, '⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿'],
  ]

  let current = 0
  on('session.usage', () => usageAt(current, 1000)())

  for (const [percent, bar] of cases) {
    current = percent
    const ui = await $.ui.mount({ ...QUESTION, surface: 'terminal' })

    expect((await ui.find({ key: 'meter' }))?.text).toContain(` ${percent}% ${bar} `)
    await ui.unmount()
  }
})

test('a million-token window reads as 1M', async ($, on) => {
  on('session.usage', usageAt(25, 250_000, 1_000_000))

  const ui = await $.ui.mount({ ...QUESTION, surface: 'terminal' })

  expect((await ui.find({ key: 'meter' }))?.text).toContain(' · 250k/1M ')
  await ui.unmount()
})

test('without a reading yet, the question dialog is left as the engine draws it', async ($, on) => {
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200_000 }, rateLimits: [] },
  }))

  const ui = await $.ui.mount({ ...QUESTION, surface: 'terminal' })

  expect(await ui.find({ key: 'meter' })).toBeUndefined()
  await ui.unmount()
})

test('a permission dialog gets the meter as a notice line', async ($, on) => {
  const notices: { tool_use_id: string; text: string | undefined }[] = []
  on('session.usage', usageAt(42, 84_000))
  on('ui.notice', (_, e) => {
    notices.push(e)

    return { value: undefined }
  })
  on('tool.call', () => ({ result: {} }))

  await $.tool.call({ tool: 'Bash', command: 'ls', tool_use_id: 'toolu_1' })

  expect(notices).toEqual([
    { tool_use_id: 'toolu_1', text: 'Context 42% ⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣆⣀⣀⣀ · 84k/200k' },
  ])
})

test('the question tool gets no notice, since its dialog draws the meter', async ($, on) => {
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
