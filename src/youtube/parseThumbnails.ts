import type { Thumbnail } from '../types/video.ts'

type ParseThumbnailsResult = { ok: true; thumbnails: Thumbnail[] } | { ok: false; message: string }

const isTypeOfObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * YouTube Data API のサムネイル情報を検証し，候補一覧へ変換する．
 *
 * @remarks
 * 欠損・null・空オブジェクトは空配列にする．
 * URL は空でない文字列，寸法は非負の安全な整数とし，寸法の欠損・null は null にする．
 * 候補に不正な値があれば全体を失敗とする．候補の選択やログ出力は行わない．
 *
 * @param thumbnailsField - snippet.thumbnails の未検証の値．
 * @returns 成功時はサムネイルの配列，失敗時は理由を含む結果．
 */
export const parseThumbnails = (thumbnailsField: unknown): ParseThumbnailsResult => {
  const failure = (message: string): { ok: false; message: string } => ({
    ok: false,
    message: `${message} (function: ${parseThumbnails.name} code: XXX)`,
  })

  if (thumbnailsField === null || thumbnailsField === undefined) {
    return { ok: true, thumbnails: [] }
  }
  if (!isTypeOfObject(thumbnailsField)) {
    return failure("Invalid format: Expected 'thumbnails' to be an object, null, or undefined.")
  }

  const parsedThumbnails: Thumbnail[] = []

  for (const [key, value] of Object.entries(thumbnailsField)) {
    if (!isTypeOfObject(value)) {
      return failure(`Invalid format: Expected 'thumbnails.${key}' to be an object.`)
    }

    const url = value.url
    const width = value.width ?? null
    const height = value.height ?? null

    if (typeof url !== 'string' || url.length === 0) {
      return failure(`Invalid format: Expected 'thumbnails.${key}.url' to be a non-empty string.`)
    }

    if (
      width !== null &&
      (typeof width !== 'number' || !Number.isSafeInteger(width) || width < 0)
    ) {
      return failure(
        `Invalid format: Expected 'thumbnails.${key}.width' to be a non-negative safe integer or null.`,
      )
    }

    if (
      height !== null &&
      (typeof height !== 'number' || !Number.isSafeInteger(height) || height < 0)
    ) {
      return failure(
        `Invalid format: Expected 'thumbnails.${key}.height' to be a non-negative safe integer or null.`,
      )
    }

    parsedThumbnails.push({ url, width, height })
  }

  return { ok: true, thumbnails: parsedThumbnails }
}
