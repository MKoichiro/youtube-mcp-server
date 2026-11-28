import { describe, expect, it } from 'vitest'

import { formatMessage } from '#lib/message'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { messageSuite } from '#test/cases/unit/lib/message'

const cases = messageSuite.cases

describe('formatMessage', () => {
  // Expand every occurrence of repeated names and leave missing variables intact.
  it(caseTitle(cases.repeatedParameters), () => {
    expect(formatMessage('{name}: {value} / {name} / {missing}', { name: 'count', value: 0 })).toBe(
      'count: 0 / count / {missing}',
    )
    expect(formatMessage('plain message')).toBe('plain message')
  })

  // Include empty strings and null to exercise String conversion even for falsy values.
  it.each(
    caseRows(cases.parameterConversion, {
      boolean: { value: false, expected: 'false' },
      null: { value: null, expected: 'null' },
      undefined: { value: undefined, expected: 'undefined' },
      emptyString: { value: '', expected: '' },
      array: { value: [1, 2], expected: '1,2' },
    }),
  )('$name', ({ data: { value, expected } }) => {
    expect(formatMessage('{value}', { value })).toBe(expected)
  })

  // Use inherited properties and replacement syntax to check own-property access and prevent recursive expansion.
  it(caseTitle(cases.safeSubstitution), () => {
    expect(formatMessage('{toString} / {constructor}')).toBe('{toString} / {constructor}')
    expect(formatMessage('{value}', { value: '$& {other}', other: 'expanded' })).toBe('$& {other}')
  })

  // Mix valid and excluded names to check the template's identifier syntax.
  it(caseTitle(cases.placeholderNames), () => {
    expect(
      formatMessage('{_value2} / {9value} / {a-b} / {名前} / {}', {
        _value2: 'accepted',
        '9value': 'rejected',
        'a-b': 'rejected',
        名前: 'rejected',
      }),
    ).toBe('accepted / {9value} / {a-b} / {名前} / {}')
  })

  // Freeze the variables and use a throwing value to verify immutability and error propagation.
  it(caseTitle(cases.parameterFailures), () => {
    const params = Object.freeze({ value: '{next}' })
    expect(formatMessage('{value}', params)).toBe('{next}')
    expect(params).toEqual({ value: '{next}' })
    const error = new Error('Cannot convert')
    const unformattable = {
      value: {
        /**
         * Simulates a parameter whose string conversion fails.
         *
         * @returns Never returns.
         * @throws The error supplied by the test.
         */
        toString() {
          throw error
        },
      },
    }
    const inaccessible = Object.defineProperty({}, 'value', {
      /**
       * Simulates a parameter that fails on property access.
       *
       * @returns Never returns.
       * @throws The error supplied by the test.
       */
      get() {
        throw error
      },
    })
    for (const invalidParams of [unformattable, inaccessible]) {
      let caught: unknown
      try {
        formatMessage('{value}', invalidParams)
      } catch (cause) {
        caught = cause
      }
      expect(caught).toBe(error)
    }
  })
})
