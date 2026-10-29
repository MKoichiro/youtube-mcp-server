import type { youtube_v3 } from '@googleapis/youtube'
import type { CallToolResult } from '@modelcontextprotocol/server'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger, withLogContext } from '#src/logging/index'
import { fetchVideoResponseBody } from '#src/youtube/fetchVideoResponseBody'
import { normalizeVideoId } from '#src/youtube/normalizeVideoId'
import { parseVideoInfo } from '#src/youtube/parseVideoInfo'

/**
 * YouTube 動画情報を取得し，通常の成功・失敗を MCP Tool の実行結果として返す．
 *
 * @remarks
 * normalizeVideoId・fetchVideoResponseBody・parseVideoInfo を順に呼ぶ．
 * 失敗した段階で後続処理を中止し，元の AppError から失敗応答を作る．
 * API 応答の動画 ID が要求した ID と異なる場合も，応答不正として失敗する．
 * 成功時は，検証・変換済みの動画情報を structuredContent と JSON テキストに含める．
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
 * 中止時は info で outcome: cancelled を一度記録する．
 * API キー・入力 URL・動画情報・中止理由をログ項目として直接渡さない．
 *
 * Tool と入出力スキーマの登録は registerGetVideoInfo が担当する．
 *
 * @param video - 対応する YouTube 動画 URL または動画 ID．
 * @param youtubeClient - 起動時に API キーを設定した，共有する YouTube クライアント．
 * MCP クライアントの入力には含めず，サーバー側から渡す．
 * @param requestSignal - 要求の中止を知らせる signal．MCP の実行経路では SDK から渡す．
 * @returns 通常の完了では，成功または失敗の MCP 応答で解決する Promise．
 * @throws 要求の中止を確認した場合，requestSignal.reason で Promise が拒否される．
 */
export const getVideoInfo = (
  video: string,
  youtubeClient: youtube_v3.Youtube,
  requestSignal?: AbortSignal,
): Promise<CallToolResult> =>
  withLogContext('get-video-info', async (): Promise<CallToolResult> => {
    const startedAt = performance.now()
    logger.debug('tool.started')

    /** 要求が継続中なら，元のエラーを完了ログへ渡し，公開用の失敗応答を作る． */
    const completeFailure = (error: AppError): CallToolResult => {
      // 通常の失敗を確定する前にも，中止を確認する．
      requestSignal?.throwIfAborted()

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

    let result: CallToolResult
    try {
      // 開始前に中止されている場合は，正規化や通信を始めない．
      requestSignal?.throwIfAborted()

      // 正規化された動画 ID を取得．
      const normalizeResult = normalizeVideoId(video)
      if (!normalizeResult.ok) {
        return completeFailure(normalizeResult.error)
      }

      // 動画 ID で API から動画情報を取得．
      const fetchResult = await fetchVideoResponseBody(
        normalizeResult.data,
        youtubeClient,
        requestSignal,
      )

      // API 取得が完了していても，Tool が再開するまでに中止される場合がある．
      // その場合は，取得結果の解析や MCP 応答の生成へ進まない．
      requestSignal?.throwIfAborted()

      if (!fetchResult.ok) {
        return completeFailure(fetchResult.error)
      }

      // 取得した動画情報（unknown 型）を検証し MCP Tool の成功応答用の形式へ変換．
      const parseResult = parseVideoInfo(fetchResult.data)
      if (!parseResult.ok) {
        return completeFailure(parseResult.error)
      }
      const output = parseResult.data

      // API 応答の ID は形式だけでなく，要求した動画との対応も確認する．
      if (output.videoId !== normalizeResult.data) {
        return completeFailure(
          new AppError(EN.YOUTUBE_RESPONSE_INVALID, {
            params: {
              details: [{ path: '$.items.0.id', message: 'Video ID does not match the request' }],
            },
          }),
        )
      }

      // JSON テキスト生成まで成功してから，成功応答を確定する．
      result = {
        isError: false,
        structuredContent: output,
        content: [{ type: 'text', text: JSON.stringify(output) }],
      }

      // 成功の完了ログを出す前に，最後の確認を行う．
      // 同期処理そのものを途中で割り込んで停止する仕組みではない．
      requestSignal?.throwIfAborted()
    } catch (cause) {
      if (requestSignal?.aborted) {
        logger.info('tool.completed', {
          outcome: 'cancelled',
          durationMs: performance.now() - startedAt,
        })

        // 中止理由は任意の値になり得る．AppError に包まず，ログにも渡さない．
        // 中止済みなので，この呼び出しは必ず reason を投げる．
        requestSignal.throwIfAborted()
      }

      return completeFailure(new AppError(EN.UNEXPECTED_ERROR, { cause }))
    }

    logger.info('tool.completed', {
      outcome: 'success',
      durationMs: performance.now() - startedAt,
    })
    return result
  })
