import type { GoogleGenAI } from '@google/genai'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { buildAnalysisRequest } from '#src/gemini/buildAnalysisRequest'
import { createGeminiVideoAnalyzer } from '#src/gemini/createGeminiVideoAnalyzer'
import { logger } from '#src/logging/index'
import type { VideoAnalysisRequest } from '#src/videoAnalysis'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createGeminiVideoAnalyzerSuite } from '#test/cases/unit/gemini/createGeminiVideoAnalyzer'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/logging/index', () => ({ logger: { debug: vi.fn(), info: vi.fn() } }))

const cases = createGeminiVideoAnalyzerSuite.cases
const request: VideoAnalysisRequest = {
  videoId: YTF.VIDEO_ID.DEFAULT,
  range: { startSeconds: 0, endSeconds: 900 },
  question: 'When does the architecture diagram appear?',
  model: 'gemini-3.5-flash-lite',
}
const answer = { answer: 'At about 12:40.', evidence: [] }

beforeEach(() => {
  vi.clearAllMocks()
})

/**
 * Creates an analyzer whose client resolves interactions.create with the given implementation.
 *
 * @param create - Stands in for interactions.create and receives its arguments.
 * @returns The analyzer and the mock, for inspecting the arguments.
 */
const analyzerWith = (create: (...args: unknown[]) => Promise<unknown>) => {
  const mock = vi.fn(create)
  const client = { interactions: { create: mock } } as unknown as GoogleGenAI
  return { analyzer: createGeminiVideoAnalyzer(client), create: mock }
}

/**
 * Returns the fields of the only gemini.analysis.completed record.
 *
 * @returns The fields passed to logger.info.
 * @throws If the completion log was not recorded exactly once.
 */
const completionFields = () => {
  const calls = vi
    .mocked(logger.info)
    .mock.calls.filter(([event]) => event === 'gemini.analysis.completed')
  expect(calls).toHaveLength(1)
  return calls[0]?.[1]
}

describe('createGeminiVideoAnalyzer', () => {
  it(caseTitle(cases.requestOptions), async () => {
    const { analyzer, create } = analyzerWith(() =>
      Promise.resolve({ status: 'completed', output_text: JSON.stringify(answer) }),
    )
    const signal = new AbortController().signal

    await analyzer.analyze(request, signal)

    expect(create).toHaveBeenCalledTimes(1)
    expect(create.mock.calls[0]?.[0]).toStrictEqual(buildAnalysisRequest(request))
    const options = create.mock.calls[0]?.[1]
    expect(options).toStrictEqual({ signal, maxRetries: 0 })
    expect((options as { signal: unknown }).signal).toBe(signal)
  })

  it(caseTitle(cases.abortedAfterResponse), async () => {
    const controller = new AbortController()
    const reason = new Error('The analysis deadline expired.')
    const { analyzer } = analyzerWith(() => {
      controller.abort(reason)
      return Promise.resolve({
        status: 'completed',
        output_text: JSON.stringify(answer),
        usage: { total_input_tokens: 95, total_output_tokens: 12 },
      })
    })

    await expect(analyzer.analyze(request, controller.signal)).rejects.toBe(reason)
    expect(completionFields()).toStrictEqual({
      outcome: 'cancelled',
      durationMs: expect.any(Number) as unknown,
      params: {
        interactionStatus: 'completed',
        totalInputTokens: 95,
        inputTokensByModality: undefined,
        totalOutputTokens: 12,
        totalThoughtTokens: undefined,
        totalCachedTokens: undefined,
        totalToolUseTokens: undefined,
      },
    })
  })

  it.each(
    caseRows(cases.loggedStatus, {
      text: { status: 'status-canary: the answer is at 12:40.' },
      absent: {},
    }),
  )('$name', async ({ data }) => {
    const { analyzer } = analyzerWith(() =>
      Promise.resolve({ ...data, output_text: JSON.stringify(answer) }),
    )

    const error = expectFailureResult(await analyzer.analyze(request, new AbortController().signal))

    expect(error.code).toBe(3409)
    expect(completionFields()).toStrictEqual({
      outcome: 'failure',
      durationMs: expect.any(Number) as unknown,
      params: { interactionStatus: 'unrecognized' },
    })
    expect(JSON.stringify(vi.mocked(logger.info).mock.calls)).not.toContain('status-canary')
  })
})
