import { failure, success, errorNames as EN } from '../lib/result/index.ts'
import type { Result } from '../lib/result/types.ts'
import type { VideoInfo } from '../types/video.ts'
import { YC } from './constants.ts'
import { parseDuration } from './parseDuration.ts'
import { parseThumbnails } from './parseThumbnails.ts'

/**
 * 未検証の値が，`null` と配列を除くオブジェクトかどうかを判定する．
 *
 * @param value - オブジェクトのプロパティを読み取る前の値．
 * @returns 該当するオブジェクトなら `true`．内部の項目や値の形式は検証しない．
 */
const isTypeOfObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * 任意項目の値が，欠損を表す `null` または文字列かどうかを判定する．
 *
 * @param value - 欠損を `null` に統一した項目の値．
 * @returns `null` または空文字列を含む文字列なら `true`．`undefined` は受け付けない．
 */
const isNullableString = (value: unknown): value is string | null =>
  value === null || typeof value === 'string'

/**
 * YouTube Data API の動画一覧レスポンスを検証し，1 件の動画情報へ変換する．
 *
 * @remarks
 * `items` はちょうど 1 件とし，`id` は `YC.VIDEO_ID_REGEX` で検証する．
 * 空の `items` は `VIDEO_UNAVAILABLE`，配列の欠損や複数件などの構造不備は
 * `YOUTUBE_RESPONSE_INVALID` の失敗結果にする．
 *
 * `snippet`・`contentDetails` と各任意項目の欠損・`null` は許容する．
 * 文字列項目の欠損は `null` とし，値があれば文字列として検証する．
 * `publishedAt` は `Date` として解釈できる文字列なら `publishedDate` へ変換する．
 * 動画時間は `parseDuration` で総秒数へ変換し，欠損時は `null` にする．
 * サムネイルは `parseThumbnails` で配列にし，欠損時は `null` ではなく空配列にする．
 * `normalizedVideoUrl` は応答の動画 ID から組み立てる．
 *
 * 動画時間・サムネイルの失敗は，元の `AppError` を保ってそのまま返す．
 * 入力を書き換えず，通信・ログ出力は行わない．
 *
 * @param data - JSON として読み取った，未検証のレスポンス全体．
 * @returns 成功時は `data` に `VideoInfo`，失敗時は `error` に `AppError` を持つ `Result`．
 * @throws プロパティの取得や下位の解析処理で生じた例外は捕捉せず，呼び出し元へ伝える．
 */
export const parseVideoInfo = (data: unknown): Result<VideoInfo> => {
  if (!isTypeOfObject(data)) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, { params: { path: '$', expected: 'an object' } })
  }

  const items = data.items
  if (!Array.isArray(items)) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, { params: { path: 'items', expected: 'an array' } })
  }
  if (items.length === 0) {
    return failure(EN.VIDEO_UNAVAILABLE)
  }
  if (items.length !== 1) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { path: 'items', expected: 'exactly one video' },
    })
  }

  const item: unknown = items[0]
  if (!isTypeOfObject(item)) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { path: 'items[0]', expected: 'an object' },
    })
  }

  const videoId = item.id
  if (typeof videoId !== 'string' || !YC.VIDEO_ID_REGEX.test(videoId)) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { path: 'items[0].id', expected: 'an 11-character video ID' },
    })
  }

  const snippet = item.snippet ?? null
  if (snippet !== null && !isTypeOfObject(snippet)) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { path: 'items[0].snippet', expected: 'an object or null' },
    })
  }

  const title = snippet?.title ?? null
  if (!isNullableString(title)) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { path: 'items[0].snippet.title', expected: 'a string or null' },
    })
  }

  const channelId = snippet?.channelId ?? null
  if (!isNullableString(channelId)) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { path: 'items[0].snippet.channelId', expected: 'a string or null' },
    })
  }

  const channelTitle = snippet?.channelTitle ?? null
  if (!isNullableString(channelTitle)) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { path: 'items[0].snippet.channelTitle', expected: 'a string or null' },
    })
  }

  const description = snippet?.description ?? null
  if (!isNullableString(description)) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { path: 'items[0].snippet.description', expected: 'a string or null' },
    })
  }

  const publishedAt = snippet?.publishedAt ?? null
  if (!isNullableString(publishedAt)) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { path: 'items[0].snippet.publishedAt', expected: 'a string or null' },
    })
  }

  const publishedDate = publishedAt === null ? null : new Date(publishedAt)
  if (publishedDate !== null && Number.isNaN(publishedDate.getTime())) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { path: 'items[0].snippet.publishedAt', expected: 'a valid date string' },
    })
  }

  const thumbnailsResult = parseThumbnails(snippet?.thumbnails)
  if (!thumbnailsResult.ok) {
    return thumbnailsResult
  }

  const contentDetails = item.contentDetails ?? null
  if (contentDetails !== null && !isTypeOfObject(contentDetails)) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { path: 'items[0].contentDetails', expected: 'an object or null' },
    })
  }

  const durationIso = contentDetails?.duration ?? null
  if (!isNullableString(durationIso)) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { path: 'items[0].contentDetails.duration', expected: 'a string or null' },
    })
  }

  let durationSeconds: number | null = null
  if (durationIso !== null) {
    const durationResult = parseDuration(durationIso)
    if (!durationResult.ok) {
      return durationResult
    }
    durationSeconds = durationResult.data
  }

  const parsedVideoInfo: VideoInfo = {
    videoId,
    title,
    channelId,
    channelTitle,
    description,
    publishedDate,
    durationSeconds,
    thumbnails: thumbnailsResult.data,
    normalizedVideoUrl: `https://www.youtube.com/watch?v=${videoId}`,
  }

  return success(parsedVideoInfo)
}
