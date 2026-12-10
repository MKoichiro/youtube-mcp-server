import type { GoogleGenAIInteraction } from '@google/genai'
import { z } from 'zod'

/** Tokens that Gemini counted for one modality. */
export type ModalityTokenCount = {
  /** Modality name, such as video or text. */
  readonly modality: string
  /** Number of tokens. */
  readonly tokens: number
}

/**
 * Token counts that Gemini reported for one interaction.
 *
 * @remarks
 * Every key is present. A count is undefined when the response omits it or the value is invalid.
 */
export type AnalysisUsage = {
  /** Tokens in the request, including the video and the text. */
  readonly totalInputTokens: number | undefined
  /** Input tokens per modality. */
  readonly inputTokensByModality: readonly ModalityTokenCount[] | undefined
  /** Tokens in the answer. */
  readonly totalOutputTokens: number | undefined
  /** Tokens that the model used for thinking. */
  readonly totalThoughtTokens: number | undefined
  /** Input tokens served from the cache. */
  readonly totalCachedTokens: number | undefined
  /** Tokens used by tools. */
  readonly totalToolUseTokens: number | undefined
}

/**
 * Validates a token count and turns an invalid value into undefined.
 *
 * @example
 * ```ts
 * tokenCountSchema.parse(27301)
 * ```
 */
const tokenCountSchema = z.number().int().nonnegative().optional().catch(undefined)

/**
 * Validates the usage object of an interaction and renames the counts that are logged.
 *
 * @remarks
 * Each count is checked separately, so one invalid count does not discard the others. A
 * per-modality list with an invalid entry becomes undefined.
 *
 * @example
 * ```ts
 * usageSchema.parse({ total_input_tokens: 27396, input_tokens_by_modality: [{ modality: 'video', tokens: 27301 }, { modality: 'text', tokens: 95 }], total_output_tokens: 120 })
 * ```
 */
const usageSchema = z
  .object({
    total_input_tokens: tokenCountSchema,
    input_tokens_by_modality: z
      .array(z.object({ modality: z.string(), tokens: z.number().int().nonnegative() }))
      .optional()
      .catch(undefined),
    total_output_tokens: tokenCountSchema,
    total_thought_tokens: tokenCountSchema,
    total_cached_tokens: tokenCountSchema,
    total_tool_use_tokens: tokenCountSchema,
  })
  .transform((usage): AnalysisUsage => ({
    totalInputTokens: usage.total_input_tokens,
    inputTokensByModality: usage.input_tokens_by_modality,
    totalOutputTokens: usage.total_output_tokens,
    totalThoughtTokens: usage.total_thought_tokens,
    totalCachedTokens: usage.total_cached_tokens,
    totalToolUseTokens: usage.total_tool_use_tokens,
  }))

/**
 * Reads the token counts of an interaction for logging.
 *
 * @remarks
 * Call this for every response, including one whose answer is rejected, because Gemini may charge
 * for it. The SDK does not validate responses, so an invalid count is treated as absent instead of
 * failing the analysis.
 *
 * @param interaction - Usage object of the interaction that interactions.create returned.
 * @returns The token counts, or undefined when the response has no usage object or it is not an
 * object.
 */
export const readAnalysisUsage = ({
  usage,
}: Pick<GoogleGenAIInteraction, 'usage'>): AnalysisUsage | undefined => {
  const parsed = usageSchema.safeParse(usage)
  return parsed.success ? parsed.data : undefined
}
