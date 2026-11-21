import { describe, expect, it } from 'vitest'

import { captionSchema } from '#src/youtubeDataApi/videoInfo/videoValueSchemas'
import { caseRows } from '#test/cases/helpers'
import { captionSchemaSuite } from '#test/cases/unit/youtubeDataApi/videoInfo/captionSchema'

const cases = captionSchemaSuite.cases

// 期待する説明は製品のスキーマから取得せず，受理条件に対応する値をテスト側へ明記する．
const invalidValueMessage = 'Expected "true", "false", or null'

describe('captionSchema', () => {
  // 正常：API が返す 2 つの文字列を指定し，対応する真偽値へ変換することを確認する．
  it.each(
    caseRows(cases.validCaption, {
      trueString: { caption: 'true', expected: true },
      falseString: { caption: 'false', expected: false },
    }),
  )('$name', ({ data: { caption, expected } }) => {
    expect(captionSchema.safeParse(caption)).toEqual({ success: true, data: expected })
  })

  // 準正常：未提供の値は保持する．動画情報全体で null にそろえる処理とは分けて確認する．
  it.each(
    caseRows(cases.absentCaption, {
      undefined: undefined,
      null: null,
    }),
  )('$name', ({ data: caption }) => {
    expect(captionSchema.safeParse(caption)).toEqual({ success: true, data: caption })
  })

  // 異常：2 つの文字列以外を指定し，真偽値や表記の違う文字列を変換せずに拒否することを確認する．
  it.each(
    caseRows(cases.invalidValue, {
      booleanTrue: true,
      booleanFalse: false,
      capitalized: 'True',
      uppercase: 'FALSE',
      empty: '',
      surroundingSpace: ' true ',
      numericString: '1',
      number: 1,
    }),
  )('$name', ({ data: caption }) => {
    const result = captionSchema.safeParse(caption)

    expect(result.success).toBe(false)
    if (result.success) {
      throw new Error('Expected an invalid caption value')
    }

    // この部品スキーマは caption 自体を検証するため，問題の相対パスは常に [] になる．
    const details = result.error.issues.map(({ path, message }) => ({ path, message }))
    expect(details).toEqual([{ path: [], message: invalidValueMessage }])
  })
})
