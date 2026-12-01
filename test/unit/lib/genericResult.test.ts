import { describe, expect, expectTypeOf, it } from 'vitest'

import { failure, type Result } from '#lib/result/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { genericResultSuite } from '#test/cases/unit/lib/genericResult'

const cases = genericResultSuite.cases

describe('generic Result', () => {
  it(caseTitle(cases.failureDataType), () => {
    type Failure = { readonly ok: false; readonly error: string }
    type WithItems = Result<number, string, string[]>

    expectTypeOf<{ ok: true; data: number }>().toExtend<WithItems>()
    expectTypeOf<Failure>().toExtend<WithItems>()
    expectTypeOf<Failure & { data: string[] }>().toExtend<WithItems>()
    expectTypeOf<Failure & { data: number }>().not.toExtend<WithItems>()
    expectTypeOf<Failure & { data: string[] }>().not.toExtend<Result<number, string>>()
    expectTypeOf<Failure & { data: undefined }>().not.toExtend<Result<number, string>>()
  })

  it(caseTitle(cases.failureReturnType), () => {
    type Defined = ReturnType<typeof failure<Error, number>>
    type PossiblyUndefined = ReturnType<typeof failure<Error, string | undefined>>
    type Unknown = ReturnType<typeof failure<Error, unknown>>
    type Absent = ReturnType<typeof failure<Error, undefined>>

    expectTypeOf<Defined>().toExtend<{ readonly data: number }>()
    expectTypeOf<PossiblyUndefined>().toExtend<{ readonly data?: string }>()
    expectTypeOf<PossiblyUndefined>().not.toExtend<{ readonly data: unknown }>()
    expectTypeOf<Unknown>().not.toExtend<{ readonly data: unknown }>()
    expectTypeOf<{ ok: false; error: Error; data: null }>().toExtend<Unknown>()
    expectTypeOf<{ ok: false; error: Error; data: undefined }>().not.toExtend<Unknown>()
    expectTypeOf<Absent>().toExtend<{ readonly data?: never }>()
  })

  it(caseTitle(cases.absentData), () => {
    const error = new Error('No data')
    for (const result of [failure(error), failure(error, undefined)]) {
      expect(result).toStrictEqual({ ok: false, error })
      expect(Object.hasOwn(result, 'data')).toBe(false)
      expect(result.error).toBe(error)
    }
  })

  it.each(
    caseRows(cases.definedData, {
      null: null,
      false: false,
      zero: 0,
      emptyString: '',
      emptyArray: [],
    }),
  )('$name', ({ data }) => {
    const error = new Error('With data')
    const result = failure(error, data)

    expect(result).toStrictEqual({ ok: false, error, data })
    expect(result.error).toBe(error)
    expect(result.data).toBe(data)
  })

  // Preserve the supplied failure value, including values outside the Error hierarchy.
  it(caseTitle(cases.applicationFailureValue), () => {
    const error = { reason: 'capacity', retryAfterMs: 500 }
    const result: Result<never, typeof error> = failure(error)

    expect(result).toStrictEqual({ ok: false, error })
    expect(result.error).toBe(error)
  })

  // Wrapping an existing error preserves its original creation site.
  it(caseTitle(cases.existingError), () => {
    const error = new TypeError('Invalid payload')
    const stack = error.stack
    const result = failure(error)

    expect(result.error).toBe(error)
    expect(result.error.stack).toBe(stack)
  })
})
