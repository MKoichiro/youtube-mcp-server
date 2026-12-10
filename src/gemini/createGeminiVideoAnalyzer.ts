import type { GoogleGenAI, GoogleGenAIInteraction } from '@google/genai'
import { z } from 'zod'

import { logger } from '#src/logging/index'
import type { VideoAnalyzer } from '#src/videoAnalysis'

import { buildAnalysisRequest } from './buildAnalysisRequest.ts'
import { classifyGeminiError } from './classifyGeminiError.ts'
import { parseAnalysisResponse } from './parseAnalysisResponse.ts'
import { readAnalysisUsage } from './readAnalysisUsage.ts'

/**
 * Validates the interaction status before it is logged.
 *
 * @remarks
 * The SDK does not validate responses. Only a short lowercase identifier, such as completed or
 * requires_continuation, is logged as it is. Any other value is logged as unrecognized, so that no
 * text from the response reaches the logs.
 *
 * @example
 * ```ts
 * loggedStatusSchema.parse('requires_continuation')
 * ```
 */
const loggedStatusSchema = z
  .string()
  .regex(/^[a-z_]{1,40}$/)
  .catch('unrecognized')

/**
 * Selects the values that the completion log records for a received interaction.
 *
 * @param interaction - Status and usage of the interaction that interactions.create returned.
 * @returns The checked status and the token counts. Counts that the response omits are undefined
 * and disappear from the JSON log.
 */
const describeInteraction = (interaction: Pick<GoogleGenAIInteraction, 'status' | 'usage'>) => ({
  interactionStatus: loggedStatusSchema.parse(interaction.status),
  ...readAnalysisUsage(interaction),
})

/**
 * Creates the video analyzer that sends one analysis request to Gemini.
 *
 * @remarks
 * Each call sends one interactions.create request built by buildAnalysisRequest. The request options
 * are only the caller's signal and maxRetries: 0, so the SDK does not retry. timeout_ms is not
 * passed, because the time limit comes from the signal that handleAnalyzeVideo passes. A response is
 * checked by parseAnalysisResponse, and a rejected request is classified by classifyGeminiError.
 *
 * Every call logs gemini.analysis.completed at the info level with the outcome and the duration.
 * When a response arrives, the log also has the interaction status and the token counts, even if
 * the answer is rejected, because Gemini may charge for it. The key and the request and response
 * bodies are not logged.
 *
 * @param client - Gemini client from createGeminiClient.
 * @returns The analyzer for handleAnalyzeVideo.
 */
export const createGeminiVideoAnalyzer = (client: GoogleGenAI): VideoAnalyzer => ({
  analyze: async (request, signal) => {
    const startedAt = performance.now()
    logger.debug('gemini.analysis.started')

    let interaction: GoogleGenAIInteraction
    try {
      interaction = await client.interactions.create(buildAnalysisRequest(request), {
        signal,
        maxRetries: 0,
      })
    } catch (error) {
      if (signal.aborted) {
        logger.info('gemini.analysis.completed', {
          outcome: 'cancelled',
          durationMs: performance.now() - startedAt,
        })
        // Propagate the caller's reason rather than the SDK's APIConnectionError.
        signal.throwIfAborted()
      }
      const analysisError = classifyGeminiError(error, signal)
      logger.info('gemini.analysis.completed', {
        outcome: 'failure',
        durationMs: performance.now() - startedAt,
      })
      return { ok: false, error: analysisError }
    }

    const result = parseAnalysisResponse(interaction)
    // Gemini may charge for a response that arrives just after cancellation, so it is logged too.
    logger.info('gemini.analysis.completed', {
      outcome: signal.aborted ? 'cancelled' : result.ok ? 'success' : 'failure',
      durationMs: performance.now() - startedAt,
      params: describeInteraction(interaction),
    })
    signal.throwIfAborted()
    return result
  },
})
