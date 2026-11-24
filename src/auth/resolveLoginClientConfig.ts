import { failure, type Result, success } from '#lib/result/index'

import type { AuthStoreState } from './authStoreState.ts'
import type { OAuthClientConfig } from './desktopClientConfig.ts'
import { type ClientFileError, readDesktopClientFile } from './readDesktopClientFile.ts'

/** ログイン開始時の設定ファイルの指定・読み込み，または進行中の一括解除による失敗． */
export type LoginClientConfigError =
  ClientFileError | 'client-file-required' | 'client-file-unexpected' | 'revocation-in-progress'

/**
 * ブラウザーで同意を求める前に，初回連携なら指定ファイルから，追加・再連携なら保管庫の記録から OAuth クライアント設定を取得する．
 *
 * @param state - 保管庫から読み出して検証した連携状態．記録がまだない場合は `null`．
 * @param clientFilePath - 利用者が `--client-file` に指定したパス．省略時は `undefined`．
 * @returns ログインに使う設定．ファイル指定の過不足，読み込みの失敗，一括解除中はそれぞれの理由を返す．
 */
export const resolveLoginClientConfig = async (
  state: AuthStoreState | null,
  clientFilePath?: string,
): Promise<Result<OAuthClientConfig, LoginClientConfigError>> => {
  if (state === null) {
    return clientFilePath === undefined
      ? failure('client-file-required')
      : readDesktopClientFile(clientFilePath)
  }
  if (state.status === 'revoking') {
    return failure('revocation-in-progress')
  }
  return clientFilePath === undefined
    ? success(state.clientConfig)
    : failure('client-file-unexpected')
}
