import { mkdir, stat } from 'node:fs/promises'
import { createServer, type Server } from 'node:net'
import { win32 } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { resolveWindowsAuthStorePath } from './createWindowsAuthStoreReader.ts'

const retryIntervalMs = 100
const lockWaitMs = 30_000

/** 名前付きパイプを確保する．同じパイプを別の更新が保持している間だけ null を返す． */
const tryAcquirePipe = (path: string): Promise<Server | null> =>
  new Promise((resolve, reject) => {
    // パイプ名の確保だけに使うため，接続が来てもデータは受け渡さない．
    const server = createServer((socket) => socket.destroy())
    server.once('error', (cause: NodeJS.ErrnoException) => {
      if (cause.code === 'EADDRINUSE') {
        resolve(null)
      } else {
        reject(cause)
      }
    })
    server.listen({ path, exclusive: true }, () => resolve(server))
  })

/**
 * 同じ Windows 保管庫を更新するプロセスのうち，1 つにだけ書き込みロックを渡す．
 *
 * @param localAppData - 読み書きに使うローカルアプリデータの絶対パス．
 * @returns 成功時はロックの所有権．受け取った側は，状態の読み直しから保存完了まで
 * `await using` で保持する．保管庫に到達できない場合と競合が期限まで続いた場合は AUTH_STORE_UNAVAILABLE．
 */
export const acquireWindowsAuthStoreWriteLock = async (
  localAppData: string,
): Promise<Result<AsyncDisposable>> => {
  const recordPath = resolveWindowsAuthStorePath(localAppData)
  if (process.platform !== 'win32' || recordPath === undefined) {
    return failure(EN.AUTH_STORE_UNAVAILABLE)
  }

  try {
    if (!(await stat(localAppData)).isDirectory()) {
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }
    const directory = win32.dirname(recordPath)
    await mkdir(directory, { recursive: true })
    const entry = await stat(directory, { bigint: true })
    // 同じ保存先に別表記のパスから到達しても，同じパイプ名を使う．
    const pipePath = `\\\\.\\pipe\\youtube-mcp-server-auth-${entry.dev}-${entry.ino}`
    const deadline = performance.now() + lockWaitMs
    do {
      const owner = await tryAcquirePipe(pipePath)
      if (owner !== null) {
        return success(owner)
      }
      await delay(retryIntervalMs)
    } while (performance.now() < deadline)
  } catch {
    return failure(EN.AUTH_STORE_UNAVAILABLE)
  }
  return failure(EN.AUTH_STORE_UNAVAILABLE)
}
