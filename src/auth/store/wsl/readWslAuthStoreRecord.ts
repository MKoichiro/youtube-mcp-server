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

/** 既定のコレクションと固定属性を再確認し，確認できた 1 項目の秘密値をバイト列で返す． */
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

/** WSL2 の既定の保管庫から，このアプリの Google 連携記録を非対話で読み出す． */
export const readWslAuthStoreRecord = createWslAuthStoreReader(readItemSecret)
