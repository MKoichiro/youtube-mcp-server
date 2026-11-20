import { createWriteStream } from 'node:fs'
import { chmod, mkdir, mkdtemp, rename, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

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
 * @param signal - 字幕取得全体のキャンセルまたは期限を伝えるシグナル．
 * @returns 照合済みのファイルを保存し，一時ディレクトリの後片付けを終えたら完了する．
 * @throws 中止時はその理由．取得・書き込み・照合・保存・後片付けに失敗した場合はエラー．
 */
export const downloadVerifiedBinary = async (
  release: YtDlpRelease,
  binaryPath: string,
  signal: AbortSignal,
): Promise<void> => {
  signal.throwIfAborted()
  try {
    // このブロックを抜けると，一時ディレクトリに残ったファイルも削除される．
    await using directory = await createDownloadDirectory(dirname(binaryPath))
    const temporaryPath = join(directory.path, release.fileName)

    const response = await fetch(release.downloadUrl, { signal })
    if (!response.ok) {
      // HTTP エラーの本文は使わない．破棄に失敗しても元のステータスを伝える．
      await response.body?.cancel().catch(() => undefined)
      throw new Error(`yt-dlp download failed: HTTP ${response.status}`)
    }
    if (response.body === null) {
      throw new Error('No response body for the yt-dlp download')
    }

    // wx は新規作成専用．届いたデータを順に書き，書き込み完了を待つ．
    const output = createWriteStream(temporaryPath, { flags: 'wx', mode: 0o600 })
    const input = Readable.fromWeb(response.body, { signal })
    await pipeline(input, output, { signal })

    const status = await checkBinaryChecksum(temporaryPath, release.sha256, signal)
    if (status !== 'verified') {
      throw new Error(`Downloaded yt-dlp failed checksum verification: ${status}`)
    }

    // Linux と macOS では，所有者に読み取り・書き込み・実行を許可する．
    if (process.platform !== 'win32') {
      await chmod(temporaryPath, 0o700)
    }
    signal.throwIfAborted()
    await rename(temporaryPath, binaryPath)
  } finally {
    signal.throwIfAborted()
  }
}
