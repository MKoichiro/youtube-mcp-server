// --import でビルド済みサーバーの起動前に読み込み，終了試験の条件を子プロセス内に作る．
const exitCode = process.env.SHUTDOWN_TEST_EXIT_CODE
if (exitCode !== undefined && exitCode !== '') {
  process.exitCode = Number(exitCode)
}

if (process.env.SHUTDOWN_TEST_KEEP_ALIVE === '1') {
  setInterval(() => {}, 10_000)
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
