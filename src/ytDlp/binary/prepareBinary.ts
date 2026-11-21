import { addAbortListener } from 'node:events'
import { constants } from 'node:fs'
import { access } from 'node:fs/promises'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import { checkBinaryChecksum } from '#src/ytDlp/binary/checkBinaryChecksum'
import { downloadVerifiedBinary } from '#src/ytDlp/binary/downloadVerifiedBinary'
import type { YtDlpRelease } from '#src/ytDlp/binary/release'
import { resolveBinaryPath } from '#src/ytDlp/binary/resolveBinaryPath'
import { resolveCurrentYtDlpRelease } from '#src/ytDlp/binary/resolveCurrentYtDlpRelease'

type Preparation = {
  readonly controller: AbortController
  readonly result: Promise<Result<string>>
  waitingRequests: number
}

// キーは実行ファイルの絶対パス．準備が終了した項目は取り除く．
const preparations = new Map<string, Preparation>()

/**
 * 指定版の内容を確認し，必要なときだけ取得する．
 *
 * @param release - 準備する配布物の情報．
 * @param binaryPath - 照合・保存する実行ファイルの絶対パス．
 * @param signal - この準備を待つ要求がすべて離れたときに中止されるシグナル．
 * @returns 準備済みの絶対パス，またはダウンロード時に判定した失敗 Result．
 */
const ensureBinary = async (
  release: YtDlpRelease,
  binaryPath: string,
  signal: AbortSignal,
): Promise<Result<string>> => {
  const status = await checkBinaryChecksum(binaryPath, release.sha256, signal)
  if (status !== 'verified') {
    const downloaded = await downloadVerifiedBinary(release, binaryPath, signal)
    signal.throwIfAborted()
    if (!downloaded.ok) {
      return downloaded
    }
  }
  if (process.platform !== 'win32') {
    await access(binaryPath, constants.X_OK)
  }
  signal.throwIfAborted()
  return success(binaryPath)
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
 * @returns この要求の待機中に完了した共有の準備結果．
 * @throws この要求が中止された場合はその理由．共有の準備で生じた例外もそのまま伝える．
 */
const waitForPreparation = async (result: Preparation['result'], signal: AbortSignal) => {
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
  // 中止なら finally で終了する．ここでは完了済みの共有結果を返せる．
  return result
}

/**
 * 動画の字幕を新たに取得するとき，指定版の yt-dlp を準備する．
 *
 * @param signal - この字幕要求全体のキャンセルまたは期限を伝えるシグナル．
 * @returns 成功時は準備済みの実行ファイルの絶対パス．
 * 配布物・保存先を特定できない場合，または downloadVerifiedBinary が失敗 Result を返した場合は TRANSCRIPT_PREPARATION_FAILED．
 * @throws 中止時はその理由．環境の読み取り，実行ファイルの取得・検証などで発生した例外はそのまま伝える．
 */
export const prepareBinary = async (signal: AbortSignal): Promise<Result<string>> => {
  const release = await resolveCurrentYtDlpRelease(signal)
  signal.throwIfAborted()
  if (release === undefined) {
    return failure(EN.TRANSCRIPT_PREPARATION_FAILED)
  }
  const binaryPath = resolveBinaryPath(release)
  if (binaryPath === undefined) {
    return failure(EN.TRANSCRIPT_PREPARATION_FAILED)
  }

  for (;;) {
    const preparation = preparations.get(binaryPath) ?? startPreparation(release, binaryPath)
    preparation.waitingRequests += 1
    try {
      const prepared = await waitForPreparation(preparation.result, signal)
      signal.throwIfAborted()
      return prepared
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
