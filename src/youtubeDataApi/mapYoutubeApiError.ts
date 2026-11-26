import { z } from 'zod'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'

/** 要求の用途．一覧のメソッドとトークンの有無は，実際に送る SDK 引数に合わせる． */
export type YoutubeApiRequestContext =
  | 'api-key'
  | 'channel-login'
  | {
      readonly method: 'playlists.list' | 'playlistItems.list'
      readonly hasPageToken: boolean
    }

/** 配列自体が欠損・不正なら空として扱い，要素は一件ずつ検証する． */
const errorResponseSchema = z.object({
  error: z.object({
    errors: z.array(z.unknown()).catch([]),
    details: z.array(z.unknown()).catch([]),
  }),
})

/** YouTube の error.errors[] から分類に必要な文字列だけを取り出す． */
const reasonSchema = z.object({ reason: z.string() })

/** Google 共通形式では，ErrorInfo の種別と domain が一致する要素だけを使う． */
const errorInfoSchema = reasonSchema.extend({
  '@type': z.literal('type.googleapis.com/google.rpc.ErrorInfo'),
  domain: z.literal('googleapis.com'),
})

// cspell:words Unreg
const QUOTA_REASONS = ['quotaExceeded', 'dailyLimitExceeded', 'dailyLimitExceededUnreg']
const RATE_LIMIT_REASONS = ['rateLimitExceeded', 'userRateLimitExceeded', 'concurrentLimitExceeded']
const AUTH_REASONS = ['keyInvalid', 'keyExpired', 'API_KEY_INVALID']
const PERMISSION_REASONS = [
  'accessNotConfigured',
  'insufficientPermissions',
  'forbidden',
  'SERVICE_DISABLED',
  'API_KEY_SERVICE_BLOCKED',
  'API_KEY_HTTP_REFERRER_BLOCKED',
  'API_KEY_IP_ADDRESS_BLOCKED',
  'API_KEY_ANDROID_APP_BLOCKED',
  'API_KEY_IOS_APP_BLOCKED',
]

const UNAVAILABLE_PLAYLIST_REASONS: ReadonlyMap<number, readonly string[]> = new Map([
  [400, ['playlistOperationUnsupported']],
  [403, ['playlistItemsNotAccessible', 'watchHistoryNotAccessible', 'watchLaterNotAccessible']],
  [404, ['playlistNotFound']],
])

const LANGUAGE_REASONS = ['invalidLanguage', 'unsupportedLanguageCode']

/** 不正な要素だけを無視し，二種類のエラー形式から reason を重複なく集める． */
const collectReasons = (body: unknown): Set<string> => {
  const reasons = new Set<string>()
  const response = errorResponseSchema.safeParse(body)
  if (!response.success) {
    return reasons
  }

  for (const item of response.data.error.errors) {
    const parsed = reasonSchema.safeParse(item)
    if (parsed.success) {
      reasons.add(parsed.data.reason)
    }
  }

  for (const item of response.data.error.details) {
    const parsed = errorInfoSchema.safeParse(item)
    if (parsed.success) {
      reasons.add(parsed.data.reason)
    }
  }

  return reasons
}

/**
 * YouTube API の HTTP 非成功応答を，公開用の AppError へ分類する．
 *
 * @remarks
 * 優先順はサーバー障害（5xx），利用枠超過（403），頻度制限（403・429），用途別の判定．
 * 一覧では，続きのトークンの拒否を 2008，指定したリストに固有の取得不能を 3206 とする．
 * 一覧で認証情報が拒否された 401 は 3003，一般的な利用許可の拒否は 3009 とする．
 * API キーとログイン時のチャンネル照合では，認証，利用許可，言語の順に reason を判定する．
 * 判定には実際の HTTP ステータスと reason を使う．本文の code・message や reason の出現順には依存しない．
 * 応答本文・reason・原因例外は返却するエラーへコピーしない．通信・ログ出力も行わない．
 *
 * @param httpStatus - SDK 応答の HTTP ステータス．requestYoutubeApi が非 2xx を確認して渡す整数．
 * @param body - JSON 解析後の本文．取得や解析に失敗した場合は undefined を渡す．
 * @param context - 省略時は API キー．OAuth ではログイン時のチャンネル照合，または一覧要求の条件を指定する．
 * @returns 分類済みの AppError．requestYoutubeApi が失敗結果として包む．
 * @throws getter などから発生した想定外の例外をそのまま伝える．
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/errors | YouTube API の reason（quotaExceeded，invalidLanguage など）}
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/playlistItems/list#errors | 指定した再生リストの取得エラー}
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/core_errors | Google API 共通の reason（keyInvalid，accessNotConfigured など）}
 * @see {@link https://github.com/googleapis/googleapis/blob/dff1cd0c7ff8c26ff4c9f7a87cbe175fb5124d4e/google/api/error_reason.proto | ErrorInfo の reason（API_KEY_INVALID など．YouTube の実測記録ではない）}
 */
export const mapYoutubeApiError = (
  httpStatus: number,
  body: unknown,
  context: YoutubeApiRequestContext = 'api-key',
): AppError => {
  const options = { params: { httpStatus } }

  // サーバー側の障害は，本文の reason にかかわらず最優先にする．
  if (httpStatus >= 500 && httpStatus <= 599) {
    return new AppError(EN.YOUTUBE_API_ERROR, options)
  }

  const reasons = collectReasons(body)

  if (httpStatus === 403 && QUOTA_REASONS.some((reason) => reasons.has(reason))) {
    return new AppError(EN.YOUTUBE_QUOTA_EXCEEDED, options)
  }

  if (
    httpStatus === 429 ||
    (httpStatus === 403 && RATE_LIMIT_REASONS.some((reason) => reasons.has(reason)))
  ) {
    return new AppError(EN.YOUTUBE_RATE_LIMITED, options)
  }

  if (typeof context === 'object') {
    if (context.hasPageToken && httpStatus === 400 && reasons.has('invalidPageToken')) {
      return new AppError(EN.INPUT_INVALID_PLAYLIST_CURSOR)
    }

    if (
      context.method === 'playlistItems.list' &&
      UNAVAILABLE_PLAYLIST_REASONS.get(httpStatus)?.some((reason) => reasons.has(reason))
    ) {
      return new AppError(EN.PLAYLIST_UNAVAILABLE, options)
    }

    if (
      httpStatus === 403 ||
      (httpStatus === 400 && PERMISSION_REASONS.some((reason) => reasons.has(reason)))
    ) {
      return new AppError(EN.YOUTUBE_PERMISSION_ERROR, options)
    }
    return new AppError(EN.YOUTUBE_HTTP_ERROR, options)
  }

  const authError =
    context === 'channel-login' ? EN.AUTH_CHANNEL_ACCESS_DENIED : EN.YOUTUBE_AUTH_ERROR
  const permissionError =
    context === 'channel-login' ? EN.AUTH_CHANNEL_ACCESS_DENIED : EN.YOUTUBE_PERMISSION_ERROR

  if (httpStatus === 400 || httpStatus === 403) {
    if (AUTH_REASONS.some((reason) => reasons.has(reason))) {
      return new AppError(authError, options)
    }
    if (PERMISSION_REASONS.some((reason) => reasons.has(reason))) {
      return new AppError(permissionError, options)
    }
  }

  // 認証・利用許可の問題は言語を変えても解決しないので，それらの判定より後に置く．
  if (httpStatus === 400 && LANGUAGE_REASONS.some((reason) => reasons.has(reason))) {
    return new AppError(EN.YOUTUBE_LANGUAGE_REJECTED, options)
  }

  switch (httpStatus) {
    case 401:
      return new AppError(authError, options)
    case 403:
      return new AppError(permissionError, options)
    default:
      return new AppError(EN.YOUTUBE_HTTP_ERROR, options)
  }
}
