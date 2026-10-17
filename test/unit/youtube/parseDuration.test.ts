import { describe, expect, it } from 'vitest'
import { parseDuration } from '../../../src/youtube/parseDuration.ts'
import { expectFailureResult } from '../../helpers/resultAssertions.ts'

const expectFailure = (durationIso: string): void => {
  const result = parseDuration(durationIso)

  expectFailureResult(result)
}

describe('parseDuration', () => {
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
  ])('converts $durationIso to $duration seconds', ({ durationIso, duration }) => {
    const result = parseDuration(durationIso)

    // 成功し，各入力に対応する期待した総秒数が返ることを確認する．
    expect(result).toEqual({ ok: true, data: duration })
  })

  // 準正常：安全な整数の上限に一致する動画時間を指定し，上限値を受け付けることを確認する．
  it.each(['PT9007199254740991S', 'PT150119987579016M31S'])(
    'accepts a total of Number.MAX_SAFE_INTEGER seconds: %s',
    (durationIso) => {
      const result = parseDuration(durationIso)

      // 成功し，総秒数が Number.MAX_SAFE_INTEGER と一致することを確認する．
      expect(result).toEqual({ ok: true, data: Number.MAX_SAFE_INTEGER })
    },
  )

  // 異常：単位の欠損・順序違い・重複などの不正な表記を指定し，形式の誤りを拒否することを確認する．
  it.each(['', 'P', 'PT', 'P1DT', 'P1H', 'P1D2H', 'PT1', '1H', 'PT1M1H', 'PT1S1S', 'PT1Sextra'])(
    'returns a failure result for an invalid duration format: %j',
    // 不正な形式で失敗し，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure,
  )

  // 異常：年・月・週，小数，指数，符号，小文字などを指定し，未対応の表記を拒否することを確認する．
  it.each(['P1Y', 'P1M', 'P1W', 'PT1.5S', 'PT1e3S', 'PT-1S', 'PT+1S', '-PT1S', '+PT1S', 'pt1s'])(
    'returns a failure result for an unsupported duration format: %j',
    // 未対応の形式で失敗し，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure,
  )

  // 異常：前後や途中に空白・改行・タブを含む動画時間を指定し，余分な文字を拒否することを確認する．
  it.each([' PT1S', 'PT1S ', 'PT 1S', 'PT1 S', 'PT1S\n', 'PT1S\r\n', '\tPT1S'])(
    'returns a failure result for a duration containing whitespace: %j',
    // 空白文字を含む入力で失敗し，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure,
  )

  // 異常：総秒数が安全な整数の上限を超える動画時間を指定し，範囲外の値を拒否することを確認する．
  it.each(['PT9007199254740992S', 'PT150119987579017M', 'P104249991375D', 'PT150119987579016M32S'])(
    'returns a failure result when the total exceeds Number.MAX_SAFE_INTEGER: %s',
    // 上限を超えた総秒数で失敗し，空白だけではないエラーメッセージが返ることを確認する．
    expectFailure,
  )
})

describe('parseDuration error classification', () => {
  // 形式不正と総秒数の範囲超過を区別し，入力値を公開用の説明へ転載しない．
  it.each([
    ['private duration value', 'DURATION_INVALID', 3008],
    ['PT9007199254740992S', 'DURATION_OUT_OF_RANGE', 3009],
  ])('classifies %s without publishing the input', (duration, name, code) => {
    const result = parseDuration(duration)

    expect(result).toMatchObject({ ok: false, error: { name, code } })
    if (result.ok) throw new Error('Expected an invalid duration')
    expect(result.error.message).not.toContain(duration)
    expect(result.error.params).toEqual({})
  })
})
