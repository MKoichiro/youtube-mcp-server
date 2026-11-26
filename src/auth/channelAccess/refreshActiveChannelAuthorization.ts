import { isDeepStrictEqual } from 'node:util'

import { requireSelectableChannelState } from '#src/auth/channelSelection/requireSelectableChannelState'
import type { WithAuthStoreWriteLock } from '#src/auth/store/authStore'
import { encodeAuthStoreState } from '#src/auth/store/authStoreStateCodec'
import { readAuthStoreState } from '#src/auth/store/readAuthStoreState'
import { refreshGoogleAccessToken } from '#src/auth/tokenRefresh/refreshGoogleAccessToken'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import type { ActiveChannelAuthorization } from './readActiveChannelAuthorization.ts'

/** 一覧要求に使うアクセストークンと，次の要求で同じ認可か照合するための保管情報． */
export interface ActiveChannelAccessToken {
  readonly authorization: ActiveChannelAuthorization
  readonly accessToken: string
  readonly expiresAt: number | null
}

/**
 * 要求開始時の認可をロック内で再確認し，Google が新しい更新トークンを発行したら同じロック内で保存する．
 *
 * @param withWriteLock - ログイン・選択・解除と同じ保管庫の排他操作．
 * @param expected - 一覧要求の開始時に読み出した使用中の認可．
 * @param signal - 一覧要求の中止シグナル．開始済みの更新要求と新しい更新トークンの保存を終えてから中止を伝える．
 * @returns 権限を確認したアクセストークンと保存後の認可，または保管庫・競合・Google 更新の失敗結果．
 * @throws 要求が中止された場合はその中止理由．
 */
export const refreshActiveChannelAuthorization = async (
  withWriteLock: WithAuthStoreWriteLock,
  expected: ActiveChannelAuthorization,
  signal: AbortSignal,
): Promise<Result<ActiveChannelAccessToken>> => {
  signal.throwIfAborted()
  const result = await withWriteLock<ActiveChannelAccessToken>(async (readRecord, writeRecord) => {
    signal.throwIfAborted()
    const record = await readAuthStoreState(readRecord)
    signal.throwIfAborted()
    if (!record.ok) {
      return record
    }
    const ready = requireSelectableChannelState(record.data)
    if (!ready.ok) {
      return ready
    }

    const state = ready.data
    const { channelId, refreshToken } = expected
    const channel = state.channels.find((entry) => entry.channelId === channelId)
    if (
      state.activeChannelId !== channelId ||
      channel?.refreshToken !== refreshToken ||
      !isDeepStrictEqual(state.clientConfig, expected.clientConfig)
    ) {
      return failure(EN.AUTH_REGISTRATION_CHANGED)
    }

    const tokens = await refreshGoogleAccessToken(
      state.clientConfig,
      refreshToken,
      signal,
      async (replacement) => {
        if (
          state.channels.some(
            (entry) => entry.channelId !== channelId && entry.refreshToken === replacement,
          )
        ) {
          return failure(EN.AUTH_CHANNEL_TOKEN_MISMATCH)
        }
        const encoded = encodeAuthStoreState({
          ...state,
          channels: state.channels.map((entry) =>
            entry.channelId === channelId ? { ...entry, refreshToken: replacement } : entry,
          ),
        })
        return encoded.ok ? writeRecord(encoded.data) : encoded
      },
    )
    if (!tokens.ok) {
      return tokens
    }

    return success({
      authorization: {
        channelId,
        clientConfig: state.clientConfig,
        refreshToken: tokens.data.refreshToken ?? refreshToken,
      },
      accessToken: tokens.data.accessToken,
      expiresAt: tokens.data.expiresAt,
    })
  })
  signal.throwIfAborted()
  return result
}
