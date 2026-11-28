import { mkdir, stat } from 'node:fs/promises'
import { createServer, type Server } from 'node:net'
import { win32 } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { resolveWindowsAuthStorePath } from './createWindowsAuthStoreReader.ts'

const retryIntervalMs = 100
const lockWaitMs = 30_000

/**
 * Claim the named pipe for one writer.
 *
 * @param path - Pipe name derived from the store directory.
 * @returns The listening server, or `null` if the name is already in use.
 * @throws Rejects with the listen error if it is unrelated to an occupied pipe.
 */
const tryAcquirePipe = (path: string): Promise<Server | null> =>
  new Promise((resolve, reject) => {
    // Owning the pipe name is sufficient. Close incoming sockets immediately.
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
 * Acquire the write lock shared by processes updating the same Windows store.
 *
 * @param localAppData - Absolute path to the local application data directory used for reads and writes.
 * @returns A disposable lock to hold from rereading through saving, or a failure for an inaccessible store or timeout.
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
    // Use the same pipe name even if multiple path spellings identify this directory.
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
