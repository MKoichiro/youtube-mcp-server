import type { youtube_v3 } from '@googleapis/youtube'

import type { Result } from '#src/result/index'
import { success } from '#src/result/index'
import { normalizeVideoId } from '#src/videoId'
import { fetchVideos } from '#src/youtubeDataApi/videoInfo/fetchVideos'
import type { VideoMetadata } from '#src/youtubeDataApi/videoInfo/types'

import { buildVideoResultItems } from './buildVideoResultItems.ts'
import { createVideosRequest } from './createVideosRequest.ts'
import { type ResolvedVideoOptions, resolveVideoOptions } from './resolveVideoOptions.ts'
import type { GetVideoInfoInput } from './schema/inputSchema.ts'
import type { VideoResultItem } from './schema/structuredContentSchema.ts'

/** 正規化済みの入力から，形式が正しい動画 ID を初出順に重複を除いて抽出する． */
const extractValidVideoIds = (
  normalizedInputs: {
    input: string
    normalizedIdResult: Result<string>
    options: ResolvedVideoOptions
  }[],
): string[] => [
  ...new Set(
    normalizedInputs.flatMap(({ normalizedIdResult }) =>
      normalizedIdResult.ok ? [normalizedIdResult.data] : [],
    ),
  ),
]

/**
 * 複数の YouTube 動画情報を取得し，入力ごとの結果の配列を Result で返す．
 *
 * @remarks
 * 入力ごとに normalizeVideoId を呼び，正常な入力の動画 ID で fetchVideos を呼ぶ．
 * URL／ID の形式不正は入力単位の失敗として結果へ含め，正常な入力の取得を続ける．
 * 正常な入力の動画 ID は初出順に重複を除き，一回の API 要求で取得する．
 * 全件が形式不正なら API を呼ばず，同じ形式の結果を返す．
 *
 * 結果は入力の順序・件数・重複を保つ．API 応答に含まれない動画は，result と error を null とする．
 * 取得の失敗と API 応答全体の不正は要求全体の失敗とし，fetchVideos の失敗の Result をそのまま返す．
 * API 応答に要求外の ID や重複した ID がある場合も，応答全体の不正として失敗する．
 * ID 以外の項目が不正な動画は，その動画の入力の失敗として結果へ含める．
 * 取得に成功した場合は，fetchVideos の結果を受け取った時点の日時を retrievedAt として共有する．
 *
 * 想定外の例外と要求の中止は Result に変換せず，Promise の拒否としてそのまま伝える．
 * fetchVideos の完了後にも中止を確かめ，中止されていれば，取得の成否にかかわらず結果を返さない．
 * この関数を呼ぶ前と完了した後の中止の確認，ログ，MCP 応答への変換は runTool，
 * 動画単位の応答不正の記録は fetchVideos が担当する．
 *
 * Tool と入出力スキーマの登録は registerGetVideoInfo が担当する．
 *
 * @param input - 検証済みの入力．videos の各要素の video は，対応する YouTube 動画 URL または動画 ID．
 * 各要素の localOptions と共通の globalOptions は，入力ごとの設定に解決する．
 * @param youtubeClient - 起動時に API キーを設定した，共有する YouTube クライアント．
 * MCP クライアントの入力には含めず，サーバー側から渡す．
 * @param requestSignal - 要求の中止を知らせる signal．fetchVideos へ渡し，取得の完了後にも確かめる．
 * @returns 通常の完了では，成功時の `data` に VideoResultItem の配列，
 * 失敗時の `error` に `AppError` を持つ `Result` で解決する `Promise`．
 * @throws 想定外の例外は，その例外で Promise が拒否される．
 * 要求の中止は，fetchVideos が拒否した値か，取得の完了後の確認による requestSignal.reason で Promise が拒否される．
 */
export const handleGetVideoInfo = async (
  { videos, globalOptions }: GetVideoInfoInput,
  youtubeClient: youtube_v3.Youtube,
  requestSignal?: AbortSignal,
): Promise<Result<VideoResultItem[]>> => {
  // 1. 入力と動画 ID 正規化結果を対にする．
  const normalizedInputs = videos.map(({ video, localOptions }) => ({
    input: video,
    normalizedIdResult: normalizeVideoId(video),
    options: resolveVideoOptions(localOptions, globalOptions),
  }))

  // 形式が正しい動画 ID だけを，初出順に重複を除いて取得対象にする．
  const validVideoIds = extractValidVideoIds(normalizedInputs)

  // 2. API から動画情報を取得し、取得内容を検証．
  let retrievedAt = ''
  let videoResults: ReadonlyMap<string, Result<VideoMetadata>> = new Map()

  // 全件が形式不正：API を呼ばず，空の Map のまま結果の組立てへ進む．
  if (validVideoIds.length > 0) {
    const fetchResult = await fetchVideos(
      createVideosRequest(
        validVideoIds,
        // 一部が形式不正：該当の入力は取得しないので，取得条件の判定から除く．
        normalizedInputs.flatMap(({ normalizedIdResult, options }) =>
          normalizedIdResult.ok ? [options] : [],
        ),
        globalOptions?.language,
      ),
      youtubeClient,
      requestSignal,
    )
    requestSignal?.throwIfAborted() // 中止シグナル（Ctrl + C など）があれば進まない．

    if (!fetchResult.ok) {
      return fetchResult
    }
    retrievedAt = new Date().toISOString()
    videoResults = fetchResult.data
  }

  // 3. 元の入力の順序・件数・重複を保ち、オプションを考慮して結果を組み立てる．
  return success(buildVideoResultItems(normalizedInputs, videoResults, retrievedAt))
}
