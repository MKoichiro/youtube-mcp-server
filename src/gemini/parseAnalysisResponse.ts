import type { GoogleGenAIInteraction } from '@google/genai'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import type { VideoAnalysis } from '#src/videoAnalysis'

import { analysisAnswerSchema } from './analysisAnswerSchema.ts'

/**
 * Checks a Gemini interaction and returns its answer with the evidence scenes.
 *
 * @remarks
 * The SDK does not validate responses, so every field used here is checked. A status other than
 * completed is error 3409, because how Gemini reports a blocked answer has not been observed.
 * output_text, which the SDK builds from the text of the last model output and omits when that
 * text is empty, must be JSON that matches the output schema. Otherwise the result is error 3410,
 * and no part of the answer is returned. Evidence times are converted from the M:SS or H:MM:SS
 * text that Gemini gave to seconds, without changing the positions.
 *
 * @param interaction - Status and output text of the interaction that interactions.create returned.
 * @returns The answer and the evidence with its times in seconds; error 3409 for a status other than
 * completed; or error 3410 when the output text is missing, is not JSON, or does not match the
 * schema, including a scene time in another format. Error 3410 keeps the SyntaxError or ZodError as
 * its cause.
 * @throws Propagates unexpected parsing exceptions other than a SyntaxError.
 */
export const parseAnalysisResponse = ({
  status,
  output_text: outputText,
}: Pick<GoogleGenAIInteraction, 'status' | 'output_text'>): Result<VideoAnalysis> => {
  if (status !== 'completed') {
    return failure(EN.GEMINI_API_ERROR)
  }
  if (outputText === undefined) {
    return failure(EN.GEMINI_RESPONSE_INVALID)
  }

  let value: unknown
  try {
    value = JSON.parse(outputText)
  } catch (cause) {
    if (cause instanceof SyntaxError) {
      return failure(EN.GEMINI_RESPONSE_INVALID, { cause })
    }
    throw cause
  }

  const answer = analysisAnswerSchema.safeParse(value)
  if (!answer.success) {
    return failure(EN.GEMINI_RESPONSE_INVALID, { cause: answer.error })
  }
  return success(answer.data)
}
