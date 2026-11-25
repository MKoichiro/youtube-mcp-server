import { writeFileSync } from 'node:fs'
import { PassThrough, Readable } from 'node:stream'

import { describe, expect, it, vi } from 'vitest'

import type { ChannelChoice } from '#src/auth/channelSelection/buildChannelChoices'
import {
  chooseChannelInTerminal,
  quoteChannelField,
  writeAuthTerminal,
} from '#src/cli/authTerminal'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { authTerminalSuite } from '#test/cases/unit/cli/authTerminal'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

vi.mock('node:fs', () => ({ writeFileSync: vi.fn() }))

const cases = authTerminalSuite.cases
const choices = [
  { channelId: 'id-a', displayName: 'Same', isActive: true },
  { channelId: 'id-\u202eb', displayName: 'Same', isActive: false },
  { channelId: 'id-c', displayName: null, isActive: false },
] as const satisfies readonly ChannelChoice[]

describe('authTerminal', () => {
  it(caseTitle(cases.output), () => {
    writeAuthTerminal('example text\n')
    expect(writeFileSync).toHaveBeenCalledWith(process.stderr.fd, 'example text\n')

    const problem = new Error('output failure')
    vi.mocked(writeFileSync).mockImplementationOnce(() => {
      throw problem
    })
    expect(() => writeAuthTerminal('another line\n')).toThrow(problem)
  })

  it(caseTitle(cases.quotedField), () => {
    const value = '日本語 "a"\\b\x1b[31m\r\n\t\u007f\u0085\u2028\u2029\u202e\u2069'
    const quoted = quoteChannelField(value)
    expect(quoted).not.toMatch(/[\p{Cc}\p{Zl}\p{Zp}\p{Bidi_Control}]/u)
    expect(JSON.parse(quoted)).toBe(value)
  })

  it(caseTitle(cases.menu), async () => {
    const write = vi.fn<(text: string) => void>()
    const result = await chooseChannelInTerminal(
      choices,
      new AbortController().signal,
      Readable.from(['2\r\n']),
      write,
    )
    expect(write).toHaveBeenCalledExactlyOnceWith(
      '1. "Same" ["id-a"] [active]\n' +
        '2. "Same" ["id-\\u202eb"]\n' +
        '3. (name unavailable) ["id-c"]\n' +
        'Select a channel (1-3): ',
    )
    expect(result).toStrictEqual(success(choices[1].channelId))
  })

  it(caseTitle(cases.retry), async () => {
    const write = vi.fn<(text: string) => void>()
    const invalid = ['0', '4', '1.5', '1e0', '-1', '', 'invalid']
    const input = Readable.from([invalid.join('\n') + '\n 3 '])
    const result = await chooseChannelInTerminal(
      choices,
      new AbortController().signal,
      input,
      write,
    )
    expect(result).toStrictEqual(success('id-c'))
    expect(write.mock.calls.slice(1)).toStrictEqual(
      invalid.map(() => ['Invalid selection. Select a channel (1-3): ']),
    )
  })

  it.each(
    caseRows(cases.stopped, {
      before: 'before',
      prompt: 'prompt',
      waiting: 'waiting',
      buffered: 'buffered',
      end: 'end',
      closed: 'closed',
      destroyed: 'destroyed',
    } as const),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const input = new PassThrough()
    const write = vi.fn<(text: string) => void>((text) => {
      if (data === 'prompt' || (data === 'buffered' && text.startsWith('Invalid selection.'))) {
        controller.abort()
      }
    })
    if (data === 'before') {
      controller.abort()
    }
    if (data === 'destroyed') {
      input.destroy()
    }
    const result = chooseChannelInTerminal(choices, controller.signal, input, write)
    if (data === 'waiting') {
      controller.abort()
    } else if (data === 'end') {
      input.end()
    } else if (data === 'closed') {
      input.destroy()
    } else if (data === 'buffered') {
      input.end('0\n1\n')
    }

    expectAuthFailure(await result, EN.AUTH_CHANNEL_SELECTION_ABORTED, 3230)
    expect(write).toHaveBeenCalledTimes(
      data === 'before' || data === 'destroyed' ? 0 : data === 'buffered' ? 2 : 1,
    )
    expect(input.listenerCount('close')).toBe(0)
    input.destroy()
  })

  it.each(caseRows(cases.failed, { input: 'input', output: 'output' } as const))(
    '$name',
    async ({ data }) => {
      const input = new PassThrough()
      const problem = new Error('terminal failure')
      const result = chooseChannelInTerminal(choices, new AbortController().signal, input, () => {
        if (data === 'output') {
          throw problem
        }
      })
      if (data === 'input') {
        input.destroy(problem)
      }
      await expect(result).rejects.toBe(problem)
      expect(input.listenerCount('close')).toBe(0)
      input.destroy()
    },
  )

  it(caseTitle(cases.emptyChoices), async () => {
    const input = new PassThrough()
    const write = vi.fn<(text: string) => void>()
    await expect(
      chooseChannelInTerminal([], new AbortController().signal, input, write),
    ).rejects.toThrow(RangeError)
    expect(write).not.toHaveBeenCalled()
    input.destroy()
  })
})
