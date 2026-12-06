import { describe, expect, it } from 'vitest'

import { hasYoutubeAccessForOperation, resolveYoutubeAccess } from '#src/auth/youtubeAccess'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { caseRows } from '#test/cases/helpers'
import { youtubeAccessSuite } from '#test/cases/unit/auth/youtubeAccess'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = youtubeAccessSuite.cases
const readScope = 'https://www.googleapis.com/auth/youtube.readonly'
const writeScope = 'https://www.googleapis.com/auth/youtube.force-ssl'

describe('resolveYoutubeAccess', () => {
  it.each(
    caseRows(cases.readOnly, {
      alone: [readScope],
      withOther: ['email', readScope, 'profile'],
    }),
  )('$name', ({ data }) => {
    expect(resolveYoutubeAccess(data)).toStrictEqual(success('readOnly'))
  })

  it.each(
    caseRows(cases.readWrite, {
      alone: [writeScope],
      readFirst: [readScope, writeScope],
      writeFirst: [writeScope, readScope],
      repeated: [writeScope, writeScope, 'email'],
    }),
  )('$name', ({ data }) => {
    expect(resolveYoutubeAccess(data)).toStrictEqual(success('readWrite'))
  })

  it.each(
    caseRows(cases.denied, {
      empty: [],
      unrelated: ['email'],
      suffix: [`${readScope}.extra`],
      wrongCase: [writeScope.toUpperCase()],
      uppercaseRead: [readScope.toUpperCase()],
      tab: [`email\t${readScope}`],
      shortName: ['youtube.force-ssl'],
    }),
  )('$name', ({ data }) => {
    expectAuthFailure(resolveYoutubeAccess(data), EN.AUTH_SCOPE_NOT_GRANTED, 3227)
  })
})

describe('hasYoutubeAccessForOperation', () => {
  it.each(
    caseRows(cases.operationAccess, {
      readWithReadOnly: { operation: 'read', access: 'readOnly', expected: true },
      readWithReadWrite: { operation: 'read', access: 'readWrite', expected: true },
      commentsWithReadOnly: { operation: 'readComments', access: 'readOnly', expected: false },
      commentsWithReadWrite: { operation: 'readComments', access: 'readWrite', expected: true },
      writeWithReadOnly: { operation: 'write', access: 'readOnly', expected: false },
      writeWithReadWrite: { operation: 'write', access: 'readWrite', expected: true },
    } as const),
  )('$name', ({ data }) => {
    expect(hasYoutubeAccessForOperation(data.operation, data.access)).toBe(data.expected)
  })
})
