import type { AutomaticContinuationOption, Interactions } from '@google/genai'
import { z } from 'zod'

import type { VideoAnalysisRequest } from '#src/videoAnalysis'

import { analysisAnswerSchema } from './analysisAnswerSchema.ts'

/**
 * The first argument of interactions.create for one analysis request.
 *
 * @remarks
 * The non-streaming model interaction parameters with the SDK-only automatic_continuation option.
 * Matching this overload makes interactions.create resolve to an interaction rather than a stream.
 */
export type AnalysisInteractionParams =
  Interactions.InteractionCreateParams.CreateModelInteractionParamsNonStreaming &
    AutomaticContinuationOption

/**
 * JSON schema that Gemini's answer must follow, generated from analysisAnswerSchema.
 *
 * @remarks
 * The input mode describes the values that analysisAnswerSchema accepts, which are the values that
 * Gemini must return. The output mode would add additionalProperties: false, because parsing removes
 * unknown keys. The $schema key is removed so that the request carries only the schema itself, as in
 * PoC-1. Compared with the schema that PoC-1 sent, the only addition is minimum: 0 for the scene
 * times.
 *
 * @example
 * A reply that follows the schema.
 * ```json
 * { "answer": "The diagram appears at about 12:40.", "evidence": [{ "startSeconds": 760, "endSeconds": 795, "description": "A slide shows the server and client diagram." }] }
 * ```
 */
const ANALYSIS_RESPONSE_SCHEMA = Object.fromEntries(
  Object.entries(z.toJSONSchema(analysisAnswerSchema, { io: 'input' })).filter(
    ([key]) => key !== '$schema',
  ),
)

/**
 * Instructions placed before the question.
 *
 * @remarks
 * The last two lines state the time base and the unit. In PoC-1, wording without the base sometimes
 * returned 1123 for a scene at 11 minutes 23 seconds.
 */
const ANALYSIS_INSTRUCTIONS = [
  'Answer the question below using only the video and its audio.',
  'Write the answer in the same language as the question.',
  'Put the scenes that support the answer in evidence.',
  'Give startSeconds and endSeconds counted from the beginning of the original video (0 seconds), not from the start of the requested segment.',
  'Use seconds only: for example, 1 minute 30 seconds is 90.',
].join('\n')

/**
 * Formats a position as a Gemini offset such as "600s" or "600.5s".
 *
 * @remarks
 * The SDK documents an offset as a decimal number of seconds followed by "s". String(number) writes
 * very small values in exponent form, such as 1e-7, and can keep more digits than the nanosecond
 * precision of a duration, so the value is rounded to nine decimal places and trailing zeros are
 * removed.
 *
 * @param seconds - Nonnegative position in seconds from the beginning of the video.
 * @returns The decimal number of seconds without trailing zeros, followed by "s".
 */
const formatOffset = (seconds: number): string => `${seconds.toFixed(9).replace(/\.?0+$/, '')}s`

/**
 * Builds the interactions.create parameters for one analysis request.
 *
 * @remarks
 * The video is sent as its canonical watch URL, with the resolved range as a static segment. fps and
 * the media resolution are included only when the request has them, so that Gemini otherwise applies
 * its own defaults. The content is wrapped in a user_input step because API version v1 rejects
 * content blocks placed directly in input. store is false because the conversation is never
 * continued. automatic_continuation is false so that the SDK sends one request; the SDK removes this
 * option from the body.
 *
 * @param request - Video, resolved range, optional fps and media resolution, question, and model.
 * @returns The first argument for interactions.create. Retries and the abort signal are request
 * options and are not included.
 */
export const buildAnalysisRequest = ({
  videoId,
  range,
  fps,
  mediaResolution,
  question,
  model,
}: VideoAnalysisRequest): AnalysisInteractionParams => ({
  model,
  input: [
    {
      type: 'user_input',
      content: [
        {
          type: 'video',
          uri: `https://www.youtube.com/watch?v=${videoId}`,
          ...(mediaResolution === undefined ? {} : { resolution: mediaResolution }),
          processing: {
            type: 'static',
            start_offset: formatOffset(range.startSeconds),
            end_offset: formatOffset(range.endSeconds),
            ...(fps === undefined ? {} : { fps }),
          },
        },
        { type: 'text', text: `${ANALYSIS_INSTRUCTIONS}\n\nQuestion:\n${question}` },
      ],
    },
  ],
  response_format: {
    type: 'text',
    mime_type: 'application/json',
    schema: ANALYSIS_RESPONSE_SCHEMA,
  },
  store: false,
  automatic_continuation: false,
})
