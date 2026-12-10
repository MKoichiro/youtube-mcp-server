import type { GoogleGenAI } from '@google/genai'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createGeminiClient } from '#src/gemini/createGeminiClient'
import { logger } from '#src/logging/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createGeminiClientSuite } from '#test/cases/integration/gemini/createGeminiClient'
import {
  createGeminiHttpServer,
  type GeminiHttpServer,
  respondJson,
} from '#test/fixtures/geminiHttpServer'

vi.mock('#src/logging/index', () => ({ logger: { warn: vi.fn() } }))

const cases = createGeminiClientSuite.cases
const API_KEY = 'explicit-gemini-key'
// A distinctive question shows that the request body was sent while no console output appeared.
const QUESTION = 'request-body-canary'
const completedInteraction = { id: 'interaction-1', status: 'completed', steps: [] }
// Console methods that write to stdout in Node.js. The SDK's debug logger uses log and group.
const STDOUT_CONSOLE_METHODS = ['log', 'info', 'debug', 'group', 'groupCollapsed', 'dir'] as const
const fixtures: GeminiHttpServer[] = []

/**
 * Starts a fixture that answers every request with a completed interaction.
 *
 * @returns The listening fixture, closed after each test.
 * @throws Rejects if the loopback server cannot start.
 */
const startFixture = async (): Promise<GeminiHttpServer> => {
  const server = await createGeminiHttpServer((_request, response) => {
    respondJson(response, 200, completedInteraction)
  })
  fixtures.push(server)
  return server
}

/**
 * Sends one Interactions API request without SDK retries.
 *
 * @param client - Client under test.
 * @returns A promise resolving when the fixture's response has been read.
 * @throws Rejects if the SDK request fails.
 */
const sendInteraction = async (client: GoogleGenAI): Promise<void> => {
  await client.interactions.create({ model: 'test-model', input: QUESTION }, { maxRetries: 0 })
}

beforeEach(() => {
  vi.resetAllMocks()
})

afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  await Promise.all(fixtures.map((server) => server.close()))
  fixtures.length = 0
})

describe('createGeminiClient', () => {
  it(caseTitle(cases.explicitSettings), async () => {
    const server = await startFixture()
    const decoy = await startFixture()
    vi.stubEnv('GEMINI_API_KEY', 'environment-gemini-key')
    vi.stubEnv('GOOGLE_API_KEY', 'environment-google-key')
    vi.stubEnv('GOOGLE_GENAI_USE_ENTERPRISE', 'true')
    vi.stubEnv('GOOGLE_GENAI_API_VERSION', 'v1beta')
    vi.stubEnv('GOOGLE_GEMINI_BASE_URL', decoy.baseUrl)
    // The SDK warns on stderr when both shared key variables are set.
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    await sendInteraction(createGeminiClient(API_KEY, server.baseUrl))

    expect(server.requests).toHaveLength(1)
    expect(server.requests[0]?.method).toBe('POST')
    expect(server.requests[0]?.url.pathname).toBe('/v1/interactions')
    expect(server.requests[0]?.headers['x-goog-api-key']).toBe(API_KEY)
    expect(decoy.requests).toHaveLength(0)
  })

  it.each(
    caseRows(cases.debugOutput, {
      trueValue: 'true',
      one: '1',
    }),
  )('$name', async ({ data: value }) => {
    const server = await startFixture()
    vi.stubEnv('GOOGLE_GENAI_DEBUG', value)
    const stdoutSpies = STDOUT_CONSOLE_METHODS.map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    )

    await sendInteraction(createGeminiClient(API_KEY, server.baseUrl))

    expect(server.requests).toHaveLength(1)
    expect(server.requests[0]?.body).toContain(QUESTION)
    for (const spy of stdoutSpies) {
      expect(spy).not.toHaveBeenCalled()
    }
    expect(process.env.GOOGLE_GENAI_DEBUG).toBeUndefined()
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith('gemini.sdk_debug.ignored')
  })

  it(caseTitle(cases.debugUnset), () => {
    vi.stubEnv('GOOGLE_GENAI_DEBUG', undefined)

    createGeminiClient(API_KEY, 'http://127.0.0.1:9')

    expect(logger.warn).not.toHaveBeenCalled()
    expect(process.env.GOOGLE_GENAI_DEBUG).toBeUndefined()
  })
})
