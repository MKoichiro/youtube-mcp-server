import { ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

/** API 通信と本文読み取りに共通で使うタイムアウト時間（ミリ秒）． */
const REQUEST_TIMEOUT_MS = 10_000

/**
 * YouTube Data API から動画情報を取得し，JSON として読み取った値を返す．
 *
 * @remarks
 * `snippet` と `contentDetails` を要求し，通信と本文読み取りに共通の 10 秒タイムアウトを設定する．
 * requestSignal がある場合は，要求の中止でも通信・本文読み取りを止める．
 * 成功した HTTP 応答の JSON をそのまま返し，構造検証と値の変換は `parseVideoInfo` に委ねる．
 * HTTP 異常時は本文を解析せずキャンセルし，ステータスを失敗結果の `params.httpStatus` に保持する．
 * 本文のキャンセルに失敗した場合も HTTP 分類を維持し，後始末の例外は `cause` に付けない．
 * 通信・本文読み取り・JSON 解析の失敗は分類した `AppError` に原因を保持し，
 * 要求の中止以外で捕捉した想定外の例外は `UNEXPECTED_ERROR` として返す．
 *
 * 要求の中止だけは Result に変換せず，Promise の拒否として伝播させる．
 * 結果確定前に要求の中止を確認した場合は，タイムアウトや HTTP 失敗より中止を優先する．
 * 本文の後始末だけが失敗・タイムアウトした場合は，HTTP 分類を維持する．
 *
 * 開始と完了を `debug` で記録し，完了時には success・failure・cancelled と経過時間を付ける．
 * `withLogContext` のスコープ内では，`logger` が `logContextId` と `toolName` を付ける．
 * API キー・URL・応答本文・原因例外・中止理由をログ項目に渡さず，詳細ログは Tool 境界に委ねる．
 *
 * @param videoId - 正規化済みの YouTube 動画 ID．この関数では形式を再検証しない．
 * @param apiKey - 設定確認済みの YouTube Data API キー．この関数では空文字などの検証を行わない．
 * @param requestSignal - 要求の中止を知らせる signal．省略時はタイムアウトだけを使う．
 * @returns 通常の完了では，成功時の `data` に構造未検証の JSON 値，
 * 失敗時の `error` に `AppError` を持つ `Result` で解決する `Promise`．
 * @throws 要求の中止を確認した場合，requestSignal.reason で Promise が拒否される．
 */
export const fetchVideoResponseBody = async (
  videoId: string,
  apiKey: string,
  requestSignal?: AbortSignal,
): Promise<Result<unknown>> => {
  const startedAt = performance.now()
  logger.debug('youtube.request.started')

  /**
   * 要求が継続中なら，取得の成否と経過時間を `debug` で記録し，同じ結果を返す．
   *
   * @param result - 取得処理が生成した成功または失敗の結果．
   * @returns 引数で受け取った結果そのもの．エラーを作り直さず，本文や元例外も記録しない．
   * @throws 要求が中止済みの場合．外側の catch が中止の完了ログを一度だけ記録する．
   */
  const complete = (result: Result<unknown>): Result<unknown> => {
    requestSignal?.throwIfAborted()

    logger.debug('youtube.request.completed', {
      outcome: result.ok ? 'success' : 'failure',
      durationMs: performance.now() - startedAt,
    })
    return result
  }

  try {
    // 開始前に中止されている場合は，HTTP 要求を送らない．
    requestSignal?.throwIfAborted()

    const url = new URL('https://www.googleapis.com/youtube/v3/videos')
    url.searchParams.set('id', videoId)
    url.searchParams.set('key', apiKey)
    url.searchParams.set('part', 'snippet,contentDetails')
    const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS)

    // fetch は一つの signal を受け取るため，二つの中止条件を組み合わせる．
    // requestSignal を省略した場合は，タイムアウト用の signal をそのまま使う．
    const signal =
      requestSignal === undefined ? timeoutSignal : AbortSignal.any([requestSignal, timeoutSignal])

    let response: Response
    try {
      response = await fetch(url.toString(), { signal })
    } catch (cause) {
      // 組み合わせた signal.aborted だけでは，タイムアウトと要求の中止を区別できない．
      // 要求も中止されている場合は complete が例外を投げ，中止を優先する．
      return complete(
        timeoutSignal.aborted
          ? failure(EN.YOUTUBE_TIMEOUT, { params: { timeoutMs: REQUEST_TIMEOUT_MS }, cause })
          : failure(EN.YOUTUBE_NETWORK_ERROR, { cause }),
      )
    }

    // 応答を待つ間に中止されていたら，本文の解析へ進まない．
    requestSignal?.throwIfAborted()

    if (!response.ok) {
      // HTTP 非成功の本文は不要なので，解析せず受信を打ち切る．
      // これは本文の後始末であり，要求自体のキャンセルとは別の操作．
      try {
        await response.body?.cancel()
      } catch {
        // 後始末の失敗で，取得済みの HTTP ステータスを上書きしない．
      }
      // 後始末を待つ間に要求が中止された場合も，complete が中止を優先する．
      return complete(failure(EN.YOUTUBE_HTTP_ERROR, { params: { httpStatus: response.status } }))
    }

    try {
      // 本文読み取りも fetch に渡した signal の中止対象になる．期限は作り直さない．
      const data: unknown = await response.json()
      return complete(success(data))
    } catch (cause) {
      return complete(
        timeoutSignal.aborted
          ? failure(EN.YOUTUBE_TIMEOUT, { params: { timeoutMs: REQUEST_TIMEOUT_MS }, cause })
          : failure(EN.YOUTUBE_BODY_ERROR, { cause }),
      )
    }
  } catch (cause) {
    if (requestSignal?.aborted) {
      // 中止理由はクライアント由来の任意の値になり得るので，ログへ渡さない．
      logger.debug('youtube.request.completed', {
        outcome: 'cancelled',
        durationMs: performance.now() - startedAt,
      })

      // 中止済みなので，この呼び出しは必ず reason を投げる．
      // fetch が投げた例外の名前や型には依存しない．
      requestSignal.throwIfAborted()
    }

    return complete(failure(EN.UNEXPECTED_ERROR, { cause }))
  }
}
