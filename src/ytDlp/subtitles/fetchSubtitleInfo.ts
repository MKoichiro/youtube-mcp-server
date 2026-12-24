import { success } from '#src/result/index'
import { runYtDlp } from '#src/ytDlp/process/runYtDlp'
import { checkSubtitleCommandExit } from '#src/ytDlp/subtitles/checkSubtitleCommandExit'
import { detectSubtitleGaps } from '#src/ytDlp/subtitles/detectSubtitleGaps'
import { parseSubtitleInfo } from '#src/ytDlp/subtitles/parseSubtitleInfo'

// Initial limits for list JSON and diagnostics, subject to adjustment from measurements.
const STDOUT_LIMIT_BYTES = 16 * 1024 * 1024
const STDERR_LIMIT_BYTES = 1024 * 1024

/**
 * Fetches one video's subtitle metadata with the prepared yt-dlp and validates output after a successful exit.
 *
 * @remarks
 * Simulation mode requests metadata without downloading media.
 * Separate result and cleanup promises allow cancellation to be observed before process and stream closure.
 * An abnormal exit stores its code, signal, and stderr in the AppError cause.
 *
 * @param binaryPath - Absolute executable path returned by prepareBinary.
 * @param videoId - Normalized video ID for this request.
 * @param signal - Signal shared with binary preparation for cancellation or deadline expiry.
 * @returns The result contains validated metadata and a summary of final subtitle warnings,
 * or a failure for abnormal exit or an invalid list.
 * The cleanup promise reports whether the child and its streams were confirmed closed.
 * Later cancellation, read failures, and unexpected parsing exceptions reject result.
 * @throws The abort reason if already cancelled, or a synchronous process startup error.
 */
export const fetchSubtitleInfo = (binaryPath: string, videoId: string, signal: AbortSignal) => {
  const running = runYtDlp(
    binaryPath,
    [
      '--simulate',
      '--dump-single-json',
      '--write-subs',
      '--write-auto-subs',
      // Reduce translated entries and avoid ambiguous tracks from HLS playlists.
      '--extractor-args',
      'youtube:skip=translated_subs,hls',
      `https://www.youtube.com/watch?v=${videoId}`,
    ],
    { stdoutBytes: STDOUT_LIMIT_BYTES, stderrBytes: STDERR_LIMIT_BYTES },
    signal,
  )

  const result = running.result
    .then((output) => {
      signal.throwIfAborted()
      const exit = checkSubtitleCommandExit('list', output)
      if (!exit.ok) {
        return exit
      }
      const parsed = parseSubtitleInfo(output.stdout, videoId)
      if (!parsed.ok) {
        return parsed
      }
      return success({ info: parsed.data, gaps: detectSubtitleGaps(output.stderr) })
    })
    .finally(() => {
      signal.throwIfAborted()
    })

  return { result, cleanup: running.cleanup }
}
