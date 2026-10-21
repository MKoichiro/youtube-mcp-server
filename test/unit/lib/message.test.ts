import { describe, expect, it } from 'vitest'
import { formatMessage } from '../../../lib/message.ts'
import { messageSuite } from '../../cases/unit/lib/message.ts'
import { caseRows, caseTitle } from '../../cases/helpers.ts'

const cases = messageSuite.cases

describe('formatMessage', () => {
  // 同じ名前を複数回使い，すべての出現を展開しながら未指定の変数を残すことを確認する．
  it(caseTitle(cases.repeatedParameters), () => {
    expect(formatMessage('{name}: {value} / {name} / {missing}', { name: 'count', value: 0 })).toBe(
      'count: 0 / count / {missing}',
    )
    expect(formatMessage('plain message')).toBe('plain message')
  })

  // 空文字や null なども与え，真偽値判定で脱落せず String の規則で変換されることを確認する．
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

  // 継承プロパティと置換構文を含む値を使い，意図しない参照や再展開を防ぐことを確認する．
  it(caseTitle(cases.safeSubstitution), () => {
    expect(formatMessage('{toString} / {constructor}')).toBe('{toString} / {constructor}')
    expect(formatMessage('{value}', { value: '$& {other}', other: 'expanded' })).toBe('$& {other}')
  })

  // 有効な名前と対象外の名前を並べ，テンプレートが受け付ける識別子の境界を確認する．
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

  // 凍結した変数と例外を投げる値を使い，入力を変更せず変換失敗をそのまま伝えることを確認する．
  it(caseTitle(cases.parameterFailures), () => {
    const params = Object.freeze({ value: '{next}' })
    expect(formatMessage('{value}', params)).toBe('{next}')
    expect(params).toEqual({ value: '{next}' })
    const error = new Error('Cannot convert')
    const unformattable = {
      value: {
        toString() {
          throw error
        },
      },
    }
    const inaccessible = Object.defineProperty({}, 'value', {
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
