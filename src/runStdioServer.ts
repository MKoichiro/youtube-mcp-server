import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio, StdioServerTransport } from '@modelcontextprotocol/server/stdio'

import { AppError, ERROR_NAMES as EN } from './errors/index.ts'
import { abortLogging, logger, shutdownLogging } from './logging/index.ts'
import { SERVER_INFO } from './serverInfo.ts'
import { registerGetVideoInfo } from './tools/registerGetVideoInfo.ts'
import { createYoutubeClient } from './youtube/createYoutubeClient.ts'

// プロセスの終了方針は，ロガーの設定ではなくアプリの起動・終了処理に属する．
// このモジュールだけで使用するため，公開用の設定モジュールへ切り出さない．
const EXIT_CODES = {
  configuration_error: 1,
  connection_closed: 0,
  sigint: 130,
  sigterm: 143,
} as const

/**
 * API キーを確認し，`get-video-info` を公開する stdio サーバーを起動する．
 *
 * @remarks
 * `YOUTUBE_API_KEY` を trim して読み込み，未設定または空文字なら起動を中止する．
 * 設定不足の既定終了コードは 1 とし，既存の非ゼロ終了コードがあれば保持する．
 * `stdout` は MCP 通信用とし，ログは `stderr` へ出力する．
 * `serveStdio` に渡す関数でサーバーを生成し，{@link registerGetVideoInfo} で Tool を登録する．
 *
 * 接続終了・SIGINT・SIGTERM を受けると，接続と実行中の Tool の終了を待ってからログ出力を終了する．
 * 終了要求の受け付け時に，1 秒後の強制終了を予約する．
 * このタイマーだけではプロセスを実行中に保たない．
 *
 * @param createClient - 検証・trim 済みの API キーから，共有する YouTube クライアントを生成する関数．
 * 既定では本番用の生成関数を使い，テストでは通信先を指定した生成関数を渡せる．
 * @returns 接続の開始後，または設定エラーによる終了処理の開始後に戻る．
 * 接続の完了やプロセスの終了は待たない．
 */
export const runStdioServer = (
  createClient: typeof createYoutubeClient = createYoutubeClient,
): void => {
  let handle: ReturnType<typeof serveStdio> | null = null
  let stopping = false
  const pendingCloses = new Set<Promise<void>>()
  const handledErrors = new WeakSet<Error>()

  /**
   * SDK と接続の終了処理から届いた障害を，`MCP_RUNTIME_ERROR` として記録する．
   *
   * @remarks
   * transport と server の両方に同じ `Error` が通知されても，参照が同一なら一度だけ記録する．
   * `Error` 以外の値は重複を判定せず，通知のたびに記録する．
   * 元の値は `AppError.cause` に保持し，ログに出す範囲の選択は logger に委譲する．
   * 受け取った値の再送出や接続の終了は行わない．
   *
   * @param cause - SDK の通知または接続終了の失敗として受け取った値．
   * @returns ログの記録を依頼した後に戻る．記録済みの `Error` なら何も依頼せずに戻る．
   */
  const reportError = (cause: unknown): void => {
    // transport と server の両方へ通知された同一例外をまとめる．
    if (cause instanceof Error) {
      if (handledErrors.has(cause)) {
        return
      }
      handledErrors.add(cause)
    }
    logger.error('mcp.runtime_failed', { error: new AppError(EN.MCP_RUNTIME_ERROR, { cause }) })
  }

  /**
   * 最初の終了要求を受け付け，接続，実行中の Tool，ログの終了を一つの期限内で進める．
   *
   * @remarks
   * 繰り返し呼ばれても最初の理由を保持し，既存の非ゼロ終了コードも上書きしない．
   * `EXIT_CODES[reason]` を既定値として `process.exitCode` を設定する．
   * 接続と実行中の Tool の終了を待ってから，受付済みログの出力を待つ．
   * SDK が EOF で開始済みの `close` も待機対象に含める．
   * 接続の終了に失敗した場合も，障害を記録し，Tool の終了待ちとログの終了処理へ進む．
   * 1 秒後に強制終了するタイマーを設定するが，タイマーだけではプロセスを実行中に保たない．
   *
   * @param reason - 設定不足，接続終了，または受信したシグナルに対応する終了理由．
   * @returns 終了処理の開始後に戻る．非同期の後始末やプロセスの終了は待たない．
   */
  const stop = (reason: keyof typeof EXIT_CODES): void => {
    if (stopping) {
      return
    }
    stopping = true

    const exitCode = Number(process.exitCode) || EXIT_CODES[reason]
    process.exitCode = exitCode
    setTimeout(() => {
      abortLogging()
      process.exit(exitCode)
    }, 1_000).unref()
    logger.info('server.stopping', { reason, exitCode })

    void (async () => {
      try {
        await handle?.close()
        // EOF では SDK が先に close を開始するため，その処理も待つ．
        await Promise.all(pendingCloses)
      } catch (cause) {
        reportError(cause)
      } finally {
        await shutdownLogging()
      }
    })()
  }

  // API キーの取得と検証
  const apiKey = process.env.YOUTUBE_API_KEY?.trim()
  if (!apiKey) {
    logger.error('server.startup_failed', { error: new AppError(EN.CONFIG_MISSING_API_KEY) })
    stop('configuration_error')
    return
  }
  const youtubeClient = createClient(apiKey)

  // シグナルハンドラの登録
  process.on('SIGINT', () => stop('sigint'))
  process.on('SIGTERM', () => stop('sigterm'))

  // サーバーの起動処理
  const transport = new StdioServerTransport()
  logger.info('server.starting')
  handle = serveStdio(
    () => {
      const server = new McpServer(SERVER_INFO)
      server.server.onerror = reportError
      const waitForGetVideoInfo = registerGetVideoInfo(server, youtubeClient)
      const close = server.close.bind(server)
      let closing: Promise<void> | undefined

      /**
       * サーバーの終了処理を一度だけ開始し，その完了を起動処理から追跡できるようにする．
       *
       * @remarks
       * 接続の終了後に，実行中の `getVideoInfo` の終了を待つ．
       * SDK が先に終了を開始した場合も `pendingCloses` に保持し，両方の完了後に取り除く．
       * 再度呼ばれた場合は，最初に作った Promise を返す．
       *
       * @returns 接続と実行中の Tool の終了を待つ Promise．
       * 接続終了の失敗は `reportError` で記録し，Tool の終了待ちへ進む．
       */
      server.close = () => {
        if (closing === undefined) {
          const pending = close().catch(reportError).then(waitForGetVideoInfo)
          closing = pending
          pendingCloses.add(pending)
          void pending.then(() => pendingCloses.delete(pending))
        }
        return closing
      }

      return server
    },
    { transport, onerror: reportError },
  )
  const onclose = transport.onclose

  /** 既存の `onclose` があれば呼び出し，その成否にかかわらずプロセスの終了処理を開始する． */
  transport.onclose = () => {
    try {
      onclose?.call(transport)
    } finally {
      stop('connection_closed')
    }
  }
}
