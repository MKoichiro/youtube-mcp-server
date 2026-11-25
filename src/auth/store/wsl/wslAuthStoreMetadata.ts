import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

import { z } from 'zod'

const execute = promisify(execFile)
const service = 'org.freedesktop.secrets'
const lockedReply = z.object({ type: z.literal('b'), data: z.boolean() })

/** コレクションまたは項目を識別する D-Bus パス．未設定を示す "/" は除く． */
export const wslAuthStoreObjectPath = z.string().regex(/^(?:\/[A-Za-z0-9_]+)+$/u)

/** ユーザーの Secret Service にメタデータを照会し，応答の JSON を返す． */
export const readWslAuthStoreMetadata = async (
  command: 'call' | 'get-property',
  ...args: string[]
): Promise<unknown> => {
  const { stdout } = await execute(
    '/usr/bin/busctl',
    ['--user', '--json=short', command, service, ...args],
    {
      encoding: 'utf8',
      timeout: 10_000,
      maxBuffer: 64 * 1024,
    },
  )
  return JSON.parse(stdout) as unknown
}

/** 指定したコレクションまたは項目の Locked プロパティを読む． */
export const isWslAuthStoreObjectLocked = async (
  path: string,
  kind: 'Collection' | 'Item',
): Promise<boolean> => {
  const property = await readWslAuthStoreMetadata(
    'get-property',
    path,
    `org.freedesktop.Secret.${kind}`,
    'Locked',
  )
  return lockedReply.parse(property).data
}
