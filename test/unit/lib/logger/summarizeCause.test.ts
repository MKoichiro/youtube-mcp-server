import { describe, expect, it } from 'vitest'

import { summarizeCause } from '#lib/logger/summarizeCause'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { summarizeCauseSuite } from '#test/cases/unit/lib/logger/summarizeCause'

const cases = summarizeCauseSuite.cases

describe('summarizeCause', () => {
  // Chain two causes and check that summarization preserves the exceptions and includes only diagnostic names and codes.
  it(caseTitle(cases.errorChain), () => {
    const root = Object.assign(new TypeError('private root'), {
      code: 17,
      detail: 'private detail',
    })
    const cause = Object.assign(new Error('private wrapper', { cause: root }), {
      code: 'ECONNRESET',
    })
    const stack = cause.stack
    expect(summarizeCause(cause)).toEqual({
      name: 'Error',
      code: 'ECONNRESET',
      cause: { name: 'TypeError', code: 17, cause: undefined },
    })
    expect(cause.cause).toBe(root)
    expect(cause.message).toBe('private wrapper')
    expect(cause.stack).toBe(stack)
    expect(root.detail).toBe('private detail')
  })

  // Make secret getters throw to verify that summarization never reads those fields.
  it(caseTitle(cases.privateGetters), () => {
    const cause = new Error('private')
    // Force lazy stack generation before installing the getters under test.
    void cause.stack
    for (const key of ['message', 'stack', 'detail']) {
      Object.defineProperty(cause, key, {
        /**
         * Detects accidental access to private error fields.
         *
         * @returns Never returns.
         * @throws An Error when the protected field is read.
         */
        get() {
          throw new Error('Private field was read')
        },
      })
    }
    expect(summarizeCause(cause)).toEqual({ name: 'Error', code: undefined, cause: undefined })
  })

  // Summarize non-Error values by type without recording the values themselves.
  it.each(
    caseRows(cases.nonErrorType, {
      string: { value: 'private', expected: 'string' },
      number: { value: 42, expected: 'number' },
      boolean: { value: false, expected: 'boolean' },
      null: { value: null, expected: 'null' },
      undefined: { value: undefined, expected: 'undefined' },
      object: { value: { message: 'private' }, expected: 'object' },
      array: { value: ['private'], expected: 'object' },
      bigint: { value: 1n, expected: 'bigint' },
      symbol: { value: Symbol('private'), expected: 'symbol' },
      function: { value: () => 'private', expected: 'function' },
    }),
  )('$name', ({ data: { value, expected } }) => {
    expect(summarizeCause(value)).toEqual({ valueType: expected })
  })

  // Distinguish an explicitly undefined cause from an absent cause.
  it(caseTitle(cases.explicitUndefinedCause), () => {
    expect(summarizeCause(new Error('private', { cause: undefined }))).toEqual({
      name: 'Error',
      code: undefined,
      cause: { valueType: 'undefined' },
    })
    expect(summarizeCause(new Error('private'))).toEqual({
      name: 'Error',
      code: undefined,
      cause: undefined,
    })
  })

  // Pass an inherited cause and object-valued code to check that summaries omit unnecessary chains and details.
  it(caseTitle(cases.inheritedCauseAndInvalidCode), () => {
    class VendorError extends Error {}
    Object.defineProperty(VendorError.prototype, 'cause', { value: new Error('private inherited') })
    const cause = Object.assign(new VendorError('private'), { code: { secret: 'private' } })
    expect(summarizeCause(cause)).toEqual({ name: 'Error', code: undefined, cause: undefined })
  })

  // Create a cycle between two errors and verify that summarization terminates and preserves references.
  it(caseTitle(cases.circularCause), () => {
    const first = new Error('first')
    const second = new TypeError('second', { cause: first })
    first.cause = second
    expect(summarizeCause(first)).toEqual({
      name: 'Error',
      code: undefined,
      cause: { name: 'TypeError', code: undefined, cause: { circular: true } },
    })
    expect(first.cause).toBe(second)
    expect(second.cause).toBe(first)
  })
})
