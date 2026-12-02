import { McpServer } from '@modelcontextprotocol/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SERVER_INFO } from '#src/serverInfo'
import { registerAddVideosToPlaylist } from '#src/tools/addVideosToPlaylist/registerAddVideosToPlaylist'
import { registerCreatePlaylist } from '#src/tools/createPlaylist/registerCreatePlaylist'
import { registerGetVideoInfo } from '#src/tools/getVideoInfo/registerGetVideoInfo'
import { createTranscriptStore } from '#src/tools/getVideoTranscript/createTranscriptStore'
import { registerGetVideoTranscript } from '#src/tools/getVideoTranscript/registerGetVideoTranscript'
import { registerListMyLikedVideos } from '#src/tools/listMyLikedVideos/registerListMyLikedVideos'
import { registerListMyPlaylists } from '#src/tools/listMyPlaylists/registerListMyPlaylists'
import { registerListPlaylistItems } from '#src/tools/listPlaylistItems/registerListPlaylistItems'
import { registerTools } from '#src/tools/registerTools'
import { createToolRunner, type ToolRunner } from '#src/tools/runTool'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { caseTitle } from '#test/cases/helpers'
import { registerToolsSuite } from '#test/cases/unit/tools/registerTools'
import { YTF } from '#test/fixtures/youtube'

const cases = registerToolsSuite.cases

// Stub tool registration and runner creation to isolate how registerTools connects them.
vi.mock('#src/tools/addVideosToPlaylist/registerAddVideosToPlaylist')
vi.mock('#src/tools/createPlaylist/registerCreatePlaylist')
vi.mock('#src/tools/getVideoInfo/registerGetVideoInfo')
vi.mock('#src/tools/getVideoTranscript/registerGetVideoTranscript')
vi.mock('#src/tools/listMyLikedVideos/registerListMyLikedVideos')
vi.mock('#src/tools/listMyPlaylists/registerListMyPlaylists')
vi.mock('#src/tools/listPlaylistItems/registerListPlaylistItems')
vi.mock('#src/tools/runTool')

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
      store: createTranscriptStore(),
      trackCleanup: vi.fn(),
      getActiveChannelClient: vi.fn(),
    }
    const waitForTools = registerTools(server, dependencies)

    expect(createToolRunner).toHaveBeenCalledExactlyOnceWith()
    expect(registerGetVideoInfo).toHaveBeenCalledExactlyOnceWith(
      server,
      youtubeClient,
      runner.runTool,
    )
    expect(registerGetVideoTranscript).toHaveBeenCalledExactlyOnceWith(
      server,
      dependencies,
      runner.runTool,
    )
    expect(vi.mocked(registerGetVideoTranscript).mock.calls[0]?.[1]).toBe(dependencies)
    for (const register of [
      registerListMyPlaylists,
      registerListMyLikedVideos,
      registerCreatePlaylist,
      registerAddVideosToPlaylist,
    ]) {
      expect(register).toHaveBeenCalledExactlyOnceWith(
        server,
        dependencies.getActiveChannelClient,
        runner.runTool,
      )
    }
    expect(registerListPlaylistItems).toHaveBeenCalledExactlyOnceWith(
      server,
      youtubeClient,
      dependencies.getActiveChannelClient,
      runner.runTool,
    )
    expect(dependencies.getActiveChannelClient).not.toHaveBeenCalled()
    expect(waitForTools).toBe(runner.waitForTools)
  })
})
