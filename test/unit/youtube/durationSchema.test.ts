import { describe, expect, it } from 'vitest'
import { durationSchema } from '../../../src/youtube/schemas.ts'

// 期待する説明は製品のスキーマから取得せず，受理条件に対応する値をテスト側へ明記する．
const invalidFormatMessage =
  'Expected an ISO 8601 duration with non-negative integer days, hours, minutes, or seconds'
const outOfRangeMessage = 'Expected total seconds to be a safe integer'

// この部品スキーマは duration 自体を検証するため，問題の相対パスは常に [] になる．
// AppError の分類とレスポンス全体からのパスは，parseVideoInfo のテストで確認する．
const expectFailure = (duration: unknown, message: string) => {
  const result = durationSchema.safeParse(duration)

  expect(result.success).toBe(false)
  if (result.success) throw new Error('Expected an invalid duration')

  const details = result.error.issues.map(({ path, message }) => ({ path, message }))
  expect(details).toEqual([{ path: [], message }])
  return details
}

describe('durationSchema', () => {
  // 正常：日・時間・分・秒の組合せやゼロの動画時間を指定し，総秒数へ換算できることを確認する．
  it.each([
    { durationIso: 'PT1H2M3S', duration: 3723 },
    { durationIso: 'P1DT2H3M4S', duration: 93784 },
    { durationIso: 'P1D', duration: 86400 },
    { durationIso: 'PT1H', duration: 3600 },
    { durationIso: 'PT1M', duration: 60 },
    { durationIso: 'PT1S', duration: 1 },
    { durationIso: 'PT1H3S', duration: 3603 },
    { durationIso: 'P1DT3S', duration: 86403 },
    { durationIso: 'PT90M', duration: 5400 },
    { durationIso: 'PT90S', duration: 90 },
    { durationIso: 'PT25H', duration: 90000 },
    { durationIso: 'PT0S', duration: 0 },
    { durationIso: 'P0D', duration: 0 },
    { durationIso: 'P0DT0H0M0S', duration: 0 },
    { durationIso: 'PT0001S', duration: 1 },
    { durationIso: 'P01D', duration: 86400 },
  ])('converts $durationIso to $duration seconds', ({ durationIso, duration }) => {
    const result = durationSchema.safeParse(durationIso)

    // 成功し，各入力に対応する期待した総秒数が返ることを確認する．
    expect(result).toEqual({ success: true, data: duration })
  })

  // 準正常：未提供の値は保持する．動画情報全体で null にそろえる処理とは分けて確認する．
  it.each([undefined, null])('preserves an absent duration: %s', (duration) => {
    expect(durationSchema.safeParse(duration)).toEqual({ success: true, data: duration })
  })

  // 準正常：安全な整数の上限に一致する動画時間を指定し，上限値を受け付けることを確認する．
  it.each(['PT9007199254740991S', 'PT150119987579016M31S'])(
    'accepts a total of Number.MAX_SAFE_INTEGER seconds: %s',
    (durationIso) => {
      const result = durationSchema.safeParse(durationIso)

      // 単一単位でも複数単位でも，総秒数が上限と一致すれば成功する．
      expect(result).toEqual({ success: true, data: Number.MAX_SAFE_INTEGER })
    },
  )

  // 異常：文字列以外を暗黙に文字列化せず，型の不正として報告する．
  it.each([
    { label: 'a number', input: 123 },
    { label: 'a boolean', input: false },
    { label: 'an array', input: [] },
    { label: 'an object', input: {} },
  ])('rejects $label without coercing it to a string', ({ input }) => {
    expectFailure(input, 'Expected a string or null')
  })

  // 異常：単位の欠損・順序違い・重複などの不正な表記を指定し，形式の誤りを拒否することを確認する．
  it.each(['', 'P', 'PT', 'P1DT', 'P1H', 'P1D2H', 'PT1', '1H', 'PT1M1H', 'PT1S1S', 'PT1Sextra'])(
    'rejects an invalid duration format: %j',
    (durationIso) => {
      expectFailure(durationIso, invalidFormatMessage)
    },
  )

  // 異常：年・月・週，小数，指数，符号，小文字などを指定し，未対応の表記を拒否することを確認する．
  it.each(['P1Y', 'P1M', 'P1W', 'PT1.5S', 'PT1e3S', 'PT-1S', 'PT+1S', '-PT1S', '+PT1S', 'pt1s'])(
    'rejects an unsupported duration format: %j',
    (durationIso) => {
      expectFailure(durationIso, invalidFormatMessage)
    },
  )

  // 異常：前後や途中に空白・改行・タブを含む動画時間を指定し，余分な文字を拒否することを確認する．
  it.each([' PT1S', 'PT1S ', 'PT 1S', 'PT1 S', 'PT1S\n', 'PT1S\r\n', '\tPT1S'])(
    'rejects a duration containing whitespace: %j',
    (durationIso) => {
      expectFailure(durationIso, invalidFormatMessage)
    },
  )

  // 異常：形式は正しくても，総秒数が安全な整数を超えれば範囲不正の説明を返す．
  it.each(['PT9007199254740992S', 'PT150119987579017M', 'P104249991375D', 'PT150119987579016M32S'])(
    'rejects a total exceeding Number.MAX_SAFE_INTEGER: %s',
    (durationIso) => {
      expectFailure(durationIso, outOfRangeMessage)
    },
  )
})

describe('durationSchema error details', () => {
  // 形式・範囲の違いは個別の説明に残す．入力値を説明へ埋め込まないことも確認する．
  it.each([
    {
      label: 'an unsupported duration',
      duration: 'private duration value',
      message: invalidFormatMessage,
    },
    {
      label: 'a total just above the safe integer limit',
      duration: 'PT9007199254740992S',
      message: outOfRangeMessage,
    },
    {
      // 有限な数値として表せない値も，形式が正しければ範囲検証で拒否する．
      label: 'seconds converted to Infinity',
      duration: 'PT' + '9'.repeat(400) + 'S',
      message: outOfRangeMessage,
    },
    {
      // 数値化した段階では有限でも，日から秒への乗算で Infinity になり得る．
      label: 'days overflowing during conversion to seconds',
      duration: 'P' + '9'.repeat(304) + 'D',
      message: outOfRangeMessage,
    },
    {
      // 巨大な数字を含んでも，形式が不正なら換算と範囲検証へ進まない．
      // 問題が 1 件であることも expectFailure で確認し，余分な範囲エラーを防ぐ．
      label: 'an invalid format containing a very large number',
      duration: 'PT' + '9'.repeat(400) + 'Sextra',
      message: invalidFormatMessage,
    },
  ])('reports $label without copying the input', ({ duration, message }) => {
    const details = expectFailure(duration, message)

    expect(JSON.stringify(details)).not.toContain(duration)
  })
})
