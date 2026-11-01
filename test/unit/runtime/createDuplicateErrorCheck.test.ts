import { describe, expect, it } from 'vitest'

import { createDuplicateErrorCheck } from '#src/runtime/createDuplicateErrorCheck'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createDuplicateErrorCheckSuite } from '#test/cases/unit/runtime/createDuplicateErrorCheck'

const cases = createDuplicateErrorCheckSuite.cases

describe('createDuplicateErrorCheck', () => {
  it(caseTitle(cases.repeatedError), () => {
    const isDuplicateError = createDuplicateErrorCheck()
    const error = new Error('failure')

    expect(isDuplicateError(error)).toBe(false)
    expect(isDuplicateError(error)).toBe(true)
  })

  it(caseTitle(cases.separateErrors), () => {
    const isDuplicateError = createDuplicateErrorCheck()

    expect(isDuplicateError(new Error('failure'))).toBe(false)
    expect(isDuplicateError(new Error('failure'))).toBe(false)
  })

  it.each(
    caseRows(cases.nonErrorValues, {
      string: 'failure',
      nullValue: null,
      undefinedValue: undefined,
    }),
  )('$name', ({ data: value }) => {
    const isDuplicateError = createDuplicateErrorCheck()

    expect(isDuplicateError(value)).toBe(false)
    expect(isDuplicateError(value)).toBe(false)
  })

  it(caseTitle(cases.independentChecks), () => {
    const error = new Error('failure')

    expect(createDuplicateErrorCheck()(error)).toBe(false)
    expect(createDuplicateErrorCheck()(error)).toBe(false)
  })
})
