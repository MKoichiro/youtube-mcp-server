import type { ServerResponse } from 'node:http'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ErrorName } from '#src/errors/index'
import { createGeminiClient } from '#src/gemini/createGeminiClient'
import { createGeminiVideoAnalyzer } from '#src/gemini/createGeminiVideoAnalyzer'
import { logger } from '#src/logging/index'
import type { VideoAnalysisRequest } from '#src/videoAnalysis'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createGeminiVideoAnalyzerSuite } from '#test/cases/integration/gemini/createGeminiVideoAnalyzer'
import {
  createGeminiHttpServer,
  type GeminiHttpServer,
  respondJson,
} from '#test/fixtures/geminiHttpServer'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/logging/index', () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn() },
}))

const cases = createGeminiVideoAnalyzerSuite.cases
const fixtures: GeminiHttpServer[] = []
const API_KEY = 'test-gemini-key'
const request: VideoAnalysisRequest = {
  videoId: YTF.VIDEO_ID.DEFAULT,
  range: { startSeconds: 600, endSeconds: 1500 },
  question: 'question-canary: when does the architecture diagram appear?',
  model: 'gemini-3.5-flash-lite',
}
// The answer as Gemini returns it, and the same answer after parsing.
const answer = {
  answer: 'answer-canary: at about 12:40.',
  evidence: [{ startTime: '12:40', endTime: '13:15', description: 'description-canary' }],
}
const parsedAnswer = {
  answer: answer.answer,
  evidence: [{ startSeconds: 760, endSeconds: 795, description: 'description-canary' }],
}
const usage = {
  total_input_tokens: 27396,
  input_tokens_by_modality: [
    { modality: 'video', tokens: 27301 },
    { modality: 'text', tokens: 95 },
  ],
  total_output_tokens: 120,
  total_tokens: 27516,
}
// The six counts that readAnalysisUsage reads from usage, as the completion log records them.
const loggedUsage = {
  totalInputTokens: 27396,
  inputTokensByModality: [
    { modality: 'video', tokens: 27301 },
    { modality: 'text', tokens: 95 },
  ],
  totalOutputTokens: 120,
  totalThoughtTokens: undefined,
  totalCachedTokens: undefined,
  totalToolUseTokens: undefined,
}

beforeEach(() => {
  vi.clearAllMocks()
})

afterEach(async () => {
  await Promise.all(fixtures.splice(0).map((fixture) => fixture.close()))
})

/**
 * Builds an Interactions API response whose last model output is the given text.
 *
 * @param status - Interaction status.
 * @param text - Text of the model output, from which the SDK builds output_text.
 * @returns A response body with the status, one model output step, and the usage counts.
 */
const interaction = (status: string, text: string) => ({
  id: 'interaction-1',
  status,
  steps: [{ type: 'model_output', content: [{ type: 'text', text }] }],
  usage,
})

/**
 * Starts a local server and runs one analysis against it.
 *
 * @param respond - Writes the server's response, or leaves the request open.
 * @param signal - Signal passed to the analyzer.
 * @returns The server, for counting requests, and the analysis promise.
 * @throws Rejects if the server cannot start.
 */
const startAnalysis = async (
  respond: (response: ServerResponse) => void,
  signal: AbortSignal = new AbortController().signal,
) => {
  const server = await createGeminiHttpServer((_request, response) => {
    respond(response)
  })
  fixtures.push(server)
  const analyzer = createGeminiVideoAnalyzer(createGeminiClient(API_KEY, server.baseUrl))
  return { server, analysis: analyzer.analyze(request, signal) }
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

describe('createGeminiVideoAnalyzer with the Gemini SDK', () => {
  it(caseTitle(cases.success), async () => {
    const { server, analysis } = await startAnalysis((response) => {
      respondJson(response, 200, interaction('completed', JSON.stringify(answer)))
    })

    await expect(analysis).resolves.toStrictEqual({ ok: true, data: parsedAnswer })
    expect(server.requests).toHaveLength(1)
    expect(vi.mocked(logger.debug).mock.calls).toEqual([['gemini.analysis.started']])
    expect(completionFields()).toStrictEqual({
      outcome: 'success',
      durationMs: expect.any(Number) as unknown,
      params: { interactionStatus: 'completed', ...loggedUsage },
    })
  })

  it.each(
    caseRows(cases.rejectedResponse, {
      invalidAnswer: {
        status: 'completed',
        extra: {},
        name: 'GEMINI_RESPONSE_INVALID',
        code: 3410,
      },
      requiresContinuation: {
        status: 'requires_continuation',
        // The SDK continues only when the response has a continuation token.
        extra: { continuation_token: 'continuation-token-1' },
        name: 'GEMINI_API_ERROR',
        code: 3409,
      },
    } satisfies Record<string, { status: string; extra: object; name: ErrorName; code: number }>),
  )('$name', async ({ data }) => {
    const { server, analysis } = await startAnalysis((response) => {
      respondJson(response, 200, {
        ...interaction(data.status, JSON.stringify({ answer: 'No.' })),
        ...data.extra,
      })
    })

    const error = expectFailureResult(await analysis)
    expect(error.name).toBe(data.name)
    expect(error.code).toBe(data.code)
    expect(server.requests).toHaveLength(1)
    expect(completionFields()).toStrictEqual({
      outcome: 'failure',
      durationMs: expect.any(Number) as unknown,
      params: { interactionStatus: data.status, ...loggedUsage },
    })
  })

  it.each(
    caseRows(cases.requestFailure, {
      serviceUnavailable: {
        respond: (response: ServerResponse) => {
          respondJson(response, 503, { error: { code: 503, status: 'UNAVAILABLE' } })
        },
        name: 'GEMINI_API_ERROR',
        code: 3409,
      },
      rateLimited: {
        respond: (response: ServerResponse) => {
          respondJson(response, 429, { error: { code: 429, status: 'RESOURCE_EXHAUSTED' } })
        },
        name: 'GEMINI_RATE_LIMITED',
        code: 3404,
      },
      connectionReset: {
        respond: (response: ServerResponse) => {
          response.socket?.destroy()
        },
        name: 'GEMINI_NETWORK_ERROR',
        code: 3408,
      },
    } satisfies Record<
      string,
      { respond: (response: ServerResponse) => void; name: ErrorName; code: number }
    >),
  )('$name', async ({ data }) => {
    const { server, analysis } = await startAnalysis(data.respond)

    const error = expectFailureResult(await analysis)
    expect(error.name).toBe(data.name)
    expect(error.code).toBe(data.code)
    expect(server.requests).toHaveLength(1)
    expect(completionFields()).toStrictEqual({
      outcome: 'failure',
      durationMs: expect.any(Number) as unknown,
    })
  })

  it(caseTitle(cases.aborted), async () => {
    const controller = new AbortController()
    const reason = new Error('The analysis deadline expired.')
    const { server, analysis } = await startAnalysis(() => undefined, controller.signal)
    // Abort only after the request has reached the server.
    await vi.waitFor(() => {
      expect(server.requests).toHaveLength(1)
    })

    controller.abort(reason)

    await expect(analysis).rejects.toBe(reason)
    expect(server.requests).toHaveLength(1)
    expect(completionFields()).toStrictEqual({
      outcome: 'cancelled',
      durationMs: expect.any(Number) as unknown,
    })
  })

  it(caseTitle(cases.loggedContent), async () => {
    const marker = 'response-body-canary'
    const succeeded = await startAnalysis((response) => {
      respondJson(response, 200, interaction('completed', JSON.stringify(answer)))
    })
    await succeeded.analysis
    const failed = await startAnalysis((response) => {
      response.writeHead(502, { 'content-type': 'text/html' })
      response.end(`<html><body>${marker}</body></html>`)
    })
    await failed.analysis

    const logged = JSON.stringify([
      vi.mocked(logger.debug).mock.calls,
      vi.mocked(logger.info).mock.calls,
      vi.mocked(logger.warn).mock.calls,
    ])
    expect(vi.mocked(logger.info)).toHaveBeenCalledTimes(2)
    for (const secret of [
      API_KEY,
      'question-canary',
      'answer-canary',
      'description-canary',
      marker,
    ]) {
      expect(logged).not.toContain(secret)
    }
  })
})
