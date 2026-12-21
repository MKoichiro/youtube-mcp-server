import { type Result, success } from '#src/result/index'
import { prepareBinary } from '#src/ytDlp/binary/prepareBinary'
import { checkSubtitleStream } from '#src/ytDlp/subtitles/checkSubtitleStream'
import {
  collectSubtitleCandidates,
  type SubtitleGroups,
} from '#src/ytDlp/subtitles/collectSubtitleCandidates'
import type { SubtitleGaps } from '#src/ytDlp/subtitles/detectSubtitleGaps'
import { fetchSubtitleInfo } from '#src/ytDlp/subtitles/fetchSubtitleInfo'
import type { SubtitleInfo } from '#src/ytDlp/subtitles/parseSubtitleInfo'

import { observeSubtitleCommand } from './observeSubtitleCommand.ts'
import { runTranscriptStage } from './runTranscriptStage.ts'

/** Request-local listing data, including private fields needed for a subsequent download. */
export type SubtitleInventory = {
  readonly binaryPath: string
  readonly info: SubtitleInfo
  readonly groups: SubtitleGroups
  readonly gaps: SubtitleGaps
}

/**
 * Prepares yt-dlp and classifies both subtitle lists once without selecting or downloading a track.
 *
 * @remarks
 * A successful inventory can still have missing dictionaries, missing languages or unresolved tags.
 * The caller decides which groups must be complete before interpreting an empty list.
 *
 * @param videoId - Normalized video ID for this request.
 * @param signal - Cancellation and deadline signal shared by preparation and listing.
 * @param checkDeadline - Synchronous deadline check during classification. Defaults to checking the signal.
 * @returns The inventory result or a preparation, listing or stream failure, and a separate
 * cleanup promise resolving to the process state or undefined if the list command never started.
 * @throws Throws the abort reason if already cancelled. Later cancellation, deadline expiry
 * and unexpected exceptions reject the result promise.
 */
export const fetchSubtitleInventory = (
  videoId: string,
  signal: AbortSignal,
  checkDeadline: () => void = () => signal.throwIfAborted(),
) => {
  signal.throwIfAborted()
  let listCleanup: ReturnType<typeof fetchSubtitleInfo>['cleanup'] | undefined

  /**
   * Acquires metadata and checks stream eligibility before classifying the dictionaries.
   *
   * @returns The classified inventory or the first failure in acquisition order.
   * @throws Rejects on cancellation, deadline expiry or an unexpected acquisition failure.
   */
  const acquire = async (): Promise<Result<SubtitleInventory>> => {
    const prepared = await runTranscriptStage('prepare', signal, () => prepareBinary(signal))
    checkDeadline()
    if (!prepared.ok) {
      return prepared
    }
    const binaryPath = prepared.data
    const listed = await runTranscriptStage('list', signal, () => {
      const command = observeSubtitleCommand('list', fetchSubtitleInfo(binaryPath, videoId, signal))
      listCleanup = command.cleanup
      return command.result
    })
    checkDeadline()
    if (!listed.ok) {
      return listed
    }

    const { info, gaps } = listed.data
    const stream = checkSubtitleStream(info)
    if (!stream.ok) {
      return stream
    }
    const groups = collectSubtitleCandidates(info, checkDeadline)
    checkDeadline()
    return success({ binaryPath, info, groups, gaps })
  }

  /**
   * Reads the cleanup handle once it is known whether listing started.
   *
   * @returns The pending or completed process cleanup, or undefined before command startup.
   */
  const collectCleanup = () => listCleanup
  const result = acquire().finally(() => signal.throwIfAborted())
  return { result, cleanup: result.then(collectCleanup, collectCleanup) }
}
