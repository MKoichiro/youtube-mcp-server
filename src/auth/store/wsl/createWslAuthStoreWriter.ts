import { spawn } from 'node:child_process'
import type { FileHandle } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

import type { WriteAuthStoreRecord } from '#src/auth/store/authStore'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'

import { wslAuthStoreAttributes, type WslAuthStoreItemLocation } from './findWslAuthStoreItem.ts'
import { lockedExitCode, wslAuthStoreSecretSession } from './wslAuthStoreSecretSession.ts'

const writeSecret = `${wslAuthStoreSecretSession}
# Reject truncated input if the writer exits before sending the entire record.
value = sys.stdin.buffer.read()
if not value or len(value) != int(sys.argv[4]):
    sys.exit(1)

def write_item(session):
    secret = (session, dbus.ByteArray(b""), dbus.ByteArray(value), "application/json")
    if item != "/":
        call(item, prefix + "Item", "SetSecret", "(oayays)", secret)
        return

    properties = {
        prefix + "Item.Label": "YouTube MCP Server",
        prefix + "Item.Attributes": dbus.Dictionary(attributes, signature="ss"),
    }
    created, prompt = call(collection, prefix + "Collection", "CreateItem",
                           "a{sv}(oayays)b", properties, secret, False)
    if prompt != "/" or created == "/":
        sys.exit(${lockedExitCode} if locked(collection, "Collection") else 1)

with_session(write_item)
`

/**
 * Create a writer for the location read under the store lock.
 *
 * @param location - Collection and item paths from the read. A `null` item path means the record must be created.
 * @param lock - Open lock handle inherited by the Python writer until it exits.
 * @returns A writer for use under the lock. It reports failure if the handle has been closed, the target has changed or the store is locked.
 */
export const createWslAuthStoreWriter = (
  { collectionPath, itemPath }: WslAuthStoreItemLocation,
  lock: FileHandle,
): WriteAuthStoreRecord => {
  return async (text) => {
    if (process.platform !== 'linux' || itemPath === '/' || lock.fd < 0) {
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }

    try {
      const input = Buffer.from(text, 'utf8')
      const child = spawn(
        '/usr/bin/python3',
        [
          '-I',
          '-B',
          '-c',
          writeSecret,
          collectionPath,
          itemPath ?? '/',
          JSON.stringify(wslAuthStoreAttributes),
          String(input.length),
        ],
        { stdio: ['pipe', 'ignore', 'ignore', lock.fd], timeout: 10_000 },
      )
      const exited = new Promise<number | null>((resolve) => {
        child.once('error', () => resolve(null))
        child.once('close', resolve)
      })
      const sent =
        child.stdin !== null &&
        pipeline(Readable.from([input]), child.stdin).then(
          () => true,
          () => false,
        )
      const [code, complete] = await Promise.all([exited, sent])
      if (code === lockedExitCode) {
        return failure(EN.AUTH_STORE_LOCKED)
      }
      return code === 0 && complete ? success(undefined) : failure(EN.AUTH_STORE_UNAVAILABLE)
    } catch {
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }
  }
}
