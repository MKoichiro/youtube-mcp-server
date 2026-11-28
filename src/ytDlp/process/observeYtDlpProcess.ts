import type { startYtDlpProcess } from '#src/ytDlp/process/startYtDlpProcess'

type YtDlpProcess = ReturnType<typeof startYtDlpProcess>

/** Exit information after the yt-dlp child and its streams have closed. */
export type CloseResult = {
  exitCode: number | null
  exitSignal: NodeJS.Signals | null
  processError: Error | undefined
}

/**
 * Identifies yt-dlp's standard output or standard error stream.
 *
 * @inline
 */
type YtDlpOutputStream = 'stdout' | 'stderr'

/** Identifies the stream and limit when yt-dlp produces too many bytes. */
export class YtDlpOutputLimitError extends RangeError {
  override readonly name = 'YtDlpOutputLimitError'
  readonly stream: YtDlpOutputStream
  readonly limitBytes: number

  /**
   * Creates a range error identifying the stream that exceeded its budget.
   *
   * @param stream - Output stream that exceeded its limit.
   * @param limitBytes - Maximum number of bytes accepted on that stream.
   */
  constructor(stream: YtDlpOutputStream, limitBytes: number) {
    super(`yt-dlp ${stream} exceeded ${limitBytes} bytes`)
    this.stream = stream
    this.limitBytes = limitBytes
  }
}

/**
 * Reads a bounded stream and decodes the accumulated bytes as UTF-8.
 *
 * @param stream - Bytes from yt-dlp's standard output or standard error.
 * @param name - Name identifying this stream in a limit error.
 * @param maxBytes - Maximum number of bytes permitted on this stream.
 * @returns The complete decoded output.
 * @throws Throws RangeError for an invalid limit, YtDlpOutputLimitError for excess output, or the underlying read error.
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
  // Decode after joining chunks so split multibyte characters stay intact.
  return Buffer.concat(chunks, bytes).toString('utf8')
}

/**
 * Observes yt-dlp immediately after startup and reads stdout and stderr concurrently.
 *
 * @param child - The child just returned by startYtDlpProcess.
 * @param limits - Independent maximum byte counts for stdout and stderr.
 * @returns The closed promise resolves with the exit status and any child error after all streams close.
 * The result promise resolves with output and exit status, or rejects for child errors, read failures, or output limits.
 */
export const observeYtDlpProcess = (
  child: YtDlpProcess,
  limits: { stdoutBytes: number; stderrBytes: number },
) => {
  const closed = new Promise<CloseResult>((resolve) => {
    let processError: Error | undefined
    /**
     * Keeps the first process error until the child closes.
     *
     * @param error - Error emitted by the child process.
     * @returns No value.
     */
    const onError = (error: Error) => {
      processError ??= error
    }
    // Retain the cause and wait for close even when the executable fails to start.
    child.on('error', onError)
    child.once('close', (exitCode, exitSignal) => {
      child.off('error', onError)
      resolve({ exitCode, exitSignal, processError })
    })
  })

  // Drain both pipes while waiting for exit so neither stream blocks the child.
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
