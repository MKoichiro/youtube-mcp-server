import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const registerToolCancellationSuite = {
  testFile: 'test/integration/tools/registerToolCancellation.test.ts',
  cases: {
    httpDisconnect: {
      id: 'integration.registerToolCancellation.httpDisconnect',
      title: 'propagates HTTP disconnect to the shared tool runner',
      condition:
        'The registered callback receives independent MCP and HTTP signals. Only the HTTP connection is aborted while the runner is executing.',
      expectedResult:
        'The runner signal becomes aborted with the connection close reason, while the MCP signal stays active.',
      patterns: {
        addVideosToPlaylist: {
          label: 'add videos',
          condition: 'The tool is add-videos-to-playlist.',
        },
        createPlaylist: { label: 'create playlist', condition: 'The tool is create-playlist.' },
        getVideoInfo: { label: 'video info', condition: 'The tool is get-video-info.' },
        listVideoSubtitles: {
          label: 'subtitle list',
          condition: 'The tool is list-video-subtitles.',
        },
        getVideoTranscript: { label: 'transcript', condition: 'The tool is get-video-transcript.' },
        listMyLikedVideos: {
          label: 'liked videos',
          condition: 'The tool is list-my-liked-videos.',
        },
        listMyPlaylists: { label: 'owned playlists', condition: 'The tool is list-my-playlists.' },
        listPlaylistItems: {
          label: 'playlist items',
          condition: 'The tool is list-playlist-items.',
        },
        listConnectedChannels: {
          label: 'connected channels',
          condition: 'The tool is list-connected-channels.',
        },
        getChannelInfo: { label: 'get-channel-info', condition: 'The tool is get-channel-info.' },
        getMyChannelInfo: {
          label: 'get-my-channel-info',
          condition: 'The tool is get-my-channel-info.',
        },
        listMySubscriptions: {
          label: 'list-my-subscriptions',
          condition: 'The tool is list-my-subscriptions.',
        },
        checkMySubscriptions: {
          label: 'check-my-subscriptions',
          condition: 'The tool is check-my-subscriptions.',
        },
        postComment: { label: 'post comment', condition: 'The tool is post-comment.' },
        replyToComment: { label: 'reply to comment', condition: 'The tool is reply-to-comment.' },
        updateComment: { label: 'update comment', condition: 'The tool is update-comment.' },
        deleteComment: { label: 'delete comment', condition: 'The tool is delete-comment.' },
        searchYoutube: { label: 'public search', condition: 'The tool is search-youtube.' },
      },
    },
  },
} as const satisfies CaseSuite
