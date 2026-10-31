import { once } from 'node:events'
import { createServer, type Server } from 'node:http'

import { hostHeaderValidation, originValidation, toNodeHandler } from '@modelcontextprotocol/node'
import { createMcpHandler, type McpServerFactory } from '@modelcontextprotocol/server'

import type { HttpConfig } from '#src/config'
import type { ReportError } from '#src/server/lifecycle'

const HOST = '127.0.0.1'
const MCP_PATH = '/mcp'
const MAX_REQUEST_BODY_SIZE = 4 * 1024 * 1024
const MAX_HEADER_SIZE = 16 * 1024
const HEADERS_TIMEOUT_MS = 60_000
const REQUEST_TIMEOUT_MS = 300_000
const KEEP_ALIVE_TIMEOUT_MS = 5_000

/** HTTP 待受と MCP handler の終了操作． */
export interface HttpServerHandle {
  /** 待受に使用している host． */
  readonly host: string
  /** 待受に使用している実際の port． */
  readonly port: number
  /** MCP の要求を受け付ける path． */
  readonly path: string
  /** 受付停止と MCP handler の終了を開始し，完了まで待つ．重複呼出しは同じ Promise を返す． */
  close(): Promise<void>
  /** 受付停止を開始し，実行中の HTTP 接続を強制的に閉じる． */
  forceClose(): void
}

/** 起動中止と，要求・サーバー障害の通知先． */
export interface HttpServerOptions {
  /** 起動中止と，新規要求の受付停止を通知する signal． */
  shutdownSignal: AbortSignal
  /** 個別要求や MCP handler の障害を記録する関数． */
  reportError: ReportError
  /** 待受開始後のサーバー障害と，強制終了時の close 失敗を通知する関数． */
  onServerError: ReportError
}

/**
 * loopback の /mcp で Streamable HTTP の待受を開始する．
 *
 * @remarks
 * `127.0.0.1` に bind し，Host・Origin と要求本文の上限を検査する．
 * 個別要求の障害は `reportError`，待受開始後のサーバー障害は `onServerError` へ通知する．
 *
 * @param factory - 要求に対応する MCP インスタンスを生成する関数．
 * @param config - 検証済みの HTTP 設定．
 * @param options - 起動中止 signal と障害の通知先．
 * @returns 待受開始後に，HTTP 資源を終了する handle を返す．
 * @throws 起動失敗・中止時は，作成済み資源を終了してから拒否する．
 */
export const startHttpServer = async (
  factory: McpServerFactory,
  config: HttpConfig,
  options: HttpServerOptions,
): Promise<HttpServerHandle> => {
  const { shutdownSignal, reportError, onServerError } = options
  shutdownSignal.throwIfAborted()

  const handler = createMcpHandler(factory, {
    legacy: 'stateless',
    responseMode: 'auto',
    maxRequestBodySize: MAX_REQUEST_BODY_SIZE,
    onerror: reportError,
  })

  let httpServer: Server | undefined
  let stopping = false
  let started = false
  let closing: Promise<void> | undefined
  let pendingListening: Promise<unknown[]> | undefined
  const waitingController = new AbortController()

  // async 関数にせず，重複呼出しには同じ Promise を返す．
  const close = (): Promise<void> => {
    stopping = true
    if (closing !== undefined) {
      return closing
    }

    // Node の受付停止を同期的に開始する．
    const pendingHttp = new Promise<void>((resolve, reject) => {
      if (httpServer === undefined) {
        resolve()
        return
      }

      httpServer.close((error) => {
        if (error !== undefined && !('code' in error && error.code === 'ERR_SERVER_NOT_RUNNING')) {
          reject(error)
          return
        }
        resolve()
      })
    })

    // HTTP 接続の終了を待ち切る前に，MCP 側の終了も開始する．
    const pendingMcp = Promise.resolve()
      .then(() => handler.close())
      .catch(reportError)

    closing = Promise.allSettled([pendingHttp, pendingMcp]).then(([httpResult]) => {
      if (httpResult.status === 'rejected') {
        // Node 側の終了失敗は，runner の HTTP エラー境界へ返す．
        throw httpResult.reason
      }
    })
    return closing
  }

  const forceClose = (): void => {
    // 受付停止を開始してから，実行中の HTTP 接続も切断する．
    void close().catch(onServerError)
    httpServer?.closeAllConnections()
  }

  try {
    const validateHost = hostHeaderValidation([...config.allowedHostnames])
    const validateOrigin = originValidation([...config.allowedOriginHostnames])
    const handleMcpRequest = toNodeHandler(handler, {
      maxRequestBodySize: MAX_REQUEST_BODY_SIZE,
      onerror: reportError,
    })

    const server = createServer(
      {
        maxHeaderSize: MAX_HEADER_SIZE,
        headersTimeout: HEADERS_TIMEOUT_MS,
        requestTimeout: REQUEST_TIMEOUT_MS,
        keepAliveTimeout: KEEP_ALIVE_TIMEOUT_MS,
      },
      (request, response) => {
        void (async () => {
          if (stopping || shutdownSignal.aborted) {
            response.writeHead(503, { Connection: 'close' })
            response.end()
            return
          }

          // guard が false を返した時点で，403 の応答は送信済み．
          if (!validateHost(request, response) || !validateOrigin(request, response)) {
            return
          }

          let pathname: string
          try {
            pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname
          } catch {
            response.writeHead(400, { Connection: 'close' })
            response.end()
            return
          }

          if (pathname !== MCP_PATH) {
            response.writeHead(404)
            response.end()
            return
          }

          // 本文の読取り・protocol 検証・JSON/SSE 応答は SDK に任せる．
          // exactOptionalPropertyTypes に合わせ，未定義の optional キーは渡さない．
          await handleMcpRequest(
            {
              ...(request.method === undefined ? {} : { method: request.method }),
              ...(request.url === undefined ? {} : { url: request.url }),
              headers: request.headers,
              [Symbol.asyncIterator]: () => request[Symbol.asyncIterator](),
            },
            response,
          )
        })().catch((cause: unknown) => {
          // 応答書込みなど，adapter の外へ出た拒否も未処理にしない．
          reportError(cause)
          response.destroy()
        })
      },
    )
    httpServer = server

    // listening の通知時点で切り替え，await の再開前の障害も取りこぼさない．
    server.once('listening', () => {
      started = true
    })
    server.on('error', (cause) => {
      if (started) {
        onServerError(cause)
      }
      // 起動中の error は，下の once の Promise が受け取る．
    })

    pendingListening = once(server, 'listening', {
      signal: AbortSignal.any([shutdownSignal, waitingController.signal]),
    })

    shutdownSignal.throwIfAborted()
    server.listen(config.port, HOST)
    await pendingListening
    shutdownSignal.throwIfAborted()

    const address = server.address()
    if (address === null || typeof address === 'string') {
      throw new Error('Expected a TCP listening address.')
    }
    return { host: HOST, port: address.port, path: MCP_PATH, close, forceClose }
  } catch (cause) {
    // listen が同期的に失敗した場合も，イベント待機を残さない．
    waitingController.abort()

    const pendingCleanup = close()
    // handle を返せなかった起動では，途中まで受け付けた接続も回収する．
    httpServer?.closeAllConnections()

    const [, cleanupResult] = await Promise.allSettled([pendingListening, pendingCleanup])
    if (cleanupResult.status === 'rejected') {
      // 起動中止に重なった後始末の失敗を，正常な中止として隠さない．
      throw new AggregateError([cause, cleanupResult.reason], 'HTTP startup cleanup failed.', {
        cause,
      })
    }
    throw cause
  } finally {
    waitingController.abort()
  }
}
