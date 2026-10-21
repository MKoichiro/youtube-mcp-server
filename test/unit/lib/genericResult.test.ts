import { describe, expect, it } from 'vitest'
import { failure, type Result } from '../../../lib/result/index.ts'
import { genericResultSuite } from '../../cases/unit/lib/genericResult.ts'
import { caseTitle } from '../../cases/helpers.ts'

const cases = genericResultSuite.cases

describe('generic Result', () => {
  // 基盤の failure はエラーを生成せず，Error 以外の失敗表現もそのまま包む．
  it(caseTitle(cases.applicationFailureValue), () => {
    const error = { reason: 'capacity', retryAfterMs: 500 }
    const result: Result<never, typeof error> = failure(error)

    expect(result).toStrictEqual({ ok: false, error })
    expect(result.error).toBe(error)
  })

  // アプリ側の failure と異なり，すでに存在するエラーの生成位置を書き換えない．
  it(caseTitle(cases.existingError), () => {
    const error = new TypeError('Invalid payload')
    const stack = error.stack
    const result = failure(error)

    expect(result.error).toBe(error)
    expect(result.error.stack).toBe(stack)
  })
})
