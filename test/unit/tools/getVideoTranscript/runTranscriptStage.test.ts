import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { failure, success } from '#src/result/index'
import { runTranscriptStage } from '#src/tools/getVideoTranscript/runTranscriptStage'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { runTranscriptStageSuite } from '#test/cases/unit/tools/getVideoTranscript/runTranscriptStage'

const cases = runTranscriptStageSuite.cases

vi.mock('#src/logging/index', () => ({ logger: { debug: vi.fn() } }))

const cause = new Error('private stage failure')
const reason = { message: 'private cancellation reason' }
const listFailure = failure(EN.TRANSCRIPT_LIST_FAILED, { cause })
const logs = vi.mocked(logger.debug)
let now: number

beforeEach(() => {
  logs.mockClear()
  now = 100
  vi.spyOn(performance, 'now').mockImplementation(() => now)
})

afterEach(() => {
  vi.restoreAllMocks()
})

/**
 * Checks the start and completion events for a stage.
 *
 * @param stage - Expected stage name.
 * @param outcome - Expected completion outcome.
 * @returns No value.
 * @throws Fails if events, timing, or outcome differ.
 */
const expectStageLogs = (stage: string, outcome: 'success' | 'failure' | 'cancelled') => {
  expect(logs.mock.calls).toStrictEqual([
    ['transcript.stage.started', { params: { stage } }],
    ['transcript.stage.completed', { params: { stage }, outcome, durationMs: 25 }],
  ])
}

describe('runTranscriptStage', () => {
  it.each(
    caseRows(cases.result, {
      success: { stage: 'prepare', result: success('/private/binary'), outcome: 'success' },
      failure: { stage: 'list', result: listFailure, outcome: 'failure' },
    } as const),
  )('$name', async ({ data }) => {
    const run = vi.fn(() => {
      expect(logs.mock.calls).toStrictEqual([
        ['transcript.stage.started', { params: { stage: data.stage } }],
      ])
      now = 125
      return Promise.resolve(data.result)
    })

    await expect(runTranscriptStage(data.stage, new AbortController().signal, run)).resolves.toBe(
      data.result,
    )
    expect(run).toHaveBeenCalledTimes(1)
    expectStageLogs(data.stage, data.outcome)
  })

  it.each(
    caseRows(cases.exception, {
      /**
       * Simulates a synchronous stage exception.
       *
       * @returns Never returns normally.
       * @throws Throws the fixture's cause.
       */
      synchronous: () => {
        throw cause
      },
      /**
       * Simulates asynchronous stage failure.
       *
       * @returns A promise rejecting with the fixture's cause.
       * @throws Rejects with that cause.
       */
      rejected: () => Promise.reject(cause),
    }),
  )('$name', async ({ data }) => {
    const result = runTranscriptStage('download', new AbortController().signal, () => {
      now = 125
      return data()
    })

    await expect(result).rejects.toBe(cause)
    expectStageLogs('download', 'failure')
  })

  it(caseTitle(cases.abortedBeforeStart), async () => {
    const run = vi.fn(() => Promise.resolve(success('unused')))
    await expect(runTranscriptStage('prepare', AbortSignal.abort(reason), run)).rejects.toBe(reason)
    expect(run).not.toHaveBeenCalled()
    expect(logs).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.abortedDuringStage, {
      /**
       * Simulates successful work completing after cancellation.
       *
       * @returns A success result with fixture subtitle text.
       */
      success: () => success('private subtitle text'),
      /**
       * Simulates a classified failure completing after cancellation.
       *
       * @returns A failed result containing the fixture's cause.
       */
      failure: () => failure(EN.TRANSCRIPT_WEBVTT_INVALID, { cause }),
      /**
       * Simulates an exception during work that has been cancelled.
       *
       * @returns Never returns normally.
       * @throws Throws the fixture's cause.
       */
      rejected: () => {
        throw cause
      },
    }),
  )('$name', async ({ data }) => {
    const controller = new AbortController()
    const result = runTranscriptStage('download', controller.signal, async () => {
      await Promise.resolve()
      return data()
    })

    expect(logs.mock.calls).toStrictEqual([
      ['transcript.stage.started', { params: { stage: 'download' } }],
    ])
    now = 125
    controller.abort(reason)

    await expect(result).rejects.toBe(reason)
    expectStageLogs('download', 'cancelled')
  })
})
