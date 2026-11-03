import type { Readable } from 'node:stream'

import type { StreamMethodOptions, youtube_v3 } from '@googleapis/youtube'

// 通常終了では --import で起動条件を設定し，要求保留ではこの fixture からビルド済み起動処理を呼ぶ．
const exitCode = process.env.SHUTDOWN_TEST_EXIT_CODE
if (exitCode !== undefined && exitCode !== '') {
  process.exitCode = Number(exitCode)
}

if (process.env.SHUTDOWN_TEST_KEEP_ALIVE === '1') {
  setInterval(() => {}, 10_000)
}

// 親プロセスが起動を確認してから signal を送り，起動後の未捕捉の失敗を発生させる．
const uncaughtFailure = process.env.SHUTDOWN_TEST_UNCAUGHT_FAILURE
if (uncaughtFailure === 'exception' || uncaughtFailure === 'rejection') {
  process.once('SIGUSR2', () => {
    const cause = new Error('private-uncaught-failure')
    if (uncaughtFailure === 'exception') {
      throw cause
    }
    void Promise.reject(cause)
  })
}

if (process.env.SHUTDOWN_TEST_DELAYED_CLOSE_FAILURE === '1') {
  const { McpServer } = await import('@modelcontextprotocol/server')
  const repeatShutdown = process.env.SHUTDOWN_TEST_REPEAT_SHUTDOWN === '1'
  McpServer.prototype.close = async () => {
    await new Promise<void>((resolve) => {
      if (repeatShutdown) {
        const send = process.send?.bind(process)
        if (send === undefined) {
          throw new Error('Expected an IPC channel for repeated shutdown.')
        }
        // SIGINT の受信通知が届くまで close を保留し，固定時間による競合を避ける．
        const keepAlive = setInterval(() => {}, 10_000)
        process.once('SIGINT', () => {
          send('SIGINT', () => {
            clearInterval(keepAlive)
            process.disconnect()
            resolve()
          })
        })
      } else {
        setTimeout(resolve, 50)
      }
    })
    throw new Error('Delayed close failure')
  }
}

// クライアント生成の失敗を，接続方式ごとに同じ起動処理で確認する．
const clientFailure = process.env.SHUTDOWN_TEST_CLIENT_FAILURE
if (clientFailure === 'stdio' || clientFailure === 'http') {
  const { runApplication } = await import('#src/runtime/runApplication')
  runApplication(clientFailure, () => {
    throw new Error('private-client-failure')
  })
}

const sdkMode = process.env.SHUTDOWN_TEST_SDK_MODE
if (sdkMode === 'http') {
  const rootUrl = process.env.SHUTDOWN_TEST_ROOT_URL
  if (!rootUrl) {
    throw new Error('Expected a local HTTP fixture URL.')
  }
  const { youtube } = await import('@googleapis/youtube')
  // 子プロセスに development 条件は付けず，同じビルド済み起動処理を使う．
  const { runApplication } = await import('#src/runtime/runApplication')
  runApplication('stdio', (apiKey) => youtube({ version: 'v3', auth: apiKey, rootUrl }))
} else if (sdkMode === 'delayed' || sdkMode === 'stalled') {
  const send = process.send?.bind(process)
  if (send === undefined) {
    throw new Error('Expected an IPC channel for pending SDK requests.')
  }
  const { runApplication } = await import('#src/runtime/runApplication')
  const { createYoutubeClient } = await import('#src/youtubeDataApi/createYoutubeClient')
  const expectedRequests = sdkMode === 'delayed' ? 2 : 1
  let requestCount = 0

  type StreamList = (
    params: youtube_v3.Params$Resource$Videos$List,
    options: StreamMethodOptions,
  ) => Promise<{ status: number; data: Readable | string }>

  runApplication('stdio', (apiKey) => {
    const client = createYoutubeClient(apiKey)
    // 同じ client の stream 呼出しだけを制御する型の参照．SDK 内部の設定は変更しない．
    const videos: { list: StreamList } = client.videos
    // これはアプリの終了待機を試す保留であり，実 HTTP の中止試験とは分ける．
    videos.list = (_params, options) => {
      const signal = options.signal
      if (!signal) {
        return Promise.reject(new Error('Expected an SDK signal.'))
      }
      requestCount += 1
      const requestNumber = requestCount
      const delayMs = requestNumber * 50

      return new Promise((_resolve, reject) => {
        signal.throwIfAborted()
        if (sdkMode === 'delayed') {
          signal.addEventListener(
            'abort',
            () => {
              // 1 件目の拒否後も，遅れて終了する 2 件目を待つ必要がある．
              setTimeout(() => reject(new DOMException('I/O was aborted', 'AbortError')), delayMs)
            },
            { once: true },
          )
        }
        // API 開始ログの後に list が呼ばれるため，待機開始は IPC で確実に確認できる．
        send('sdk-request-started', () => {
          if (requestNumber === expectedRequests) {
            process.disconnect()
          }
        })
      })
    }
    return client
  })
}
