import { GoogleGenAI } from '@google/genai'

import { logger } from '#src/logging/index'

/** Gemini Developer API endpoint that receives requests unless a test supplies another URL. */
const GEMINI_API_BASE_URL = 'https://generativelanguage.googleapis.com'

/** Stable Gemini API version used for every request. */
const GEMINI_API_VERSION = 'v1'

/**
 * Removes the SDK's debug switch from the environment before the client sends a request.
 *
 * @remarks
 * When GOOGLE_GENAI_DEBUG is enabled, the SDK writes the request headers, including the API key,
 * and the request body to stdout. On stdio connections stdout carries MCP messages, so the output
 * would also corrupt the protocol. SDK 3.8.0 reads the variable from process.env when the client
 * sends its first Interactions API request, not when the client is created, so removing it here is
 * early enough. No other part of this server reads the variable.
 */
const disableSdkDebugOutput = (): void => {
  if (process.env.GOOGLE_GENAI_DEBUG === undefined) {
    return
  }
  delete process.env.GOOGLE_GENAI_DEBUG
  logger.warn('gemini.sdk_debug.ignored')
}

/**
 * Creates the Gemini client for video analysis without making a network request.
 *
 * @remarks
 * The key, backend, API version, and endpoint are explicit, so GEMINI_API_KEY, GOOGLE_API_KEY,
 * GOOGLE_GENAI_USE_ENTERPRISE, GOOGLE_GENAI_API_VERSION, and GOOGLE_GEMINI_BASE_URL cannot change
 * where the key is sent. Creating the client also removes GOOGLE_GENAI_DEBUG from process.env and
 * logs a warning when it was set. Retries, automatic continuation, and cancellation are per-request
 * options of interactions.create and are not configured here.
 *
 * @param apiKey - Nonempty, trimmed key read from YOUTUBE_MCP_GEMINI_API_KEY at startup.
 * @param baseUrl - Endpoint for every request. Defaults to the Gemini Developer API. Tests pass the
 * URL of a loopback server.
 * @returns The client for subsequent Interactions API requests.
 */
export const createGeminiClient = (
  apiKey: string,
  baseUrl: string = GEMINI_API_BASE_URL,
): GoogleGenAI => {
  disableSdkDebugOutput()
  return new GoogleGenAI({
    apiKey,
    vertexai: false,
    apiVersion: GEMINI_API_VERSION,
    httpOptions: { baseUrl },
  })
}
