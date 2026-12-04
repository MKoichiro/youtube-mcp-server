/**
 * Fixed continuations emitted by encodePlaylistCursor at tag v1.1.0 (818a65d).
 * Each cursor carries page size 1 and token page-2 from the playlist Google fixture.
 * Owned and Liked playlists use channel-a. The public item listing uses the API key.
 * Literal cursors keep the compatibility check independent of the current encoder.
 */
export const legacyPlaylistContinuations = [
  {
    name: 'list-my-playlists',
    cursor:
      'eyJ2ZXJzaW9uIjoxLCJjaGFubmVsSWQiOiJjaGFubmVsLWEiLCJwYWdlU2l6ZSI6MSwicGFnZVRva2VuIjoicGFnZS0yIiwidG9vbCI6Imxpc3QtbXktcGxheWxpc3RzIn0',
    expected: {
      playlists: [{ playlistId: 'PL-other', title: 'Other list', itemCount: 0 }],
      nextCursor: null,
    },
  },
  {
    name: 'list-playlist-items',
    cursor:
      'eyJ2ZXJzaW9uIjoxLCJjaGFubmVsSWQiOm51bGwsInBhZ2VTaXplIjoxLCJwYWdlVG9rZW4iOiJwYWdlLTIiLCJ0b29sIjoibGlzdC1wbGF5bGlzdC1pdGVtcyIsInBsYXlsaXN0SWQiOiJQTC1wdWJsaWMifQ',
    expected: {
      playlistId: 'PL-public',
      items: [
        {
          playlistItemId: null,
          playlistPosition: 2,
          videoId: '00000000002',
          title: 'Public second',
        },
      ],
      nextCursor: null,
    },
  },
  {
    name: 'list-my-liked-videos',
    cursor:
      'eyJ2ZXJzaW9uIjoxLCJjaGFubmVsSWQiOiJjaGFubmVsLWEiLCJwYWdlU2l6ZSI6MSwicGFnZVRva2VuIjoicGFnZS0yIiwidG9vbCI6Imxpc3QtbXktbGlrZWQtdmlkZW9zIiwicGxheWxpc3RJZCI6IkxMLXRlc3QifQ',
    expected: { playlistId: 'LL-test', items: [], nextCursor: null },
  },
] as const
