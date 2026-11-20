import type { startYtDlpProcess } from '#src/ytDlp/process/startYtDlpProcess'

type YtDlpProcess = ReturnType<typeof startYtDlpProcess>

/** yt-dlp の子プロセスと入出力が閉じた時点の終了情報． */
export type CloseResult = {
  exitCode: number | null
  exitSignal: NodeJS.Signals | null
  processError: Error | undefined
}

/**
 * 出力をバイト数の上限まで読み，最後にまとめて UTF-8 の文字列にする．
 *
 * @param stream - yt-dlp の標準出力または標準エラーから届くバイト列．
 * @param name - 上限を超えた出力を識別する名前．
 * @param maxBytes - この出力に許す最大バイト数．
 * @returns 出力全体の文字列．出力が空なら空文字列．
 * @throws 上限が不正な場合，出力が上限を超えた場合，または読み取りに失敗した場合のエラー．
 */
const readOutput = async (stream: AsyncIterable<Uint8Array>, name: string, maxBytes: number) => {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) {
    throw new RangeError(`Invalid byte limit for yt-dlp ${name}: ${maxBytes}`)
  }

  const chunks: Uint8Array[] = []
  let bytes = 0
  for await (const chunk of stream) {
    bytes += chunk.byteLength
    if (bytes > maxBytes) {
      throw new RangeError(`yt-dlp ${name} exceeded ${maxBytes} bytes`)
    }
    chunks.push(chunk)
  }
  // 1 文字の途中で出力が分割されても，バイト列をつないでから変換すれば文字化けしない．
  return Buffer.concat(chunks, bytes).toString('utf8')
}

/**
 * yt-dlp の起動直後に終了の監視を始め，標準出力と標準エラーを並行して読む．
 *
 * @param child - startYtDlpProcess が返した直後の子プロセス．
 * @param limits - 標準出力と標準エラーにそれぞれ許す最大バイト数．
 * @returns closed はプロセスと入出力が閉じたときに完了する．result は両出力と終了状態を返す．
 */
export const observeYtDlpProcess = (
  child: YtDlpProcess,
  limits: { stdoutBytes: number; stderrBytes: number },
) => {
  const closed = new Promise<CloseResult>((resolve) => {
    let processError: Error | undefined
    const onError = (error: Error) => {
      processError ??= error
    }
    // 実行ファイルを起動できなかった場合も，原因を保持して close を待つ．
    child.on('error', onError)
    child.once('close', (exitCode, exitSignal) => {
      child.off('error', onError)
      resolve({ exitCode, exitSignal, processError })
    })
  })

  // 終了を待つ間に両方のパイプを読む．片方の出力がたまって子プロセスが止まるのを防ぐ．
  const result = Promise.all([
    closed,
    readOutput(child.stdout, 'stdout', limits.stdoutBytes),
    readOutput(child.stderr, 'stderr', limits.stderrBytes),
  ]).then(([status, stdout, stderr]) => {
    if (status.processError !== undefined) {
      throw status.processError
    }
    return { exitCode: status.exitCode, exitSignal: status.exitSignal, stdout, stderr }
  })

  return { closed, result }
}
