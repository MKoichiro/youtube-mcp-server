import { z } from 'zod'

/**
 * Pattern of a scene time: minutes and seconds (M:SS) or hours, minutes, and seconds (H:MM:SS).
 *
 * @remarks
 * Each field is read as a whole number, so every accepted time names one position. The first field
 * may have any number of digits, as in 09:40 and 75:10. Each field after a colon is below 60 and has
 * one or two digits, so 10:5 is 10 minutes 5 seconds. One digit is accepted because Gemini did not
 * keep to a pattern that required two: in measurements on 2026-12-11, gemini-3.5-flash-lite wrote
 * 10 minutes 5 seconds as 10:5. The output schema sent to Gemini carries this pattern, and parsing
 * enforces it.
 */
const TIME_PATTERN = /^\d+:[0-5]?\d(:[0-5]?\d)?$/

/**
 * Converts a time that matches TIME_PATTERN to seconds.
 *
 * @param time - Time such as 9:40, 10:5, or 1:02:15.
 * @returns Seconds from the beginning of the video, such as 580, 605, or 3735. The value exceeds the
 * safe integer range only when the first field has very many digits.
 */
const toSeconds = (time: string): number =>
  time
    .split(':')
    .map(Number)
    .reduce((total, field) => total * 60 + field, 0)

/**
 * Validates a scene time and converts it to seconds.
 *
 * @remarks
 * Gemini returns scene times as text because, in measurements on 2026-12-11, gemini-3.5-flash-lite
 * wrote 9 minutes 40 seconds as 940 when asked for seconds. Converting the text here keeps the
 * seconds independent of how the model counts. A time whose seconds are not a safe integer fails
 * like any other invalid time.
 *
 * @example
 * ```ts
 * timeSchema.parse('1:02:15') // 3735
 * ```
 */
const timeSchema = z.string().regex(TIME_PATTERN).transform(toSeconds).pipe(z.int())

/**
 * Validates one evidence scene and converts its times to seconds.
 *
 * @remarks
 * Gemini names the times startTime and endTime. The result names them startSeconds and endSeconds,
 * as in VideoAnalysisEvidence. The start must be no later than the end. The order is compared only
 * when the scene has no other issue, because a time that failed validation is not converted to
 * seconds and would add a misleading order issue.
 *
 * @example
 * ```ts
 * evidenceSchema.parse({ startTime: '12:40', endTime: '13:15', description: 'A slide shows the diagram.' })
 * // { startSeconds: 760, endSeconds: 795, description: 'A slide shows the diagram.' }
 * ```
 */
const evidenceSchema = z
  .object({ startTime: timeSchema, endTime: timeSchema, description: z.string() })
  .refine(({ startTime, endTime }) => startTime <= endTime, {
    message: 'startTime must not be later than endTime',
    path: ['endTime'],
    when: ({ issues }) => issues.length === 0,
  })
  .transform(({ startTime, endTime, description }) => ({
    startSeconds: startTime,
    endSeconds: endTime,
    description,
  }))

/**
 * Validates the JSON answer that Gemini returns for an analysis request.
 *
 * @remarks
 * buildAnalysisRequest converts this schema to the JSON schema that Gemini's answer must follow, and
 * parseAnalysisResponse validates the answer with it, so the requested and accepted shapes stay the
 * same. JSON schema cannot express the refinement that a scene starts no later than it ends, so only
 * parsing checks it. Parsing removes unknown keys and converts the scene times to seconds without
 * changing the positions. Evidence outside the analyzed range is kept, so that clients can compare it
 * with the range.
 *
 * @example
 * ```ts
 * analysisAnswerSchema.parse({
 *   answer: 'The diagram appears at about 12:40.',
 *   evidence: [{ startTime: '12:40', endTime: '13:15', description: 'A slide shows the diagram.' }],
 * })
 * ```
 */
export const analysisAnswerSchema = z.object({
  answer: z.string(),
  evidence: z.array(evidenceSchema),
})
