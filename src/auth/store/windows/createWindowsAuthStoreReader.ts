import { readFile, stat } from 'node:fs/promises'
import { win32 } from 'node:path'

import type { ReadAuthStoreRecord } from '#src/auth/store/authStore'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/** Windows 版で読み書きする DPAPI 暗号文の保存先を，利用者のローカルアプリデータ配下に決める． */
export const resolveWindowsAuthStorePath = (localAppData: string): string | undefined => {
  if (!win32.isAbsolute(localAppData) || win32.parse(localAppData).root.length <= 1) {
    return undefined
  }
  return win32.join(localAppData, 'youtube-mcp-server', 'auth', 'state.dpapi')
}

/**
 * Windows の暗号化ファイルを毎回読み，復号した Google 連携情報を返す関数を作る．
 *
 * @param unprotect - DPAPI の CurrentUser で暗号文を復号して UTF-8 の JSON を返す関数．復号失敗は `AUTH_STORE_UNAVAILABLE`．
 * @param localAppData - Windows のローカルアプリデータの絶対パス．既定は実行環境の LOCALAPPDATA．
 * @returns `readAuthStoreState` に渡せる読み出し関数．
 */
export const createWindowsAuthStoreReader = (
  unprotect: (ciphertext: Buffer) => Promise<Result<string>>,
  localAppData = process.env.LOCALAPPDATA ?? '',
): ReadAuthStoreRecord => {
  const recordPath = resolveWindowsAuthStorePath(localAppData)

  return async () => {
    if (process.platform !== 'win32' || recordPath === undefined) {
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }

    let ciphertext: Buffer
    try {
      ciphertext = await readFile(recordPath)
    } catch (cause) {
      if (
        typeof cause === 'object' &&
        cause !== null &&
        'code' in cause &&
        cause.code === 'ENOENT'
      ) {
        // 保存先のドライブやユーザーディレクトリ自体に到達できない場合は，未登録と判定しない．
        const rootAvailable = await stat(localAppData).then(
          (entry) => entry.isDirectory(),
          () => false,
        )
        if (rootAvailable) {
          return success(null)
        }
      }
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }

    if (ciphertext.length === 0) {
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }
    return unprotect(ciphertext)
  }
}
