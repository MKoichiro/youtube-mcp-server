/**
 * テストで共通利用されるデータセット．
 *
 * @remarks
 * YTF は YouTube Test Fixtures の意．
 */
export const YTF = {
  /** YouTube 動画 ID */
  VIDEO_ID: {
    /**
     * 正常な入力
     * @see {@link https://www.youtube.com/watch?v=dQw4w9WgXcQ | Never Gonna Give You Up }
     */
    DEFAULT: 'dQw4w9WgXcQ',

    /** HTTP 403 応答を模擬するテストシナリオに割り当てる動画 ID． */
    HTTP_403: 'aaaaaaaaaaa',

    /** API の正常応答に含まれない動画を模擬するテストシナリオに割り当てる動画 ID． */
    MISSING: 'bbbbbbbbbbb',
  },

  /** テスト用 URL の生成に使用するドメイン */
  DOMAINS: {
    WATCH: 'youtube.com',
    SHORTENED: 'youtu.be',
  },

  /** YouTube Data API v3 の API キー */
  API_KEY: {
    /** 実在しないダミー */
    DUMMY: 'AIzaSy7kN2pQ9vT4mR6xDummy3TesT4aPI9kEy0',
  },

  /** API 応答へ設定する固定の公開日時 */
  PUBLISHED_AT: {
    DEFAULT: '2026-01-02T03:04:05Z',
  },

  /** 正常なサムネイル候補の固定データ */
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
