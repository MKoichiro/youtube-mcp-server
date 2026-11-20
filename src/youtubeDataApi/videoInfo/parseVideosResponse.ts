import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatIssuePath, formatValidationIssues } from '#src/formatValidationIssues'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

import type { VideoMetadata, VideosRequest } from './types.ts'
import { videoDetailsSchema, videosResponseSchema } from './videosResponseSchema.ts'

/**
 * ID を検証済みの動画要素を検証・変換し，一つの動画の結果を返す．
 *
 * @param item - videosResponseSchema が ID を検証した動画要素．
 * @param index - 検証エラーの位置に使う，応答の items 内の添字．
 * @returns 動画情報，または位置と固定の説明を持つ YOUTUBE_RESPONSE_INVALID．
 * @throws getter などから発生した想定外の例外をそのまま伝える．
 */
const parseVideoItem = (
  item: { readonly id: string },
  index: number,
  language?: string,
): Result<VideoMetadata> => {
  const details = videoDetailsSchema.safeParse(item)
  if (!details.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(details.error, ['items', index]) },
    })
  }

  const { snippet, contentDetails, statistics, liveStreamingDetails } = details.data
  // 言語の指定があれば localized を使い，欠けた項目は原文で補う．
  const localized = language === undefined ? undefined : snippet?.localized
  const liveStatus = snippet?.liveBroadcastContent ?? null
  const durationSeconds = contentDetails?.duration ?? null
  // 配信中・配信予定の動画は，長さが決まっていないことを 0 秒（P0D）で表すため，null にする．
  // 長さを持つ配信予定の動画や，配信ではない 0 秒の動画の値は変えない．
  const isUnsettledLiveDuration =
    (liveStatus === 'live' || liveStatus === 'upcoming') && durationSeconds === 0

  return success({
    videoId: item.id,
    // ?? を使い，空文字列のテキストと 0 秒を欠損扱いにしない．
    title: localized?.title ?? snippet?.title ?? null,
    channelId: snippet?.channelId ?? null,
    channelTitle: snippet?.channelTitle ?? null,
    description: localized?.description ?? snippet?.description ?? null,
    // publishedAt は部品スキーマで UTC の文字列へ変換済み．
    publishedAt: snippet?.publishedAt ?? null,
    // duration は部品スキーマで既に数値へ変換されている．
    durationSeconds: isUnsettledLiveDuration ? null : durationSeconds,
    // snippet 自体が未提供なら thumbnailsSchema は実行されないため，ここで補完する．
    thumbnails: snippet?.thumbnails ?? [],
    // 検証済みの ID から，動画ページの正規 URL を生成する．
    normalizedVideoUrl: `https://www.youtube.com/watch?v=${item.id}`,
    // 親のオブジェクトが未提供でも，統計値と配信の日時はキーをそろえたオブジェクトにする．
    statistics: {
      viewCount: statistics?.viewCount ?? null,
      likeCount: statistics?.likeCount ?? null,
      commentCount: statistics?.commentCount ?? null,
    },
    // caption は部品スキーマで既に真偽値へ変換されている．
    hasManualCaptions: contentDetails?.caption ?? null,
    defaultLanguage: snippet?.defaultLanguage ?? null,
    defaultAudioLanguage: snippet?.defaultAudioLanguage ?? null,
    liveStatus,
    liveStreamingDetails: {
      scheduledStartTime: liveStreamingDetails?.scheduledStartTime ?? null,
      actualStartTime: liveStreamingDetails?.actualStartTime ?? null,
      actualEndTime: liveStreamingDetails?.actualEndTime ?? null,
    },
    // タグがない動画と未提供を区別せず，空配列にする．
    tags: snippet?.tags ?? [],
  })
}

/**
 * 複数動画の API 応答を検証・変換し，動画 ID をキーにした動画ごとの結果の Map を返す．
 *
 * @remarks
 * 応答の形と各要素の ID を safeParse で一度に検証する．
 * 要求外の ID と応答内の重複 ID は，Map に格納する前に検出する．
 * これらの失敗は入力と対応付けられないため，全体を YOUTUBE_RESPONSE_INVALID とする．
 * 応答から欠けた要求 ID は Map に追加しない．items が空なら空の Map を持つ成功を返す．
 *
 * ID 以外の項目は動画ごとに検証し，不正な動画だけを Map の値の失敗とする．
 * 失敗には位置と固定の説明だけを残し，他の動画の結果には影響させない．
 *
 * 入力を書き換えず，新しい Map と動画情報を返す．通信・ログ出力は行わない．
 *
 * @param data - JSON として読み取った，構造未検証の API 応答．
 * @param videosRequest - 取得に使った動画 ID を持つ取得条件．
 * @returns 動画 ID ごとの結果，または応答全体の不正を表す失敗．Map の順序は応答順となる．
 * @throws getter などから発生した想定外の例外をそのまま伝える．
 */
export const parseVideosResponse = (
  data: unknown,
  { videoIds, language }: VideosRequest,
): Result<ReadonlyMap<string, Result<VideoMetadata>>> => {
  const result = videosResponseSchema.safeParse(data)
  if (!result.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(result.error) },
    })
  }

  // Map の上書きや未要求の動画の混入を防ぎ，照合の問題をまとめて返す．
  const requestedIds = new Set(videoIds)
  const seenIds = new Set<string>()
  const details: { path: string; message: string }[] = []
  for (const [index, item] of result.data.items.entries()) {
    const path = formatIssuePath(['items', index, 'id'])
    if (!requestedIds.has(item.id)) {
      details.push({ path, message: 'Video ID was not requested' })
    }
    if (seenIds.has(item.id)) {
      details.push({ path, message: 'Duplicate video ID in response' })
    }
    seenIds.add(item.id)
  }
  if (details.length > 0) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, { params: { details } })
  }

  // 照合に成功した後で，動画ごとに残りの項目を検証する．
  const videos = new Map<string, Result<VideoMetadata>>()
  for (const [index, item] of result.data.items.entries()) {
    videos.set(item.id, parseVideoItem(item, index, language))
  }
  return success(videos)
}
