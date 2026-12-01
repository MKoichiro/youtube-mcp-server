import { describe, expect, expectTypeOf, it } from 'vitest'

import { type MessageParams } from '#lib/message'
import type { Failure, Result as GenericResult } from '#lib/result/index'
import { AppError, type AppErrorArgs } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { resultSuite } from '#test/cases/unit/result/result'

const cases = resultSuite.cases

describe('success', () => {
  // Preserve falsy success values without marking them missing or adding an error.
  it.each(
    caseRows(cases.successfulValue, {
      zero: 0,
      false: false,
      emptyString: '',
      null: null,
      undefined: undefined,
    }),
  )('$name', ({ data: data }) => {
    expect(success(data)).toStrictEqual({ ok: true, data })
  })

  // Compare references to verify that the caller's object is retained.
  it(caseTitle(cases.successReference), () => {
    const data = Object.freeze({ videoId: 'dQw4w9WgXcQ', thumbnails: Object.freeze([]) })
    const result = success(data)

    expect(result).toStrictEqual({ ok: true, data })
    expect(result.data).toBe(data)
  })
})

describe('failure', () => {
  it(caseTitle(cases.forwardFailureType), () => {
    type InputFailure = Extract<Result<string>, { ok: false }>
    type Output = Result<number, string[]>

    expectTypeOf<Output>().toEqualTypeOf<GenericResult<number, AppError, string[]>>()
    expectTypeOf<InputFailure>().toExtend<Output>()
    expectTypeOf<InputFailure>().toExtend<Result<number>>()
  })

  // Keep the detection site and original exception visible above the result helper in diagnostics.
  it(caseTitle(cases.classifiedFailure), () => {
    const cause = new Error('original connection failure')
    const causeStack = cause.stack
    const params = { timeoutMs: 10_000 }
    /**
     * Creates a timeout failure at a predictable call site.
     *
     * @returns The failure result containing the supplied parameters and cause.
     */
    const detectFailure = () => failure('YOUTUBE_TIMEOUT', { params, cause })
    const result = detectFailure()

    expectTypeOf(result).toEqualTypeOf<Failure<AppError>>()

    expect(result).toStrictEqual({ ok: false, error: result.error })
    expect(result.error).toBeInstanceOf(AppError)
    expect(result.error.name).toBe('YOUTUBE_TIMEOUT')
    expect(result.error.code).toBe(3001)
    expect(result.error.level).toBe('warn')
    expect(result.error.message).toBe('YouTube API request timed out after 10000 ms.')
    expect(result.error.params).toBe(params)
    expect(result.error.cause).toBe(cause)
    expect(cause.message).toBe('original connection failure')
    expect(cause.stack).toBe(causeStack)
    expect(result.error.stack?.split('\n')[1]).toContain('detectFailure')
    expect(result.error.stack).not.toContain('at failure ')
    expect(result.error.stack).not.toContain('at new AppError')
  })

  it(caseTitle(cases.attachFailureData), () => {
    const cause = new Error('original request failure')
    const params = { timeoutMs: 10_000 }
    /**
     * Creates an error at the original detection site before its caller attaches a result body.
     *
     * @returns The timeout error containing the original parameters and cause.
     */
    const detectError = () => new AppError('YOUTUBE_TIMEOUT', { params, cause })
    const error = detectError()
    const originalStack = error.stack
    const data = Object.freeze({ added: 1 })

    const result = failure(error, data)

    expectTypeOf(result).toEqualTypeOf<Failure<AppError, typeof data>>()
    expectTypeOf(result.data).toEqualTypeOf<typeof data>()
    expect(result).toStrictEqual({ ok: false, error, data })
    expect(result.data).toBe(data)
    expect(result.error).toBe(error)
    expect(result.error.params).toBe(params)
    expect(result.error.cause).toBe(cause)
    expect(result.error.stack).toBe(originalStack)
    expect(result.error.stack?.split('\n')[1]).toContain('detectError')
  })

  it(caseTitle(cases.omitUndefinedFailureData), () => {
    const error = new AppError('INPUT_INVALID_VIDEO')

    const result = failure(error, undefined)

    expectTypeOf(result).toEqualTypeOf<Failure<AppError>>()
    expect(result).toStrictEqual({ ok: false, error })
    expect(Object.hasOwn(result, 'data')).toBe(false)
    expect(result.error).toBe(error)
  })

  // Fixed messages require no options and an omitted cause produces no property.
  it(caseTitle(cases.fixedFailure), () => {
    const result = failure('INPUT_INVALID_VIDEO')

    expect(result.error.name).toBe('INPUT_INVALID_VIDEO')
    expect(result.error.params).toEqual({})
    expect(result.error.cause).toBeUndefined()
    expect(Object.hasOwn(result.error, 'cause')).toBe(false)
  })

  // Accept optional diagnostics on the same terms as direct AppError construction and preserve references.
  const cause = new Error('original validation failure')
  const params = {
    details: [{ path: '$.items.0.snippet.title', message: 'Expected a string or null' }],
  }
  it.each(
    caseRows(cases.optionalFailureDetails, {
      omittedOptions: {
        args: ['YOUTUBE_RESPONSE_INVALID'],
        expectedParams: undefined,
        expectedCause: undefined,
      },
      undefinedOptions: {
        args: ['YOUTUBE_RESPONSE_INVALID', undefined],
        expectedParams: undefined,
        expectedCause: undefined,
      },
      causeOnly: {
        args: ['YOUTUBE_RESPONSE_INVALID', { cause }],
        expectedParams: undefined,
        expectedCause: cause,
      },
      withDetails: {
        args: ['YOUTUBE_RESPONSE_INVALID', { params, cause }],
        expectedParams: params,
        expectedCause: cause,
      },
    } satisfies Record<
      string,
      {
        args: AppErrorArgs
        expectedParams: MessageParams | undefined
        expectedCause: Error | undefined
      }
    >),
  )('$name', ({ data: { args, expectedParams, expectedCause } }) => {
    const result = failure(...args)

    expect(result.error).toBeInstanceOf(AppError)
    expect(result.error.name).toBe('YOUTUBE_RESPONSE_INVALID')
    expect(result.error.message).toBe('Invalid YouTube API response.')
    if (expectedParams === undefined) {
      expect(result.error.params).toEqual({})
    } else {
      expect(result.error.params).toBe(expectedParams)
    }
    expect(result.error.cause).toBe(expectedCause)
    expect(Object.hasOwn(result.error, 'cause')).toBe(expectedCause !== undefined)
  })

  // Preserve null, undefined and arbitrary objects because JavaScript can throw any value.
  it.each(
    caseRows(cases.explicitFailureCause, {
      null: null,
      undefined: undefined,
      string: 'private thrown text',
      object: { reason: 'private detail' },
    }),
  )('$name', ({ data: cause }) => {
    const result = failure('UNEXPECTED_ERROR', { cause })

    expect(Object.hasOwn(result.error, 'cause')).toBe(true)
    expect(result.error.cause).toBe(cause)
    expect(result.error.message).toBe('An unexpected error occurred while processing the request.')
  })
})
