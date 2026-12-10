import type { GoogleGenAIInteraction } from '@google/genai'
import { assert, describe, expect, it, vi } from 'vitest'
import { ZodError } from 'zod'

import { AppError, type ErrorName } from '#src/errors/index'
import { parseAnalysisResponse } from '#src/gemini/parseAnalysisResponse'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseAnalysisResponseSuite } from '#test/cases/unit/gemini/parseAnalysisResponse'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = parseAnalysisResponseSuite.cases
const scene = { startSeconds: 687, endSeconds: 690, description: 'The speaker starts a new topic.' }
const validAnswer = { answer: 'The topic starts at about 11:27.', evidence: [scene] }

/**
 * Parses a completed interaction whose output text is the given value serialized as JSON.
 *
 * @param value - JSON-serializable answer.
 * @returns The parser's success or failure result.
 */
const parseCompleted = (value: unknown) =>
  parseAnalysisResponse({ status: 'completed', output_text: JSON.stringify(value) })

/**
 * Checks the name, code, and parameters of a failure.
 *
 * @param result - Result returned by parseAnalysisResponse.
 * @param name - Expected error name.
 * @param code - Expected error code.
 * @returns The checked error, for assertions on its cause.
 * @throws If the result succeeded or the error differs from the expected one.
 */
const expectGeminiFailure = (
  result: ReturnType<typeof parseAnalysisResponse>,
  name: ErrorName,
  code: number,
): AppError => {
  const error = expectFailureResult(result)
  expect(error).toBeInstanceOf(AppError)
  expect(error.name).toBe(name)
  expect(error.code).toBe(code)
  expect(error.params).toStrictEqual({})
  return error
}

describe('parseAnalysisResponse', () => {
  it.each(
    caseRows(cases.answer, {
      evidenceAsGiven: {
        answer: 'The topic starts at about 11:23.',
        evidence: [
          { startSeconds: 1123, endSeconds: 1129, description: 'The slide changes.' },
          { startSeconds: 0, endSeconds: 0, description: 'The title appears.' },
        ],
      },
      noEvidence: { answer: 'The video does not show a diagram.', evidence: [] },
    }),
  )('$name', ({ data }) => {
    expect(parseCompleted(data)).toStrictEqual({ ok: true, data })
  })

  it(caseTitle(cases.unknownKeys), () => {
    const result = parseCompleted({
      ...validAnswer,
      confidence: 'high',
      evidence: [{ ...scene, frame: 12 }],
    })
    expect(result).toStrictEqual({ ok: true, data: validAnswer })
  })

  it.each(
    caseRows(cases.status, {
      failed: 'failed',
      incomplete: 'incomplete',
      requiresContinuation: 'requires_continuation',
    }),
  )('$name', ({ data: status }) => {
    const result = parseAnalysisResponse({ status, output_text: JSON.stringify(validAnswer) })
    const error = expectGeminiFailure(result, 'GEMINI_API_ERROR', 3409)
    expect(error).not.toHaveProperty('cause')
  })

  it(caseTitle(cases.missingOutputText), () => {
    const result = parseAnalysisResponse({ status: 'completed' })
    const error = expectGeminiFailure(result, 'GEMINI_RESPONSE_INVALID', 3410)
    expect(error).not.toHaveProperty('cause')
  })

  it(caseTitle(cases.invalidJson), () => {
    const result = parseAnalysisResponse({
      status: 'completed',
      output_text: '{"answer":"The topic starts at about 11:27.","evidence":[',
    })
    const error = expectGeminiFailure(result, 'GEMINI_RESPONSE_INVALID', 3410)
    expect(error.cause).toBeInstanceOf(SyntaxError)
  })

  it.each(
    caseRows(cases.invalidAnswer, {
      negativeSeconds: { ...validAnswer, evidence: [scene, { ...scene, startSeconds: -1 }] },
      startAfterEnd: {
        ...validAnswer,
        evidence: [scene, { ...scene, startSeconds: 800, endSeconds: 700 }],
      },
      missingKey: { answer: validAnswer.answer },
      wrongType: { ...validAnswer, evidence: [scene, { ...scene, startSeconds: '1:30' }] },
    }),
  )('$name', ({ data }) => {
    const error = expectGeminiFailure(parseCompleted(data), 'GEMINI_RESPONSE_INVALID', 3410)
    expect(error.cause).toBeInstanceOf(ZodError)
  })

  it(caseTitle(cases.unexpectedException), () => {
    const cause = new TypeError('unexpected parser failure')
    using parseJson = vi.spyOn(JSON, 'parse')
    parseJson.mockImplementationOnce(() => {
      throw cause
    })
    const interaction: Pick<GoogleGenAIInteraction, 'status' | 'output_text'> = {
      status: 'completed',
      output_text: '{}',
    }
    let thrown: unknown
    try {
      parseAnalysisResponse(interaction)
    } catch (error) {
      thrown = error
    }
    assert(thrown !== undefined, 'Expected parseAnalysisResponse to throw')
    expect(thrown).toBe(cause)
  })
})
