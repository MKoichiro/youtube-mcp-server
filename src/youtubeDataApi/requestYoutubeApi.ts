import { Readable } from 'node:stream'
import { text } from 'node:stream/consumers'

import type { StreamMethodOptions } from '@googleapis/youtube'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

import { mapYoutubeApiError, type YoutubeApiRequestContext } from './mapYoutubeApiError.ts'

/** API 通信と本文読み取りに共通で使うタイムアウト時間（ミリ秒）． */
const REQUEST_TIMEOUT_MS = 10_000

/** SDK の stream 形式の応答のうち，requestYoutubeApi が使う HTTP ステータスと本文． */
export type YoutubeApiStreamResponse = {
  /** HTTP ステータス．非 2xx も応答として受け取る． */
  readonly status: number
  /** 応答本文のストリーム．HTTP 204 では，実行時に空文字列になる． */
  readonly data: Readable
}

/**
 * 共通の呼び出しオプションを受け取り，YouTube Data API のメソッドを一回呼ぶ関数．
 *
 * @remarks
 * メソッドとパラメーターは呼び出し側が決め，`options` はそのまま SDK へ渡す．
 * 例えば `(options) => youtubeClient.videos.list(params, options)` のように書く．
 */
export type YoutubeApiCall = (options: StreamMethodOptions) => Promise<YoutubeApiStreamResponse>

/**
 * YouTube Data API のメソッドを一回呼び，成功した HTTP 応答の本文を JSON として読み取った値を返す．
 *
 * @remarks
 * call へ，中止の signal，再試行なし，stream 形式，全ステータスの受け入れを指定したオプションを渡す．
 * 通信と本文読み取りに共通の 10 秒タイムアウトを設定する．
 * requestSignal がある場合は，要求の中止でも通信・本文読み取りを止める．
 * 成功した HTTP 応答の JSON をそのまま返し，構造検証・値の変換は行わない．
 * HTTP 非成功では本文も解析し，mapYoutubeApiError で分類する．
 * 非成功本文の読み取り・解析・期限切れでは，HTTP ステータスによる分類を維持する．
 * call が投げた例外と拒否は，通信の失敗として分類する．
 * API キーによる要求では原因例外を保持する．OAuth によるチャンネル照合・一覧取得では，認証情報などを含み得る原因例外を省く．
 * 要求の中止以外で捕捉した想定外の例外は UNEXPECTED_ERROR として返す．
 *
 * 要求の中止だけは Result に変換せず，Promise の拒否として伝播させる．
 * 結果確定前に要求の中止を確認した場合は，タイムアウトや HTTP 失敗より中止を優先する．
 * 本文は finally で後始末し，その失敗で取得結果の分類・原因を上書きしない．
 *
 * 開始と完了を `debug` で記録し，完了時には success・failure・cancelled と経過時間を付ける．
 * `withLogContext` のスコープ内では，`logger` が `logContextId` と `toolName` を付ける．
 * API キー・URL・応答本文・原因例外・中止理由をログ項目に渡さず，詳細ログは Tool 境界に委ねる．
 *
 * @param call - 共通のオプションを受け取り，API のメソッドを一回呼ぶ関数．
 * メソッド固有のパラメーターは，この関数の外で用意しておく．
 * @param requestSignal - 要求の中止を知らせる signal．省略時はタイムアウトだけを使う．
 * @param context - API キーによる要求が既定．OAuth のチャンネル照合には `channel-login`，
 * 一覧取得には SDK のメソッド名とページトークンを送るかどうかを渡す．
 * @returns 通常の完了では，成功時の `data` に構造未検証の JSON 値，
 * 失敗時の `error` に `AppError` を持つ `Result` で解決する `Promise`．
 * @throws 要求の中止を確認した場合，requestSignal.reason で Promise が拒否される．
 */
export const requestYoutubeApi = async (
  call: YoutubeApiCall,
  requestSignal?: AbortSignal,
  context: YoutubeApiRequestContext = 'api-key',
): Promise<Result<unknown>> => {
  const startedAt = performance.now()
  logger.debug('youtube.request.started')

  const causeOptions = (cause: unknown): ErrorOptions => (context === 'api-key' ? { cause } : {})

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

    const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    // 通信と本文読み取りに同じ signal を使い，途中で期限を作り直さない．
    const signal =
      requestSignal === undefined ? timeoutSignal : AbortSignal.any([requestSignal, timeoutSignal])

    let response: YoutubeApiStreamResponse
    // 再試行せず，HTTP 非成功も応答として受け取るオプションで，API を一回呼ぶ．
    try {
      response = await call({
        signal,
        retry: false,
        responseType: 'stream',
        validateStatus: () => true,
      })
    } catch (cause) {
      // 要求も中止されている場合は complete が例外を投げ，中止を優先する．
      return complete(
        timeoutSignal.aborted
          ? failure(EN.YOUTUBE_TIMEOUT, {
              params: { timeoutMs: REQUEST_TIMEOUT_MS },
              ...causeOptions(cause),
            })
          : failure(EN.YOUTUBE_NETWORK_ERROR, causeOptions(cause)),
      )
    }

    // response.status に応じて結果をストリームで受け取る
    let result: Result<unknown>
    try {
      // ここで中止を確認した場合も，finally で受け取った本文を後始末する．
      requestSignal?.throwIfAborted()

      if (response.status >= 200 && response.status < 300) {
        try {
          // 204 の data は実行時には空文字列なので，ストリーム操作を行わない．
          const responseText = response.status === 204 ? '' : await text(response.data)
          requestSignal?.throwIfAborted()

          const data: unknown = JSON.parse(responseText)
          result = success(data)
        } catch (cause) {
          requestSignal?.throwIfAborted()
          result = timeoutSignal.aborted
            ? failure(EN.YOUTUBE_TIMEOUT, {
                params: { timeoutMs: REQUEST_TIMEOUT_MS },
                ...causeOptions(cause),
              })
            : failure(EN.YOUTUBE_BODY_ERROR, causeOptions(cause))
        }
      } else {
        let data: unknown
        try {
          const responseText = await text(response.data)
          requestSignal?.throwIfAborted()
          data = JSON.parse(responseText)
        } catch {
          // 本文は HTTP 失敗を詳しく分類するための補足情報．
          // 読み取り・解析・期限切れでは data を undefined のままにする．
          requestSignal?.throwIfAborted()
        }

        // 本文の失敗は cause に付けず，mapper 自体の想定外例外は外側で処理する．
        result = { ok: false, error: mapYoutubeApiError(response.status, data, context) }
      }
    } finally {
      try {
        // 空本文など，実体がストリームでない場合は破棄しない．
        if (response.data instanceof Readable && !response.data.destroyed) {
          response.data.destroy()
        }
      } catch {
        // 後始末の失敗で，取得結果の分類や原因を上書きしない．
      }
    }

    // 本文の後始末を済ませてから，中止確認と完了ログを行う．
    return complete(result)
  } catch (cause) {
    if (requestSignal?.aborted) {
      // 中止理由はクライアント由来の任意の値になり得るので，ログへ渡さない．
      logger.debug('youtube.request.completed', {
        outcome: 'cancelled',
        durationMs: performance.now() - startedAt,
      })

      // SDK が投げた例外の名前や型ではなく，要求自身の中止理由を伝える．
      requestSignal.throwIfAborted()
    }

    return complete(failure(EN.UNEXPECTED_ERROR, causeOptions(cause)))
  }
}
