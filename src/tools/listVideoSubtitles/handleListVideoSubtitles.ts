import { type Result, success } from '#src/result/index'
import type { ToolDependencies } from '#src/tools/createToolDependencies'
import { buildSubtitleList } from '#src/tools/videoSubtitles/buildSubtitleList'
import { checkSubtitleList } from '#src/tools/videoSubtitles/checkSubtitleList'
import { fetchSubtitleInventory } from '#src/tools/videoSubtitles/fetchSubtitleInventory'
import { runWithTranscriptDeadline } from '#src/tools/videoSubtitles/runWithTranscriptDeadline'
import { subtitleListFailure } from '#src/tools/videoSubtitles/subtitleListFailure'
import { normalizeVideoId } from '#src/videoId'

import type { ListVideoSubtitlesInput } from './schema/inputSchema.ts'
import type { ListVideoSubtitlesOutput } from './schema/structuredContentSchema.ts'

/**
 * Lists both kinds of subtitles under a single deadline without retrieving any text.
 *
 * @param input - Validated video ID or URL.
 * @param trackCleanup - Registers cleanup immediately so shutdown can wait for the list process.
 * @param requestSignal - Cancellation signal supplied by the MCP client.
 * @returns A promise resolving to all public rows, including an empty list when confirmed,
 * or an input, acquisition, completeness or timeout failure without partial rows.
 * @throws Rejects with the client's cancellation reason or an unexpected processing exception.
 */
export const handleListVideoSubtitles = (
  input: ListVideoSubtitlesInput,
  trackCleanup: ToolDependencies['trackCleanup'],
  requestSignal: AbortSignal,
): Promise<Result<ListVideoSubtitlesOutput>> =>
  runWithTranscriptDeadline(requestSignal, async (signal, checkDeadline) => {
    const normalized = normalizeVideoId(input.video)
    checkDeadline()
    if (!normalized.ok) {
      return normalized
    }

    const videoId = normalized.data
    const acquisition = fetchSubtitleInventory(videoId, signal, checkDeadline)
    trackCleanup(acquisition.cleanup)
    const listed = await acquisition.result
    checkDeadline()
    if (!listed.ok) {
      return listed
    }

    const list = checkSubtitleList(listed.data)
    switch (list.status) {
      case 'complete':
        return success({ videoId, subtitles: buildSubtitleList(list.groups) })
      case 'no-subtitles':
        return success({ videoId, subtitles: [] })
      default:
        return subtitleListFailure(list)
    }
  })
