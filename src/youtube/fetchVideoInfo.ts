import { logger } from '../logging/index.ts'
import { failure, success, errorNames as EN } from '../result/index.ts'
import type { Result } from '../result/index.ts'

/** API 通信と本文読み取りに共通で使うタイムアウト時間（ミリ秒）． */
const REQUEST_TIMEOUT_MS = 10_000

/**
 * YouTube Data API から動画情報を取得し，JSON として読み取った値を返す．
 *
 * @remarks
 * `snippet` と `contentDetails` を要求し，通信と本文読み取りに共通の 10 秒タイムアウトを設定する．
 * 成功した HTTP 応答の JSON をそのまま返し，構造検証と値の変換は `parseVideoInfo` に委ねる．
 * HTTP 異常時は本文を解析せずキャンセルし，ステータスを失敗結果の `params.httpStatus` に保持する．
 * 本文のキャンセルに失敗した場合も HTTP 分類を維持し，後始末の例外は `cause` に付けない．
 * 通信・本文読み取り・JSON 解析の失敗は分類した `AppError` に原因を保持し，
 * それ以外の捕捉した例外は `UNEXPECTED_ERROR` として返す．
 *
 * 開始と完了を `debug` で記録し，完了時には成否と経過時間を付ける．
 * `withLogContext` のスコープ内では，`logger` が `logContextId` と `toolName` を付ける．
 * この関数は API キー・URL・応答本文・原因例外をログ項目に渡さず，詳細ログは Tool 境界に委ねる．
 *
 * @param videoId - 正規化済みの YouTube 動画 ID．この関数では形式を再検証しない．
 * @param apiKey - 設定確認済みの YouTube Data API キー．この関数では空文字などの検証を行わない．
 * @returns 成功時は `data` に構造未検証の JSON 値，失敗時は `error` に `AppError` を持つ
 * `Result` で解決する `Promise`．
 */
export const fetchVideoInfo = async (videoId: string, apiKey: string): Promise<Result<unknown>> => {
  const startedAt = performance.now()
  logger.debug('youtube.request.started')

  /**
   * 取得の成否と開始からの経過時間を `debug` で記録し，同じ結果を返す．
   *
   * @param result - 取得処理が生成した成功または失敗の結果．
   * @returns 引数で受け取った結果そのもの．エラーを作り直さず，本文や元例外も記録しない．
   */
  const complete = (result: Result<unknown>): Result<unknown> => {
    logger.debug('youtube.request.completed', {
      outcome: result.ok ? 'success' : 'failure',
      durationMs: performance.now() - startedAt,
    })
    return result
  }

  try {
    const url = new URL('https://www.googleapis.com/youtube/v3/videos')
    url.searchParams.set('id', videoId)
    url.searchParams.set('key', apiKey)
    url.searchParams.set('part', 'snippet,contentDetails')
    const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS)

    let response: Response
    try {
      response = await fetch(url.toString(), { signal })
    } catch (cause) {
      return complete(
        signal.aborted
          ? failure(EN.YOUTUBE_TIMEOUT, { params: { timeoutMs: REQUEST_TIMEOUT_MS }, cause })
          : failure(EN.YOUTUBE_NETWORK_ERROR, { cause }),
      )
    }

    if (!response.ok) {
      // ステータスとヘッダが先に届く．失敗なら body は不要なのでストリーミングを停止．
      try {
        await response.body?.cancel()
      } catch {
        // status は取れているので body のキャンセルに失敗しても無視する．
      }
      return complete(failure(EN.YOUTUBE_HTTP_ERROR, { params: { httpStatus: response.status } }))
    }

    try {
      const data: unknown = await response.json()
      return complete(success(data))
    } catch (cause) {
      return complete(
        signal.aborted
          ? failure(EN.YOUTUBE_TIMEOUT, { params: { timeoutMs: REQUEST_TIMEOUT_MS }, cause })
          : failure(EN.YOUTUBE_BODY_ERROR, { cause }),
      )
    }
  } catch (cause) {
    return complete(failure(EN.UNEXPECTED_ERROR, { cause }))
  }
}
