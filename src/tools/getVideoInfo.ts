import type { youtube_v3 } from '@googleapis/youtube'
import type { CallToolResult } from '@modelcontextprotocol/server'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger, withLogContext } from '#src/logging/index'
import type { Result } from '#src/result/index'
import { normalizeVideoId } from '#src/videoId'
import { fetchVideoResponseBody } from '#src/youtubeDataApi/fetchVideoResponseBody'
import { parseVideosResponse } from '#src/youtubeDataApi/videos/parseVideosResponse'
import type { VideoMetadata } from '#src/youtubeDataApi/videos/types'

import { buildVideoResultItems } from './getVideoInfo/buildVideoResultItems.ts'
import { createVideosRequest } from './getVideoInfo/createVideosRequest.ts'
import type { GetVideoInfoInput } from './getVideoInfo/inputSchema.ts'
import { resolveVideoOptions } from './getVideoInfo/resolveVideoOptions.ts'

/**
 * 複数の YouTube 動画情報を取得し，通常の成功・失敗を MCP Tool の実行結果として返す．
 *
 * @remarks
 * 入力ごとに normalizeVideoId を呼び，fetchVideoResponseBody・parseVideosResponse を順に呼ぶ．
 * URL／ID の形式不正は入力単位の失敗として結果へ含め，正常な入力の取得を続ける．
 * 正常な入力の動画 ID は初出順に重複を除き，一回の API 要求で取得する．
 * 全件が形式不正なら API を呼ばず，同じ形式の結果を返す．
 *
 * 結果は入力の順序・件数・重複を保つ．API 応答に含まれない動画は，result と error を null とする．
 * 成功時は，VideoResultItem の配列を structuredContent と JSON テキストに含める．
 * 取得の失敗と API 応答全体の不正は要求全体の失敗とし，元の AppError から失敗応答を作る．
 * API 応答に要求外の ID や重複した ID がある場合も，応答全体の不正として失敗する．
 * ID 以外の項目が不正な動画は，その動画の入力の失敗として結果へ含める．
 *
 * 想定外の例外は，JSON テキスト生成中の例外も含めて捕捉し，
 * UNEXPECTED_ERROR の cause に保持する．
 * 失敗時の MCP 応答には公開メッセージとコードだけを含め，診断情報はログへ渡す．
 * 実際に記録する診断情報の選択は logger が担当する．
 *
 * 要求の中止は UNEXPECTED_ERROR に変換せず，Promise の拒否として SDK まで伝播させる．
 * キャンセル済み要求への応答を送信しない処理は SDK が担当する．
 *
 * withLogContext で要求ごとのログコンテキストを設定する．
 * 開始は debug，完了は成功時に info，失敗時に AppError.level で一度記録する．
 * 入力単位の失敗や欠落した動画を含む結果も，成功として記録する．
 * 動画単位の応答不正は，位置と固定の説明を warn で動画ごとに一度記録する．
 * 中止時は info で outcome: cancelled を一度記録する．
 * API キー・入力 URL・動画情報・中止理由をログ項目として直接渡さない．
 *
 * Tool と入出力スキーマの登録は registerGetVideoInfo が担当する．
 *
 * @param input - 検証済みの入力．videos の各要素の video は，対応する YouTube 動画 URL または動画 ID．
 * 各要素の localOptions と共通の globalOptions は，入力ごとの設定に解決する．
 * @param youtubeClient - 起動時に API キーを設定した，共有する YouTube クライアント．
 * MCP クライアントの入力には含めず，サーバー側から渡す．
 * @param requestSignal - 要求の中止を知らせる signal．MCP の実行経路では SDK から渡す．
 * @returns 通常の完了では，成功または失敗の MCP 応答で解決する Promise．
 * @throws 要求の中止を確認した場合，requestSignal.reason で Promise が拒否される．
 */
export const getVideoInfo = (
  { videos, globalOptions }: GetVideoInfoInput,
  youtubeClient: youtube_v3.Youtube,
  requestSignal?: AbortSignal,
): Promise<CallToolResult> =>
  withLogContext('get-video-info', async (): Promise<CallToolResult> => {
    const startedAt = performance.now()
    logger.debug('tool.started')

    /** 要求が継続中なら，元のエラーを完了ログへ渡し，公開用の失敗応答を作る． */
    const completeFailure = (error: AppError): CallToolResult => {
      requestSignal?.throwIfAborted() // 中止シグナル（Ctrl + C など）があれば進まない．

      logger[error.level]('tool.completed', {
        outcome: 'failure',
        durationMs: performance.now() - startedAt,
        error,
      })

      return {
        isError: true,
        content: [{ type: 'text', text: `${error.message} [${error.code}]` }],
      }
    }

    let toolResult: CallToolResult
    try {
      requestSignal?.throwIfAborted() // 中止シグナル（Ctrl + C など）があれば進まない．

      // 1. 入力と動画 ID 正規化結果を対にする．
      const normalizedInputs = videos.map(({ video, localOptions }) => ({
        input: video,
        normalizedIdResult: normalizeVideoId(video),
        options: resolveVideoOptions(localOptions, globalOptions),
      }))

      // 形式が正しい動画 ID だけを，初出順に重複を除いて取得対象にする．
      const videoIds = [
        ...new Set(
          normalizedInputs.flatMap(({ normalizedIdResult }) =>
            normalizedIdResult.ok ? [normalizedIdResult.data] : [],
          ),
        ),
      ]

      // 2. API から動画情報を取得し、取得内容を検証．
      let retrievedAt = ''
      let parseVideosResult: ReadonlyMap<string, Result<VideoMetadata>> = new Map()

      // 全件が形式不正なら API を呼ばず，空の Map のまま結果の組立てへ進む．
      if (videoIds.length > 0) {
        // 形式不正の入力は取得しないので，取得条件の判定から除く．
        const resolvedOptions = normalizedInputs.flatMap(({ normalizedIdResult, options }) =>
          normalizedIdResult.ok ? [options] : [],
        )
        const videosRequest = createVideosRequest(
          videoIds,
          resolvedOptions,
          globalOptions?.language,
        )

        // 2-1. 動画 ID で SDK(; googleapis) 経由で API から動画情報を取得．
        const fetchResult = await fetchVideoResponseBody(
          videosRequest,
          youtubeClient,
          requestSignal,
        )
        requestSignal?.throwIfAborted() // 中止シグナル（Ctrl + C など）があれば進まない．

        if (!fetchResult.ok) {
          return completeFailure(fetchResult.error)
        }
        retrievedAt = new Date().toISOString()

        // 2-2. 取得した動画情報（unknown 型）が想定される型か検証し，一部フィールドの変換を行う．
        const parseResult = parseVideosResponse(fetchResult.data, videosRequest)
        if (!parseResult.ok) {
          return completeFailure(parseResult.error)
        }
        parseVideosResult = parseResult.data

        // 要素の error は公開用の番号だけなので，検証の詳細はログへ残す．
        for (const result of parseVideosResult.values()) {
          if (!result.ok) {
            logger.warn('youtube.response.item_invalid', { error: result.error })
          }
        }
      }

      // 3. 元の入力の順序・件数・重複を保ち、オプションを考慮して結果を組み立てる．
      const structuredContent = buildVideoResultItems(
        normalizedInputs,
        parseVideosResult,
        retrievedAt,
      )

      // JSON テキスト生成まで成功してから，成功応答を確定する．
      toolResult = {
        isError: false,
        structuredContent,
        content: [{ type: 'text', text: JSON.stringify(structuredContent) }],
      }

      requestSignal?.throwIfAborted() // 中止シグナル（Ctrl + C など）があれば進まない．
    } catch (cause) {
      if (requestSignal?.aborted) {
        logger.info('tool.completed', {
          outcome: 'cancelled',
          durationMs: performance.now() - startedAt,
        })

        requestSignal.throwIfAborted() // 中止シグナル（Ctrl + C など）があれば進まない．
      }

      return completeFailure(new AppError(EN.UNEXPECTED_ERROR, { cause }))
    }

    logger.info('tool.completed', {
      outcome: 'success',
      durationMs: performance.now() - startedAt,
    })
    return toolResult
  })
