import type { CaseSuite } from '#test/cases/types'

/** Classify real SDK responses to individual playlist updates and deletions over HTTP. */
export const classifyPlaylistManagementResponseSuite = {
  testFile: 'test/integration/youtubeDataApi/playlists/classifyPlaylistManagementResponse.test.ts',
  cases: {
    deletion: {
      id: 'integration.classifyPlaylistManagementResponse.deletion',
      title: 'confirms a deletion from HTTP 204',
      condition:
        'The local endpoint receives one DELETE for the selected resource and returns HTTP 204.',
      expectedResult: 'Confirms deletion of the resource addressed by the SDK method.',
      patterns: {
        item: {
          label: 'playlist item',
          condition: 'The SDK calls playlistItems.delete with the item ID.',
          expectedResult: 'Returns removed after one DELETE to playlistItems for that ID.',
        },
        playlist: {
          label: 'playlist',
          condition: 'The SDK calls playlists.delete with the playlist ID.',
          expectedResult: 'Returns deleted after one DELETE to playlists for that ID.',
        },
      },
    },
    deletionRejected: {
      id: 'integration.classifyPlaylistManagementResponse.deletionRejected',
      title: 'maps a deletion rejected with HTTP 404',
      condition: 'The SDK sends one DELETE for the chosen ID and the endpoint returns HTTP 404.',
      expectedResult: 'Preserves the rejected method and HTTP status when classifying the failure.',
      patterns: {
        playlist: {
          label: 'missing playlist',
          condition: 'Playlist deletion receives playlistNotFound.',
          expectedResult: 'Returns operation error 3305 with a reason identifying deletion time.',
        },
        item: {
          label: 'missing playlist item',
          condition: 'Item deletion receives only playlistItemNotFound.',
          expectedResult: 'Returns item error 3306 so the caller can continue with remaining IDs.',
        },
        mixed: {
          label: 'missing item with another reason',
          condition: 'Item deletion receives playlistItemNotFound together with another reason.',
          expectedResult: 'Returns operation error 3003 with HTTP 404 so the caller stops.',
        },
      },
    },
    update: {
      id: 'integration.classifyPlaylistManagementResponse.update',
      title: 'classifies an update using its HTTP response and the submitted playlist',
      condition: 'The SDK sends one PUT to the playlists endpoint.',
      expectedResult: 'Classifies the response to the single update request.',
      patterns: {
        confirmed: {
          label: 'matching update',
          condition: 'HTTP 200 returns the submitted ID, snippet and status.',
          expectedResult: 'Returns updated.',
        },
        previousLanguageRetained: {
          label: 'former original retained as an English translation',
          condition:
            'The PUT sets the Japanese original and sends the former English text as a translation. HTTP 200 returns both languages.',
          expectedResult: 'Returns updated after one PUT with snippet and localizations.',
        },
        previousLanguageMissing: {
          label: 'former original missing from the translations',
          condition:
            'The same PUT receives HTTP 200 with the Japanese original but without the submitted English translation.',
          expectedResult: 'Returns unconfirmed and operation error 3304 after one PUT.',
        },
        mismatch: {
          label: 'different privacy setting',
          condition: 'HTTP 200 returns the expected playlist with a different privacy setting.',
          expectedResult: 'Returns unconfirmed for playlists.update and operation error 3304.',
        },
        noContent: {
          label: 'empty update response',
          condition: 'The endpoint returns HTTP 204.',
          expectedResult: 'Returns unconfirmed for playlists.update and operation error 3304.',
        },
        malformedSuccess: {
          label: 'invalid success JSON',
          condition: 'The endpoint returns HTTP 200 with an incomplete JSON object.',
          expectedResult: 'Returns unconfirmed for playlists.update and operation error 3304.',
        },
        rejected: {
          label: 'JSON rejection',
          condition: 'HTTP 400 contains invalidPlaylistSnippet.',
          expectedResult:
            'Preserves the rejected update and returns operation error 3307 explaining that YouTube rejected the playlist details.',
        },
        titleRequired: {
          label: 'missing playlist title',
          condition: 'HTTP 400 contains playlistTitleRequired.',
          expectedResult:
            'Preserves the rejected update and returns operation error 3307 explaining that YouTube requires a title.',
        },
        malformedRejection: {
          label: 'invalid rejection JSON',
          condition: 'The endpoint returns HTTP 400 with an incomplete JSON object.',
          expectedResult:
            'Returns rejected with an undefined body and operation error 3003 carrying HTTP 400.',
        },
        conflict: {
          label: 'edit conflict',
          condition: 'The endpoint returns HTTP 412 with a valid JSON error body.',
          expectedResult: 'Preserves the rejected update and returns operation error 3308.',
        },
        malformedConflict: {
          label: 'conflict with invalid JSON',
          condition: 'The endpoint returns HTTP 412 with an incomplete JSON object.',
          expectedResult:
            'Preserves the rejected update and returns operation error 3308 using the HTTP status.',
        },
      },
    },
  },
} as const satisfies CaseSuite
