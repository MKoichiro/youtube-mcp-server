import type { McpServer } from '@modelcontextprotocol/server'

import { registerAddVideosToPlaylist } from './addVideosToPlaylist/registerAddVideosToPlaylist.ts'
import { registerAnalyzeVideo } from './analyzeVideo/registerAnalyzeVideo.ts'
import { registerCreatePlaylist } from './createPlaylist/registerCreatePlaylist.ts'
import type { ToolDependencies } from './createToolDependencies.ts'
import { registerDeletePlaylist } from './deletePlaylist/registerDeletePlaylist.ts'
import { registerGetVideoInfo } from './getVideoInfo/registerGetVideoInfo.ts'
import { registerGetVideoTranscript } from './getVideoTranscript/registerGetVideoTranscript.ts'
import { registerListChannelPlaylists } from './listChannelPlaylists/registerListChannelPlaylists.ts'
import { registerListCommentReplies } from './listCommentReplies/registerListCommentReplies.ts'
import { registerListCommentThreads } from './listCommentThreads/registerListCommentThreads.ts'
import { registerListMyLikedVideos } from './listMyLikedVideos/registerListMyLikedVideos.ts'
import { registerListMyPlaylists } from './listMyPlaylists/registerListMyPlaylists.ts'
import { registerListPlaylistItems } from './listPlaylistItems/registerListPlaylistItems.ts'
import { registerMovePlaylistItem } from './movePlaylistItem/registerMovePlaylistItem.ts'
import { registerRemoveVideosFromPlaylist } from './removeVideosFromPlaylist/registerRemoveVideosFromPlaylist.ts'
import { createToolRunner } from './runTool.ts'
import { registerSearchYoutube } from './searchYoutube/registerSearchYoutube.ts'
import { registerUpdatePlaylist } from './updatePlaylist/registerUpdatePlaylist.ts'

/**
 * Registers every public tool on one MCP instance, using a shared {@link createToolRunner} to track all executions.
 *
 * @param server - MCP instance on which to register the tools.
 * @param dependencies - Shared search, video, subtitle and video analysis dependencies and the active-channel
 * authorization provider for playlist and comment tools.
 * @returns A function to call after closing the connection. Its promise settles when all tool calls
 * pending at invocation have finished.
 * @throws The SDK throws if a tool name is already registered.
 */
export const registerTools = (
  server: McpServer,
  dependencies: ToolDependencies,
): (() => Promise<void>) => {
  const { runTool, waitForTools } = createToolRunner()

  registerSearchYoutube(server, dependencies.youtubeClient, runTool)
  registerGetVideoInfo(server, dependencies.youtubeClient, runTool)
  registerGetVideoTranscript(server, dependencies, runTool)
  registerAnalyzeVideo(server, dependencies, runTool)
  registerListMyPlaylists(server, dependencies.getActiveChannelClient, runTool)
  registerListPlaylistItems(
    server,
    dependencies.youtubeClient,
    dependencies.getActiveChannelClient,
    runTool,
  )
  registerListMyLikedVideos(server, dependencies.getActiveChannelClient, runTool)
  registerListChannelPlaylists(server, dependencies.youtubeClient, runTool)
  registerListCommentThreads(server, dependencies.getActiveChannelClient, runTool)
  registerListCommentReplies(server, dependencies.getActiveChannelClient, runTool)
  registerCreatePlaylist(server, dependencies.getActiveChannelClient, runTool)
  registerAddVideosToPlaylist(server, dependencies.getActiveChannelClient, runTool)
  registerRemoveVideosFromPlaylist(server, dependencies.getActiveChannelClient, runTool)
  registerMovePlaylistItem(server, dependencies.getActiveChannelClient, runTool)
  registerUpdatePlaylist(server, dependencies.getActiveChannelClient, runTool)
  registerDeletePlaylist(server, dependencies.getActiveChannelClient, runTool)

  return waitForTools
}
