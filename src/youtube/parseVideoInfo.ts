import type { VideoInfo } from '../types/video.ts'
import { parseDuration } from './parseDuration.ts'
import { parseThumbnails } from './parseThumbnails.ts'

type parseVideoInfoResult = { ok: true; videoInfo: VideoInfo } | { ok: false; message: string }

const isTypeOfObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isNullableString = (value: unknown): value is string | null =>
  value === null || typeof value === 'string'

// 長さ（11 文字）の根拠：
// https://developers.google.com/google-ads/api/docs/account-management/linking-youtube
// 許容文字の参考実装（YouTube の公式仕様ではない）：
// https://github.com/yt-dlp/yt-dlp/blob/master/yt_dlp/extractor/youtube/_video.py
const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/

/**
 * YouTube Data API の動画一覧レスポンスを検証し，1 件の動画情報へ変換する．
 *
 * @remarks
 * items はちょうど 1 件とし，動画 ID は必須とする．
 * snippet・contentDetails とその任意項目の欠損・null は許容する．
 * 日時は Date，動画時間は総秒数へ変換し，サムネイルの欠損は空配列にする．
 * 値が存在しても形式が不正なら失敗を返す．通信・ログ出力は行わない．
 *
 * @param data - JSON として読み取った，未検証のレスポンス全体．
 * @returns 成功時は動画情報，失敗時は理由を含む結果．
 */
export const parseVideoInfo = (data: unknown): parseVideoInfoResult => {
  const failure = (message: string): { ok: false; message: string } => ({
    ok: false,
    message: `${message} (function: ${parseVideoInfo.name} code: XXX)`,
  })

  if (!isTypeOfObject(data)) {
    return failure('Invalid format: Expected an object for the entire response.')
  }

  const items = data.items
  if (!Array.isArray(items)) {
    return failure("Invalid format: Expected 'items' to be an array.")
  }
  if (items.length === 0) {
    return failure('Video unavailable: No video information was returned.')
  }
  if (items.length !== 1) {
    return failure("Invalid format: Expected 'items' to contain exactly one video.")
  }

  const item: unknown = items[0]
  if (!isTypeOfObject(item)) {
    return failure("Invalid format: Expected 'items[0]' to be an object.")
  }

  const videoId = item.id
  if (typeof videoId !== 'string' || !VIDEO_ID_REGEX.test(videoId)) {
    return failure("Invalid format: Expected 'id' to be an 11-character video ID.")
  }

  const snippet = item.snippet ?? null
  if (snippet !== null && !isTypeOfObject(snippet)) {
    return failure("Invalid format: Expected 'snippet' to be an object or null.")
  }

  const title = snippet?.title ?? null
  if (!isNullableString(title)) {
    return failure("Invalid format: Expected 'snippet.title' to be a string or null.")
  }

  const channelId = snippet?.channelId ?? null
  if (!isNullableString(channelId)) {
    return failure("Invalid format: Expected 'snippet.channelId' to be a string or null.")
  }

  const channelTitle = snippet?.channelTitle ?? null
  if (!isNullableString(channelTitle)) {
    return failure("Invalid format: Expected 'snippet.channelTitle' to be a string or null.")
  }

  const description = snippet?.description ?? null
  if (!isNullableString(description)) {
    return failure("Invalid format: Expected 'snippet.description' to be a string or null.")
  }

  const publishedAt = snippet?.publishedAt ?? null
  if (!isNullableString(publishedAt)) {
    return failure("Invalid format: Expected 'snippet.publishedAt' to be a string or null.")
  }

  const publishedDate = publishedAt === null ? null : new Date(publishedAt)
  if (publishedDate !== null && Number.isNaN(publishedDate.getTime())) {
    return failure("Invalid format: Expected 'snippet.publishedAt' to be a valid date string.")
  }

  const thumbnailsResult = parseThumbnails(snippet?.thumbnails)
  if (!thumbnailsResult.ok) {
    return thumbnailsResult
  }

  const contentDetails = item.contentDetails ?? null
  if (contentDetails !== null && !isTypeOfObject(contentDetails)) {
    return failure("Invalid format: Expected 'contentDetails' to be an object or null.")
  }

  const durationIso = contentDetails?.duration ?? null
  if (!isNullableString(durationIso)) {
    return failure("Invalid format: Expected 'contentDetails.duration' to be a string or null.")
  }

  let durationSeconds: number | null = null
  if (durationIso !== null) {
    const durationResult = parseDuration(durationIso)
    if (!durationResult.ok) {
      return durationResult
    }
    durationSeconds = durationResult.duration
  }

  const parsedVideoInfo: VideoInfo = {
    videoId,
    title,
    channelId,
    channelTitle,
    description,
    publishedDate,
    durationSeconds,
    thumbnails: thumbnailsResult.thumbnails,
    normalizedVideoUrl: `https://www.youtube.com/watch?v=${videoId}`,
  }

  return { ok: true, videoInfo: parsedVideoInfo }
}
