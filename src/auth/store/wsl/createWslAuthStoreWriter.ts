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
# 書き手が途中で終了しても，途切れた記録を保存しない．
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
 * 更新ロック内で読み出した場所に，検証済みの Google 連携記録を保存する関数を作る．
 *
 * @param location - 読み出しに使ったコレクションと項目のパス．項目が未作成なら itemPath は null．
 * @param lock - 取得済みのロック．保存を行う Python にも継承させ，その終了まで排他を保つ．
 * @returns 同じ排他区間内で呼ぶ書き込み関数．対象が変わっていれば AUTH_STORE_UNAVAILABLE，施錠されていれば AUTH_STORE_LOCKED を返す．
 * ロック解放後の呼び出しは AUTH_STORE_UNAVAILABLE を返す．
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
