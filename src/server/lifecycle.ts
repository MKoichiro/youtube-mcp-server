import type { McpServer } from '@modelcontextprotocol/server'

/** 登録済み Tool の後始末が完了するまで待つ関数． */
export type WaitForTools = () => Promise<void>

/** 障害を記録する関数．終了待機を継続するため，例外を送出しない． */
export type ReportError = (cause: unknown) => void

/** MCP インスタンスと Tool の終了待機を管理する． */
export interface McpServerLifecycle {
  /** `close` が呼ばれ，新規登録を受け付けなくなったかを示す． */
  readonly stopping: boolean
  /**
   * MCP インスタンスと，接続終了後に実行中 Tool を待つ関数を登録する．
   *
   * @param server - 追跡する MCP インスタンス．
   * @param waitForTools - このインスタンスの Tool の終了を待つ関数．
   * @throws 停止開始後に登録しようとした場合．
   */
  track(server: McpServer, waitForTools: WaitForTools): void
  /**
   * 新規登録を同期的に止め，追跡中の接続と Tool の終了を待つ．
   * SDK が接続終了を先に通知した場合も，その後始末を待つ．
   * 重複呼出しでは同じ Promise を返す．
   */
  close(): Promise<void>
}

/**
 * 接続方式やプロセス終了に依存しない，MCP の終了管理を生成する．
 *
 * @param reportError - 接続または Tool の終了失敗を記録する関数．例外を送出しない．
 * @returns MCP インスタンスの登録と終了待機を行う管理オブジェクト．
 */
export const createMcpServerLifecycle = (reportError: ReportError): McpServerLifecycle => {
  const activeServers = new Set<McpServer>()
  const pendingCloses = new Set<Promise<void>>()
  let stopping = false
  let closing: Promise<void> | undefined

  return {
    get stopping() {
      return stopping
    },

    track(server, waitForTools) {
      if (stopping) {
        throw new Error('Cannot track an MCP server during shutdown.')
      }

      const close = server.close.bind(server)
      const onclose = server.server.onclose
      let pendingClose: Promise<void> | undefined
      activeServers.add(server)

      const startClosing = (closeConnection: boolean): Promise<void> => {
        if (pendingClose !== undefined) {
          return pendingClose
        }

        // 元の close が onclose を呼んでも，同じ Promise を返せるよう先に登録する．
        const pending = Promise.resolve()
          .then(() => {
            if (closeConnection) {
              return close()
            }
          })
          .catch(reportError)
          .then(waitForTools)
          .catch(reportError)
          .finally(() => {
            pendingCloses.delete(pending)
            activeServers.delete(server)
          })

        pendingClose = pending
        pendingCloses.add(pending)
        return pending
      }

      server.close = () => startClosing(true)
      server.server.onclose = () => {
        try {
          onclose?.call(server.server)
        } finally {
          // SDK が接続を閉じた経路では，接続を閉じ直さず Tool の終了を待つ．
          void startClosing(false)
        }
      }
    },

    close() {
      if (closing === undefined) {
        // factory の新規登録は，同期的に停止する．
        stopping = true
        closing = Promise.resolve().then(async () => {
          for (const server of activeServers) {
            void server.close()
          }
          // SDK が先に終了を始めたインスタンスも含め，全件を待つ．
          await Promise.allSettled(pendingCloses)
        })
      }
      return closing
    },
  }
}
