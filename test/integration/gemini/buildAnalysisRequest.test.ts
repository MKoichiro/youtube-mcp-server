import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildAnalysisRequest } from '#src/gemini/buildAnalysisRequest'
import { createGeminiClient } from '#src/gemini/createGeminiClient'
import { caseTitle } from '#test/cases/helpers'
import { buildAnalysisRequestSuite } from '#test/cases/integration/gemini/buildAnalysisRequest'
import {
  createGeminiHttpServer,
  type GeminiHttpServer,
  respondJson,
} from '#test/fixtures/geminiHttpServer'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/logging/index', () => ({ logger: { warn: vi.fn() } }))

const cases = buildAnalysisRequestSuite.cases
const fixtures: GeminiHttpServer[] = []

afterEach(async () => {
  await Promise.all(fixtures.splice(0).map((fixture) => fixture.close()))
})

describe('analysis request through the Gemini SDK', () => {
  it(caseTitle(cases.sentBody), async () => {
    const server = await createGeminiHttpServer((_request, response) => {
      respondJson(response, 200, { id: 'interaction-1', status: 'completed', steps: [] })
    })
    fixtures.push(server)
    const params = buildAnalysisRequest({
      videoId: YTF.VIDEO_ID.DEFAULT,
      range: { startSeconds: 600.5, endSeconds: 1500 },
      fps: 1,
      mediaResolution: 'low',
      question: 'When does the architecture diagram appear?',
      model: 'gemini-3.5-flash-lite',
    })

    await createGeminiClient('test-gemini-key', server.baseUrl).interactions.create(params, {
      maxRetries: 0,
    })

    const { automatic_continuation: sdkOption, ...body } = params
    expect(sdkOption).toBe(false)
    expect(server.requests).toHaveLength(1)
    expect(JSON.parse(server.requests[0]?.body ?? '')).toStrictEqual(body)
  })
})
