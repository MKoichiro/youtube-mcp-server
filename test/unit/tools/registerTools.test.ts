import { McpServer } from '@modelcontextprotocol/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SERVER_INFO } from '#src/serverInfo'
import { registerAddVideosToPlaylist } from '#src/tools/addVideosToPlaylist/registerAddVideosToPlaylist'
import { registerAnalyzeVideo } from '#src/tools/analyzeVideo/registerAnalyzeVideo'
import { registerCheckMySubscriptions } from '#src/tools/checkMySubscriptions/registerCheckMySubscriptions'
import { registerCreatePlaylist } from '#src/tools/createPlaylist/registerCreatePlaylist'
import { registerDeleteComment } from '#src/tools/deleteComment/registerDeleteComment'
import { registerDeletePlaylist } from '#src/tools/deletePlaylist/registerDeletePlaylist'
import { registerGetChannelInfo } from '#src/tools/getChannelInfo/registerGetChannelInfo'
import { registerGetMyChannelInfo } from '#src/tools/getMyChannelInfo/registerGetMyChannelInfo'
import { registerGetVideoInfo } from '#src/tools/getVideoInfo/registerGetVideoInfo'
import { createTranscriptStore } from '#src/tools/getVideoTranscript/createTranscriptStore'
import { registerGetVideoTranscript } from '#src/tools/getVideoTranscript/registerGetVideoTranscript'
import { registerListChannelPlaylists } from '#src/tools/listChannelPlaylists/registerListChannelPlaylists'
import { registerListCommentReplies } from '#src/tools/listCommentReplies/registerListCommentReplies'
import { registerListCommentThreads } from '#src/tools/listCommentThreads/registerListCommentThreads'
import { registerListConnectedChannels } from '#src/tools/listConnectedChannels/registerListConnectedChannels'
import { registerListMyLikedVideos } from '#src/tools/listMyLikedVideos/registerListMyLikedVideos'
import { registerListMyPlaylists } from '#src/tools/listMyPlaylists/registerListMyPlaylists'
import { registerListMySubscriptions } from '#src/tools/listMySubscriptions/registerListMySubscriptions'
import { registerListPlaylistItems } from '#src/tools/listPlaylistItems/registerListPlaylistItems'
import { registerListVideoSubtitles } from '#src/tools/listVideoSubtitles/registerListVideoSubtitles'
import { registerMovePlaylistItem } from '#src/tools/movePlaylistItem/registerMovePlaylistItem'
import { registerPostComment } from '#src/tools/postComment/registerPostComment'
import { registerTools } from '#src/tools/registerTools'
import { registerRemoveVideosFromPlaylist } from '#src/tools/removeVideosFromPlaylist/registerRemoveVideosFromPlaylist'
import { registerReplyToComment } from '#src/tools/replyToComment/registerReplyToComment'
import { createToolRunner, type ToolRunner } from '#src/tools/runTool'
import { registerSearchYoutube } from '#src/tools/searchYoutube/registerSearchYoutube'
import { registerUpdateComment } from '#src/tools/updateComment/registerUpdateComment'
import { registerUpdatePlaylist } from '#src/tools/updatePlaylist/registerUpdatePlaylist'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { caseTitle } from '#test/cases/helpers'
import { registerToolsSuite } from '#test/cases/unit/tools/registerTools'
import { YTF } from '#test/fixtures/youtube'

const cases = registerToolsSuite.cases

// Stub tool registration and runner creation to isolate how registerTools connects them.
vi.mock('#src/tools/addVideosToPlaylist/registerAddVideosToPlaylist')
vi.mock('#src/tools/analyzeVideo/registerAnalyzeVideo')
vi.mock('#src/tools/listConnectedChannels/registerListConnectedChannels')
vi.mock('#src/tools/postComment/registerPostComment')
vi.mock('#src/tools/replyToComment/registerReplyToComment')
vi.mock('#src/tools/updateComment/registerUpdateComment')
vi.mock('#src/tools/deleteComment/registerDeleteComment')
vi.mock('#src/tools/getChannelInfo/registerGetChannelInfo')
vi.mock('#src/tools/getMyChannelInfo/registerGetMyChannelInfo')
vi.mock('#src/tools/listMySubscriptions/registerListMySubscriptions')
vi.mock('#src/tools/checkMySubscriptions/registerCheckMySubscriptions')
vi.mock('#src/tools/createPlaylist/registerCreatePlaylist')
vi.mock('#src/tools/deletePlaylist/registerDeletePlaylist')
vi.mock('#src/tools/getVideoInfo/registerGetVideoInfo')
vi.mock('#src/tools/getVideoTranscript/registerGetVideoTranscript')
vi.mock('#src/tools/listVideoSubtitles/registerListVideoSubtitles')
vi.mock('#src/tools/listChannelPlaylists/registerListChannelPlaylists')
vi.mock('#src/tools/listCommentReplies/registerListCommentReplies')
vi.mock('#src/tools/listCommentThreads/registerListCommentThreads')
vi.mock('#src/tools/listMyLikedVideos/registerListMyLikedVideos')
vi.mock('#src/tools/listMyPlaylists/registerListMyPlaylists')
vi.mock('#src/tools/listPlaylistItems/registerListPlaylistItems')
vi.mock('#src/tools/movePlaylistItem/registerMovePlaylistItem')
vi.mock('#src/tools/removeVideosFromPlaylist/registerRemoveVideosFromPlaylist')
vi.mock('#src/tools/runTool')
vi.mock('#src/tools/searchYoutube/registerSearchYoutube')
vi.mock('#src/tools/updatePlaylist/registerUpdatePlaylist')

beforeEach(() => {
  vi.resetAllMocks()
})

describe('registerTools', () => {
  // Every tool shares runTool, so a single returned wait function covers all running tools.
  it(caseTitle(cases.sharedRunner), () => {
    const runner: ToolRunner = { runTool: vi.fn(), waitForTools: vi.fn() }
    vi.mocked(createToolRunner).mockReturnValue(runner)
    const server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
    const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)

    const dependencies = {
      youtubeClient,
      videoAnalysis: null,
      store: createTranscriptStore(),
      trackCleanup: vi.fn(),
      readConnectedChannels: vi.fn(),
      getActiveChannelClient: vi.fn(),
    }
    const waitForTools = registerTools(server, dependencies)

    expect(createToolRunner).toHaveBeenCalledExactlyOnceWith()
    for (const register of [
      registerSearchYoutube,
      registerGetChannelInfo,
      registerGetVideoInfo,
      registerListChannelPlaylists,
    ]) {
      expect(register).toHaveBeenCalledExactlyOnceWith(server, youtubeClient, runner.runTool)
    }
    for (const register of [registerGetVideoTranscript, registerAnalyzeVideo]) {
      expect(register).toHaveBeenCalledExactlyOnceWith(server, dependencies, runner.runTool)
    }
    expect(vi.mocked(registerGetVideoTranscript).mock.calls[0]?.[1]).toBe(dependencies)
    expect(vi.mocked(registerAnalyzeVideo).mock.calls[0]?.[1]).toBe(dependencies)
    expect(registerListVideoSubtitles).toHaveBeenCalledExactlyOnceWith(
      server,
      dependencies.trackCleanup,
      runner.runTool,
    )
    expect(vi.mocked(registerGetVideoTranscript).mock.invocationCallOrder).toEqual(
      vi.mocked(registerListVideoSubtitles).mock.invocationCallOrder.map((order) => order + 1),
    )
    // tools/list follows registration order, so video analysis comes right after transcripts.
    expect(vi.mocked(registerAnalyzeVideo).mock.invocationCallOrder).toEqual(
      vi.mocked(registerGetVideoTranscript).mock.invocationCallOrder.map((order) => order + 1),
    )
    for (const register of [
      registerGetMyChannelInfo,
      registerListMySubscriptions,
      registerListMyPlaylists,
      registerListMyLikedVideos,
      registerListCommentThreads,
      registerListCommentReplies,
      registerCreatePlaylist,
      registerAddVideosToPlaylist,
      registerRemoveVideosFromPlaylist,
      registerMovePlaylistItem,
      registerUpdatePlaylist,
      registerDeletePlaylist,
      registerPostComment,
      registerReplyToComment,
      registerUpdateComment,
      registerDeleteComment,
    ]) {
      expect(register).toHaveBeenCalledExactlyOnceWith(
        server,
        dependencies.getActiveChannelClient,
        runner.runTool,
      )
    }
    expect(registerCheckMySubscriptions).toHaveBeenCalledExactlyOnceWith(
      server,
      youtubeClient,
      dependencies.getActiveChannelClient,
      runner.runTool,
    )
    expect(registerListPlaylistItems).toHaveBeenCalledExactlyOnceWith(
      server,
      youtubeClient,
      dependencies.getActiveChannelClient,
      runner.runTool,
    )
    expect(registerListConnectedChannels).toHaveBeenCalledExactlyOnceWith(
      server,
      youtubeClient,
      dependencies.readConnectedChannels,
      runner.runTool,
    )
    expect(dependencies.readConnectedChannels).not.toHaveBeenCalled()
    expect(dependencies.getActiveChannelClient).not.toHaveBeenCalled()
    expect(waitForTools).toBe(runner.waitForTools)
  })
})
