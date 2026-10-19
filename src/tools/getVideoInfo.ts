import type { CallToolResult } from '@modelcontextprotocol/server'
import { logger, withLogContext } from '../logging/index.ts'
import { AppError, errorNames as EN } from '../result/index.ts'
import { normalizeVideoId } from '../youtube/normalizeVideoId.ts'
import { fetchVideoInfo } from '../youtube/fetchVideoInfo.ts'
import { parseVideoInfo } from '../youtube/parseVideoInfo.ts'

/**
 * YouTube 動画情報を取得し，成功・失敗を MCP Tool の実行結果として返す．
 *
 * @remarks
 * normalizeVideoId・fetchVideoInfo・parseVideoInfo を順に呼ぶ．
 * 失敗した段階で後続処理を中止し，元の AppError から失敗応答を作る．
 * 成功時は，検証・変換済みの動画情報を structuredContent と JSON テキストに含める．
 *
 * 想定外の例外は，JSON テキスト生成中の例外も含めて捕捉し，
 * UNEXPECTED_ERROR の cause に保持する．
 * 失敗時の MCP 応答には公開メッセージとコードだけを含め，診断情報はログへ渡す．
 * 実際に記録する診断情報の選択は logger が担当する．
 *
 * withLogContext で要求ごとのログコンテキストを設定する．
 * 開始は debug，完了は成功時に info，失敗時に AppError.level で一度記録する．
 * API キー・入力 URL・動画情報をログ項目として直接渡さない．
 *
 * Tool と入出力スキーマの登録は registerGetVideoInfo が担当する．
 *
 * @param video - 対応する YouTube 動画 URL または動画 ID．
 * @param apiKey - 起動時に設定を確認した YouTube Data API の API キー．
 * MCP クライアントの入力には含めず，サーバー側から渡す．
 * @returns 成功時は動画情報，失敗時は公開メッセージとコードを含む MCP 応答．
 */
export const getVideoInfo = (video: string, apiKey: string): Promise<CallToolResult> =>
  withLogContext('get-video-info', async (): Promise<CallToolResult> => {
    const startedAt = performance.now()
    logger.debug('tool.started')

    /** 元のエラーを完了ログへ渡し，公開用の失敗応答を作る． */
    const completeFailure = (error: AppError): CallToolResult => {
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
      // 正規化された動画 ID を取得．
      const normalizeResult = normalizeVideoId(video)
      if (!normalizeResult.ok) {
        return completeFailure(normalizeResult.error)
      }

      // 動画 ID で API から動画情報を取得．
      const rawVideoInfo = await fetchVideoInfo(normalizeResult.data, apiKey)
      if (!rawVideoInfo.ok) {
        return completeFailure(rawVideoInfo.error)
      }

      // 取得した動画情報（unknown 型）を検証し MCP Tool の成功応答用の形式へ変換．
      const parseResult = parseVideoInfo(rawVideoInfo.data)
      if (!parseResult.ok) {
        return completeFailure(parseResult.error)
      }
      const output = parseResult.data

      // JSON テキスト生成まで成功してから，成功応答を確定する．
      result = {
        isError: false,
        structuredContent: output,
        content: [{ type: 'text', text: JSON.stringify(output) }],
      }
    } catch (cause) {
      return completeFailure(new AppError(EN.UNEXPECTED_ERROR, { cause }))
    }

    logger.info('tool.completed', {
      outcome: 'success',
      durationMs: performance.now() - startedAt,
    })
    return result
  })
