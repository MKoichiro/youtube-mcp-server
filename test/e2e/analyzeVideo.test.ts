import type { Client } from '@modelcontextprotocol/client'
import { describe, expect, it } from 'vitest'

import {
  type AnalysisRangeInput,
  resolveAnalysisRange,
} from '#src/tools/analyzeVideo/resolveAnalysisRange'
import type { AnalyzeVideoResult } from '#src/tools/analyzeVideo/schema/structuredContentSchema'
import type { VideoAnalysis, VideoAnalysisRange } from '#src/videoAnalysis'
import { analyzeVideoSuite } from '#test/cases/e2e/analyzeVideo'
import { caseRows } from '#test/cases/helpers'
import { type GeminiHttpHandler, respondJson } from '#test/fixtures/geminiHttpServer'
import { parseHttpRecords } from '#test/fixtures/httpProcess'
import { publishedNames } from '#test/fixtures/publishedTools'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'
import {
  analysisTransports,
  GEMINI_E2E,
  runAnalyzeVideoScenario,
} from '#test/helpers/runAnalyzeVideoScenario'

const { cases } = analyzeVideoSuite
const name = 'analyze-video'
const video = `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.LONG}`
const question = 'When does the architecture diagram appear?'
const requestOptions = { timeout: 15_000 }
const testTimeout = 30_000
// Duration of the LONG video in the YouTube fixture (PT1H).
const durationSeconds = 3_600

/**
 * Calls analyze-video with the shared request timeout.
 *
 * @param client - Client connected to the server process.
 * @param input - Arguments of the call.
 * @returns The tools/call result.
 */
const analyze = (client: Client, input: Record<string, unknown>) =>
  client.callTool({ name, arguments: input }, requestOptions)

/**
 * Answers a Gemini request in a scenario that expects none, so that the test fails on the request
 * count instead of waiting for a response.
 *
 * @param _request - The recorded request.
 * @param response - Response completed with HTTP 500.
 * @returns No value.
 */
const unexpectedRequest: GeminiHttpHandler = (_request, response) => {
  respondJson(response, 500, {
    error: { code: 500, message: 'Unexpected request in the E2E fixture.' },
  })
}

/**
 * Resolves the range that the server analyzes for the input, from the span limit in use.
 *
 * @param input - Range arguments of one analyze-video call.
 * @returns The range the server sends to Gemini and reports in analyzedRange.
 * @throws The resolution error if the input range is invalid for the LONG video.
 */
const resolveRange = (input: AnalysisRangeInput): VideoAnalysisRange => {
  const range = resolveAnalysisRange(input, durationSeconds)
  if (!range.ok) {
    throw range.error
  }
  return range.data
}

/**
 * Builds the analysis that analyze-video returns for a range, with evidence inside the range.
 *
 * @param range - Range of the request being answered. Its start is a whole number of seconds.
 * @param call - One-based call number, used to tell the answers apart.
 * @returns The answer and evidence of one analysis, with the scene times in seconds.
 */
const analysisFor = (range: VideoAnalysisRange, call: number): VideoAnalysis => ({
  answer: `answer-${call}: the diagram appears in this span.`,
  evidence: [
    {
      startSeconds: range.startSeconds + 30,
      endSeconds: range.startSeconds + 45,
      description: `evidence-${call}`,
    },
  ],
})

/**
 * Writes a whole number of seconds as the M:SS time that Gemini returns.
 *
 * @param seconds - Whole seconds from the beginning of the video.
 * @returns The time, such as 15:30 for 930 seconds.
 */
const toTime = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/**
 * Writes an analysis as the JSON answer that Gemini returns.
 *
 * @param analysis - Answer and evidence that analyze-video should return.
 * @returns The JSON text, with the scene times as M:SS for the server to convert back to seconds.
 */
const geminiAnswerText = ({ answer, evidence }: VideoAnalysis): string =>
  JSON.stringify({
    answer,
    evidence: evidence.map(({ startSeconds, endSeconds, description }) => ({
      startTime: toTime(startSeconds),
      endTime: toTime(endSeconds),
      description,
    })),
  })

/**
 * Builds a completed Interactions API response whose model output is the analysis JSON.
 *
 * @param analysis - Answer and evidence that analyze-video should return, or undefined for a model
 * output without text.
 * @returns A response body with the status and one model output step.
 */
const completedInteraction = (analysis: VideoAnalysis | undefined) => ({
  id: 'interaction-e2e',
  status: 'completed',
  steps: [
    {
      type: 'model_output',
      content: [
        { type: 'text', text: analysis === undefined ? undefined : geminiAnswerText(analysis) },
      ],
    },
  ],
})

/**
 * Checks a successful analyze-video result and its JSON text.
 *
 * @param result - Result of one tools/call request.
 * @param range - Range that the call analyzes.
 * @param analysis - Answer and evidence, in seconds, that the call should return.
 * @returns No value.
 */
const expectAnalysis = (
  result: Awaited<ReturnType<Client['callTool']>>,
  range: VideoAnalysisRange,
  analysis: VideoAnalysis,
): void => {
  const expected: AnalyzeVideoResult = {
    videoId: YTF.VIDEO_ID.LONG,
    answer: analysis.answer,
    evidence: [...analysis.evidence],
    analyzedRange: range,
    videoDurationSeconds: durationSeconds,
    settings: { fps: null, mediaResolution: null, model: GEMINI_E2E.MODEL },
  }
  expect(result.isError).toBe(false)
  expect(result.structuredContent).toEqual(expected)
  expect(result.content).toEqual([{ type: 'text', text: JSON.stringify(result.structuredContent) }])
}

/**
 * Lists the events of the complete log records whose outcome is cancelled.
 *
 * @remarks
 * The events are sorted because their order is not fixed. On cancellation, runWithDeadline stops
 * waiting for the analyzer, so the tool call can be logged before the analyzer sees its request abort.
 *
 * @param logs - Server log output, possibly ending with an incomplete line.
 * @returns Event names in alphabetical order.
 */
const cancelledEvents = (logs: string): string[] =>
  parseHttpRecords(logs)
    .filter((record) => record.outcome === 'cancelled')
    .map((record) => String(record.event))
    .toSorted()

const firstRange = resolveRange({})
const secondRange = resolveRange({ startSeconds: firstRange.endSeconds })
const firstAnalysis = analysisFor(firstRange, 1)
const secondAnalysis = analysisFor(secondRange, 2)
const analyses = [firstAnalysis, secondAnalysis]

/** Gemini HTTP failures in the order the fixture returns them, with the error each call returns. */
const geminiHttpErrors = [
  { status: 401, statusName: 'UNAUTHENTICATED', code: 3402 },
  { status: 429, statusName: 'RESOURCE_EXHAUSTED', code: 3404 },
  { status: 500, statusName: 'INTERNAL', code: 3409 },
] as const

describe('analyze-video over MCP', () => {
  it.each(caseRows(cases.notConfigured, analysisTransports))(
    '$name',
    async ({ data: transport }) => {
      await runAnalyzeVideoScenario(
        transport,
        { respond: unexpectedRequest, geminiConfigured: false },
        async ({ client, gemini, youtube }) => {
          const { tools } = await client.listTools(undefined, requestOptions)
          expect(tools).toHaveLength(publishedNames.length)
          expect(tools.map((tool) => tool.name)).toContain(name)

          expectMcpErrorContaining(await analyze(client, { video, question }), '[3401]')
          expect(youtube.requests).toHaveLength(0)

          // An existing tool keeps working on a server without video analysis.
          const info = await client.callTool(
            { name: 'get-video-info', arguments: { videos: [{ video: YTF.VIDEO_ID.DEFAULT }] } },
            requestOptions,
          )
          expect(info.isError).toBe(false)
          expect(info.content).toEqual([
            {
              type: 'text',
              text: expect.stringContaining(`"videoId":"${YTF.VIDEO_ID.DEFAULT}"`) as unknown,
            },
          ])
          expect(youtube.requests).toHaveLength(1)
          expect(gemini.requests).toHaveLength(0)
        },
      )
    },
    testTimeout,
  )

  it.each(caseRows(cases.continuation, analysisTransports))(
    '$name',
    async ({ data: transport }) => {
      // The scenario needs a video longer than the span of one call.
      expect(firstRange.endSeconds).toBeLessThan(durationSeconds)

      let calls = 0
      const logs = await runAnalyzeVideoScenario(
        transport,
        {
          respond: (_request, response) => {
            respondJson(response, 200, completedInteraction(analyses[calls++]))
          },
        },
        async ({ client, gemini, youtube }) => {
          const first = await analyze(client, { video, question })
          expectAnalysis(first, firstRange, firstAnalysis)

          // Continue as the tool description instructs: the same arguments, starting where the first range ended.
          const { analyzedRange } = first.structuredContent as AnalyzeVideoResult
          const second = await analyze(client, {
            video,
            question,
            startSeconds: analyzedRange.endSeconds,
          })
          expectAnalysis(second, secondRange, secondAnalysis)

          expect(youtube.requests.map((request) => request.url.searchParams.getAll('id'))).toEqual([
            [YTF.VIDEO_ID.LONG],
            [YTF.VIDEO_ID.LONG],
          ])
          expect(
            gemini.requests.map((request) => ({
              method: request.method,
              path: request.url.pathname,
              apiKey: request.headers['x-goog-api-key'],
              body: JSON.parse(request.body) as unknown,
            })),
          ).toMatchObject(
            [firstRange, secondRange].map((range) => ({
              method: 'POST',
              path: '/v1/interactions',
              apiKey: GEMINI_E2E.API_KEY,
              body: {
                model: GEMINI_E2E.MODEL,
                input: [
                  {
                    content: [
                      {
                        type: 'video',
                        uri: video,
                        processing: {
                          type: 'static',
                          start_offset: `${range.startSeconds}s`,
                          end_offset: `${range.endSeconds}s`,
                        },
                      },
                      { type: 'text', text: expect.stringContaining(question) as unknown },
                    ],
                  },
                ],
              },
            })),
          )
        },
      )
      expect(logs).not.toContain(GEMINI_E2E.API_KEY)
    },
    testTimeout,
  )

  it.each(caseRows(cases.rejectedBeforeAnalysis, analysisTransports))(
    '$name',
    async ({ data: transport }) => {
      const logs = await runAnalyzeVideoScenario(
        transport,
        { respond: unexpectedRequest },
        async ({ client, gemini, youtube }) => {
          const rangeError = expectMcpErrorContaining(
            await analyze(client, { video, question, startSeconds: durationSeconds }),
            '[2011]',
          )
          // The length in the message comes from the YouTube fixture.
          expect(rangeError).toContain(`a video of ${durationSeconds} seconds`)
          expectMcpErrorContaining(
            await analyze(client, { video: YTF.VIDEO_ID.MISSING, question }),
            '[3005]',
          )

          expect(youtube.requests.map((request) => request.url.searchParams.getAll('id'))).toEqual([
            [YTF.VIDEO_ID.LONG],
            [YTF.VIDEO_ID.MISSING],
          ])
          expect(gemini.requests).toHaveLength(0)
        },
      )
      expect(logs).not.toContain(GEMINI_E2E.API_KEY)
    },
    testTimeout,
  )

  it.each(caseRows(cases.geminiHttpErrors, analysisTransports))(
    '$name',
    async ({ data: transport }) => {
      let calls = 0
      const logs = await runAnalyzeVideoScenario(
        transport,
        {
          respond: (request, response) => {
            const failure = geminiHttpErrors[calls++]
            if (failure === undefined) {
              unexpectedRequest(request, response)
              return
            }
            respondJson(response, failure.status, {
              error: {
                code: failure.status,
                message: `E2E fixture HTTP ${failure.status}.`,
                status: failure.statusName,
              },
            })
          },
        },
        async ({ client, gemini }) => {
          for (const [index, { code }] of geminiHttpErrors.entries()) {
            expectMcpErrorContaining(await analyze(client, { video, question }), `[${code}]`)
            // A retry would send another request for the same call.
            expect(gemini.requests).toHaveLength(index + 1)
          }
        },
      )
      expect(logs).not.toContain(GEMINI_E2E.API_KEY)
    },
    testTimeout,
  )

  it.each(caseRows(cases.cancellation, analysisTransports))(
    '$name',
    async ({ data: transport }) => {
      let abandoned = false
      const logs = await runAnalyzeVideoScenario(
        transport,
        {
          // Hold the response, and note whether the connection closes before one is sent.
          respond: (_request, response) => {
            response.once('close', () => {
              abandoned = !response.writableEnded
            })
          },
        },
        async ({ client, gemini, readLogs }) => {
          const controller = new AbortController()
          const outcome = client
            .callTool(
              { name, arguments: { video, question } },
              { ...requestOptions, signal: controller.signal },
            )
            .then(
              () => 'completed',
              () => 'rejected',
            )

          try {
            await expect.poll(() => gemini.requests, { timeout: 8_000 }).toHaveLength(1)
            controller.abort()
            await expect(outcome).resolves.toBe('rejected')
            // The server aborts its Gemini request instead of waiting for the held response.
            await expect.poll(() => abandoned, { timeout: 8_000 }).toBe(true)
            await expect
              .poll(() => cancelledEvents(readLogs()), { timeout: 8_000 })
              .toEqual(['gemini.analysis.completed', 'tool.completed'])
          } finally {
            controller.abort()
          }
          expect(gemini.requests).toHaveLength(1)
        },
      )
      expect(logs).not.toContain(GEMINI_E2E.API_KEY)
    },
    testTimeout,
  )
})
