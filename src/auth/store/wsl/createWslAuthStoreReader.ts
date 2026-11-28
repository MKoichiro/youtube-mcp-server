import type { ReadAuthStoreRecord } from '#src/auth/store/authStore'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { findWslAuthStoreItem, type WslAuthStoreItemLocation } from './findWslAuthStoreItem.ts'

/**
 * Read a secret after verifying the expected collection and item.
 *
 * @param collectionPath - Expected default collection.
 * @param itemPath - Expected item with the application's fixed attributes.
 * @returns Secret bytes, or a failure if the item disappears or the store becomes unavailable or locked.
 */
export type ReadWslItemSecret = (
  collectionPath: string,
  itemPath: string,
) => Promise<Result<Uint8Array>>

/**
 * Create a reader for this application's UTF-8 authorization record in WSL2.
 *
 * @param readItemSecret - Rechecks the collection and item before reading the secret bytes.
 * @returns A reader that searches on each call unless given a location obtained under the write lock.
 * It returns `null` when the item is absent and a failure when lookup, reading or decoding fails.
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
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }
  }
}
