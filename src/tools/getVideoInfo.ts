import type { CallToolResult } from '@modelcontextprotocol/server'
import { logger, withLogContext } from '../lib/logger/index.ts'
import { failure, success, errorNames as EN } from '../lib/result/index.ts'
import type { Result } from '../lib/result/types.ts'
import { normalizeVideoId } from '../youtube/normalizeVideoId.ts'
import { fetchVideoInfo } from '../youtube/fetchVideoInfo.ts'
import { parseVideoInfo } from '../youtube/parseVideoInfo.ts'

/**
 * 入力の正規化，API 取得，応答解析を順に実行し，MCP へ返す成功値を組み立てる．
 *
 * @remarks
 * {@link normalizeVideoId}・{@link fetchVideoInfo}・{@link parseVideoInfo} を順に呼ぶ．
 * 失敗が返った段階で後続処理を中止し，受け取った失敗の `Result` をそのまま返す．
 * 成功時は `publishedDate` を ISO 8601 文字列へ変換し，欠損を表す `null` は維持する．
 * 元の動画情報は書き換えず，同じ出力を `structuredContent` と JSON テキストに含める．
 *
 * @param video - 対応する YouTube 動画 URL または動画 ID．
 * @param apiKey - 起動時に設定を確認した YouTube Data API の API キー．
 * @returns 成功時は MCP 応答を `data` に，失敗時は下位処理の `AppError` を `error` に持つ結果で解決する Promise．
 * @throws 下位処理や出力変換が例外を投げた場合は Promise が拒否され，`getVideoInfo` が捕捉する．
 */
const getVideoInfoResult = async (
  video: string,
  apiKey: string,
): Promise<Result<CallToolResult>> => {
  const normalizeResult = normalizeVideoId(video)
  if (!normalizeResult.ok) return normalizeResult

  const rawVideoInfo = await fetchVideoInfo(normalizeResult.data, apiKey)
  if (!rawVideoInfo.ok) return rawVideoInfo

  const parseResult = parseVideoInfo(rawVideoInfo.data)
  if (!parseResult.ok) return parseResult

  const output = {
    ...parseResult.data,
    publishedDate: parseResult.data.publishedDate?.toISOString() ?? null,
  }
  return success({
    isError: false,
    structuredContent: output,
    content: [{ type: 'text', text: JSON.stringify(output) }],
  })
}

/**
 * YouTube 動画情報を取得し，成功・失敗を MCP Tool の実行結果として返す．
 *
 * @remarks
 * 入力の正規化，API 取得，応答解析と成功応答の組み立ては `getVideoInfoResult` に委譲する．
 * 成功時は全解析項目を `structuredContent` と JSON テキストに含め，
 * `publishedDate` だけを `Date` から ISO 8601 文字列へ変換する．
 * 公開日時の `null` は維持し，説明文の省略やサムネイルの選別は行わない．
 *
 * 失敗時は `isError: true` と「公開メッセージ [数値コード]」のテキストを返す．
 * 下位処理の想定外の例外も捕捉し，`UNEXPECTED_ERROR` の原因として保持する．
 * スタックや原因例外は MCP 応答へ含めず，完了ログの診断情報として渡す．
 * 原因のメッセージやスタックを含め，実際に出力する情報の選択は logger が担当する．
 *
 * {@link withLogContext} で呼び出しごとに `logContextId` を割り当て，
 * 内部の非同期処理で記録するログにも自動的に関連付ける．
 * 開始は `debug`，完了は成功時に `info`，失敗時に `AppError.level` で記録を依頼する．
 * 完了ログには経過時間と成否を含め，`AppError` を伴う失敗の詳細ログはこの入口で記録する．
 * API キー・入力 URL・動画情報をログ項目として直接渡さない．
 *
 * Tool と入出力スキーマの登録は `registerGetVideoInfo` が担当する．
 * 入力スキーマによる文字列の検証は MCP SDK，動画 URL・ID の検証は `normalizeVideoId`，
 * API キーの読み込み・設定確認と stdio 接続は起動処理が担当する．
 *
 * @param video - 対応する YouTube 動画 URL または動画 ID．
 * @param apiKey - 起動時に設定を確認した YouTube Data API の API キー．
 * MCP クライアントの入力には含めず，サーバー側から渡す．
 * @returns 成功時は動画情報，失敗時は公開メッセージとコードを含む
 * MCP Tool の実行結果で解決する Promise．
 */
export const getVideoInfo = (video: string, apiKey: string): Promise<CallToolResult> =>
  withLogContext('get-video-info', async (): Promise<CallToolResult> => {
    const startedAt = performance.now()
    logger.debug('tool.started')

    let result: Result<CallToolResult>
    try {
      result = await getVideoInfoResult(video, apiKey)
    } catch (cause) {
      result = failure(EN.UNEXPECTED_ERROR, { cause })
    }

    const durationMs = performance.now() - startedAt
    if (!result.ok) {
      logger[result.error.level]('tool.completed', {
        outcome: 'failure',
        durationMs,
        error: result.error,
      })
      return {
        isError: true,
        content: [{ type: 'text', text: `${result.error.message} [${result.error.code}]` }],
      }
    }

    logger.info('tool.completed', { outcome: 'success', durationMs })
    return result.data
  })
