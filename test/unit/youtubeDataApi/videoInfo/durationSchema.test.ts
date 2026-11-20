import { describe, expect, it } from 'vitest'

import { durationSchema } from '#src/youtubeDataApi/videoInfo/videoValueSchemas'
import { caseRows } from '#test/cases/helpers'
import { durationSchemaSuite } from '#test/cases/unit/youtubeDataApi/videoInfo/durationSchema'

const cases = durationSchemaSuite.cases

// 期待する説明は製品のスキーマから取得せず，受理条件に対応する値をテスト側へ明記する．
const invalidFormatMessage =
  'Expected an ISO 8601 duration with non-negative integer days, hours, minutes, or seconds'
const outOfRangeMessage = 'Expected total seconds to be a safe integer'

// この部品スキーマは duration 自体を検証するため，問題の相対パスは常に [] になる．
// AppError の分類とレスポンス全体からのパスは，parseVideosResponse のテストで確認する．
const expectFailure = (duration: unknown, message: string) => {
  const result = durationSchema.safeParse(duration)

  expect(result.success).toBe(false)
  if (result.success) {
    throw new Error('Expected an invalid duration')
  }

  const details = result.error.issues.map(({ path, message }) => ({ path, message }))
  expect(details).toEqual([{ path: [], message }])
  return details
}

describe('durationSchema', () => {
  // 正常：日・時間・分・秒の組合せやゼロの動画時間を指定し，総秒数へ換算できることを確認する．
  it.each(
    caseRows(cases.validDuration, {
      hoursMinutesSeconds: { durationIso: 'PT1H2M3S', duration: 3723 },
      daysHoursMinutesSeconds: { durationIso: 'P1DT2H3M4S', duration: 93784 },
      daysOnly: { durationIso: 'P1D', duration: 86400 },
      hoursOnly: { durationIso: 'PT1H', duration: 3600 },
      minutesOnly: { durationIso: 'PT1M', duration: 60 },
      secondsOnly: { durationIso: 'PT1S', duration: 1 },
      hoursAndSeconds: { durationIso: 'PT1H3S', duration: 3603 },
      daysAndSeconds: { durationIso: 'P1DT3S', duration: 86403 },
      minutesAbove59: { durationIso: 'PT90M', duration: 5400 },
      secondsAbove59: { durationIso: 'PT90S', duration: 90 },
      hoursAbove23: { durationIso: 'PT25H', duration: 90000 },
      zeroSeconds: { durationIso: 'PT0S', duration: 0 },
      zeroDays: { durationIso: 'P0D', duration: 0 },
      allZeroUnits: { durationIso: 'P0DT0H0M0S', duration: 0 },
      leadingZeroSeconds: { durationIso: 'PT0001S', duration: 1 },
      leadingZeroDays: { durationIso: 'P01D', duration: 86400 },
    }),
  )('$name', ({ data: { durationIso, duration } }) => {
    const result = durationSchema.safeParse(durationIso)

    // 成功し，各入力に対応する期待した総秒数が返ることを確認する．
    expect(result).toEqual({ success: true, data: duration })
  })

  // 準正常：未提供の値は保持する．動画情報全体で null にそろえる処理とは分けて確認する．
  it.each(
    caseRows(cases.absentDuration, {
      undefined: undefined,
      null: null,
    }),
  )('$name', ({ data: duration }) => {
    expect(durationSchema.safeParse(duration)).toEqual({ success: true, data: duration })
  })

  // 準正常：安全な整数の上限に一致する動画時間を指定し，上限値を受け付けることを確認する．
  it.each(
    caseRows(cases.maximumSeconds, {
      secondsOnly: 'PT9007199254740991S',
      minutesAndSeconds: 'PT150119987579016M31S',
    }),
  )('$name', ({ data: durationIso }) => {
    const result = durationSchema.safeParse(durationIso)

    // 単一単位でも複数単位でも，総秒数が上限と一致すれば成功する．
    expect(result).toEqual({ success: true, data: Number.MAX_SAFE_INTEGER })
  })

  // 異常：文字列以外を暗黙に文字列化せず，型の不正として報告する．
  it.each(
    caseRows(cases.invalidType, {
      number: { input: 123 },
      boolean: { input: false },
      array: { input: [] },
      object: { input: {} },
    }),
  )('$name', ({ data: { input } }) => {
    expectFailure(input, 'Expected a string or null')
  })

  // 異常：単位の欠損・順序違い・重複などの不正な表記を指定し，形式の誤りを拒否することを確認する．
  it.each(
    caseRows(cases.invalidFormat, {
      empty: '',
      periodOnly: 'P',
      timePrefixOnly: 'PT',
      emptyTimeSection: 'P1DT',
      missingTimeSeparator: 'P1H',
      missingSeparatorAfterDays: 'P1D2H',
      missingUnit: 'PT1',
      missingPeriodPrefix: '1H',
      reversedUnits: 'PT1M1H',
      repeatedUnits: 'PT1S1S',
      // 末尾に余分な文字を含む意図的な不正入力．
      // cspell:disable-next-line
      trailingText: 'PT1Sextra',
    }),
  )('$name', ({ data: durationIso }) => {
    expectFailure(durationIso, invalidFormatMessage)
  })

  // 異常：年・月・週，小数，指数，符号，小文字などを指定し，未対応の表記を拒否することを確認する．
  it.each(
    caseRows(cases.unsupportedFormat, {
      years: 'P1Y',
      months: 'P1M',
      weeks: 'P1W',
      fraction: 'PT1.5S',
      exponent: 'PT1e3S',
      negativeUnit: 'PT-1S',
      positiveUnit: 'PT+1S',
      negativeDuration: '-PT1S',
      positiveDuration: '+PT1S',
      lowercase: 'pt1s',
    }),
  )('$name', ({ data: durationIso }) => {
    expectFailure(durationIso, invalidFormatMessage)
  })

  // 異常：前後や途中に空白・改行・タブを含む動画時間を指定し，余分な文字を拒否することを確認する．
  it.each(
    caseRows(cases.whitespace, {
      leadingSpace: ' PT1S',
      trailingSpace: 'PT1S ',
      spaceAfterSeparator: 'PT 1S',
      spaceBeforeUnit: 'PT1 S',
      trailingLineFeed: 'PT1S\n',
      trailingCarriageReturnLineFeed: 'PT1S\r\n',
      leadingTab: '\tPT1S',
    }),
  )('$name', ({ data: durationIso }) => {
    expectFailure(durationIso, invalidFormatMessage)
  })

  // 異常：形式は正しくても，総秒数が安全な整数を超えれば範囲不正の説明を返す．
  it.each(
    caseRows(cases.outOfRange, {
      secondsOverflow: 'PT9007199254740992S',
      minutesOverflow: 'PT150119987579017M',
      daysOverflow: 'P104249991375D',
      combinedOverflow: 'PT150119987579016M32S',
    }),
  )('$name', ({ data: durationIso }) => {
    expectFailure(durationIso, outOfRangeMessage)
  })
})

describe('durationSchema error details', () => {
  // 形式・範囲の違いは個別の説明に残す．入力値を説明へ埋め込まないことも確認する．
  it.each(
    caseRows(cases.privateErrorDetails, {
      unsupported: {
        duration: 'private duration value',
        message: invalidFormatMessage,
      },
      aboveSafeLimit: {
        duration: 'PT9007199254740992S',
        message: outOfRangeMessage,
      },
      infiniteSeconds: {
        // 有限な数値として表せない値も，形式が正しければ範囲検証で拒否する．
        duration: 'PT' + '9'.repeat(400) + 'S',
        message: outOfRangeMessage,
      },
      infiniteDays: {
        // 数値化した段階では有限でも，日から秒への乗算で Infinity になり得る．
        duration: 'P' + '9'.repeat(304) + 'D',
        message: outOfRangeMessage,
      },
      malformedLargeNumber: {
        // 巨大な数字を含んでも，形式が不正なら換算と範囲検証へ進まない．
        // 問題が 1 件であることも expectFailure で確認し，余分な範囲エラーを防ぐ．
        // cspell:disable-next-line
        duration: 'PT' + '9'.repeat(400) + 'Sextra',
        message: invalidFormatMessage,
      },
    }),
  )('$name', ({ data: { duration, message } }) => {
    const details = expectFailure(duration, message)

    expect(JSON.stringify(details)).not.toContain(duration)
  })
})
