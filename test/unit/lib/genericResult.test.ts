import { describe, expect, it } from 'vitest'

import { failure, type Result } from '#lib/result/index'
import { caseTitle } from '#test/cases/helpers'
import { genericResultSuite } from '#test/cases/unit/lib/genericResult'

const cases = genericResultSuite.cases

describe('generic Result', () => {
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
