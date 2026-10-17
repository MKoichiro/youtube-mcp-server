import { failure, success, errorNames as EN } from '../lib/result/index.ts'
import type { Result } from '../lib/result/types.ts'
import type { Thumbnail } from '../types/video.ts'

/**
 * 未検証の値が，`null` と配列を除くオブジェクトかどうかを判定する．
 *
 * @param value - オブジェクトのプロパティを読み取る前の値．
 * @returns 該当するオブジェクトなら `true`．内部の項目や値の形式は検証しない．
 */
const isTypeOfObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * YouTube Data API のサムネイル情報を検証し，候補一覧へ変換する．
 *
 * @remarks
 * `undefined`・`null`・空オブジェクトは空配列にする．
 * 各候補の URL は空でない文字列として検証し，URL 構文やプロトコルは検証しない．
 * 幅・高さは非負の安全な整数とし，それぞれの欠損・`null` は `null` にする．
 * 候補に不正な値が一つでもあれば，配列の一部を返さず `THUMBNAILS_INVALID` とする．
 * 候補の選択やログ出力は行わず，失敗の `params.path` には候補名を含まない固定のパスを使う．
 *
 * @param thumbnailsField - `snippet.thumbnails` の未検証の値．
 * @returns 成功時は `data` にサムネイルの配列，失敗時は `error` に `AppError` を持つ `Result`．
 * @throws プロパティの取得などで生じた例外は捕捉せず，呼び出し元へ伝える．
 */
export const parseThumbnails = (thumbnailsField: unknown): Result<Thumbnail[]> => {
  if (thumbnailsField === null || thumbnailsField === undefined) {
    return success([])
  }
  if (!isTypeOfObject(thumbnailsField)) {
    return failure(EN.THUMBNAILS_INVALID, {
      params: { path: 'items[0].snippet.thumbnails', expected: 'an object, null, or undefined' },
    })
  }

  const parsedThumbnails: Thumbnail[] = []

  for (const value of Object.values(thumbnailsField)) {
    if (!isTypeOfObject(value)) {
      return failure(EN.THUMBNAILS_INVALID, {
        params: { path: 'items[0].snippet.thumbnails.<entry>', expected: 'an object' },
      })
    }

    const url = value.url
    const width = value.width ?? null
    const height = value.height ?? null

    if (typeof url !== 'string' || url.length === 0) {
      return failure(EN.THUMBNAILS_INVALID, {
        params: {
          path: 'items[0].snippet.thumbnails.<entry>.url',
          expected: 'a non-empty string',
        },
      })
    }

    if (
      width !== null &&
      (typeof width !== 'number' || !Number.isSafeInteger(width) || width < 0)
    ) {
      return failure(EN.THUMBNAILS_INVALID, {
        params: {
          path: 'items[0].snippet.thumbnails.<entry>.width',
          expected: 'a non-negative safe integer or null',
        },
      })
    }

    if (
      height !== null &&
      (typeof height !== 'number' || !Number.isSafeInteger(height) || height < 0)
    ) {
      return failure(EN.THUMBNAILS_INVALID, {
        params: {
          path: 'items[0].snippet.thumbnails.<entry>.height',
          expected: 'a non-negative safe integer or null',
        },
      })
    }

    parsedThumbnails.push({ url, width, height })
  }

  return success(parsedThumbnails)
}
