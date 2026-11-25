import { spawn } from 'node:child_process'
import { constants } from 'node:fs'
import { type FileHandle, mkdir, open } from 'node:fs/promises'
import { userInfo } from 'node:os'
import { isAbsolute, join } from 'node:path'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/**
 * 同じ WSL2 ユーザーの Google 連携状態を更新するための排他ロックを取得する．
 *
 * @returns 成功時はロックを保持するディレクトリのハンドル．状態の読み直しから保存完了まで
 * `await using` で保持し，保存を実行する子プロセスにも同じハンドルの fd を渡す．
 * ロックを取得できないまま 30 秒経過した場合と，ロックの準備に失敗した場合は AUTH_STORE_UNAVAILABLE．
 */
export const acquireWslAuthStoreWriteLock = async (): Promise<Result<FileHandle>> => {
  if (process.platform !== 'linux') {
    return failure(EN.AUTH_STORE_UNAVAILABLE)
  }

  try {
    // シェルごとの環境変数に左右されず，同じ OS ユーザーは同じ場所で待ち合わせる．
    const { homedir, uid } = userInfo()
    if (!isAbsolute(homedir)) {
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }
    const path = join(homedir, '.local', 'state', 'youtube-mcp-server', 'auth-write-lock')
    await mkdir(path, { recursive: true, mode: 0o700 })
    const handle = await open(
      path,
      constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW,
    )
    let acquired = false
    try {
      const entry = await handle.stat()
      if (entry.uid !== uid || (entry.mode & 0o077) !== 0) {
        return failure(EN.AUTH_STORE_UNAVAILABLE)
      }

      // 子の fd 3 は handle.fd と同じカーネルのオープンファイル記述を参照する．
      const child = spawn('/usr/bin/flock', ['--exclusive', '--timeout', '30', '3'], {
        stdio: ['ignore', 'ignore', 'ignore', handle.fd],
      })
      const code = await new Promise<number | null>((resolve, reject) => {
        child.once('error', reject)
        child.once('close', resolve)
      })
      acquired = code === 0
      return acquired ? success(handle) : failure(EN.AUTH_STORE_UNAVAILABLE)
    } finally {
      if (!acquired) {
        await handle.close()
      }
    }
  } catch {
    return failure(EN.AUTH_STORE_UNAVAILABLE)
  }
}
