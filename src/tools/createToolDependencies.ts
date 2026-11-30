import type { youtube_v3 } from '@googleapis/youtube'

import {
  createActiveChannelClientProvider,
  type GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'

import { createTranscriptStore } from './getVideoTranscript/createTranscriptStore.ts'
import type { GetVideoTranscriptDependencies } from './getVideoTranscript/handleGetVideoTranscript.ts'

/** Dependencies shared by the video, transcript, and playlist tools in one server process. */
export type ToolDependencies = GetVideoTranscriptDependencies & {
  /** Resolves authorization when a playlist request uses the selected channel. */
  readonly getActiveChannelClient: GetActiveChannelClient
}

/**
 * Creates the dependencies shared across MCP instances at stdio or HTTP startup.
 *
 * @remarks
 * The transcript store and token cache survive individual HTTP requests. The playlist handler reads
 * the vault on demand.
 *
 * @param youtubeClient - Shared API-key client for video information, subtitles, and playlist items.
 * @param trackCleanup - Registers subtitle cleanup with the process shutdown tracker.
 * @returns The client, transcript store, cleanup tracker, and active-channel client provider.
 */
export const createToolDependencies = (
  youtubeClient: youtube_v3.Youtube,
  trackCleanup: GetVideoTranscriptDependencies['trackCleanup'],
): ToolDependencies => ({
  youtubeClient,
  store: createTranscriptStore(),
  trackCleanup,
  getActiveChannelClient: createActiveChannelClientProvider(),
})
