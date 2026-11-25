import type { OAuthClientConfig } from '#src/auth/clientConfig/desktopClientConfig'
import { readDesktopClientFile } from '#src/auth/clientConfig/readDesktopClientFile'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

/**
 * ブラウザーで同意を求める前に，初回連携なら指定ファイルから，追加・再連携なら保管庫の記録から OAuth クライアント設定を取得する．
 *
 * @param state - 保管庫から読み出して検証した連携状態．記録がまだない場合は `null`．
 * @param clientFilePath - 利用者が `--client-file` に指定したパス．省略時は `undefined`．
 * @returns ログインに使う設定，または設定ファイルの指定・読み込み，一括解除中の状態に対応する AppError．
 */
export const resolveLoginClientConfig = async (
  state: AuthStoreState | null,
  clientFilePath?: string,
): Promise<Result<OAuthClientConfig>> => {
  if (state === null) {
    return clientFilePath === undefined
      ? failure(EN.AUTH_CLIENT_FILE_REQUIRED)
      : readDesktopClientFile(clientFilePath)
  }
  if (state.status === 'revoking') {
    return failure(EN.AUTH_REVOCATION_IN_PROGRESS)
  }
  return clientFilePath === undefined
    ? success(state.clientConfig)
    : failure(EN.AUTH_CLIENT_FILE_UNEXPECTED)
}
