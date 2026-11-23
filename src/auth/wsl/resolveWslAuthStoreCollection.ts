import { z } from 'zod'

import { failure, type Result, success } from '#lib/result/index'
import type { AuthStoreAccessError } from '#src/auth/readAuthStoreState'

import {
  isWslAuthStoreObjectLocked,
  readWslAuthStoreMetadata,
  wslAuthStoreObjectPath,
} from './wslAuthStoreMetadata.ts'

// ReadAlias は既定のコレクションが未設定なら "/" を返す．保存先として受理するのは名前のあるパスだけ．
const collectionReply = z.object({
  type: z.literal('o'),
  data: z.tuple([wslAuthStoreObjectPath]),
})

/**
 * WSL2 の Secret Service で，既定のコレクションと現在のロック状態を確認する．
 *
 * @returns 解錠済みなら記録の検索に使う D-Bus オブジェクトパス．ロック中は `locked`，
 * 保存先が未設定，または状態を確認できない場合は `unavailable`．
 */
export const resolveWslAuthStoreCollection = async (): Promise<
  Result<string, AuthStoreAccessError>
> => {
  if (process.platform !== 'linux') {
    return failure('unavailable')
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
      ? failure('locked')
      : success(collection)
  } catch {
    return failure('unavailable')
  }
}
