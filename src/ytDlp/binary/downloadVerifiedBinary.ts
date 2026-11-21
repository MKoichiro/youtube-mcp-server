import { createWriteStream } from 'node:fs'
import { chmod, mkdir, mkdtemp, rename, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import { checkBinaryChecksum } from '#src/ytDlp/binary/checkBinaryChecksum'
import type { YtDlpRelease } from '#src/ytDlp/binary/release'

/**
 * 正式な保存先と同じディレクトリ内に，このダウンロードだけの作業場所を作る．
 *
 * @param cacheDirectory - 指定版の実行ファイルを保存するディレクトリ．
 * @returns 一時ディレクトリのパスと，その中身ごと片付ける非同期の終了処理．
 */
const createDownloadDirectory = async (cacheDirectory: string) => {
  await mkdir(cacheDirectory, { recursive: true, mode: 0o700 })
  const path = await mkdtemp(join(cacheDirectory, '.download-'))
  return {
    path,
    [Symbol.asyncDispose]: () => rm(path, { recursive: true, force: true }),
  }
}

/**
 * 指定版の yt-dlp を取得し，SHA256 の一致を確認してから正式な保存先に移す．
 *
 * @param release - 取得元 URL，配布ファイル名，期待する SHA256 を含む指定版の情報．
 * @param binaryPath - `resolveBinaryPath()` で決めた実行ファイルの最終保存先．
 * @param signal - ensureBinary から渡される，共有ダウンロードの中止を通知するシグナル．
 * @returns 検証済みファイルの保存後は成功．HTTP の異常ステータス，本文欠落，取得後の照合失敗は TRANSCRIPT_PREPARATION_FAILED．
 * @throws 中止時はその理由．通信，ファイル操作，一時ディレクトリの削除などで生じた例外はそのまま伝える．
 */
export const downloadVerifiedBinary = async (
  release: YtDlpRelease,
  binaryPath: string,
  signal: AbortSignal,
): Promise<Result<void>> => {
  signal.throwIfAborted()
  try {
    // このブロックを抜けると，一時ディレクトリに残ったファイルも削除される．
    await using directory = await createDownloadDirectory(dirname(binaryPath))
    const temporaryPath = join(directory.path, release.fileName)

    const response = await fetch(release.downloadUrl, { signal })
    if (!response.ok) {
      // HTTP エラーの本文は使わない．破棄に失敗しても元のステータスを伝える．
      await response.body?.cancel().catch(() => undefined)
      return failure(EN.TRANSCRIPT_PREPARATION_FAILED, { cause: { httpStatus: response.status } })
    }
    if (response.body === null) {
      return failure(EN.TRANSCRIPT_PREPARATION_FAILED)
    }

    // wx は新規作成専用．届いたデータを順に書き，書き込み完了を待つ．
    const output = createWriteStream(temporaryPath, { flags: 'wx', mode: 0o600 })
    const input = Readable.fromWeb(response.body, { signal })
    await pipeline(input, output, { signal })

    const status = await checkBinaryChecksum(temporaryPath, release.sha256, signal)
    if (status !== 'verified') {
      return failure(EN.TRANSCRIPT_PREPARATION_FAILED, { cause: { checksumStatus: status } })
    }

    // Linux と macOS では，所有者に読み取り・書き込み・実行を許可する．
    if (process.platform !== 'win32') {
      await chmod(temporaryPath, 0o700)
    }
    signal.throwIfAborted()
    await rename(temporaryPath, binaryPath)
    return success(undefined)
  } finally {
    signal.throwIfAborted()
  }
}
