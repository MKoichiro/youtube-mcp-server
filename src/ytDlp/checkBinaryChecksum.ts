import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { type FileHandle, open } from 'node:fs/promises'

/** 保存先にファイルがない，照合値が異なる，照合値が一致する，のいずれか． */
export type BinaryChecksumStatus = 'missing' | 'mismatch' | 'verified'

/**
 * 照合するファイルを読み取り専用で開く．
 *
 * @param binaryPath - 照合するファイルのパス．
 * @returns 開いたファイル．保存先またはその親ディレクトリが存在しなければ `undefined`．
 * @throws 権限不足などでファイルを開けない場合は，そのエラー．
 */
const openBinaryIfPresent = async (binaryPath: string): Promise<FileHandle | undefined> => {
  // Linux などでは，指定先が名前付きパイプでも書き手の接続を待たずに開く．
  const flags =
    process.platform === 'win32' ? constants.O_RDONLY : constants.O_RDONLY | constants.O_NONBLOCK
  try {
    return await open(binaryPath, flags)
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
      return undefined
    }
    throw error
  }
}

/**
 * 保存済みの yt-dlp の内容を，指定版の SHA256 と照合する．
 *
 * @param binaryPath - 照合するファイルのパス．
 * @param expectedSha256 - `getYtDlpRelease()` が返す `sha256`（小文字の 16 進文字列）．
 * @param signal - 字幕取得の中止や期限を伝えるシグナル．
 * @returns ファイルがなければ `'missing'`，内容が違えば `'mismatch'`，一致すれば `'verified'`．
 * @throws 中止時はその理由．通常ファイル以外を指定した場合や，読み取りに失敗した場合はエラー．
 */
export const checkBinaryChecksum = async (
  binaryPath: string,
  expectedSha256: string,
  signal: AbortSignal,
): Promise<BinaryChecksumStatus> => {
  signal.throwIfAborted()
  try {
    await using file = await openBinaryIfPresent(binaryPath)
    if (file === undefined) {
      return 'missing'
    }
    if (!(await file.stat()).isFile()) {
      throw new Error('Expected a regular file for the yt-dlp checksum')
    }

    const hashCalculator = createHash('sha256')
    // ファイル全体を一度にメモリへ載せず，64 KiB の読み取り領域を繰り返し使う．
    const buffer = Buffer.alloc(64 * 1024)
    for (;;) {
      signal.throwIfAborted()
      const { bytesRead } = await file.read(buffer)
      if (bytesRead === 0) {
        break
      }
      hashCalculator.update(buffer.subarray(0, bytesRead))
    }

    return hashCalculator.digest('hex') === expectedSha256 ? 'verified' : 'mismatch'
  } finally {
    // 読み取り中やファイルを閉じる間に中止された場合も，その理由を優先する．
    signal.throwIfAborted()
  }
}
