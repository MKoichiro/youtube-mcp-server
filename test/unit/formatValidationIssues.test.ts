import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { formatValidationIssues, formatIssuePath } from '../../src/formatValidationIssues.ts'
import { formatValidationIssuesSuite } from '../cases/unit/formatValidationIssues.ts'
import { caseRows, caseTitle } from '../cases/helpers.ts'

const cases = formatValidationIssuesSuite.cases

describe('formatIssuePath', () => {
  it.each(
    caseRows(cases.pathFormatting, {
      rootWithoutParent: { path: [], parentPath: undefined, expected: '$' },
      rootWithParent: { path: [], parentPath: '$.items', expected: '$.items' },
      rootWithEmptyParent: { path: [], parentPath: '', expected: '' },
      relativeWithoutParent: { path: [0, 'width'], parentPath: undefined, expected: '0.width' },
      relativeWithEmptyParent: { path: [0, 'width'], parentPath: '', expected: '0.width' },
      nestedFromRoot: {
        path: ['items', 0, 'snippet'],
        parentPath: '$',
        expected: '$.items.0.snippet',
      },
      relativeWithParent: {
        path: [0, 'width'],
        parentPath: '$.thumbnails',
        expected: '$.thumbnails.0.width',
      },
    }),
  )('$name', ({ data: { path, parentPath, expected } }) => {
    expect(formatIssuePath(path, parentPath)).toBe(expected)
  })

  // 表示用の表記であり，キーを JSONPath としてエスケープする契約ではない．
  it(caseTitle(cases.pathImmutability), () => {
    const field = Symbol('field')
    const path = Object.freeze(['key.with.dot', field, 0])

    expect(formatIssuePath(path, '$')).toBe('$.key.with.dot.Symbol(field).0')
    expect(path).toEqual(['key.with.dot', field, 0])
  })
})

describe('formatValidationIssues', () => {
  // 実装の整形関数から期待値を作らず，表示契約を固定値で確認する．
  it(caseTitle(cases.orderedDetails), () => {
    const error = new z.ZodError([
      { code: 'custom', path: ['items', 0, 'width'], message: 'Expected an integer' },
      { code: 'custom', path: ['items', 0, 'width'], message: 'Expected a non-negative value' },
      { code: 'custom', path: ['items', 1, 'url'], message: 'Expected a non-empty string' },
    ])

    expect(formatValidationIssues(error, '$')).toEqual([
      { path: '$.items.0.width', message: 'Expected an integer' },
      { path: '$.items.0.width', message: 'Expected a non-negative value' },
      { path: '$.items.1.url', message: 'Expected a non-empty string' },
    ])
  })

  it(caseTitle(cases.rootDetails), () => {
    const error = new z.ZodError([{ code: 'custom', path: [], message: 'Expected an object' }])

    expect(formatValidationIssues(error)).toEqual([{ path: '$', message: 'Expected an object' }])
    expect(formatValidationIssues(error, '$.snippet')).toEqual([
      { path: '$.snippet', message: 'Expected an object' },
    ])
  })

  it(caseTitle(cases.emptyDetails), () => {
    expect(formatValidationIssues(new z.ZodError([]), '$')).toEqual([])
  })

  it(caseTitle(cases.detailsImmutability), () => {
    const error = new z.ZodError([
      { code: 'custom', path: ['width'], message: 'Expected an integer' },
    ])
    const originalIssues = structuredClone(error.issues)
    const details = formatValidationIssues(error, '$')

    expect(details).toEqual([{ path: '$.width', message: 'Expected an integer' }])
    Object.assign(details[0]!, { path: 'changed', message: 'changed' })

    expect(error.issues).toEqual(originalIssues)
    expect(formatValidationIssues(error, '$')).toEqual([
      { path: '$.width', message: 'Expected an integer' },
    ])
  })
})
