import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { resolveWslAuthStoreCollection } from './resolveWslAuthStoreCollection.ts'
import {
  isWslAuthStoreObjectLocked,
  readWslAuthStoreMetadata,
  wslAuthStoreObjectPath,
} from './wslAuthStoreMetadata.ts'

/**
 * Public lookup attributes shared by reads and writes. The authorization record itself is stored as the item secret.
 */
export const wslAuthStoreAttributes = {
  application: 'youtube-mcp-server',
  record: 'auth-state',
} as const

/**
 * Validates a Secret Service search response containing at most one matching item path.
 *
 * @example
 * ```json
 * {
 *   "type": "ao",
 *   "data": [
 *     [
 *       "/collection/item"
 *     ]
 *   ]
 * }
 * ```
 */
const searchReply = z.object({
  type: z.literal('ao'),
  data: z.tuple([z.array(wslAuthStoreObjectPath).max(1)]),
})

/** Searched collection and matching item path, or `null` for the item if there was no match. */
export type WslAuthStoreItemLocation = {
  readonly collectionPath: string
  readonly itemPath: string | null
}

/**
 * Find this application's authorization record in the default Secret Service collection.
 *
 * @returns Collection and item paths (`null` for an absent item), or a failure for a lock, duplicate match or query error.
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

    // Recheck the lock after searching so a locked store cannot look like an empty one.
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
