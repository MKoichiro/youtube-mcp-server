// --import でビルド済みサーバーの起動前に読み込み，終了試験の条件を子プロセス内に作る．
const exitCode = process.env.SHUTDOWN_TEST_EXIT_CODE
if (exitCode !== undefined && exitCode !== '') {
  process.exitCode = Number(exitCode)
}

if (process.env.SHUTDOWN_TEST_KEEP_ALIVE === '1') {
  setInterval(() => {}, 10_000)
}

const fetchMode = process.env.SHUTDOWN_TEST_FETCH_MODE
if (fetchMode === 'delayed' || fetchMode === 'stalled') {
  const send = process.send?.bind(process)
  if (send === undefined) {
    throw new Error('Expected an IPC channel for pending fetch requests.')
  }
  const expectedRequests = fetchMode === 'delayed' ? 2 : 1
  let requestCount = 0
  globalThis.fetch = (_input, options) => {
    const signal = options?.signal
    if (!signal) {
      return Promise.reject(new Error('Expected a fetch signal.'))
    }
    requestCount += 1
    const requestNumber = requestCount
    const delayMs = requestNumber * 50

    return new Promise<Response>((_resolve, reject) => {
      signal.throwIfAborted()
      if (fetchMode === 'delayed') {
        signal.addEventListener(
          'abort',
          () => {
            // 1 件目の拒否後も，遅れて終了する 2 件目を待つ必要がある．
            setTimeout(() => reject(new DOMException('I/O was aborted', 'AbortError')), delayMs)
          },
          { once: true },
        )
      }
      // ログ出力より後に fetch が実行されるため，通信の開始は IPC で確実に確認する．
      send('fetch-started', () => {
        // 最後の開始通知を送信してから，準備用の IPC を子側で閉じる．
        if (requestNumber === expectedRequests) {
          process.disconnect()
        }
      })
    })
  }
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

export {}
