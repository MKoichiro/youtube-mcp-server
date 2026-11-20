// 時は省略可．分・秒は 00〜59，ミリ秒はちょうど 3 桁．
const timestamp = /^(?:(\d+):)?([0-5]\d):([0-5]\d)\.(\d{3})$/u

/**
 * WebVTT の時刻を秒に換算する．
 *
 * @param value - 設定や前後の空白を含まない時刻文字列．
 * @returns 秒数．構文が不正，またはミリ秒を安全に表現できない場合は null．
 */
export const parseWebVttTimestamp = (value: string): number | null => {
  const match = timestamp.exec(value)
  if (!match) {
    return null
  }
  const [, hours = '0', minutes, seconds, fraction] = match
  const milliseconds =
    ((Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds)) * 1000 + Number(fraction)
  const result = milliseconds / 1000
  return Number.isSafeInteger(milliseconds) && Math.round(result * 1000) === milliseconds
    ? result
    : null
}
