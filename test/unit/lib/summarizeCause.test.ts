import { describe, expect, it } from 'vitest'
import { summarizeCause } from '../../../lib/logger/summarizeCause.ts'
import { summarizeCauseSuite } from '../../cases/unit/lib/summarizeCause.ts'
import { caseRows, caseTitle } from '../../cases/helpers.ts'

const cases = summarizeCauseSuite.cases

describe('summarizeCause', () => {
  // 原因を二段つなぎ，診断用の名前とコードだけを取り出して元の例外を保つことを確認する．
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

  // 秘密情報の getter が例外を投げるようにし，非公開項目を出力だけでなく参照もしないことを確認する．
  it(caseTitle(cases.privateGetters), () => {
    const cause = new Error('private')
    // stack の遅延生成を先に完了し，検証対象の getter だけを設定する．
    void cause.stack
    for (const key of ['message', 'stack', 'detail']) {
      Object.defineProperty(cause, key, {
        get() {
          throw new Error('Private field was read')
        },
      })
    }
    expect(summarizeCause(cause)).toEqual({ name: 'Error', code: undefined, cause: undefined })
  })

  // Error 以外の値を一通り与え，値そのものを漏らさず型だけを記録することを確認する．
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

  // cause の明示的な undefined と未指定を比べ，存在する原因を省略と混同しないことを確認する．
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

  // 継承した原因とオブジェクトのコードを与え，不要な連鎖や追加情報を記録しないことを確認する．
  it(caseTitle(cases.inheritedCauseAndInvalidCode), () => {
    class VendorError extends Error {}
    Object.defineProperty(VendorError.prototype, 'cause', { value: new Error('private inherited') })
    const cause = Object.assign(new VendorError('private'), { code: { secret: 'private' } })
    expect(summarizeCause(cause)).toEqual({ name: 'Error', code: undefined, cause: undefined })
  })

  // 二つの Error を循環させ，参照を変更せず有限の要約で処理を終えることを確認する．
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
