import type { CaseSuite } from '#test/cases/types'

/** Identify the Liked videos playlist for the selected channel. */
export const parseLikedPlaylistIdSuite = {
  testFile: 'test/unit/youtubeDataApi/channels/parseLikedPlaylistId.test.ts',
  cases: {
    valid: {
      id: 'unit.parseLikedPlaylistId.valid',
      title: 'returns the playlist ID for the selected channel',
      condition: 'The response identifies the selected channel and supplies a valid playlist ID.',
      expectedResult: 'Returns the exact ID from the related playlists.',
      patterns: {
        liked: { label: 'typical playlist ID', condition: 'The returned ID uses the LL prefix.' },
        other: {
          label: 'other playlist ID',
          condition: 'The returned ID has no known prefix and contains a hyphen and an underscore.',
        },
      },
    },
    channel: {
      id: 'unit.parseLikedPlaylistId.channel',
      title: 'propagates a channel identification failure',
      condition: 'The response does not identify a single channel.',
      expectedResult: 'Returns the original channel error with empty params and no cause.',
      patterns: {
        envelope: { label: 'malformed envelope', condition: 'The response has no items array.' },
        ambiguous: {
          label: 'ambiguous channel',
          condition: 'A populated page has a next page token.',
        },
      },
    },
    mismatch: {
      id: 'unit.parseLikedPlaylistId.mismatch',
      title: 'requires the selected channel before inspecting related playlists',
      condition: 'The response identifies a different channel.',
      expectedResult: 'Returns AUTH_CHANNEL_TOKEN_MISMATCH (3211) with empty params and no cause.',
      patterns: {
        valid: {
          label: 'valid playlist ID',
          condition: 'The other channel has a valid playlist ID.',
        },
        absent: { label: 'missing details', condition: 'The other channel omits content details.' },
        malformed: {
          label: 'malformed details',
          condition: 'The other channel has a non-object contentDetails value.',
        },
      },
    },
    absent: {
      id: 'unit.parseLikedPlaylistId.absent',
      title: 'reports an unavailable playlist ID',
      condition: 'The selected channel is identified but the ID is not provided.',
      expectedResult:
        'Returns LIKED_PLAYLIST_ID_UNAVAILABLE (3234) with empty params and no cause.',
      patterns: {
        noDetails: {
          label: 'missing content details',
          condition: 'The channel omits contentDetails.',
        },
        nullDetails: {
          label: 'null content details',
          condition: 'The channel has null contentDetails.',
        },
        noRelated: {
          label: 'missing related playlists',
          condition: 'The content details omit relatedPlaylists.',
        },
        nullRelated: {
          label: 'null related playlists',
          condition: 'The content details have null relatedPlaylists.',
        },
        noLikes: { label: 'missing likes', condition: 'The related playlists omit likes.' },
        nullLikes: { label: 'null likes', condition: 'The related playlists have null likes.' },
      },
    },
    invalid: {
      id: 'unit.parseLikedPlaylistId.invalid',
      title: 'reports malformed playlist data at its response path',
      condition: 'The selected channel supplies a value of the wrong type or an invalid ID.',
      expectedResult:
        'Returns YOUTUBE_RESPONSE_INVALID (3006) with the full path of the invalid value.',
      patterns: {
        details: {
          label: 'invalid content details',
          condition: 'The content details are a number.',
        },
        related: {
          label: 'invalid related playlists',
          condition: 'The related playlists are an array.',
        },
        nonText: { label: 'non-string ID', condition: 'The supplied ID is a number.' },
        empty: { label: 'empty ID', condition: 'The supplied ID is an empty string.' },
        whitespace: {
          label: 'whitespace in ID',
          condition: 'The supplied ID contains an embedded space.',
        },
        url: {
          label: 'URL in place of an ID',
          condition: 'The supplied ID is a YouTube playlist URL.',
        },
      },
    },
  },
} as const satisfies CaseSuite
