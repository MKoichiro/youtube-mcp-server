import type { GoogleGenAIInteraction } from '@google/genai'
import { assert, describe, expect, it, vi } from 'vitest'
import { ZodError } from 'zod'

import { AppError, type ErrorName } from '#src/errors/index'
import { parseAnalysisResponse } from '#src/gemini/parseAnalysisResponse'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseAnalysisResponseSuite } from '#test/cases/unit/gemini/parseAnalysisResponse'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = parseAnalysisResponseSuite.cases
const description = 'The speaker starts a new topic.'
// A scene as Gemini returns it, and the same scene after parsing.
const scene = { startTime: '11:27', endTime: '11:30', description }
const parsedScene = { startSeconds: 687, endSeconds: 690, description }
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
      minutesSeconds: { evidence: [scene], expected: [parsedScene] },
      hoursMinutesSeconds: {
        evidence: [{ startTime: '1:02:15', endTime: '1:02:40', description }],
        expected: [{ startSeconds: 3735, endSeconds: 3760, description }],
      },
      lenientFirstField: {
        evidence: [{ startTime: '09:40', endTime: '75:10', description }],
        expected: [{ startSeconds: 580, endSeconds: 4510, description }],
      },
      oneDigitFields: {
        evidence: [
          { startTime: '9:39', endTime: '10:5', description },
          { startTime: '1:2:5', endTime: '1:2:15', description },
        ],
        expected: [
          { startSeconds: 579, endSeconds: 605, description },
          { startSeconds: 3725, endSeconds: 3735, description },
        ],
      },
      evidenceAsGiven: {
        evidence: [
          { startTime: '18:43', endTime: '18:49', description: 'The slide changes.' },
          { startTime: '0:00', endTime: '0:00', description: 'The title appears.' },
        ],
        expected: [
          { startSeconds: 1123, endSeconds: 1129, description: 'The slide changes.' },
          { startSeconds: 0, endSeconds: 0, description: 'The title appears.' },
        ],
      },
      noEvidence: { evidence: [], expected: [] },
    }),
  )('$name', ({ data: { evidence, expected } }) => {
    const answer = 'The topic starts at about 11:27.'
    expect(parseCompleted({ answer, evidence })).toStrictEqual({
      ok: true,
      data: { answer, evidence: expected },
    })
  })

  it(caseTitle(cases.unknownKeys), () => {
    const result = parseCompleted({
      ...validAnswer,
      confidence: 'high',
      evidence: [{ ...scene, frame: 12 }],
    })
    expect(result).toStrictEqual({
      ok: true,
      data: { answer: validAnswer.answer, evidence: [parsedScene] },
    })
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
      secondsOnly: { ...validAnswer, evidence: [scene, { ...scene, startTime: '940' }] },
      threeDigitSeconds: { ...validAnswer, evidence: [scene, { ...scene, startTime: '9:040' }] },
      secondsOver59: { ...validAnswer, evidence: [scene, { ...scene, startTime: '9:60' }] },
      minutesOver59WithHours: {
        ...validAnswer,
        evidence: [scene, { ...scene, startTime: '1:60:00' }],
      },
      fractionalSeconds: { ...validAnswer, evidence: [scene, { ...scene, startTime: '9:40.5' }] },
      negativeTime: { ...validAnswer, evidence: [scene, { ...scene, startTime: '-0:01' }] },
      unsafeSeconds: {
        ...validAnswer,
        evidence: [scene, { ...scene, startTime: '9007199254740992:00' }],
      },
      startAfterEnd: {
        ...validAnswer,
        evidence: [scene, { ...scene, startTime: '13:20', endTime: '11:40' }],
      },
      missingKey: { answer: validAnswer.answer },
      wrongType: { ...validAnswer, evidence: [scene, { ...scene, startTime: 580 }] },
    }),
  )('$name', ({ data }) => {
    const error = expectGeminiFailure(parseCompleted(data), 'GEMINI_RESPONSE_INVALID', 3410)
    expect(error.cause).toBeInstanceOf(ZodError)
  })

  it.each(
    caseRows(cases.invalidTimeIssues, {
      invalidFormat: {
        times: { startTime: '13:20', endTime: '9:60' },
        issue: { code: 'invalid_format', path: ['evidence', 0, 'endTime'] },
      },
      unsafeSeconds: {
        times: { startTime: '9007199254740992:00', endTime: '11:30' },
        issue: { code: 'too_big', path: ['evidence', 0, 'startTime'] },
      },
    }),
  )('$name', ({ data: { times, issue } }) => {
    const result = parseCompleted({ ...validAnswer, evidence: [{ ...times, description }] })
    const { cause } = expectGeminiFailure(result, 'GEMINI_RESPONSE_INVALID', 3410)
    assert(cause instanceof ZodError, 'Expected a ZodError cause')
    expect(cause.issues.map(({ code, path }) => ({ code, path }))).toStrictEqual([issue])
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
