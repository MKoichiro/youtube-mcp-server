import { spawn } from 'node:child_process'
import { buffer } from 'node:stream/consumers'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'

import { createWslAuthStoreReader, type ReadWslItemSecret } from './createWslAuthStoreReader.ts'
import { wslAuthStoreAttributes } from './findWslAuthStoreItem.ts'
import { lockedExitCode, wslAuthStoreSecretSession } from './wslAuthStoreSecretSession.ts'

const readSecret = `${wslAuthStoreSecretSession}
def read_item(session):
    returned_session, parameters, value, _ = call(item, prefix + "Item", "GetSecret", "o", session)
    if returned_session != session or parameters != b"" or not isinstance(value, dbus.ByteArray):
        sys.exit(1)
    sys.stdout.buffer.write(value)

with_session(read_item)
`

/**
 * Verify the collection and lookup attributes before reading the matched item's bytes.
 *
 * @param collectionPath - Expected default collection path.
 * @param itemPath - Previously located item path.
 * @returns The secret bytes, or a lock or store failure.
 */
const readItemSecret: ReadWslItemSecret = async (collectionPath, itemPath) => {
  try {
    const child = spawn(
      '/usr/bin/python3',
      [
        '-I',
        '-B',
        '-c',
        readSecret,
        collectionPath,
        itemPath,
        JSON.stringify(wslAuthStoreAttributes),
      ],
      { stdio: ['ignore', 'pipe', 'ignore'], timeout: 10_000 },
    )
    const exited = new Promise<number | null>((resolve) => {
      child.once('error', () => resolve(null))
      child.once('close', resolve)
    })
    const [code, bytes] = await Promise.all([exited, buffer(child.stdout)])
    if (code === lockedExitCode) {
      return failure(EN.AUTH_STORE_LOCKED)
    }
    return code === 0 ? success(bytes) : failure(EN.AUTH_STORE_UNAVAILABLE)
  } catch {
    return failure(EN.AUTH_STORE_UNAVAILABLE)
  }
}

/**
 * Read the WSL2 authorization record without prompting.
 *
 * @param expected - Location found under the write lock. Omit to search the default store.
 * @returns UTF-8 JSON, `null` if the record is absent, or a store failure.
 */
export const readWslAuthStoreRecord = createWslAuthStoreReader(readItemSecret)
