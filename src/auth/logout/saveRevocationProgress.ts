import type { WriteAuthStoreRecord } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { encodeAuthStoreState } from '#src/auth/store/authStoreStateCodec'
import type { Result } from '#src/result/index'

/**
 * Google 側で取り消しの完了を確認した更新トークンを，保管庫の未完了一覧から除く．
 *
 * @param writeRecord - 下記の状態を読み出した排他ロック内で使う書き込み関数．
 * @param state - 同じロック内で読み出した最新の解除中記録．取り消し要求から保存までロックを保持する．
 * @param revokedToken - 取り消しが成功したか，既に無効と確認できた更新トークン．
 * @returns 残件を保存したら成功．最後の 1 件ならクライアント設定を保持した登録 0 件の通常状態を保存する．
 * @throws 確認済みとして渡されたトークンが，この記録の取り消し待ちに含まれない場合．
 */
export const saveRevocationProgress = async (
  writeRecord: WriteAuthStoreRecord,
  state: Extract<AuthStoreState, { status: 'revoking' }>,
  revokedToken: string,
): Promise<Result<void>> => {
  const pendingRefreshTokens = state.pendingRefreshTokens.filter((token) => token !== revokedToken)
  if (pendingRefreshTokens.length === state.pendingRefreshTokens.length) {
    throw new RangeError('Expected the confirmed token to be pending revocation.')
  }

  const next: AuthStoreState =
    pendingRefreshTokens.length > 0
      ? { ...state, pendingRefreshTokens }
      : {
          version: state.version,
          status: 'ready',
          clientConfig: state.clientConfig,
          channels: [],
          activeChannelId: null,
        }

  const encoded = encodeAuthStoreState(next)
  if (!encoded.ok) {
    return encoded
  }
  return writeRecord(encoded.data)
}
