import { describe, expect, it } from 'vitest'

import { AppError, type ErrorName } from '#src/errors/index'
import { classifyGeminiError } from '#src/gemini/classifyGeminiError'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { classifyGeminiErrorSuite } from '#test/cases/unit/gemini/classifyGeminiError'

const cases = classifyGeminiErrorSuite.cases
const reason = 'FREE_TIER_VERIFICATION_REQUIRED'

/**
 * Builds a value shaped like the SDK's HTTP error for HTTP 403.
 *
 * @param body - Value serialized as the response body.
 * @returns An Error with status 403 and the body as a JSON string.
 */
const forbidden = (body: unknown): Error =>
  Object.assign(new Error('403'), { status: 403, body: JSON.stringify(body) })

/**
 * Classifies an error with a signal that has not aborted.
 *
 * @param error - The rejected value to classify.
 * @returns The classified error.
 */
const classify = (error: unknown): AppError =>
  classifyGeminiError(error, new AbortController().signal)

/**
 * Checks the name, code, and cause of a classified error.
 *
 * @param error - Error returned by classifyGeminiError.
 * @param name - Expected error name.
 * @param code - Expected error code.
 * @param cause - The value that was classified.
 * @returns No value.
 */
const expectAnalysisError = (error: AppError, name: ErrorName, code: number, cause: unknown) => {
  expect(error).toBeInstanceOf(AppError)
  expect(error.name).toBe(name)
  expect(error.code).toBe(code)
  expect(error.cause).toBe(cause)
}

describe('classifyGeminiError', () => {
  it.each(
    caseRows(cases.ignoredDetails, {
      detailsNotArray: forbidden({ error: { code: 403, details: { reason } } }),
      otherDetailType: forbidden({
        error: { code: 403, details: [{ '@type': 'type.googleapis.com/google.rpc.Help', reason }] },
      }),
      malformedArrayEntry: forbidden([
        {
          error: {
            code: 403,
            details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason }],
          },
        },
        'not an error object',
      ]),
    }),
  )('$name', ({ data }) => {
    expectAnalysisError(classify(data), 'GEMINI_VIDEO_REJECTED', 3405, data)
  })

  it(caseTitle(cases.reasonWithoutDomain), () => {
    const error = forbidden({
      error: {
        code: 403,
        details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason }],
      },
    })

    expectAnalysisError(classify(error), 'GEMINI_QUOTA_EXCEEDED', 3403, error)
  })

  it(caseTitle(cases.statusWithoutBody), () => {
    const error = Object.assign(new Error('429'), { status: 429, body: undefined })

    expectAnalysisError(classify(error), 'GEMINI_RATE_LIMITED', 3404, error)
  })

  it.each(
    caseRows(cases.noNumericStatus, {
      stringStatus: Object.assign(new Error('403'), { status: '403', body: '' }),
      nonError: 'fetch failed',
    }),
  )('$name', ({ data }) => {
    expectAnalysisError(classify(data), 'GEMINI_NETWORK_ERROR', 3408, data)
  })
})
