import {
  createActiveChannelClientProvider,
  type GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import {
  type ReadConnectedChannels,
  readConnectedChannels,
} from '#src/auth/channelAccess/readConnectedChannels'
import { resolveAuthStore } from '#src/auth/store/resolveAuthStore'

import type { AnalyzeVideoDependencies } from './analyzeVideo/handleAnalyzeVideo.ts'
import { createTranscriptStore } from './getVideoTranscript/createTranscriptStore.ts'
import type { GetVideoTranscriptDependencies } from './getVideoTranscript/handleGetVideoTranscript.ts'

/** Dependencies shared by the tools registered in one server process. */
export type ToolDependencies = GetVideoTranscriptDependencies &
  AnalyzeVideoDependencies & {
    /** Reads registered channel IDs and the selection without obtaining OAuth tokens. */
    readonly readConnectedChannels: ReadConnectedChannels
    /** Resolves authorization for playlist and comment requests using the selected channel. */
    readonly getActiveChannelClient: GetActiveChannelClient
  }

/**
 * External-service dependencies that startup creates once from the validated configuration.
 *
 * @remarks
 * createToolDependencies passes them unchanged to every MCP instance in the process.
 */
export type ServiceDependencies = Pick<ToolDependencies, 'youtubeClient' | 'videoAnalysis'>

/**
 * Creates the dependencies shared across MCP instances at stdio or HTTP startup.
 *
 * @remarks
 * The transcript store and token cache survive individual HTTP requests. Channel listings and authorized
 * requests read the vault on demand.
 *
 * @param services - YouTube client and optional video analysis created at startup. Both are kept
 * as the same references.
 * @param trackCleanup - Registers subtitle cleanup with the process shutdown tracker.
 * @returns The services, transcript store, cleanup tracker, channel reader, and authorization provider.
 */
export const createToolDependencies = (
  { youtubeClient, videoAnalysis }: ServiceDependencies,
  trackCleanup: GetVideoTranscriptDependencies['trackCleanup'],
): ToolDependencies => {
  const authStore = resolveAuthStore()
  return {
    youtubeClient,
    videoAnalysis,
    store: createTranscriptStore(),
    trackCleanup,
    /** @returns The current registrations and selection, or the store failure. */
    readConnectedChannels: async () =>
      authStore.ok ? readConnectedChannels(authStore.data.readRecord) : authStore,
    getActiveChannelClient: createActiveChannelClientProvider(authStore),
  }
}
