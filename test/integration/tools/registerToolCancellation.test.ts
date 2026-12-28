import { McpServer, type ServerContext } from '@modelcontextprotocol/server'
import { assert, describe, expect, it, vi } from 'vitest'

import { SERVER_INFO } from '#src/serverInfo'
import { createTranscriptStore } from '#src/tools/getVideoTranscript/createTranscriptStore'
import { registerTools } from '#src/tools/registerTools'
import { createToolRunner, type RunTool } from '#src/tools/runTool'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { caseRows } from '#test/cases/helpers'
import { registerToolCancellationSuite } from '#test/cases/integration/tools/registerToolCancellation'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/tools/runTool')

const cases = registerToolCancellationSuite.cases

describe('registered tool cancellation', () => {
  it.each(
    caseRows(cases.httpDisconnect, {
      addVideosToPlaylist: 'add-videos-to-playlist',
      createPlaylist: 'create-playlist',
      getVideoInfo: 'get-video-info',
      listVideoSubtitles: 'list-video-subtitles',
      getVideoTranscript: 'get-video-transcript',
      listMyLikedVideos: 'list-my-liked-videos',
      listMyPlaylists: 'list-my-playlists',
      listPlaylistItems: 'list-playlist-items',
      listConnectedChannels: 'list-connected-channels',
      getChannelInfo: 'get-channel-info',
      getMyChannelInfo: 'get-my-channel-info',
      listMySubscriptions: 'list-my-subscriptions',
      checkMySubscriptions: 'check-my-subscriptions',
      postComment: 'post-comment',
      replyToComment: 'reply-to-comment',
      updateComment: 'update-comment',
      deleteComment: 'delete-comment',
      searchYoutube: 'search-youtube',
    }),
  )('$name', async ({ data: name }) => {
    const mcp = new AbortController()
    const http = new AbortController()
    const reason = new Error('HTTP connection closed')
    const context: ServerContext = {
      mcpReq: {
        id: 1,
        method: 'tools/call',
        signal: mcp.signal,
        requestState: () => undefined,
        send: vi.fn(),
        notify: vi.fn(),
        log: vi.fn(),
        elicitInput: vi.fn(),
        requestSampling: vi.fn(),
      },
      http: { req: new Request('http://localhost/mcp', { signal: http.signal }) },
    }

    const runTool = vi.fn<RunTool>((toolName, signal) => {
      expect(toolName).toBe(name)
      expect(signal.aborted).toBe(false)
      http.abort(reason)
      expect(mcp.signal.aborted).toBe(false)
      expect(signal.aborted).toBe(true)
      expect(signal.reason).toBe(reason)
      return Promise.resolve({ content: [] })
    })
    vi.mocked(createToolRunner).mockReturnValue({ runTool, waitForTools: vi.fn() })

    const server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
    const registrations = vi.spyOn(server, 'registerTool')
    registerTools(server, {
      youtubeClient: createYoutubeClient(YTF.API_KEY.DUMMY),
      videoAnalysis: null,
      store: createTranscriptStore(),
      trackCleanup: vi.fn(),
      readConnectedChannels: vi.fn(),
      getActiveChannelClient: vi.fn(),
    })

    // Invoke the callback that the SDK received. The runner stops before any external operation.
    const registration = registrations.mock.calls.find(([toolName]) => toolName === name)
    assert.isDefined(registration)
    await registration[2]({}, context)
    expect(runTool).toHaveBeenCalledOnce()
  })
})
