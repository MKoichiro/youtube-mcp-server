/**
 * 失敗分類ごとの公開用エラー番号，推奨ログレベル，メッセージテンプレート．
 *
 * @remarks
 * `AppError` が `code`，`level`，公開用の `message` を決める際に参照する．
 * 新しい分類はこの一覧へ追加し，種類ごとの生成関数は作らない．
 * テンプレートの名前付き変数には `AppError` の `params` を使う．
 * `level` は記録時に選べる推奨値であり，この定義自体はログを出力しない．
 * 数値コードは v1.0.0 で確定するまで暫定とする．
 */
export const errorConfigs = {
  CONFIG_MISSING_API_KEY: {
    code: 1001,
    level: 'error',
    message: 'The YOUTUBE_API_KEY environment variable is required.',
  },
  INPUT_INVALID_VIDEO: {
    code: 2001,
    level: 'info',
    message: 'Expected a YouTube video URL or an 11-character video ID.',
  },
  INPUT_UNSUPPORTED_PROTOCOL: {
    code: 2002,
    level: 'info',
    message: 'The video URL must use HTTP or HTTPS.',
  },
  INPUT_UNSUPPORTED_HOST: {
    code: 2003,
    level: 'info',
    message: 'Unsupported video URL host. Use youtube.com or youtu.be, with or without www.',
  },
  INPUT_UNSUPPORTED_URL: {
    code: 2004,
    level: 'info',
    message:
      'Unsupported YouTube URL format. Expected a watch URL with a v parameter or a youtu.be URL.',
  },
  INPUT_INVALID_VIDEO_ID: {
    code: 2005,
    level: 'info',
    message: 'The video ID must contain exactly 11 ASCII letters, digits, hyphens, or underscores.',
  },
  YOUTUBE_TIMEOUT: {
    code: 3001,
    level: 'warn',
    message: 'YouTube API request timed out after {timeoutMs} ms.',
  },
  YOUTUBE_NETWORK_ERROR: {
    code: 3002,
    level: 'warn',
    message: 'Failed to complete the YouTube API request.',
  },
  YOUTUBE_HTTP_ERROR: {
    code: 3003,
    level: 'warn',
    message: 'YouTube API returned HTTP {httpStatus}.',
  },
  YOUTUBE_BODY_ERROR: {
    code: 3004,
    level: 'warn',
    message: 'Failed to read the YouTube API response body or parse it as JSON.',
  },
  VIDEO_UNAVAILABLE: {
    code: 3005,
    level: 'info',
    message: 'The YouTube API returned no information for the requested video.',
  },
  YOUTUBE_RESPONSE_INVALID: {
    code: 3006,
    level: 'error',
    message: "Invalid YouTube API response at '{path}': expected {expected}.",
  },
  THUMBNAILS_INVALID: {
    code: 3007,
    level: 'error',
    message: "Invalid thumbnail data at '{path}': expected {expected}.",
  },
  DURATION_INVALID: {
    code: 3008,
    level: 'error',
    message:
      'Unsupported video duration format. Expected an ISO 8601 duration with non-negative integer days, hours, minutes, or seconds.',
  },
  DURATION_OUT_OF_RANGE: {
    code: 3009,
    level: 'error',
    message: 'The video duration in seconds exceeds the maximum safe integer.',
  },
  UNEXPECTED_ERROR: {
    code: 9001,
    level: 'error',
    message: 'An unexpected error occurred while processing the request.',
  },
  MCP_RUNTIME_ERROR: {
    code: 9002,
    level: 'error',
    message: 'An MCP runtime error occurred.',
  },
} as const

/**
 * new AppError('YOUTUBE_TIMEOUT') ではなく，
 * new AppError(errorNames.YOUTUBE_TIMEOUT) でアクセスできるようにするための定数オブジェクト．
 * 定義移動・名前変更を支援する定数．
 */
export const errorNames = Object.fromEntries(
  Object.keys(errorConfigs).map((name) => [name, name]),
) as {
  readonly [K in keyof typeof errorConfigs]: K
}

/** 公開用の番号・推奨ログレベル・メッセージテンプレートを選ぶ失敗分類． */
export type ErrorName = keyof typeof errorConfigs

export type ErrorConfig = (typeof errorConfigs)[ErrorName]
