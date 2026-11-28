import { describe, expect, it } from 'vitest'
import { z } from 'zod'

import { formatIssuePath, formatValidationIssues } from '#src/formatValidationIssues'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { formatValidationIssuesSuite } from '#test/cases/unit/formatValidationIssues'

const cases = formatValidationIssuesSuite.cases

describe('formatIssuePath', () => {
  it.each(
    caseRows(cases.pathFormatting, {
      rootWithoutParent: { path: [], expected: '$' },
      arrayFromRoot: { path: [0, 'width'], expected: '$.0.width' },
      nestedFromRoot: {
        path: ['items', 0, 'snippet'],
        expected: '$.items.0.snippet',
      },
    }),
  )('$name', ({ data: { path, expected } }) => {
    expect(formatIssuePath(path)).toBe(expected)
  })

  // The display format does not promise JSONPath escaping for keys.
  it(caseTitle(cases.pathImmutability), () => {
    const field = Symbol('field')
    const path = Object.freeze(['key.with.dot', field, 0])

    expect(formatIssuePath(path)).toBe('$.key.with.dot.Symbol(field).0')
    expect(path).toEqual(['key.with.dot', field, 0])
  })
})

describe('formatValidationIssues', () => {
  // Use fixed display expectations independent of the implementation formatter.
  it(caseTitle(cases.orderedDetails), () => {
    const error = new z.ZodError([
      { code: 'custom', path: ['items', 0, 'width'], message: 'Expected an integer' },
      { code: 'custom', path: ['items', 0, 'width'], message: 'Expected a non-negative value' },
      { code: 'custom', path: ['items', 1, 'url'], message: 'Expected a non-empty string' },
    ])

    expect(formatValidationIssues(error)).toEqual([
      { path: '$.items.0.width', message: 'Expected an integer' },
      { path: '$.items.0.width', message: 'Expected a non-negative value' },
      { path: '$.items.1.url', message: 'Expected a non-empty string' },
    ])
  })

  it(caseTitle(cases.rootDetails), () => {
    const error = new z.ZodError([{ code: 'custom', path: [], message: 'Expected an object' }])

    expect(formatValidationIssues(error)).toEqual([{ path: '$', message: 'Expected an object' }])
  })

  it(caseTitle(cases.basePathDetails), () => {
    const error = new z.ZodError([
      { code: 'custom', path: ['snippet', 'title'], message: 'Expected a string or null' },
    ])

    expect(formatValidationIssues(error, ['items', 1])).toEqual([
      { path: '$.items.1.snippet.title', message: 'Expected a string or null' },
    ])
  })

  it(caseTitle(cases.emptyDetails), () => {
    expect(formatValidationIssues(new z.ZodError([]))).toEqual([])
  })

  it(caseTitle(cases.detailsImmutability), () => {
    const error = new z.ZodError([
      { code: 'custom', path: ['width'], message: 'Expected an integer' },
    ])
    const originalIssues = structuredClone(error.issues)
    const details = formatValidationIssues(error)

    expect(details).toEqual([{ path: '$.width', message: 'Expected an integer' }])
    Object.assign(details[0]!, { path: 'changed', message: 'changed' })

    expect(error.issues).toEqual(originalIssues)
    expect(formatValidationIssues(error)).toEqual([
      { path: '$.width', message: 'Expected an integer' },
    ])
  })
})
