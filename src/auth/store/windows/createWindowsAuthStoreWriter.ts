import { randomUUID } from 'node:crypto'
import { mkdir, open, rename, stat, unlink } from 'node:fs/promises'
import { win32 } from 'node:path'

import type { WriteAuthStoreRecord } from '#src/auth/store/authStore'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'

import { resolveWindowsAuthStorePath } from './createWindowsAuthStoreReader.ts'
import { protectWindowsAuthRecord } from './windowsAuthStoreProtection.ts'

/**
 * Google 連携状態の検証済み JSON を，Windows ユーザーの暗号化ファイルに保存する関数を作る．
 *
 * @param localAppData - 読み出しと同じローカルアプリデータの絶対パス．
 * @returns 更新用のロックを保持している間に呼ぶ書き込み関数．
 * 暗号文を最後まで書き，同じディレクトリ内で保存先の名前に置き換えた後に成功を返す．
 */
export const createWindowsAuthStoreWriter = (
  localAppData = process.env.LOCALAPPDATA ?? '',
): WriteAuthStoreRecord => {
  const recordPath = resolveWindowsAuthStorePath(localAppData)

  return async (text) => {
    if (process.platform !== 'win32' || recordPath === undefined) {
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }

    const encrypted = await protectWindowsAuthRecord(text)
    if (!encrypted.ok) {
      return encrypted
    }
    if (encrypted.data.length === 0) {
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }

    let ownedTempPath: string | undefined
    try {
      if (!(await stat(localAppData)).isDirectory()) {
        return failure(EN.AUTH_STORE_UNAVAILABLE)
      }
      await mkdir(win32.dirname(recordPath), { recursive: true })
      const tempPath = `${recordPath}.${randomUUID()}.tmp`

      // ファイルを閉じてから rename するため，ハンドルの有効範囲をここに限る．
      {
        await using file = await open(tempPath, 'wx')
        ownedTempPath = tempPath
        await file.writeFile(encrypted.data)
        await file.sync()
      }
      await rename(tempPath, recordPath)
      return success(undefined)
    } catch {
      // 作成に成功した一時ファイルだけを片付ける．保存先の既存記録は削除しない．
      if (ownedTempPath !== undefined) {
        await unlink(ownedTempPath).catch(() => undefined)
      }
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }
  }
}
