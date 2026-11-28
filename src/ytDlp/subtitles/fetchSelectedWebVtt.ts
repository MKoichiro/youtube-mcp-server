import { createReadStream } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buffer } from 'node:stream/consumers'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import { runYtDlp } from '#src/ytDlp/process/runYtDlp'
import { checkSubtitleCommandExit } from '#src/ytDlp/subtitles/checkSubtitleCommandExit'
import type {
  SubtitleCandidate,
  SubtitleInfo,
} from '#src/ytDlp/subtitles/collectSubtitleCandidates'

// Initial maximum size of a raw WebVTT file read into memory.
const MAX_VTT_BYTES = 64 * 1024 * 1024
const LOG_LIMIT_BYTES = 1024 * 1024

/**
 * Reads at most one byte beyond the subtitle size limit and checks the WebVTT signature.
 *
 * @param path - Downloaded subtitle file.
 * @param signal - Signal that interrupts the read.
 * @returns Decoded text, a size failure, or an invalid signature failure.
 * @throws Rejects if the file cannot be read or the signal aborts the read.
 */
const readWebVtt = async (path: string, signal: AbortSignal): Promise<Result<string>> => {
  // The end offset is inclusive, so read one extra byte to detect overflow.
  // Let ReadStream close on completion or error and propagate the original read error.
  const input = createReadStream(path, { start: 0, end: MAX_VTT_BYTES, signal })
  const bytes = await buffer(input)
  if (bytes.length > MAX_VTT_BYTES) {
    return failure(EN.TRANSCRIPT_WEBVTT_TOO_LARGE, { params: { limitBytes: MAX_VTT_BYTES } })
  }
  const text = bytes.toString('utf8')
  if (!/^\uFEFF?WEBVTT(?:[ \t\r\n]|$)/u.test(text)) {
    return failure(EN.TRANSCRIPT_WEBVTT_INVALID)
  }
  return success(text)
}

/**
 * Fetches the selected subtitle's WebVTT, using the last VTT format in source order if multiple exist.
 *
 * @param binaryPath - Absolute executable path returned by prepareBinary.
 * @param info - Subtitle metadata supplying the video ID and shared HTTP headers.
 * @param candidate - Candidate chosen by selectSubtitleCandidate from this list.
 * @param signal - Signal for cancellation or deadline expiry of the whole request.
 * @returns The result contains the full WebVTT text or a failure for abnormal exit, excess size, or an invalid signature.
 * The cleanup promise reports child termination and temporary directory removal.
 * Later cancellation, an unusable candidate, and process or filesystem errors reject result.
 * @throws The abort reason if the request is already cancelled.
 */
export const fetchSelectedWebVtt = (
  binaryPath: string,
  info: SubtitleInfo,
  candidate: SubtitleCandidate,
  signal: AbortSignal,
) => {
  signal.throwIfAborted()
  let directory: string | undefined
  let processCleanup: ReturnType<typeof runYtDlp>['cleanup'] | undefined

  /**
   * Downloads the selected format into this request's temporary directory.
   *
   * @returns Validated subtitle text or a failure from the command or file validation.
   * @throws Rejects for an unusable candidate, cancellation, or a process or filesystem error.
   */
  const download = async () => {
    const format = candidate.vttFormats.at(-1)
    if (format?.ext !== 'vtt' || !format.url) {
      throw new Error('No WebVTT format is available for the selected subtitle')
    }

    const manual = candidate.subtitleType === 'manual'
    // Use a fixed tag in filenames to avoid including source tags or signed URLs.
    const downloadInfo = {
      id: info.id,
      title: info.id,
      extractor: 'youtube',
      extractor_key: 'Youtube',
      http_headers: info.http_headers,
      [manual ? 'subtitles' : 'automatic_captions']: { selected: [format] },
    }
    directory = await mkdtemp(join(tmpdir(), 'youtube-mcp-subtitle-'))
    const infoPath = join(directory, 'source.json')
    await writeFile(infoPath, JSON.stringify(downloadInfo), { flag: 'wx', mode: 0o600, signal })

    const running = runYtDlp(
      binaryPath,
      [
        '--load-info-json',
        infoPath,
        // Keep only the selected subtitles in the input JSON, excluding video formats.
        '--ignore-no-formats-error',
        manual ? '--write-subs' : '--write-auto-subs',
        '--sub-langs',
        'selected',
        '--sub-format',
        'vtt',
        '--paths',
        directory,
        '--output',
        'subtitle.%(ext)s',
        '--no-progress',
        '--abort-on-unavailable-fragments',
        '--fragment-retries',
        '1',
        '--retry-sleep',
        'fragment:1',
      ],
      { stdoutBytes: LOG_LIMIT_BYTES, stderrBytes: LOG_LIMIT_BYTES },
      signal,
    )
    processCleanup = running.cleanup
    const output = await running.result
    signal.throwIfAborted()
    const exit = checkSubtitleCommandExit('download', output)
    if (!exit.ok) {
      return exit
    }
    return readWebVtt(join(directory, 'subtitle.selected.vtt'), signal)
  }

  /**
   * Removes temporary files when child termination is confirmed.
   *
   * @returns A closed status or an unconfirmed status with the cause and any retained directory.
   */
  const cleanUp = async () => {
    try {
      const state = await processCleanup
      if (state?.status === 'unconfirmed') {
        // Preserve the workspace if a child whose exit is unconfirmed could still be writing.
        return { ...state, directory }
      }
      if (directory !== undefined) {
        await rm(directory, { recursive: true, force: true })
      }
      return { status: 'closed' as const }
    } catch (cause) {
      return { status: 'unconfirmed' as const, cause, directory }
    }
  }

  const result = download().finally(() => signal.throwIfAborted())
  return { result, cleanup: result.then(cleanUp, cleanUp) }
}
