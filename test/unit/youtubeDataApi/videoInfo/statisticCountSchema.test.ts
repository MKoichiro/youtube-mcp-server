import { describe, expect, it } from 'vitest'

import { statisticCountSchema } from '#src/youtubeDataApi/videoInfo/videoValueSchemas'
import { caseRows } from '#test/cases/helpers'
import { statisticCountSchemaSuite } from '#test/cases/unit/youtubeDataApi/videoInfo/statisticCountSchema'

const cases = statisticCountSchemaSuite.cases

// 期待する説明は製品のスキーマから取得せず，受理条件に対応する値をテスト側へ明記する．
const invalidTypeMessage = 'Expected a string'
const invalidFormatMessage = 'Expected a non-negative decimal integer string'
const outOfRangeMessage = 'Expected a value within the unsigned 64-bit integer range'

// この部品スキーマは統計値自体を検証するため，問題の相対パスは常に [] になる．
// 欠損の扱いと，レスポンス全体からのパスは，parseVideosResponse のテストで確認する．
const expectFailure = (count: unknown, message: string) => {
  const result = statisticCountSchema.safeParse(count)

  expect(result.success).toBe(false)
  if (result.success) {
    throw new Error('Expected an invalid statistic count')
  }

  const details = result.error.issues.map(({ path, message }) => ({ path, message }))
  expect(details).toEqual([{ path: [], message }])
}

describe('statisticCountSchema', () => {
  // 正常：uint64 の範囲の 10 進数字文字列を指定し，数値へ変換せず同じ文字列を返すことを確認する．
  it.each(
    caseRows(cases.validCount, {
      zero: '0',
      ordinary: '12345',
      aboveSafeInteger: '9007199254740993',
      uint64Maximum: '18446744073709551615',
      leadingZeros: '007',
    }),
  )('$name', ({ data: count }) => {
    expect(statisticCountSchema.safeParse(count)).toEqual({ success: true, data: count })
  })

  // 異常：uint64 の上限を超える数字文字列を指定し，範囲の不正として拒否することを確認する．
  it.each(
    caseRows(cases.outOfRange, {
      justAboveUint64Maximum: '18446744073709551616',
      veryLongDigits: '9'.repeat(400),
    }),
  )('$name', ({ data: count }) => {
    expectFailure(count, outOfRangeMessage)
  })

  // 異常：数字以外を含む文字列を指定し，BigInt に渡さず形式の不正として拒否することを確認する．
  it.each(
    caseRows(cases.invalidFormat, {
      empty: '',
      negative: '-1',
      positiveSign: '+1',
      fraction: '1.5',
      exponent: '1e3',
      hexadecimal: '0x10',
      leadingSpace: ' 1',
      trailingLineFeed: '1\n',
      fullWidthDigits: '１２',
      malformedLargeNumber: `${'9'.repeat(400)}x`,
    }),
  )('$name', ({ data: count }) => {
    expectFailure(count, invalidFormatMessage)
  })

  // 異常：文字列以外の値を指定し，数値からの変換や欠損の補完をせずに拒否することを確認する．
  it.each(
    caseRows(cases.invalidType, {
      number: 12,
      bigint: 12n,
      boolean: false,
      null: null,
      undefined: undefined,
      array: ['12'],
    }),
  )('$name', ({ data: count }) => {
    expectFailure(count, invalidTypeMessage)
  })
})
