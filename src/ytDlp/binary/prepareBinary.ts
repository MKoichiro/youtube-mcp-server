import { addAbortListener } from 'node:events'
import { constants } from 'node:fs'
import { access } from 'node:fs/promises'

import { checkBinaryChecksum } from '#src/ytDlp/binary/checkBinaryChecksum'
import { downloadVerifiedBinary } from '#src/ytDlp/binary/downloadVerifiedBinary'
import type { YtDlpRelease } from '#src/ytDlp/binary/release'
import { resolveBinaryPath } from '#src/ytDlp/binary/resolveBinaryPath'
import { resolveCurrentYtDlpRelease } from '#src/ytDlp/binary/resolveCurrentYtDlpRelease'

type Preparation = {
  readonly controller: AbortController
  readonly result: Promise<void>
  waitingRequests: number
}

// キーは実行ファイルの絶対パス．準備が終了した項目は取り除く．
const preparations = new Map<string, Preparation>()

/**
 * 指定版の内容を確認し，必要なときだけ取得する．
 *
 * @param release - 実行環境に合う配布物の情報．
 * @param binaryPath - 照合・保存する実行ファイルの絶対パス．
 * @param signal - この準備を待つ要求がすべて離れたときに中止されるシグナル．
 */
const ensureBinary = async (release: YtDlpRelease, binaryPath: string, signal: AbortSignal) => {
  const status = await checkBinaryChecksum(binaryPath, release.sha256, signal)
  if (status !== 'verified') {
    await downloadVerifiedBinary(release, binaryPath, signal)
  }
  if (process.platform !== 'win32') {
    await access(binaryPath, constants.X_OK)
  }
  signal.throwIfAborted()
}

/**
 * 同じ保存先を待つ要求が参加できるように，開始した準備を登録する．
 *
 * @param release - 準備する配布物の情報．
 * @param binaryPath - 準備中の項目を識別する保存先．
 * @returns 共有する準備の完了を表す Promise と，中止・待機件数を管理する情報．
 */
const startPreparation = (release: YtDlpRelease, binaryPath: string): Preparation => {
  const controller = new AbortController()
  const result = ensureBinary(release, binaryPath, controller.signal).finally(() => {
    preparations.delete(binaryPath)
  })
  const preparation = { controller, result, waitingRequests: 0 }
  preparations.set(binaryPath, preparation)
  return preparation
}

/**
 * 共有の準備が終わるか，この要求が中止されるまで待つ．
 *
 * @param result - 共有している準備の結果．
 * @param signal - この要求自身のキャンセルまたは期限を伝えるシグナル．
 * @throws この要求が中止された場合はその理由．準備が失敗した場合はそのエラー．
 */
const waitForPreparation = async (result: Promise<void>, signal: AbortSignal) => {
  let listener: Disposable | undefined
  const interrupted = new Promise<void>((resolve) => {
    listener = addAbortListener(signal, () => resolve())
  })
  try {
    // 準備の完了と，この要求の中止のうち，先に起きた方で待機を終える．
    await Promise.race([result, interrupted])
  } finally {
    listener?.[Symbol.dispose]()
    signal.throwIfAborted()
  }
}

/**
 * 動画の字幕を新たに取得するとき，指定版の yt-dlp を準備する．
 *
 * @param signal - この字幕要求全体のキャンセルまたは期限を伝えるシグナル．
 * @returns 字幕取得プロセスの起動に使う実行ファイルの絶対パス．
 * @throws 中止時はその理由．配布物や保存先を特定できない場合，または準備に失敗した場合はエラー．
 */
export const prepareBinary = async (signal: AbortSignal): Promise<string> => {
  const release = await resolveCurrentYtDlpRelease(signal)
  signal.throwIfAborted()
  if (release === undefined) {
    throw new Error('Could not select a yt-dlp release for this environment')
  }
  const binaryPath = resolveBinaryPath(release)
  if (binaryPath === undefined) {
    throw new Error('Could not determine the yt-dlp cache path')
  }

  for (;;) {
    const preparation = preparations.get(binaryPath) ?? startPreparation(release, binaryPath)
    preparation.waitingRequests += 1
    try {
      await waitForPreparation(preparation.result, signal)
      signal.throwIfAborted()
      return binaryPath
    } catch (error) {
      signal.throwIfAborted()
      if (!preparation.controller.signal.aborted) {
        throw error
      }
      // 全員が中止した直後に新しい要求が来た場合だけ，後片付けを待って準備し直す．
    } finally {
      preparation.waitingRequests -= 1
      // 別の要求が待っていれば，共有のダウンロードを続ける．
      if (preparation.waitingRequests === 0 && preparations.get(binaryPath) === preparation) {
        preparation.controller.abort()
      }
    }
  }
}
