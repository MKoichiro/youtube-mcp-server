import { failure, type Result, success } from '#lib/result/index'
import type { AuthStoreAccessError, ReadAuthStoreRecord } from '#src/auth/readAuthStoreState'

import { findWslAuthStoreItem, type WslAuthStoreItemLocation } from './findWslAuthStoreItem.ts'

/** 指定したコレクションと項目を確認し，連携記録の秘密値をバイト列で読み出す関数． */
export type ReadWslItemSecret = (
  collectionPath: string,
  itemPath: string,
) => Promise<Result<Uint8Array, AuthStoreAccessError>>

/**
 * WSL2 の保管庫から，このアプリの連携記録を UTF-8 の文字列として読み出す関数を作る．
 *
 * @param readItemSecret - 指定したコレクションでアプリの固定属性に一致する項目を確認し，
 * その項目の秘密値をバイト列で返す関数．読み出し時の再施錠は `locked`，項目の消失は `unavailable` を返す．
 * @returns 通常は呼び出すたびに検索する．更新中は，ロック取得後に検索した場所を渡して読み出せる．
 * 記録が未作成の場合だけ成功値を `null` にする．
 */
export const createWslAuthStoreReader = (readItemSecret: ReadWslItemSecret) => {
  return async (expected?: WslAuthStoreItemLocation): ReturnType<ReadAuthStoreRecord> => {
    const location = expected === undefined ? await findWslAuthStoreItem() : success(expected)
    if (!location.ok) {
      return location
    }
    const { collectionPath, itemPath } = location.data
    if (itemPath === null) {
      return success(null)
    }

    try {
      const secret = await readItemSecret(collectionPath, itemPath)
      if (!secret.ok) {
        return secret
      }
      return success(new TextDecoder('utf-8', { fatal: true }).decode(secret.data))
    } catch {
      return failure('unavailable')
    }
  }
}
