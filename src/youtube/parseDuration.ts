import { failure, success, errorNames as EN } from '../lib/result/index.ts'
import type { Result } from '../lib/result/types.ts'

/**
 * YouTube Data API の動画時間を総秒数へ変換する．
 *
 * @remarks
 * ISO 8601 の期間表現のうち，日・時間・分・秒を非負整数で指定する形式に対応する．
 * 省略した単位は 0 とし，1 日を 86400 秒として換算する．
 * 少なくとも 1 つの単位が必要で，`T` を含む場合は時間・分・秒のいずれかを指定する．
 * 分や秒を 59 以下に制限せず，`P1D`，`PT90M`，`PT0S` も受け付ける．
 * 年・月・週，小数，符号付きの値，小文字，空白を含む入力には対応しない．
 * 形式不正は `DURATION_INVALID`，総秒数が安全な整数の範囲を超える場合は
 * `DURATION_OUT_OF_RANGE` の失敗結果を返す．
 * ログ出力は行わず，入力値自体はエラーの `message` や `params` に含めない．
 *
 * @param durationIso - YouTube Data API の `contentDetails.duration` の文字列．
 * @returns 成功時は `data` に総秒数，失敗時は `error` に `AppError` を持つ `Result`．
 *
 * @example
 * ```ts
 * parseDuration('PT1H2M3S') // => { ok: true, data: 3723 }
 * parseDuration('P1DT2H3M4S') // => { ok: true, data: 93784 }
 * ```
 *
 * @see {@link https://developers.google.com/youtube/v3/docs/videos#contentDetails.duration | YouTube Data API：動画時間}
 */
export const parseDuration = (durationIso: string): Result<number> => {
  const ISO_8601_DURATION_REGEX =
    /^P(?=\d|T\d)(?:(\d+)D)?(?:T(?=\d)(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/

  const matches = durationIso.match(ISO_8601_DURATION_REGEX)
  if (matches === null) {
    return failure(EN.DURATION_INVALID)
  }

  const [, days, hours, minutes, seconds] = matches
  const durationSeconds =
    Number(days ?? 0) * (24 * 60 * 60) +
    Number(hours ?? 0) * (60 * 60) +
    Number(minutes ?? 0) * 60 +
    Number(seconds ?? 0)

  if (!Number.isSafeInteger(durationSeconds)) {
    return failure(EN.DURATION_OUT_OF_RANGE)
  }

  return success(durationSeconds)
}
