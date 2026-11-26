import { isDeepStrictEqual } from 'node:util'

import { youtube, type youtube_v3 } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'

import { resolveAuthStore } from '#src/auth/store/resolveAuthStore'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { confirmActiveChannel } from './confirmActiveChannel.ts'
import { readActiveChannelAuthorization } from './readActiveChannelAuthorization.ts'
import {
  type ActiveChannelAccessToken,
  refreshActiveChannelAuthorization,
} from './refreshActiveChannelAuthorization.ts'

/** 一覧要求に使うチャンネル ID，専用の YouTube クライアント，応答直前の選択確認． */
export interface ActiveChannelClient {
  readonly channelId: string
  readonly youtubeClient: youtube_v3.Youtube

  /**
   * この要求で取得したページを返す直前に，選択中のチャンネルを保管庫から読み直す．
   *
   * @returns 同じチャンネルなら値を持たない成功結果，切り替え・解除・読み取り失敗なら対応する失敗結果．
   * @throws この要求が中止された場合は，その中止理由で Promise が拒否される．
   */
  readonly confirmStillActive: () => Promise<Result<void>>
}

/** 保管庫の使用先を読み直し，一覧要求用のクライアントを準備する操作． */
export type GetActiveChannelClient = (signal: AbortSignal) => Promise<Result<ActiveChannelClient>>

/**
 * 同じサーバープロセスの一覧要求で共有する，認可の取得関数を作る．
 * 要求の開始時に保管庫を読み，必要に応じて Google にトークンの更新を要求する．
 * ハンドラーが confirmStillActive を呼ぶと，同じ保管庫から現在の選択を読み直す．
 *
 * @returns 一覧要求ごとに，チャンネル ID・専用クライアント・応答直前の照合関数をまとめた成功結果，
 * または保管庫・認可の失敗結果を返す関数．
 * 返した関数は，要求が中止された場合にその中止理由で拒否する．
 */
export const createActiveChannelClientProvider = (): GetActiveChannelClient => {
  const store = resolveAuthStore()
  let cached: ActiveChannelAccessToken | undefined
  let latestRefresh: symbol | undefined

  return async (signal) => {
    signal.throwIfAborted()
    if (!store.ok) {
      return store
    }

    const active = await readActiveChannelAuthorization(store.data.readRecord)
    if (!active.ok) {
      cached = undefined
      latestRefresh = undefined
      signal.throwIfAborted()
      return active
    }
    signal.throwIfAborted()

    let token = cached
    if (
      !token ||
      token.expiresAt === null ||
      token.expiresAt <= Date.now() ||
      !isDeepStrictEqual(token.authorization, active.data)
    ) {
      cached = undefined
      // より新しい更新や読み出し失敗の後に，先行する要求がキャッシュを上書きするのを防ぐ．
      const attempt = Symbol()
      latestRefresh = attempt
      const refreshed = await refreshActiveChannelAuthorization(
        store.data.withWriteLock,
        active.data,
        signal,
      )
      signal.throwIfAborted()
      if (!refreshed.ok) {
        return refreshed
      }
      token = refreshed.data
      if (token.expiresAt !== null) {
        // Google の応答を検証してから保管庫のロックを解放するまでに期限を過ぎる場合がある．
        if (token.expiresAt <= Date.now()) {
          return failure(EN.AUTH_TOKEN_RESPONSE_INVALID)
        }
        if (latestRefresh === attempt) {
          cached = token
        }
      }
    }

    const auth = new OAuth2Client({
      credentials: { access_token: token.accessToken },
      useAuthRequestParameters: false,
    })
    const youtubeClient = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
    const channelId = token.authorization.channelId
    return success({
      channelId,
      youtubeClient,
      confirmStillActive: () => confirmActiveChannel(store.data.readRecord, channelId, signal),
    })
  }
}
