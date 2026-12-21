import type { ErrorDefinition } from '#lib/errors/createAppErrorClass'
import type { LogLevel } from '#src/logging/config'

/** Names of environment variables reported in HTTP configuration errors. */
export type HttpConfigField = 'HTTP_PORT' | 'HTTP_ALLOWED_HOSTS' | 'HTTP_ALLOWED_ORIGINS'

/**
 * Additional values accepted by each error category.
 *
 * @remarks
 * An object type makes params required.
 * A union with undefined allows the entire params property to be omitted.
 * A category typed as undefined accepts no params property.
 *
 * This map checks construction arguments at compile time.
 */
export type ErrorParams = {
  CONFIG_MISSING_API_KEY: undefined
  CONFIG_INVALID_HTTP_CONFIG: {
    readonly fieldName: HttpConfigField
  }
  INPUT_INVALID_VIDEO: undefined
  INPUT_UNSUPPORTED_PROTOCOL: undefined
  INPUT_UNSUPPORTED_HOST: undefined
  INPUT_UNSUPPORTED_URL: undefined
  INPUT_INVALID_VIDEO_ID: undefined
  INPUT_INVALID_TRANSCRIPT_CURSOR: undefined
  INPUT_INVALID_PLAYLIST: undefined
  INPUT_INVALID_PLAYLIST_CURSOR: undefined
  INPUT_INVALID_CHANNEL_REFERENCE: undefined
  INPUT_INVALID_COMMENT_CURSOR: undefined
  INPUT_INVALID_ANALYSIS_RANGE: {
    readonly durationSeconds: number
  }
  INPUT_INVALID_SEARCH_CONDITIONS: {
    /** Public guidance using argument names only. Never include input values or API responses. */
    readonly reason: string
  }
  INPUT_INVALID_SEARCH_CURSOR: undefined
  INPUT_TOO_MANY_CHANNEL_HANDLES: {
    readonly count: number
    readonly limit: number
  }
  INPUT_INVALID_SUBSCRIPTION_CURSOR: undefined
  YOUTUBE_TIMEOUT: {
    readonly timeoutMs: number
  }
  YOUTUBE_NETWORK_ERROR: undefined
  YOUTUBE_HTTP_ERROR: {
    readonly httpStatus: number
  }
  YOUTUBE_BODY_ERROR: undefined
  VIDEO_UNAVAILABLE: undefined
  // Supply diagnostic details, a known public reason, or no params.
  YOUTUBE_RESPONSE_INVALID:
    | {
        readonly details: readonly {
          readonly path: string
          readonly message: string
        }[]
        readonly reason?: never
      }
    | { readonly reason: 'unverified-playlist-privacy'; readonly details?: never }
    | undefined
  YOUTUBE_QUOTA_EXCEEDED: {
    readonly httpStatus: number
  }
  YOUTUBE_AUTH_ERROR: {
    readonly httpStatus: number
  }
  YOUTUBE_PERMISSION_ERROR: {
    readonly httpStatus: number
  }
  YOUTUBE_API_ERROR: {
    readonly httpStatus: number
  }
  YOUTUBE_RATE_LIMITED: {
    readonly httpStatus: number
  }
  YOUTUBE_LANGUAGE_REJECTED: {
    readonly httpStatus: number
  }
  YOUTUBE_COMMENTS_DISABLED: undefined
  YOUTUBE_COMMENT_TARGET_UNAVAILABLE: {
    readonly target: 'video' | 'channel' | 'parent comment' | 'comment thread' | 'reply'
  }
  TRANSCRIPT_PREPARATION_FAILED: undefined
  TRANSCRIPT_LIST_FAILED: undefined
  TRANSCRIPT_LIST_INVALID: undefined
  TRANSCRIPT_LIVE_STATUS_UNKNOWN: undefined
  TRANSCRIPT_STREAM_UNAVAILABLE: {
    readonly state: 'live' | 'upcoming'
  }
  TRANSCRIPT_ARCHIVE_PROCESSING: undefined
  TRANSCRIPT_LIST_MISSING: {
    readonly subtitleType: 'manual' | 'automatic'
  }
  TRANSCRIPT_CANDIDATES_UNRESOLVED: {
    readonly subtitleType: 'manual' | 'automatic'
  }
  TRANSCRIPT_NO_SUBTITLES: undefined
  TRANSCRIPT_WEBVTT_UNAVAILABLE: undefined
  TRANSCRIPT_DOWNLOAD_FAILED: undefined
  TRANSCRIPT_PROCESS_OUTPUT_TOO_LARGE: {
    readonly stage: 'list' | 'download'
    readonly stream: 'stdout' | 'stderr'
    readonly limitBytes: number
  }
  TRANSCRIPT_WEBVTT_TOO_LARGE: {
    readonly limitBytes: number
  }
  TRANSCRIPT_WEBVTT_INVALID: undefined
  TRANSCRIPT_PAGE_TOO_LARGE: {
    readonly limitCharacters: number
  }
  TRANSCRIPT_STORE_LIMIT_EXCEEDED: {
    readonly limitBytes: number
  }
  TRANSCRIPT_RESULT_UNAVAILABLE: undefined
  TRANSCRIPT_TIMEOUT: {
    readonly timeoutMs: number
  }
  TRANSCRIPT_NO_MATCHING_SUBTITLES: undefined
  TRANSCRIPT_LIST_INCOMPLETE: undefined
  AUTH_CONNECTION_REQUIRED: {
    readonly loginCommand: 'auth login --client-file <path>' | 'auth login'
  }
  AUTH_STORED_TOKEN_REJECTED: undefined
  AUTH_STORE_LOCKED: undefined
  AUTH_STORE_UNAVAILABLE: undefined
  AUTH_CHANNEL_UNCONFIRMED: undefined
  PLAYLIST_UNAVAILABLE: {
    readonly httpStatus: number
    readonly reason: 'access-denied' | 'not-found' | 'unsupported'
  }
  AUTH_STORE_RECORD_INVALID: {
    readonly reason: 'invalid-json' | 'invalid-state'
  }
  AUTH_LOGIN_ABORTED: undefined
  AUTH_REVOCATION_IN_PROGRESS: undefined
  AUTH_REGISTRATION_CHANGED: undefined
  AUTH_CHANNEL_TOKEN_MISMATCH: undefined
  AUTH_CLIENT_FILE_REQUIRED: undefined
  AUTH_CLIENT_FILE_UNEXPECTED: undefined
  AUTH_CLIENT_FILE_UNREADABLE: undefined
  AUTH_CLIENT_FILE_INVALID: {
    readonly reason: 'invalid-client-json' | 'invalid-client-config'
  }
  AUTH_LOGIN_REQUEST_FAILED: undefined
  AUTH_CALLBACK_LISTENER_FAILED: undefined
  AUTH_LOGIN_URL_DISPLAY_FAILED: undefined
  AUTH_CALLBACK_INVALID: {
    readonly reason: 'state-mismatch' | 'invalid-parameters' | 'early-callback'
  }
  AUTH_CONSENT_DENIED: undefined
  AUTH_CONSENT_FAILED: undefined
  AUTH_CALLBACK_TIMEOUT: undefined
  AUTH_TOKEN_EXCHANGE_FAILED: undefined
  AUTH_TOKEN_REFRESH_FAILED: undefined
  AUTH_TOKEN_TIMEOUT: undefined
  AUTH_TOKEN_RESPONSE_INVALID: undefined
  AUTH_SCOPE_NOT_GRANTED: undefined
  AUTH_REFRESH_TOKEN_REQUIRED: undefined
  AUTH_CHANNEL_ACCESS_DENIED: {
    readonly httpStatus: number
  }
  AUTH_CHANNEL_SELECTION_ABORTED: undefined
  AUTH_REVOCATION_UNCONFIRMED: {
    readonly reason: 'timeout' | 'request-failed' | 'unexpected-response'
  }
  AUTH_LOGOUT_ABORTED: undefined
  AUTH_WRITE_SCOPE_NOT_GRANTED: undefined
  LIKED_PLAYLIST_ID_UNAVAILABLE: undefined
  PUBLIC_CHANNEL_UNAVAILABLE: {
    readonly reason:
      | 'Channel not found. Check the channel ID, handle, or URL'
      | 'The requested channel is closed'
      | 'The requested channel is suspended'
  }
  AUTH_COMMENT_READ_SCOPE_NOT_GRANTED: undefined
  AUTH_EXPECTED_CHANNEL_MISMATCH: undefined
  PLAYLIST_VIDEO_REJECTED: {
    readonly reason:
      'video not found' | 'already in this playlist' | 'already in another series playlist'
  }
  PLAYLIST_TARGET_UNAVAILABLE: undefined
  PLAYLIST_CREATION_REJECTED: {
    readonly reason:
      'title required' | 'invalid playlist details' | 'channel playlist limit reached'
  }
  PLAYLIST_WRITE_UNCONFIRMED: {
    readonly target: 'your playlists' | 'the target playlist' | 'the moved playlist item'
  }
  PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE: {
    readonly reason:
      | 'This reserved playlist cannot be managed with this tool'
      | 'The playlist was not found among those owned by the selected channel'
      | 'YouTube does not support this operation on the playlist'
      | 'YouTube denied access to the playlist items'
      | 'YouTube denied this operation on the playlist'
      | 'YouTube did not return the playlist when its current settings were requested'
      | 'YouTube could not find the playlist when the update was requested'
      | 'YouTube could not find the playlist when deletion was requested'
  }
  PLAYLIST_ITEM_NOT_FOUND_AT_DELETION: undefined
  PLAYLIST_UPDATE_REJECTED: {
    readonly reason: 'YouTube requires a playlist title' | 'YouTube rejected the playlist details'
  }
  PLAYLIST_UPDATE_CONFLICT: undefined
  PLAYLIST_UPDATE_INPUT_INCOMPLETE: {
    readonly reason:
      'originalLanguageRequired' | 'translationTitleRequired' | 'originalTitleRequired'
  }
  PLAYLIST_ITEM_MOVE_REJECTED: {
    readonly reason: 'manualSortRequired' | 'invalidPlaylistItemPosition' | 'playlistItemNotFound'
  }
  PLAYLIST_ITEM_MOVE_TARGET_INVALID:
    | { readonly reason: 'positionOutOfRange'; readonly itemCount: number }
    | { readonly reason: 'notFound' | 'differentPlaylist'; readonly itemCount?: never }
  GEMINI_NOT_CONFIGURED: undefined
  GEMINI_AUTH_ERROR: undefined
  GEMINI_QUOTA_EXCEEDED: undefined
  GEMINI_RATE_LIMITED: undefined
  GEMINI_VIDEO_REJECTED: undefined
  GEMINI_REQUEST_REJECTED: undefined
  GEMINI_TIMEOUT: {
    readonly timeoutMs: number
  }
  GEMINI_NETWORK_ERROR: undefined
  GEMINI_API_ERROR: undefined
  GEMINI_RESPONSE_INVALID: undefined
  VIDEO_DURATION_UNAVAILABLE: undefined
  COMMENT_TARGET_MISMATCH: {
    readonly reason:
      | 'Check that threadId belongs to the specified video'
      | 'Use the top-level comment of this thread as parentCommentId'
      | 'Check that commentId is the top-level comment of this thread'
      | 'Check that commentId is a reply to the top-level comment of this thread'
  }
  COMMENT_NOT_OWNED: undefined
  COMMENT_AUTHOR_UNKNOWN: undefined
  COMMENT_REPLY_DISABLED: undefined
  COMMENT_ATTACHMENT_EDIT_UNSUPPORTED: undefined
  COMMENT_WRITE_UNCONFIRMED: {
    readonly operation: 'post' | 'reply' | 'update' | 'delete'
    readonly reason:
      | 'connection lost'
      | 'deadline exceeded'
      | 'upstream failure'
      | 'unexpected response'
      | 'unreadable response'
      | 'missing identifier'
      | 'target mismatch'
      | 'missing original text'
      | 'different original text'
  }
  COMMENT_WRITE_REJECTED: {
    readonly reason:
      | 'commentTextRequired'
      | 'commentTextTooLong'
      | 'channelOrVideoIdMissing'
      | 'parentIdMissing'
      | 'invalidCommentMetadata'
      | 'replyNotSupported'
      | 'updateNotSupported'
      | 'processingFailure'
      | 'deletionFailed'
  }
  UNEXPECTED_ERROR: undefined
  MCP_RUNTIME_ERROR: undefined
  HTTP_SERVER_ERROR: undefined
}

/**
 * Public error number, recommended severity, and message template for each failure.
 *
 * @remarks
 * AppError reads these definitions to set its code, level, and public message.
 * Add new categories here so they share the same constructor.
 * Named placeholders are filled from AppError.params.
 * The recommended level is metadata. Logging takes place at the call site.
 * Numeric codes are provisional until v1.0.0.
 *
 * Each level selects the severity appropriate to that failure.
 * The available levels are defined in LOG_LEVELS.
 *
 * The satisfies check ensures the category names match ErrorParams
 * and verifies the level of every category against LogLevel.
 * Removing an active level from LOG_LEVELS makes its definitions fail type checking.
 *
 * The const assertion preserves the literal names, codes, levels, and messages.
 * ErrorName is derived from the keys of these definitions.
 *
 * The type-only LogLevel import allows this module to load independently
 * of logger construction and destination initialization.
 */
export const errorConfigs = {
  CONFIG_MISSING_API_KEY: {
    code: 1001,
    level: 'error',
    message: 'The YOUTUBE_API_KEY environment variable is required.',
  },
  CONFIG_INVALID_HTTP_CONFIG: {
    code: 1002,
    level: 'error',
    message: 'Invalid HTTP server configuration.',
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
    message:
      'Unsupported video URL host. Use youtube.com (bare, www, m, or music), ' +
      'youtu.be (bare or www), or youtube-nocookie.com (bare or www).',
  },
  INPUT_UNSUPPORTED_URL: {
    code: 2004,
    level: 'info',
    message:
      'Unsupported YouTube URL format. Use /watch?v=ID, /shorts/ID, /live/ID, ' +
      '/embed/ID, or /v/ID on youtube.com, www.youtube.com, or m.youtube.com; ' +
      '/watch?v=ID on music.youtube.com; /ID on youtu.be; ' +
      'or /embed/ID on youtube-nocookie.com. ' +
      'The www variants of the last two hosts are also supported. ' +
      'Playlist and channel-based embed URLs are not supported.',
  },
  INPUT_INVALID_VIDEO_ID: {
    code: 2005,
    level: 'info',
    message: 'The video ID must contain exactly 11 ASCII letters, digits, hyphens, or underscores.',
  },
  INPUT_INVALID_TRANSCRIPT_CURSOR: {
    code: 2006,
    level: 'info',
    message:
      'Invalid transcript cursor. Use the nextCursor from a previous page or start again with video.',
  },
  INPUT_INVALID_PLAYLIST: {
    code: 2007,
    level: 'info',
    message:
      'Pass a YouTube playlist ID or a playlist page URL such as https://www.youtube.com/playlist?list=ID.',
  },
  INPUT_INVALID_PLAYLIST_CURSOR: {
    code: 2008,
    level: 'info',
    message:
      'Invalid playlist cursor. Check the selected channel and restart this tool with its first-page arguments.',
  },
  INPUT_INVALID_CHANNEL_REFERENCE: {
    code: 2009,
    level: 'info',
    message: 'Pass a YouTube channel ID, an @handle, or a YouTube channel URL.',
  },
  INPUT_INVALID_COMMENT_CURSOR: {
    code: 2010,
    level: 'info',
    message:
      'Invalid comment cursor. Check the selected channel and restart this tool with its first-page arguments.',
  },
  INPUT_INVALID_ANALYSIS_RANGE: {
    code: 2011,
    level: 'info',
    message:
      'Invalid analysis range for a video of {durationSeconds} seconds. ' +
      'startSeconds must be less than {durationSeconds}, and endSeconds must be greater than startSeconds.',
  },
  INPUT_INVALID_SEARCH_CONDITIONS: {
    code: 2014,
    level: 'info',
    message: 'Invalid search conditions. {reason}',
  },
  INPUT_INVALID_SEARCH_CURSOR: {
    code: 2015,
    level: 'info',
    message:
      'Invalid search cursor. Use the nextCursor from the previous page or restart the search with the original conditions.',
  },
  INPUT_TOO_MANY_CHANNEL_HANDLES: {
    code: 2016,
    level: 'info',
    message:
      'Received {count} distinct channel handles. Split the request into groups of at most {limit} distinct handles each.',
  },
  INPUT_INVALID_SUBSCRIPTION_CURSOR: {
    code: 2017,
    level: 'info',
    message:
      'Invalid subscription cursor. Check the selected channel and restart list-my-subscriptions with its first-page arguments.',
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
    // get-video-info reports a missing video as a null result. analyze-video returns this error.
    code: 3005,
    level: 'info',
    message: 'The YouTube API returned no information for the requested video.',
  },
  YOUTUBE_RESPONSE_INVALID: {
    code: 3006,
    level: 'error',
    message: 'Invalid YouTube API response.',
    /**
     * Selects the public message when a playlist in a channel listing has unknown visibility.
     *
     * @param params - Diagnostic details, a known public reason, or an empty object.
     * @returns The fixed privacy message for that reason, or undefined to use the default template.
     */
    selectMessage: (params) =>
      Object.hasOwn(params, 'reason') && params.reason === 'unverified-playlist-privacy'
        ? 'Could not verify the privacy status of a playlist.'
        : undefined,
  },
  YOUTUBE_QUOTA_EXCEEDED: {
    code: 3007,
    level: 'warn',
    message: 'The YouTube API quota has been exceeded.',
  },
  YOUTUBE_AUTH_ERROR: {
    code: 3008,
    level: 'error',
    message: 'YouTube API authentication failed. Check the server API key.',
  },
  YOUTUBE_PERMISSION_ERROR: {
    code: 3009,
    level: 'error',
    message:
      'Access to the YouTube API was denied. Check the server API configuration and permissions.',
  },
  YOUTUBE_API_ERROR: {
    code: 3010,
    level: 'warn',
    message: 'The YouTube API returned a server error (HTTP {httpStatus}).',
  },
  YOUTUBE_RATE_LIMITED: {
    code: 3011,
    level: 'warn',
    message: 'The YouTube API request rate limit has been exceeded.',
  },
  YOUTUBE_LANGUAGE_REJECTED: {
    code: 3012,
    level: 'info',
    message: 'YouTube rejected the requested language. Use another language code or omit language.',
  },
  YOUTUBE_COMMENTS_DISABLED: {
    code: 3013,
    level: 'info',
    message: 'Comments are disabled for the requested target.',
  },
  YOUTUBE_COMMENT_TARGET_UNAVAILABLE: {
    code: 3014,
    level: 'info',
    message:
      'YouTube could not retrieve the requested {target}. Check the ID and whether the selected channel can access it.',
  },
  TRANSCRIPT_PREPARATION_FAILED: {
    code: 3101,
    level: 'error',
    message: 'The server could not prepare yt-dlp for subtitle retrieval.',
  },
  TRANSCRIPT_LIST_FAILED: {
    code: 3102,
    level: 'warn',
    message: 'Failed to retrieve the subtitle list.',
  },
  TRANSCRIPT_LIST_INVALID: {
    code: 3103,
    level: 'error',
    message: 'yt-dlp returned invalid subtitle list data for the requested video.',
  },
  TRANSCRIPT_LIVE_STATUS_UNKNOWN: {
    code: 3104,
    level: 'warn',
    message: 'Could not determine the live status of the video.',
  },
  TRANSCRIPT_STREAM_UNAVAILABLE: {
    code: 3105,
    level: 'info',
    message: 'Transcripts are unavailable while the stream is {state}.',
  },
  TRANSCRIPT_ARCHIVE_PROCESSING: {
    code: 3106,
    level: 'info',
    message: 'The recording is still being processed. Try again later.',
  },
  TRANSCRIPT_LIST_MISSING: {
    code: 3107,
    level: 'warn',
    message: 'The {subtitleType} subtitle list is missing.',
  },
  TRANSCRIPT_CANDIDATES_UNRESOLVED: {
    code: 3108,
    level: 'warn',
    message: 'Could not determine which subtitles in the {subtitleType} list are eligible.',
  },
  TRANSCRIPT_NO_SUBTITLES: {
    code: 3109,
    level: 'info',
    message: 'No eligible subtitles are available for this video.',
  },
  TRANSCRIPT_WEBVTT_UNAVAILABLE: {
    code: 3110,
    level: 'warn',
    message: 'The selected subtitle has no downloadable WebVTT format.',
  },
  TRANSCRIPT_DOWNLOAD_FAILED: {
    code: 3111,
    level: 'warn',
    message: 'Failed to retrieve the selected subtitle.',
  },
  TRANSCRIPT_PROCESS_OUTPUT_TOO_LARGE: {
    code: 3112,
    level: 'warn',
    message: 'The subtitle {stage} command exceeded its {stream} limit of {limitBytes} bytes.',
  },
  TRANSCRIPT_WEBVTT_TOO_LARGE: {
    code: 3113,
    level: 'warn',
    message: 'The WebVTT subtitle exceeds the input limit of {limitBytes} bytes.',
  },
  TRANSCRIPT_WEBVTT_INVALID: {
    code: 3114,
    level: 'warn',
    message: 'The selected subtitle is not a valid WebVTT document.',
  },
  TRANSCRIPT_PAGE_TOO_LARGE: {
    code: 3115,
    level: 'warn',
    message:
      'Cannot build a transcript page within the response limit of {limitCharacters} characters.',
  },
  TRANSCRIPT_STORE_LIMIT_EXCEEDED: {
    code: 3116,
    level: 'warn',
    message: 'The transcript exceeds the storage limit of {limitBytes} bytes for a single result.',
  },
  TRANSCRIPT_RESULT_UNAVAILABLE: {
    code: 3117,
    level: 'info',
    message: 'The saved transcript is unavailable. Start a new request with video.',
  },
  TRANSCRIPT_TIMEOUT: {
    code: 3118,
    level: 'warn',
    message: 'The transcript request timed out after {timeoutMs} ms.',
  },
  TRANSCRIPT_NO_MATCHING_SUBTITLES: {
    code: 3119,
    level: 'info',
    message: 'No downloadable subtitles match the requested criteria.',
  },
  TRANSCRIPT_LIST_INCOMPLETE: {
    code: 3120,
    level: 'warn',
    message: 'The subtitle list is incomplete. Some languages could not be retrieved.',
  },
  AUTH_CONNECTION_REQUIRED: {
    code: 3201,
    level: 'info',
    message: 'Google connection required. Run youtube-mcp-server {loginCommand}.',
  },
  AUTH_STORED_TOKEN_REJECTED: {
    code: 3202,
    level: 'warn',
    message:
      'Google rejected the saved refresh token. Run youtube-mcp-server auth login to reauthorize the affected channel.',
  },
  AUTH_STORE_LOCKED: {
    code: 3203,
    level: 'warn',
    message: 'The credential store is locked. Unlock it and try again.',
  },
  AUTH_STORE_UNAVAILABLE: {
    code: 3204,
    level: 'error',
    message:
      'Cannot access the credential store. Check that secure storage is available and configured.',
  },
  AUTH_CHANNEL_UNCONFIRMED: {
    code: 3205,
    level: 'warn',
    message:
      'Could not identify a single YouTube channel for this authorization. Restart login and confirm the intended channel.',
  },
  PLAYLIST_UNAVAILABLE: {
    code: 3206,
    level: 'info',
    message:
      'The requested playlist is unavailable. Check the playlist ID or URL and the selected YouTube channel.',
  },
  AUTH_STORE_RECORD_INVALID: {
    code: 3207,
    level: 'error',
    message:
      'Invalid Google connection record. Check the server version. If the problem persists, report the error code.',
  },
  AUTH_LOGIN_ABORTED: {
    code: 3208,
    level: 'info',
    message: 'Google login was interrupted. Restart login to try again.',
  },
  AUTH_REVOCATION_IN_PROGRESS: {
    code: 3209,
    level: 'warn',
    message: 'Google disconnection is in progress. Finish auth logout, then run auth login.',
  },
  AUTH_REGISTRATION_CHANGED: {
    code: 3210,
    level: 'warn',
    message:
      'Channel registrations changed. Wait for other changes to finish and retry the command.',
  },
  AUTH_CHANNEL_TOKEN_MISMATCH: {
    code: 3211,
    level: 'warn',
    message:
      'The credential does not match the channel registration. Restart login and confirm the intended channel.',
  },
  AUTH_CLIENT_FILE_REQUIRED: {
    code: 3212,
    level: 'info',
    message:
      'First-time Google login requires --client-file <path>. Specify the desktop app JSON file.',
  },
  AUTH_CLIENT_FILE_UNEXPECTED: {
    code: 3213,
    level: 'info',
    message: 'Google client settings are already saved. Run login again without --client-file.',
  },
  AUTH_CLIENT_FILE_UNREADABLE: {
    code: 3214,
    level: 'warn',
    message: 'Cannot read the Google client file. Check the file path and read permissions.',
  },
  AUTH_CLIENT_FILE_INVALID: {
    code: 3215,
    level: 'warn',
    message:
      'Invalid Google client file. Use the JSON file for a desktop app OAuth client and try again.',
  },
  AUTH_LOGIN_REQUEST_FAILED: {
    code: 3216,
    level: 'error',
    message:
      'Could not prepare the Google login request. Restart login. If the problem persists, report the error code.',
  },
  AUTH_CALLBACK_LISTENER_FAILED: {
    code: 3217,
    level: 'error',
    message:
      'The local login listener failed. Check that loopback connections are available and restart login.',
  },
  AUTH_LOGIN_URL_DISPLAY_FAILED: {
    code: 3218,
    level: 'error',
    message: 'Could not display the Google consent URL. Check terminal output and restart login.',
  },
  AUTH_CALLBACK_INVALID: {
    code: 3219,
    level: 'warn',
    message: 'Invalid Google login callback. Restart login and use the new consent URL.',
  },
  AUTH_CONSENT_DENIED: {
    code: 3220,
    level: 'info',
    message: 'Google did not grant access. Restart login if you want to authorize access.',
  },
  AUTH_CONSENT_FAILED: {
    code: 3221,
    level: 'warn',
    message:
      'Google could not complete authorization. Restart login. If the problem persists, check the OAuth client settings.',
  },
  AUTH_CALLBACK_TIMEOUT: {
    code: 3222,
    level: 'warn',
    message:
      'Timed out waiting for the Google login callback. Restart login and complete consent in the browser.',
  },
  AUTH_TOKEN_EXCHANGE_FAILED: {
    code: 3223,
    level: 'warn',
    message:
      'Could not exchange the Google authorization code. Restart login to obtain a new code.',
  },
  AUTH_TOKEN_REFRESH_FAILED: {
    code: 3224,
    level: 'warn',
    message: 'Could not verify the saved Google credential. Check the connection and try again.',
  },
  AUTH_TOKEN_TIMEOUT: {
    code: 3225,
    level: 'warn',
    message: 'The Google token request timed out. Check the connection and try again.',
  },
  AUTH_TOKEN_RESPONSE_INVALID: {
    code: 3226,
    level: 'error',
    message:
      'Google returned an unusable token response. Try again. If the problem persists, report the error code.',
  },
  AUTH_SCOPE_NOT_GRANTED: {
    code: 3227,
    level: 'warn',
    message:
      'YouTube read access was not granted. Restart login and approve the requested YouTube access.',
  },
  AUTH_REFRESH_TOKEN_REQUIRED: {
    code: 3228,
    level: 'warn',
    message:
      'No refresh token is available for this channel. Restart login and approve access for the intended channel.',
  },
  AUTH_CHANNEL_ACCESS_DENIED: {
    code: 3229,
    level: 'warn',
    message:
      'YouTube denied access to channel information (HTTP {httpStatus}). Check the selected account and the YouTube API settings for the OAuth app, then restart login.',
  },
  AUTH_CHANNEL_SELECTION_ABORTED: {
    code: 3230,
    level: 'info',
    message: 'Channel selection was interrupted. Run auth use again to choose a channel.',
  },
  AUTH_REVOCATION_UNCONFIRMED: {
    code: 3231,
    level: 'warn',
    message:
      'Could not confirm Google token revocation ({reason}). Run youtube-mcp-server auth logout again.',
  },
  AUTH_LOGOUT_ABORTED: {
    code: 3232,
    level: 'info',
    message: 'Google logout was interrupted. Run youtube-mcp-server auth logout again.',
  },
  AUTH_WRITE_SCOPE_NOT_GRANTED: {
    code: 3233,
    level: 'warn',
    message:
      'YouTube write access was not granted. Run youtube-mcp-server auth login and grant write access for the selected channel.',
  },
  LIKED_PLAYLIST_ID_UNAVAILABLE: {
    code: 3234,
    level: 'info',
    message:
      'The YouTube API did not provide a Liked videos playlist ID for the selected channel. Check Liked videos on YouTube.',
  },
  PUBLIC_CHANNEL_UNAVAILABLE: {
    code: 3235,
    level: 'info',
    message: '{reason}.',
  },
  AUTH_COMMENT_READ_SCOPE_NOT_GRANTED: {
    code: 3236,
    level: 'warn',
    message:
      'Reading YouTube comments requires the youtube.force-ssl scope. Run youtube-mcp-server auth login and grant the requested access for the selected channel.',
  },
  AUTH_EXPECTED_CHANNEL_MISMATCH: {
    code: 3237,
    level: 'info',
    message:
      'The selected channel differs from expectedActiveChannelId. Check list-connected-channels and confirm the intended channel before trying again.',
  },
  PLAYLIST_VIDEO_REJECTED: {
    code: 3301,
    level: 'info',
    message: 'YouTube rejected this video ({reason}). Check the video before adding it again.',
  },
  PLAYLIST_TARGET_UNAVAILABLE: {
    code: 3302,
    level: 'info',
    message: 'Cannot add videos to this playlist. Check its ID, owner, access, and capacity.',
  },
  PLAYLIST_CREATION_REJECTED: {
    code: 3303,
    level: 'info',
    message:
      'YouTube rejected playlist creation ({reason}). Check the playlist details and channel limits.',
  },
  PLAYLIST_WRITE_UNCONFIRMED: {
    code: 3304,
    level: 'warn',
    message:
      'The write may have taken effect. Check {target} on YouTube before deciding whether to try again.',
    /**
     * Directs an unconfirmed move to the position of the same playlist item.
     *
     * @param params - Target of the unconfirmed write.
     * @returns The move-specific guidance, or undefined to use the default write message.
     */
    selectMessage: (params) =>
      params.target === 'the moved playlist item'
        ? 'The move may have taken effect. Use list-playlist-items to check the current position of the same playlistItemId before deciding whether to try again.'
        : undefined,
  },
  PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE: {
    code: 3305,
    level: 'info',
    message: '{reason}. Check the channel and playlist ID.',
  },
  PLAYLIST_ITEM_NOT_FOUND_AT_DELETION: {
    code: 3306,
    level: 'info',
    message: 'Playlist item not found at deletion time.',
  },
  PLAYLIST_UPDATE_REJECTED: {
    code: 3307,
    level: 'info',
    message: '{reason}. Check the title and description before editing again.',
  },
  PLAYLIST_UPDATE_CONFLICT: {
    code: 3308,
    level: 'info',
    message:
      'The playlist changed before this update. Check its current settings before editing it again.',
  },
  PLAYLIST_UPDATE_INPUT_INCOMPLETE: {
    code: 3309,
    level: 'info',
    message: 'The playlist update needs additional input.',
    /**
     * Selects the missing input to request before sending the playlist update.
     *
     * @param params - Reason returned while preparing the playlist text.
     * @returns The correction for that reason, or undefined to use the default message.
     */
    selectMessage: (params) => {
      switch (params.reason) {
        case 'originalLanguageRequired':
          return 'Specify originalLanguage before adding a translation to this playlist.'
        case 'translationTitleRequired':
          return 'Specify title when adding a translation in a new language.'
        case 'originalTitleRequired':
          return 'Supply a title with at least one non-whitespace character for the new original language. Omit targetLanguage or set it to originalLanguage.'
        default:
          return undefined
      }
    },
  },
  PLAYLIST_ITEM_MOVE_REJECTED: {
    code: 3310,
    level: 'info',
    message: 'YouTube rejected the playlist item move.',
    /**
     * Selects guidance for a confirmed rejection of a playlist item move.
     *
     * @param params - Recognized reason for the rejected move.
     * @returns Guidance for that reason, or undefined to use the default rejection message.
     */
    selectMessage: (params) => {
      switch (params.reason) {
        case 'manualSortRequired':
          return 'YouTube requires manual ordering for this move. Set the playlist to manual order on YouTube before moving the item.'
        case 'invalidPlaylistItemPosition':
          return 'YouTube rejected the requested position. Use list-playlist-items to check the current playlist order and choose a valid position.'
        case 'playlistItemNotFound':
          return 'YouTube could not find the playlist item when the move was requested. Use list-playlist-items to check the playlistItemId.'
        default:
          return undefined
      }
    },
  },
  PLAYLIST_ITEM_MOVE_TARGET_INVALID: {
    code: 3311,
    level: 'info',
    message: 'Check the playlist item and its destination before moving it.',
    /**
     * Selects guidance for an invalid move target before the update is sent.
     *
     * @param params - Lookup outcome, or the item count from the ownership check.
     * @returns Guidance for the detected condition, or undefined to use the default message.
     */
    selectMessage: (params) => {
      switch (params.reason) {
        case 'positionOutOfRange':
          return params.itemCount === 0
            ? 'The playlist is empty. There is no item to move.'
            : 'Choose a playlistPosition from 1 to {itemCount}.'
        case 'notFound':
          return 'The playlist item was not found. Use list-playlist-items to check the playlistItemId.'
        case 'differentPlaylist':
          return 'The item belongs to a different playlist. Use list-playlist-items on the target playlist to choose a playlistItemId.'
        default:
          return undefined
      }
    },
  },
  GEMINI_NOT_CONFIGURED: {
    code: 3401,
    level: 'info',
    message:
      'Video analysis requires a Gemini API key. Set YOUTUBE_MCP_GEMINI_API_KEY for the server and restart it.',
  },
  GEMINI_AUTH_ERROR: {
    code: 3402,
    level: 'error',
    message:
      'Gemini API authentication failed. Check YOUTUBE_MCP_GEMINI_API_KEY, and create a new key if the current one is invalid or blocked.',
  },
  GEMINI_QUOTA_EXCEEDED: {
    code: 3403,
    level: 'warn',
    message:
      'The Gemini API usage limit or prepaid balance has been reached. Check the limits and billing status of the Google project that owns the API key.',
  },
  GEMINI_RATE_LIMITED: {
    code: 3404,
    level: 'warn',
    message:
      'The Gemini API request limit has been exceeded. Wait before trying again. ' +
      'A daily limit can take several hours to reset.',
  },
  GEMINI_VIDEO_REJECTED: {
    code: 3405,
    level: 'info',
    message:
      'Gemini could not use this video. Gemini accepts only public YouTube videos and may reject unlisted, private, members-only, or live videos. ' +
      'If every video fails with this error, check the API key and the billing status of its Google project.',
  },
  GEMINI_REQUEST_REJECTED: {
    code: 3406,
    level: 'error',
    message:
      'Gemini rejected the analysis request. ' +
      'If the range starts in the last few seconds of the video, start earlier: the video can end before the length that YouTube reports. ' +
      'Otherwise, check that YOUTUBE_MCP_GEMINI_MODEL names an available model that accepts video, or unset it to use the default model. ' +
      'The same request will fail again without changes.',
  },
  GEMINI_TIMEOUT: {
    code: 3407,
    level: 'warn',
    message:
      'The video analysis timed out after {timeoutMs} ms. Gemini may still charge for the request. ' +
      'Narrow the range or lower fps or mediaResolution before trying again.',
  },
  GEMINI_NETWORK_ERROR: {
    code: 3408,
    level: 'warn',
    message: 'Failed to complete the Gemini API request. Try again later.',
  },
  GEMINI_API_ERROR: {
    code: 3409,
    level: 'warn',
    message: 'The Gemini API did not complete the analysis. Try again later.',
  },
  GEMINI_RESPONSE_INVALID: {
    code: 3410,
    level: 'error',
    message: 'Gemini returned a response in an unexpected format. Try again.',
  },
  VIDEO_DURATION_UNAVAILABLE: {
    // Returned before calling Gemini because the analysis range cannot be resolved without a length.
    code: 3411,
    level: 'info',
    message:
      'YouTube did not report the length of this video, so the analysis range cannot be determined. ' +
      'For a live or upcoming stream, try again after it ends and YouTube reports its length.',
  },
  COMMENT_TARGET_MISMATCH: {
    code: 3601,
    level: 'info',
    message: '{reason}.',
  },
  COMMENT_NOT_OWNED: {
    code: 3602,
    level: 'info',
    message: 'You can edit or delete only comments posted by the selected channel.',
  },
  COMMENT_AUTHOR_UNKNOWN: {
    code: 3603,
    level: 'info',
    message: 'Could not verify the author of this comment. Check the comment on YouTube.',
  },
  COMMENT_REPLY_DISABLED: {
    code: 3604,
    level: 'info',
    message: 'The selected channel cannot reply to this top-level comment.',
  },
  COMMENT_ATTACHMENT_EDIT_UNSUPPORTED: {
    code: 3605,
    level: 'info',
    message: 'Comments with an image or GIF cannot be edited with this tool.',
  },
  COMMENT_WRITE_UNCONFIRMED: {
    code: 3606,
    level: 'warn',
    message:
      'Could not confirm the "{operation}" request ({reason}). It may have taken effect. Check YouTube before trying again.',
  },
  COMMENT_WRITE_REJECTED: {
    code: 3607,
    level: 'info',
    message: 'YouTube rejected the comment request.',
    /**
     * Describe only the reason established by the method and HTTP response.
     *
     * @param params - Recognized reason for the comment rejection.
     * @returns Public guidance for that reason, or undefined for the default rejection message.
     */
    selectMessage: (params) => {
      switch (params.reason) {
        case 'commentTextRequired':
          return 'YouTube requires nonempty comment text.'
        case 'commentTextTooLong':
          return 'YouTube rejected the comment because it was too long. Shorten the text.'
        case 'channelOrVideoIdMissing':
          return 'YouTube requires a video ID to post this comment. Check the target video.'
        case 'parentIdMissing':
          return 'YouTube requires a parent comment ID for this reply. Check parentCommentId.'
        case 'invalidCommentMetadata':
          return 'YouTube rejected the comment update. Check the comment ID and the new text.'
        case 'replyNotSupported':
          return 'YouTube did not allow this reply. Check whether the selected channel can reply to the parent comment.'
        case 'updateNotSupported':
          return 'YouTube does not support this edit. Check whether the comment can still be edited.'
        case 'processingFailure':
          return 'YouTube could not process the comment request. Check the target and text.'
        case 'deletionFailed':
          return 'YouTube could not process the deletion. Check the comment ID and selected channel.'
        default:
          return undefined
      }
    },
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
  HTTP_SERVER_ERROR: {
    code: 9003,
    level: 'error',
    message: 'An HTTP server error occurred.',
  },
} as const satisfies Record<keyof ErrorParams, ErrorDefinition<LogLevel>>

/**
 * Error category constants for use when moving or renaming definitions.
 */
export const ERROR_NAMES = Object.fromEntries(
  Object.keys(errorConfigs).map((name) => [name, name]),
) as {
  readonly [K in keyof typeof errorConfigs]: K
}

/** Category that selects a public error code, recommended log level, and message template. */
export type ErrorName = keyof typeof errorConfigs
