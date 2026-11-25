import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { resolveWslAuthStoreCollection } from './resolveWslAuthStoreCollection.ts'
import {
  isWslAuthStoreObjectLocked,
  readWslAuthStoreMetadata,
  wslAuthStoreObjectPath,
} from './wslAuthStoreMetadata.ts'

/** 検索と保存で共用する公開属性．Google 連携情報の本体は項目の秘密値に保存する． */
export const wslAuthStoreAttributes = {
  application: 'youtube-mcp-server',
  record: 'auth-state',
} as const

const searchReply = z.object({
  type: z.literal('ao'),
  data: z.tuple([z.array(wslAuthStoreObjectPath).max(1)]),
})

/** 検索したコレクションのパスと，一致した項目のパス．一致が 0 件のときだけ itemPath は null． */
export type WslAuthStoreItemLocation = {
  readonly collectionPath: string
  readonly itemPath: string | null
}

/**
 * 既定のコレクション内で，このアプリの Google 連携記録の場所を調べる．
 *
 * @returns 検索したコレクションと，一致した項目のパス．0 件なら itemPath は null．
 * 施錠を確認した場合は AUTH_STORE_LOCKED，複数件の一致や照会失敗は AUTH_STORE_UNAVAILABLE．
 */
export const findWslAuthStoreItem = async (): Promise<Result<WslAuthStoreItemLocation>> => {
  const resolved = await resolveWslAuthStoreCollection()
  if (!resolved.ok) {
    return resolved
  }

  const collectionPath = resolved.data
  const attributes = Object.entries(wslAuthStoreAttributes)
  try {
    const reply = await readWslAuthStoreMetadata(
      'call',
      collectionPath,
      'org.freedesktop.Secret.Collection',
      'SearchItems',
      'a{ss}',
      String(attributes.length),
      ...attributes.flat(),
    ).catch(() => undefined)

    // 検索中に再び施錠された場合も，空の応答や照会失敗を未登録として扱わない．
    if (await isWslAuthStoreObjectLocked(collectionPath, 'Collection')) {
      return failure(EN.AUTH_STORE_LOCKED)
    }
    const [items] = searchReply.parse(reply).data
    const itemPath = items[0] ?? null
    if (itemPath !== null && (await isWslAuthStoreObjectLocked(itemPath, 'Item'))) {
      return failure(EN.AUTH_STORE_LOCKED)
    }
    return success({ collectionPath, itemPath })
  } catch {
    return failure(EN.AUTH_STORE_UNAVAILABLE)
  }
}
