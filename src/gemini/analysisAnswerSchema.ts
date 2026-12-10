import { z } from 'zod'

/**
 * Validates a nonnegative time in seconds.
 *
 * @example
 * ```ts
 * secondsSchema.parse(760)
 * ```
 */
const secondsSchema = z.number().nonnegative()

/**
 * Validates one evidence scene whose start is no later than its end.
 *
 * @example
 * ```ts
 * evidenceSchema.parse({ startSeconds: 760, endSeconds: 795, description: 'A slide shows the diagram.' })
 * ```
 */
const evidenceSchema = z
  .object({ startSeconds: secondsSchema, endSeconds: secondsSchema, description: z.string() })
  .refine(({ startSeconds, endSeconds }) => startSeconds <= endSeconds, {
    message: 'startSeconds must not be greater than endSeconds',
    path: ['endSeconds'],
  })

/**
 * Validates the JSON answer that Gemini returns for an analysis request.
 *
 * @remarks
 * buildAnalysisRequest converts this schema to the JSON schema that Gemini's answer must follow, and
 * parseAnalysisResponse validates the answer with it, so the requested and accepted shapes stay the
 * same. JSON schema cannot express the refinement that a scene starts no later than it ends, so only
 * parsing checks it. Parsing removes unknown keys. Evidence outside the analyzed range is kept, so
 * that clients can compare it with the range.
 *
 * @example
 * ```ts
 * analysisAnswerSchema.parse({ answer: 'The diagram appears at about 12:40.', evidence: [] })
 * ```
 */
export const analysisAnswerSchema = z.object({
  answer: z.string(),
  evidence: z.array(evidenceSchema),
})
