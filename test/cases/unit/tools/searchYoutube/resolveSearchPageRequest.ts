import type { CaseSuite } from '#test/cases/types'

/** Check local search decisions before resolving a channel or calling YouTube. */
export const resolveSearchPageRequestSuite = {
  testFile: 'test/unit/tools/searchYoutube/resolveSearchPageRequest.test.ts',
  cases: {
    targets: {
      id: 'unit.resolveSearchPageRequest.targets',
      title: 'resolves the initial targets without changing the search criteria',
      condition: 'The first page has no channel reference.',
      expectedResult:
        'Keeps the filters and requested size, defaults to 50 and returns distinct compatible targets in order.',
      patterns: {
        query: {
          label: 'query alone',
          condition: 'The query contains words about captions, operators and whitespace.',
        },
        order: { label: 'order alone', condition: 'Only date order is specified.' },
        videoCount: { label: 'order without inference', condition: 'The order is videoCount.' },
        repeated: {
          label: 'repeated targets',
          condition: 'Playlist precedes video and appears twice.',
        },
        repeatedVideo: {
          label: 'repeated video',
          condition: 'A video filter accompanies two video entries.',
        },
        channel: { label: 'channel filter', condition: 'Only show channels are requested.' },
        channelAny: { label: 'any channel type', condition: 'The channel type is explicitly any.' },
        date: {
          label: 'format checked upstream',
          condition: 'A nonstandard date string is supplied.',
        },
      },
    },
    videoFilters: {
      id: 'unit.resolveSearchPageRequest.videoFilters',
      title: 'restricts the search to videos for an explicit video filter',
      condition: 'The targets are omitted.',
      expectedResult:
        'Selects just video and preserves the filter unchanged, including any explicit "any" value.',
      patterns: {
        location: { label: 'location', condition: 'The only argument is location.' },
        locationRadius: {
          label: 'locationRadius',
          condition: 'The only argument is locationRadius.',
        },
        videoCategoryId: {
          label: 'videoCategoryId',
          condition: 'The only argument is videoCategoryId.',
        },
        videoDuration: { label: 'videoDuration', condition: 'The only argument is videoDuration.' },
        videoDefinition: {
          label: 'videoDefinition',
          condition: 'The only argument is videoDefinition.',
        },
        videoDimension: {
          label: 'videoDimension',
          condition: 'The only argument is videoDimension.',
        },
        videoCaption: { label: 'videoCaption', condition: 'The only argument is videoCaption.' },
        eventType: { label: 'eventType', condition: 'The only argument is eventType.' },
        videoType: { label: 'videoType', condition: 'The only argument is videoType.' },
        videoLicense: { label: 'videoLicense', condition: 'The only argument is videoLicense.' },
        videoEmbeddable: {
          label: 'videoEmbeddable',
          condition: 'The only argument is videoEmbeddable.',
        },
        videoSyndicated: {
          label: 'videoSyndicated',
          condition: 'The only argument is videoSyndicated.',
        },
        videoPaidProductPlacement: {
          label: 'videoPaidProductPlacement',
          condition: 'The only argument is videoPaidProductPlacement.',
        },
      },
    },
    invalid: {
      id: 'unit.resolveSearchPageRequest.invalid',
      title: 'rejects an invalid search before channel lookup',
      condition: 'The input passes the public schema.',
      expectedResult:
        'Returns 2014 identifying the missing or conflicting criteria without echoing private input.',
      patterns: {
        empty: { label: 'empty search', condition: 'All arguments are omitted.' },
        size: { label: 'size only', condition: 'The request contains only pageSize.' },
        emptyQuery: { label: 'empty q', condition: 'The query is empty.' },
        whitespace: { label: 'blank q', condition: 'A channel and order accompany a blank query.' },
        playlist: {
          label: 'playlist with captions',
          condition: 'Only playlists are requested with a caption filter.',
        },
        mixed: {
          label: 'mixed targets with captions',
          condition: 'Videos and playlists are requested with a caption filter.',
        },
        channelOnly: {
          label: 'channel filter on videos',
          condition: 'Only videos are requested with a channel filter.',
        },
        conflicting: {
          label: 'incompatible filters',
          condition: 'Both channel and video filters are present.',
        },
      },
    },
    channel: {
      id: 'unit.resolveSearchPageRequest.channel',
      title: 'keeps a publishing channel reference separate from resolved criteria',
      condition: 'Only the publishing channel is supplied, as a handle URL.',
      expectedResult:
        'Preserves the reference for a later lookup, selects all three targets and leaves channelId absent.',
    },
    continuation: {
      id: 'unit.resolveSearchPageRequest.continuation',
      title: 'reuses the resolved conditions for the next search page',
      condition: 'A previous search used a channel ID, a caption filter and a custom page size.',
      expectedResult:
        'The SDK arguments match the first page plus the token, with no channel reference to resolve.',
    },
    invalidCursor: {
      id: 'unit.resolveSearchPageRequest.invalidCursor',
      title: 'distinguishes a broken continuation from missing first-page conditions',
      condition: 'The cursor string is empty.',
      expectedResult: 'Returns error 2015.',
    },
  },
} satisfies CaseSuite
