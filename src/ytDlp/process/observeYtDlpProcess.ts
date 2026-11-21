import type { startYtDlpProcess } from '#src/ytDlp/process/startYtDlpProcess'

type YtDlpProcess = ReturnType<typeof startYtDlpProcess>

/** yt-dlp の子プロセスと入出力が閉じた時点の終了情報． */
export type CloseResult = {
  exitCode: number | null
  exitSignal: NodeJS.Signals | null
  processError: Error | undefined
}

/**
 * yt-dlp の標準出力・標準エラーを区別する名前．
 *
 * @inline
 */
type YtDlpOutputStream = 'stdout' | 'stderr'

/** yt-dlp の出力が指定したバイト数を超えたとき，該当するストリームと上限を保持する． */
export class YtDlpOutputLimitError extends RangeError {
  override readonly name = 'YtDlpOutputLimitError'
  readonly stream: YtDlpOutputStream
  readonly limitBytes: number

  constructor(stream: YtDlpOutputStream, limitBytes: number) {
    super(`yt-dlp ${stream} exceeded ${limitBytes} bytes`)
    this.stream = stream
    this.limitBytes = limitBytes
  }
}

/**
 * 出力をバイト数の上限まで読み，最後にまとめて UTF-8 の文字列にする．
 *
 * @param stream - yt-dlp の標準出力または標準エラーから届くバイト列．
 * @param name - 上限を超えた出力を識別する名前．
 * @param maxBytes - この出力に許す最大バイト数．
 * @returns 出力全体の文字列．
 * @throws 上限値が不正なら RangeError，出力が上限を超えたら YtDlpOutputLimitError．読み取り失敗は元の例外を伝える．
 */
const readOutput = async (
  stream: AsyncIterable<Uint8Array>,
  name: YtDlpOutputStream,
  maxBytes: number,
) => {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) {
    throw new RangeError(`Invalid byte limit for yt-dlp ${name}: ${maxBytes}`)
  }

  const chunks: Uint8Array[] = []
  let bytes = 0
  for await (const chunk of stream) {
    bytes += chunk.byteLength
    if (bytes > maxBytes) {
      throw new YtDlpOutputLimitError(name, maxBytes)
    }
    chunks.push(chunk)
  }
  // 1 文字の途中で出力が分割されても，バイト列をまとめてから変換すれば文字化けしない．
  return Buffer.concat(chunks, bytes).toString('utf8')
}

/**
 * yt-dlp の起動直後に終了の監視を始め，標準出力と標準エラーを並行して読む．
 *
 * @param child - startYtDlpProcess が返した直後の子プロセス．
 * @param limits - 標準出力と標準エラーにそれぞれ許す最大バイト数．
 * @returns closed はプロセスと入出力が閉じたときに完了する．
 * @throws 子プロセスの起動後に発生した error は result から伝える．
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

  // 終了を待つ間に両方のパイプを読み，片方の出力が多い場合も詰まらせない．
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
