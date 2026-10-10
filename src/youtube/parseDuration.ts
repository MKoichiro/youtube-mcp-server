// TODO: あとで正規化
// parseDuration() の返り値の型定義．
type parseDurationResult = { ok: true; duration: number } | { ok: false; message: string }

/**
 * YouTube Data API の動画時間を総秒数へ変換する．
 *
 * @remarks
 * ISO 8601 duration のうち，日・時間・分・秒を非負整数で指定する形式に対応する．
 * 省略した単位は 0 とし，1 日を 86400 秒として換算する．
 * 少なくとも 1 つの単位が必要で，`T` を含む場合は時間・分・秒のいずれかを指定する．
 * `P1D`，`PT90M`，`PT0S` も受け付ける．
 * 年・月・週，小数，符号付きの値，小文字，空白を含む入力には対応しない．
 * 解析失敗は `{ ok: false, message }` の形式で呼び出し元へ伝え，ログ出力は呼び出し元が担当する．
 *
 * @param durationIso - YouTube Data API の `contentDetails.duration` の文字列．
 * @returns 成功時は `{ ok: true, duration }`，失敗時は `{ ok: false, message }`．
 *
 * @example
 * ```ts
 * parseDuration('PT1H2M3S') // => { ok: true, duration: 3723 }
 * parseDuration('P1DT2H3M4S') // => { ok: true, duration: 93784 }
 * ```
 *
 * @see {@link https://developers.google.com/youtube/v3/docs/videos#contentDetails.duration | YouTube Data API：動画時間}
 */
export const parseDuration = (durationIso: string): parseDurationResult => {
  const success = (duration: number): parseDurationResult => ({ ok: true, duration })
  const failure = (message: string): parseDurationResult => ({ ok: false, message })

  const ISO_8601_DURATION_REGEX =
    /^P(?=\d|T\d)(?:(\d+)D)?(?:T(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/

  const matches = durationIso.match(ISO_8601_DURATION_REGEX)
  if (matches === null) {
    return failure(
      `Invalid format: Input...${durationIso} (function: ${parseDuration.name} code: XXX)`,
    )
  }

  const [, days, hours, minutes, seconds] = matches
  const durationSeconds =
    Number(days ?? 0) * (24 * 60 * 60) +
    Number(hours ?? 0) * (60 * 60) +
    Number(minutes ?? 0) * 60 +
    Number(seconds ?? 0)

  if (!Number.isSafeInteger(durationSeconds)) {
    return failure(
      `Value-range exceeded: Input...${durationIso}, calculated result...${durationSeconds} (function: ${parseDuration.name} code: XXX)`,
    )
  }

  return success(durationSeconds)
}
