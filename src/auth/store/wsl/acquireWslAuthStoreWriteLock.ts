import { spawn } from 'node:child_process'
import { constants } from 'node:fs'
import { type FileHandle, mkdir, open } from 'node:fs/promises'
import { userInfo } from 'node:os'
import { isAbsolute, join } from 'node:path'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/**
 * Acquire an exclusive lock for this WSL2 user's authorization store.
 *
 * @returns A directory handle to keep open throughout the update and pass to the writer process,
 * or a store failure when lock setup fails or the 30-second wait expires.
 */
export const acquireWslAuthStoreWriteLock = async (): Promise<Result<FileHandle>> => {
  if (process.platform !== 'linux') {
    return failure(EN.AUTH_STORE_UNAVAILABLE)
  }

  try {
    // Use the OS account's home directory so different shell environments agree on the lock location.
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

      // The child's descriptor 3 shares the kernel's open file description with handle.fd.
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
