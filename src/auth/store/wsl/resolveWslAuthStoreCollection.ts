import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import {
  isWslAuthStoreObjectLocked,
  readWslAuthStoreMetadata,
  wslAuthStoreObjectPath,
} from './wslAuthStoreMetadata.ts'

/**
 * Validates the default collection alias reply. Secret Service uses `/` for an unset alias, which cannot store a record.
 *
 * @example
 * ```json
 * {
 *   "type": "o",
 *   "data": [
 *     "/collection/default"
 *   ]
 * }
 * ```
 */
const collectionReply = z.object({
  type: z.literal('o'),
  data: z.tuple([wslAuthStoreObjectPath]),
})

/**
 * Resolve the WSL2 user's default Secret Service collection and check its lock state.
 *
 * @returns The unlocked collection's D-Bus path, or a failure if locked, unset or unavailable.
 */
export const resolveWslAuthStoreCollection = async (): Promise<Result<string>> => {
  if (process.platform !== 'linux') {
    return failure(EN.AUTH_STORE_UNAVAILABLE)
  }

  try {
    const reply = await readWslAuthStoreMetadata(
      'call',
      '/org/freedesktop/secrets',
      'org.freedesktop.Secret.Service',
      'ReadAlias',
      's',
      'default',
    )
    const [collection] = collectionReply.parse(reply).data
    return (await isWslAuthStoreObjectLocked(collection, 'Collection'))
      ? failure(EN.AUTH_STORE_LOCKED)
      : success(collection)
  } catch {
    return failure(EN.AUTH_STORE_UNAVAILABLE)
  }
}
