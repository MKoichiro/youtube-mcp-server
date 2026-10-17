import { describe, expect, it } from 'vitest'
import { summarizeCause } from '../../../src/lib/logger/core/summarizeCause.ts'

describe('summarizeCause', () => {
  // 原因を二段つなぎ，診断用の名前とコードだけを取り出して元の例外を保つことを確認する．
  it('Error の名前・コード・原因だけを残し，元の例外を変更しない', () => {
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
  it('元原因の message・stack・追加属性は読み取りもしない', () => {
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
  it.each([
    { label: '文字列', value: 'private', expected: 'string' },
    { label: '数値', value: 42, expected: 'number' },
    { label: '真偽値', value: false, expected: 'boolean' },
    { label: 'null', value: null, expected: 'null' },
    { label: 'undefined', value: undefined, expected: 'undefined' },
    { label: 'オブジェクト', value: { message: 'private' }, expected: 'object' },
    { label: '配列', value: ['private'], expected: 'object' },
    { label: 'BigInt', value: 1n, expected: 'bigint' },
    { label: 'Symbol', value: Symbol('private'), expected: 'symbol' },
    { label: '関数', value: () => 'private', expected: 'function' },
  ])('Error 以外の $label は値を記録せず種類だけ返す', ({ value, expected }) => {
    expect(summarizeCause(value)).toEqual({ valueType: expected })
  })

  // cause の明示的な undefined と未指定を比べ，存在する原因を省略と混同しないことを確認する．
  it('自身にある undefined の cause と未指定の cause を区別する', () => {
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
  it('継承した cause を辿らず，文字列・数値以外の code を除外する', () => {
    class VendorError extends Error {}
    Object.defineProperty(VendorError.prototype, 'cause', { value: new Error('private inherited') })
    const cause = Object.assign(new VendorError('private'), { code: { secret: 'private' } })
    expect(summarizeCause(cause)).toEqual({ name: 'Error', code: undefined, cause: undefined })
  })

  // 二つの Error を循環させ，参照を変更せず有限の要約で処理を終えることを確認する．
  it('循環する原因を再訪した地点で打ち切る', () => {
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
