/** Shared YouTube test fixtures (YTF). */
export const YTF = {
  /** Video IDs used in different fixture responses. */
  VIDEO_ID: {
    /**
     * Valid video ID for successful requests.
     *
     * @see {@link https://www.youtube.com/watch?v=dQw4w9WgXcQ | Never Gonna Give You Up}
     */
    DEFAULT: 'dQw4w9WgXcQ',

    /** Video ID that triggers the simulated HTTP 403 response. */
    HTTP_403: 'aaaaaaaaaaa',

    /** Video ID omitted from a successful API response. */
    MISSING: 'bbbbbbbbbbb',

    /** Valid video ID for a one-hour video, longer than one analyze-video call can cover. */
    LONG: 'ccccccccccc',
  },

  /** Domains used to construct fixture URLs. */
  DOMAINS: {
    WATCH: 'youtube.com',
    SHORTENED: 'youtu.be',
  },

  /** YouTube Data API v3 keys used in tests. */
  API_KEY: {
    /** Synthetic API key. */
    DUMMY: 'AIzaSy7kN2pQ9vT4mR6xDummy3TesT4aPI9kEy0',
  },

  /** Fixed publication timestamps used in API responses. */
  PUBLISHED_AT: {
    DEFAULT: '2026-01-02T03:04:05Z',
  },

  /** Valid thumbnail fixtures for API responses. */
  THUMBNAIL: {
    DEFAULT: {
      url: 'https://example.com/default.jpg',
      width: 120,
      height: 90,
    },
    HIGH: {
      url: 'https://example.com/high.jpg',
      width: 480,
      height: 360,
    },
  },
} as const
