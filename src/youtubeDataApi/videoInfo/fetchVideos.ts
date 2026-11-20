import type { youtube_v3 } from '@googleapis/youtube'

import { logger } from '#src/logging/index'
import type { Result } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import { createVideosListParams } from './createVideosListParams.ts'
import { parseVideosResponse } from './parseVideosResponse.ts'
import type { VideoMetadata, VideosRequest } from './types.ts'

/**
 * 複数の動画情報を `videos.list` から一回で取得し，動画 ID ごとに検証した結果を返す．
 *
 * @remarks
 * createVideosListParams で取得条件をパラメーターへ変換し，requestYoutubeApi で `videos.list` を一回呼ぶ．
 * 応答の JSON は，parseVideosResponse で検証・変換する．
 * 取得の失敗は，検証を行わずにそのまま返す．
 * 応答全体の不正は失敗の Result，ID 以外の項目が不正な動画は Map の値の失敗として返す．
 * 項目が不正な動画は，位置と固定の説明を `youtube.response.item_invalid` として `warn` で動画ごとに一度記録する．
 *
 * パラメーターの作成と検証で発生した例外は，Result に変換せずそのまま伝える．
 * 要求の中止は Result に変換せず，Promise の拒否として伝播させる．
 * 取得の完了後に要求の中止を確認した場合は，取得結果を検証せずに破棄する．
 *
 * @param videosRequest - 1 件以上の正規化・重複除去済み動画 ID を持つ取得条件．
 * @param youtubeClient - 起動時に API キーを設定した，共有する YouTube クライアント．
 * @param requestSignal - 要求の中止を知らせる signal．省略時はタイムアウトだけを使う．
 * @returns 通常の完了では，成功時の `data` に動画 ID ごとの検証結果の Map，
 * 失敗時の `error` に `AppError` を持つ `Result` で解決する `Promise`．
 * @throws 動画 ID の配列が空の場合，API を呼ばずに createVideosListParams の RangeError で拒否される．
 * 要求の中止を確認した場合は，requestSignal.reason で拒否される．
 */
export const fetchVideos = async (
  videosRequest: VideosRequest,
  youtubeClient: youtube_v3.Youtube,
  requestSignal?: AbortSignal,
): Promise<Result<ReadonlyMap<string, Result<VideoMetadata>>>> => {
  // API を呼ぶ関数の中で作ると，作成時の例外が通信の失敗に分類されるため，先に作る．
  const params = createVideosListParams(videosRequest)

  const fetchResult = await requestYoutubeApi(
    (options) => youtubeClient.videos.list(params, options),
    requestSignal,
  )
  requestSignal?.throwIfAborted() // 中止されていれば，取得結果を検証しない．

  if (!fetchResult.ok) {
    return fetchResult
  }

  const parseResult = parseVideosResponse(fetchResult.data, videosRequest)
  if (parseResult.ok) {
    // 要素の error は公開用の番号だけなので，検証の詳細はログへ残す．
    for (const result of parseResult.data.values()) {
      if (!result.ok) {
        logger.warn('youtube.response.item_invalid', { error: result.error })
      }
    }
  }

  return parseResult
}
