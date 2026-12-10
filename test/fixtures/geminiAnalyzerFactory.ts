import { createGeminiClient } from '#src/gemini/createGeminiClient'
import { createGeminiVideoAnalyzer } from '#src/gemini/createGeminiVideoAnalyzer'
import type { CreateVideoAnalyzer } from '#src/runtime/runApplication'

/**
 * Creates the video analyzer factory that a server process started by a test passes to `runApplication`.
 *
 * @remarks
 * Server processes started by tests never send requests to the Gemini Developer API. With a fixture
 * URL, the analyzer sends its requests to that loopback server. Without one, the factory throws, so
 * startup stops with `STARTUP_ERROR` if a Gemini API key reaches the process.
 *
 * @param baseUrl - Origin of the Gemini fixture, or undefined or empty when the test starts none.
 * @returns The factory that `runApplication` calls once at startup when a Gemini API key is configured.
 * @throws An Error if `baseUrl` is not an HTTP URL on 127.0.0.1.
 */
export const createGeminiAnalyzerFactory = (baseUrl: string | undefined): CreateVideoAnalyzer => {
  if (baseUrl === undefined || baseUrl === '') {
    return () => {
      throw new Error('Expected a local Gemini fixture URL for the configured Gemini API key.')
    }
  }
  const endpoint = new URL(baseUrl)
  if (endpoint.protocol !== 'http:' || endpoint.hostname !== '127.0.0.1') {
    throw new Error('Expected a Gemini fixture on the loopback interface.')
  }
  return (apiKey) => createGeminiVideoAnalyzer(createGeminiClient(apiKey, baseUrl))
}
