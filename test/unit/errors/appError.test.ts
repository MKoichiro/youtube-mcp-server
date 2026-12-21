import { describe, expect, it } from 'vitest'

import { errorConfigs } from '#src/errors/errorConfigs'
import { AppError, type AppErrorArgs } from '#src/errors/index'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { appErrorSuite } from '#test/cases/unit/errors/appError'

const cases = appErrorSuite.cases

describe('AppError', () => {
  // Keep the original exception and diagnostics available while excluding secrets from the public message.
  it(caseTitle(cases.nativeCause), () => {
    const cause = new Error('private response body and API key')
    const causeStack = cause.stack
    const error = new AppError('YOUTUBE_BODY_ERROR', { cause })

    expect(error).toBeInstanceOf(Error)
    expect(error).toBeInstanceOf(AppError)
    expect(error.cause).toBe(cause)
    expect(cause.message).toBe('private response body and API key')
    expect(cause.stack).toBe(causeStack)
    expect(error.message).toBe('Failed to read the YouTube API response body or parse it as JSON.')
    expect(error.code).toBe(3004)
    expect(error.message).not.toContain(cause.message)
  })

  // Retain non-Error throws and distinguish null and explicit undefined from an omitted cause.
  it.each(
    caseRows(cases.nonErrorCause, {
      string: 'private thrown text',
      number: 42,
      boolean: false,
      null: null,
      undefined: undefined,
    }),
  )('$name', ({ data: cause }) => {
    const error = new AppError('UNEXPECTED_ERROR', { cause })

    expect(Object.hasOwn(error, 'cause')).toBe(true)
    expect(error.cause).toBe(cause)
    expect(error.message).toBe('An unexpected error occurred while processing the request.')
    expect(error.code).toBe(9001)
  })

  // Retain the params object so unused message arguments are still available to logging.
  it(caseTitle(cases.formattedParameters), () => {
    const params = { httpStatus: 403, retryAfterMs: 500 }
    const error = new AppError('YOUTUBE_HTTP_ERROR', { params })

    expect(error.params).toBe(params)
    expect(error.code).toBe(3003)
    expect(error.level).toBe('warn')
    expect(error.message).toBe('YouTube API returned HTTP 403.')
  })

  // Keep the creation site visible in the first stack frame above AppError internals.
  it(caseTitle(cases.constructionSite), () => {
    /**
     * Creates an application error at a known stack location.
     *
     * @returns A new invalid-response error for the stack assertions.
     */
    const detectFailure = (): AppError => new AppError('YOUTUBE_RESPONSE_INVALID')
    const error = detectFailure()

    expect(error.stack?.split('\n')[1]).toContain('detectFailure')
    expect(error.stack).not.toContain('at new AppError')
  })

  // Expose only the configured duration in the timeout message and omit the cancellation URL.
  it(caseTitle(cases.timeoutCause), () => {
    const cause = new DOMException('private request URL', 'TimeoutError')
    const error = new AppError('YOUTUBE_TIMEOUT', { params: { timeoutMs: 10_000 }, cause })

    expect(error.cause).toBe(cause)
    expect(error.message).toBe('YouTube API request timed out after 10000 ms.')
    expect(error.code).toBe(3001)
  })

  // Omit the cause key when absent and allocate separate empty params objects per instance.
  it(caseTitle(cases.independentDefaults), () => {
    const first = new AppError('INPUT_INVALID_VIDEO')
    const second = new AppError('INPUT_INVALID_VIDEO')

    expect(first.params).toEqual({})
    expect(first.params).not.toBe(second.params)
    expect(Object.hasOwn(first, 'cause')).toBe(false)
    expect(first.cause).toBeUndefined()
  })

  // Retain the params reference and keep the public message as rendered at construction.
  it(caseTitle(cases.fixedMessage), () => {
    const params = { httpStatus: 403 }
    const error = new AppError('YOUTUBE_HTTP_ERROR', { params })
    params.httpStatus = 503

    expect(error.params).toBe(params)
    expect(error.params.httpStatus).toBe(503)
    expect(error.message).toBe('YouTube API returned HTTP 403.')
  })

  // Preserve structured validation details separately from the fixed public message.
  it(caseTitle(cases.structuredDetails), () => {
    const params = {
      details: [{ path: '$.items.0.snippet.title', message: 'Expected a string or null' }],
    }
    const error = new AppError('YOUTUBE_RESPONSE_INVALID', { params })

    expect(error.message).toBe('Invalid YouTube API response.')
    expect(error.params).toBe(params)
    expect(error.params.details).toBe(params.details)
  })

  // Omitting optional diagnostics must preserve the category and public text.
  it(caseTitle(cases.optionalDetails), () => {
    const error = new AppError('YOUTUBE_RESPONSE_INVALID')

    expect(error.name).toBe('YOUTUBE_RESPONSE_INVALID')
    expect(error.message).toBe('Invalid YouTube API response.')
    expect(error.params).toEqual({})
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it(caseTitle(cases.unverifiedPlaylistPrivacy), () => {
    const params = { reason: 'unverified-playlist-privacy' } as const
    const error = new AppError('YOUTUBE_RESPONSE_INVALID', { params })

    expect(error.name).toBe('YOUTUBE_RESPONSE_INVALID')
    expect(error.code).toBe(3006)
    expect(error.level).toBe('error')
    expect(error.message).toBe('Could not verify the privacy status of a playlist.')
    expect(error.params).toBe(params)
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it(caseTitle(cases.inheritedPrivacyReason), () => {
    const params = { details: [] }
    Object.setPrototypeOf(params, { reason: 'unverified-playlist-privacy' })
    const error = new AppError('YOUTUBE_RESPONSE_INVALID', { params })

    expect(error.message).toBe('Invalid YouTube API response.')
    expect(error.params).toBe(params)
  })

  // Provide only the setting name and omit its value from public text and diagnostics.
  it.each(
    caseRows(cases.httpConfigurationFields, {
      port: 'HTTP_PORT',
      hosts: 'HTTP_ALLOWED_HOSTS',
      origins: 'HTTP_ALLOWED_ORIGINS',
    } as const),
  )('$name', ({ data: fieldName }) => {
    const error = new AppError('CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName } })

    expect(error.name).toBe('CONFIG_INVALID_HTTP_CONFIG')
    expect(error.code).toBe(1002)
    expect(error.level).toBe('error')
    expect(error.message).toBe('Invalid HTTP server configuration.')
    expect(error.params).toEqual({ fieldName })
    expect(Object.hasOwn(error, 'cause')).toBe(false)
    expect(error.cause).toBeUndefined()
  })

  // Retain the HTTP server's original exception for diagnostics and exclude it from public text and params.
  it(caseTitle(cases.httpServerCause), () => {
    const cause = new Error('private HTTP listener address')
    const causeStack = cause.stack
    const error = new AppError('HTTP_SERVER_ERROR', { cause })

    expect(error.name).toBe('HTTP_SERVER_ERROR')
    expect(error.code).toBe(9003)
    expect(error.level).toBe('error')
    expect(error.message).toBe('An HTTP server error occurred.')
    expect(error.params).toEqual({})
    expect(error.cause).toBe(cause)
    expect(cause.message).toBe('private HTTP listener address')
    expect(cause.stack).toBe(causeStack)
    expect(error.message).not.toContain(cause.message)
  })

  // Check each public error code and recommended level independently of the implementation catalog.
  // Configuration, input, API or parsing errors and unexpected failures use distinct code ranges and levels.
  it.each(
    caseRows(cases.classification, {
      missingApiKey: { args: ['CONFIG_MISSING_API_KEY'], code: 1001, level: 'error' },
      invalidHttpConfig: {
        args: ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: 'HTTP_PORT' } }],
        code: 1002,
        level: 'error',
      },
      invalidVideo: { args: ['INPUT_INVALID_VIDEO'], code: 2001, level: 'info' },
      unsupportedProtocol: { args: ['INPUT_UNSUPPORTED_PROTOCOL'], code: 2002, level: 'info' },
      unsupportedHost: { args: ['INPUT_UNSUPPORTED_HOST'], code: 2003, level: 'info' },
      unsupportedUrl: { args: ['INPUT_UNSUPPORTED_URL'], code: 2004, level: 'info' },
      invalidVideoId: { args: ['INPUT_INVALID_VIDEO_ID'], code: 2005, level: 'info' },
      timeout: {
        args: ['YOUTUBE_TIMEOUT', { params: { timeoutMs: 10_000 } }],
        code: 3001,
        level: 'warn',
      },
      networkError: { args: ['YOUTUBE_NETWORK_ERROR'], code: 3002, level: 'warn' },
      httpError: {
        args: ['YOUTUBE_HTTP_ERROR', { params: { httpStatus: 403 } }],
        code: 3003,
        level: 'warn',
      },
      bodyError: { args: ['YOUTUBE_BODY_ERROR'], code: 3004, level: 'warn' },
      unavailable: { args: ['VIDEO_UNAVAILABLE'], code: 3005, level: 'info' },
      invalidResponse: { args: ['YOUTUBE_RESPONSE_INVALID'], code: 3006, level: 'error' },
      unexpectedError: { args: ['UNEXPECTED_ERROR'], code: 9001, level: 'error' },
      mcpRuntimeError: { args: ['MCP_RUNTIME_ERROR'], code: 9002, level: 'error' },
      httpServerError: { args: ['HTTP_SERVER_ERROR'], code: 9003, level: 'error' },
    } satisfies Record<
      string,
      { args: AppErrorArgs; code: number; level: 'info' | 'warn' | 'error' }
    >),
  )('$name', ({ data: { args, code, level } }) => {
    const error = new AppError(...args)

    expect(error.name).toBe(args[0])
    expect(error.code).toBe(code)
    expect(error.level).toBe(level)
  })

  it(caseTitle(cases.invalidPlaylist), () => {
    const error = new AppError('INPUT_INVALID_PLAYLIST')
    expect(error.name).toBe('INPUT_INVALID_PLAYLIST')
    expect(error.code).toBe(2007)
    expect(error.level).toBe('info')
    expect(error.message).toBe(
      'Pass a YouTube playlist ID or a playlist page URL such as https://www.youtube.com/playlist?list=ID.',
    )
  })

  it(caseTitle(cases.invalidPlaylistCursor), () => {
    const error = new AppError('INPUT_INVALID_PLAYLIST_CURSOR')
    expect(error.name).toBe('INPUT_INVALID_PLAYLIST_CURSOR')
    expect(error.code).toBe(2008)
    expect(error.level).toBe('info')
    expect(error.message).toBe(
      'Invalid playlist cursor. Check the selected channel and restart this tool with its first-page arguments.',
    )
  })

  it(caseTitle(cases.invalidChannelReference), () => {
    const error = new AppError('INPUT_INVALID_CHANNEL_REFERENCE')
    expect(error.name).toBe('INPUT_INVALID_CHANNEL_REFERENCE')
    expect(error.code).toBe(2009)
    expect(error.level).toBe('info')
    expect(error.message).toBe('Pass a YouTube channel ID, an @handle, or a YouTube channel URL.')
  })

  it(caseTitle(cases.invalidCommentCursor), () => {
    const error = new AppError('INPUT_INVALID_COMMENT_CURSOR')

    expect(error.name).toBe('INPUT_INVALID_COMMENT_CURSOR')
    expect(error.code).toBe(2010)
    expect(error.level).toBe('info')
    expect(error.message).toBe(
      'Invalid comment cursor. Check the selected channel and restart this tool with its first-page arguments.',
    )
    expect(error.params).toStrictEqual({})
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it(caseTitle(cases.commentsDisabled), () => {
    const error = new AppError('YOUTUBE_COMMENTS_DISABLED')

    expect(error.name).toBe('YOUTUBE_COMMENTS_DISABLED')
    expect(error.code).toBe(3013)
    expect(error.level).toBe('info')
    expect(error.message).toBe('Comments are disabled for the requested target.')
    expect(error.params).toStrictEqual({})
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it.each(
    caseRows(cases.commentTargetUnavailable, {
      video: 'video',
      channel: 'channel',
      parentComment: 'parent comment',
      thread: 'comment thread',
      reply: 'reply',
    } as const),
  )('$name', ({ data: target }) => {
    const error = new AppError('YOUTUBE_COMMENT_TARGET_UNAVAILABLE', { params: { target } })

    expect(error.name).toBe('YOUTUBE_COMMENT_TARGET_UNAVAILABLE')
    expect(error.code).toBe(3014)
    expect(error.level).toBe('info')
    expect(error.message).toBe(
      `YouTube could not retrieve the requested ${target}. Check the ID and whether the selected channel can access it.`,
    )
    expect(error.params).toStrictEqual({ target })
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it(caseTitle(cases.commentWriteUnconfirmed), () => {
    const params = { operation: 'update', reason: 'different original text' } as const
    const error = new AppError('COMMENT_WRITE_UNCONFIRMED', { params })

    expect(error).toMatchObject({ code: 3606, level: 'warn', params })
    expect(error.message).toBe(
      'Could not confirm the "update" request (different original text). It may have taken effect. Check YouTube before trying again.',
    )
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it(caseTitle(cases.commentDeletionRejected), () => {
    const params = { reason: 'deletionFailed' } as const
    const error = new AppError('COMMENT_WRITE_REJECTED', { params })

    expect(error).toMatchObject({ code: 3607, level: 'info', params })
    expect(error.message).toBe(
      'YouTube could not process the deletion. Check the comment ID and selected channel.',
    )
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it.each(
    caseRows(cases.publicChannelUnavailable, {
      notFound: 'Channel not found. Check the channel ID, handle, or URL',
      closed: 'The requested channel is closed',
      suspended: 'The requested channel is suspended',
    } as const),
  )('$name', ({ data: reason }) => {
    const error = new AppError('PUBLIC_CHANNEL_UNAVAILABLE', { params: { reason } })

    expect(error.name).toBe('PUBLIC_CHANNEL_UNAVAILABLE')
    expect(error.code).toBe(3235)
    expect(error.level).toBe('info')
    expect(error.message).toBe(`${reason}.`)
    expect(error.params).toStrictEqual({ reason })
  })

  it.each(
    caseRows(cases.playlistUnavailable, {
      forbidden: { httpStatus: 403, reason: 'access-denied' },
      notFound: { httpStatus: 404, reason: 'not-found' },
      unsupported: { httpStatus: 400, reason: 'unsupported' },
    } as const),
  )('$name', ({ data: { httpStatus, reason } }) => {
    const error = new AppError('PLAYLIST_UNAVAILABLE', { params: { httpStatus, reason } })

    expect(error.name).toBe('PLAYLIST_UNAVAILABLE')
    expect(error.code).toBe(3206)
    expect(error.level).toBe('info')
    expect(error.message).toBe(
      'The requested playlist is unavailable. Check the playlist ID or URL and the selected YouTube channel.',
    )
    expect(error.params).toStrictEqual({ httpStatus, reason })
  })

  it.each(
    caseRows(cases.transcriptClassification, {
      invalidCursor: {
        args: ['INPUT_INVALID_TRANSCRIPT_CURSOR'],
        code: 2006,
        level: 'info',
        message:
          'Invalid transcript cursor. Use the nextCursor from a previous page or start again with video.',
      },
      preparation: {
        args: ['TRANSCRIPT_PREPARATION_FAILED'],
        code: 3101,
        level: 'error',
        message: 'The server could not prepare yt-dlp for subtitle retrieval.',
      },
      listFailure: {
        args: ['TRANSCRIPT_LIST_FAILED'],
        code: 3102,
        level: 'warn',
        message: 'Failed to retrieve the subtitle list.',
      },
      invalidList: {
        args: ['TRANSCRIPT_LIST_INVALID'],
        code: 3103,
        level: 'error',
        message: 'yt-dlp returned invalid subtitle list data for the requested video.',
      },
      unknownLiveStatus: {
        args: ['TRANSCRIPT_LIVE_STATUS_UNKNOWN'],
        code: 3104,
        level: 'warn',
        message: 'Could not determine the live status of the video.',
      },
      live: {
        args: ['TRANSCRIPT_STREAM_UNAVAILABLE', { params: { state: 'live' } }],
        code: 3105,
        level: 'info',
        message: 'Transcripts are unavailable while the stream is live.',
      },
      upcoming: {
        args: ['TRANSCRIPT_STREAM_UNAVAILABLE', { params: { state: 'upcoming' } }],
        code: 3105,
        level: 'info',
        message: 'Transcripts are unavailable while the stream is upcoming.',
      },
      archiveProcessing: {
        args: ['TRANSCRIPT_ARCHIVE_PROCESSING'],
        code: 3106,
        level: 'info',
        message: 'The recording is still being processed. Try again later.',
      },
      missingManualList: {
        args: ['TRANSCRIPT_LIST_MISSING', { params: { subtitleType: 'manual' } }],
        code: 3107,
        level: 'warn',
        message: 'The manual subtitle list is missing.',
      },
      missingAutomaticList: {
        args: ['TRANSCRIPT_LIST_MISSING', { params: { subtitleType: 'automatic' } }],
        code: 3107,
        level: 'warn',
        message: 'The automatic subtitle list is missing.',
      },
      unresolvedManual: {
        args: ['TRANSCRIPT_CANDIDATES_UNRESOLVED', { params: { subtitleType: 'manual' } }],
        code: 3108,
        level: 'warn',
        message: 'Could not determine which subtitles in the manual list are eligible.',
      },
      unresolvedAutomatic: {
        args: ['TRANSCRIPT_CANDIDATES_UNRESOLVED', { params: { subtitleType: 'automatic' } }],
        code: 3108,
        level: 'warn',
        message: 'Could not determine which subtitles in the automatic list are eligible.',
      },
      noSubtitles: {
        args: ['TRANSCRIPT_NO_SUBTITLES'],
        code: 3109,
        level: 'info',
        message: 'No eligible subtitles are available for this video.',
      },
      noWebVtt: {
        args: ['TRANSCRIPT_WEBVTT_UNAVAILABLE'],
        code: 3110,
        level: 'warn',
        message: 'The selected subtitle has no downloadable WebVTT format.',
      },
      download: {
        args: ['TRANSCRIPT_DOWNLOAD_FAILED'],
        code: 3111,
        level: 'warn',
        message: 'Failed to retrieve the selected subtitle.',
      },
      listOutput: {
        args: [
          'TRANSCRIPT_PROCESS_OUTPUT_TOO_LARGE',
          { params: { stage: 'list', stream: 'stdout', limitBytes: 8192 } },
        ],
        code: 3112,
        level: 'warn',
        message: 'The subtitle list command exceeded its stdout limit of 8192 bytes.',
      },
      downloadDiagnostics: {
        args: [
          'TRANSCRIPT_PROCESS_OUTPUT_TOO_LARGE',
          { params: { stage: 'download', stream: 'stderr', limitBytes: 4096 } },
        ],
        code: 3112,
        level: 'warn',
        message: 'The subtitle download command exceeded its stderr limit of 4096 bytes.',
      },
      webVttSize: {
        args: ['TRANSCRIPT_WEBVTT_TOO_LARGE', { params: { limitBytes: 6000 } }],
        code: 3113,
        level: 'warn',
        message: 'The WebVTT subtitle exceeds the input limit of 6000 bytes.',
      },
      invalidWebVtt: {
        args: ['TRANSCRIPT_WEBVTT_INVALID'],
        code: 3114,
        level: 'warn',
        message: 'The selected subtitle is not a valid WebVTT document.',
      },
      pageSize: {
        args: ['TRANSCRIPT_PAGE_TOO_LARGE', { params: { limitCharacters: 2000 } }],
        code: 3115,
        level: 'warn',
        message: 'Cannot build a transcript page within the response limit of 2000 characters.',
      },
      storeSize: {
        args: ['TRANSCRIPT_STORE_LIMIT_EXCEEDED', { params: { limitBytes: 9000 } }],
        code: 3116,
        level: 'warn',
        message: 'The transcript exceeds the storage limit of 9000 bytes for a single result.',
      },
      missingResult: {
        args: ['TRANSCRIPT_RESULT_UNAVAILABLE'],
        code: 3117,
        level: 'info',
        message: 'The saved transcript is unavailable. Start a new request with video.',
      },
      timeout: {
        args: ['TRANSCRIPT_TIMEOUT', { params: { timeoutMs: 4500 } }],
        code: 3118,
        level: 'warn',
        message: 'The transcript request timed out after 4500 ms.',
      },
      noMatchingSubtitles: {
        args: ['TRANSCRIPT_NO_MATCHING_SUBTITLES'],
        code: 3119,
        level: 'info',
        message: 'No downloadable subtitles match the requested criteria.',
      },
      incompleteList: {
        args: ['TRANSCRIPT_LIST_INCOMPLETE'],
        code: 3120,
        level: 'warn',
        message: 'The subtitle list is incomplete. Some languages could not be retrieved.',
      },
    } satisfies Record<
      string,
      { args: AppErrorArgs; code: number; level: 'info' | 'warn' | 'error'; message: string }
    >),
  )('$name', ({ data: { args, code, level, message } }) => {
    const error = new AppError(...args)

    expect(error.name).toBe(args[0])
    expect(error.code).toBe(code)
    expect(error.level).toBe(level)
    expect(error.message).toBe(message)
  })

  it.each(
    caseRows(cases.connectionRequired, {
      firstLogin: {
        loginCommand: 'auth login --client-file <path>',
        message:
          'Google connection required. Run youtube-mcp-server auth login --client-file <path>.',
      },
      savedConfig: {
        loginCommand: 'auth login',
        message: 'Google connection required. Run youtube-mcp-server auth login.',
      },
    } as const),
  )('$name', ({ data: { loginCommand, message } }) => {
    const error = new AppError('AUTH_CONNECTION_REQUIRED', { params: { loginCommand } })

    expect(error.name).toBe('AUTH_CONNECTION_REQUIRED')
    expect(error.code).toBe(3201)
    expect(error.level).toBe('info')
    expect(error.message).toBe(message)
    expect(error.params).toStrictEqual({ loginCommand })
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it.each(
    caseRows(cases.authStoreClassification, {
      locked: {
        name: 'AUTH_STORE_LOCKED',
        code: 3203,
        level: 'warn',
        message: 'The credential store is locked. Unlock it and try again.',
      },
      unavailable: {
        name: 'AUTH_STORE_UNAVAILABLE',
        code: 3204,
        level: 'error',
        message:
          'Cannot access the credential store. Check that secure storage is available and configured.',
      },
      loginAborted: {
        name: 'AUTH_LOGIN_ABORTED',
        code: 3208,
        level: 'info',
        message: 'Google login was interrupted. Restart login to try again.',
      },
      revocationInProgress: {
        name: 'AUTH_REVOCATION_IN_PROGRESS',
        code: 3209,
        level: 'warn',
        message: 'Google disconnection is in progress. Finish auth logout, then run auth login.',
      },
      registrationChanged: {
        name: 'AUTH_REGISTRATION_CHANGED',
        code: 3210,
        level: 'warn',
        message:
          'Channel registrations changed. Wait for other changes to finish and retry the command.',
      },
      tokenMismatch: {
        name: 'AUTH_CHANNEL_TOKEN_MISMATCH',
        code: 3211,
        level: 'warn',
        message:
          'The credential does not match the channel registration. Restart login and confirm the intended channel.',
      },
      selectionAborted: {
        name: 'AUTH_CHANNEL_SELECTION_ABORTED',
        code: 3230,
        level: 'info',
        message: 'Channel selection was interrupted. Run auth use again to choose a channel.',
      },
      logoutAborted: {
        name: 'AUTH_LOGOUT_ABORTED',
        code: 3232,
        level: 'info',
        message: 'Google logout was interrupted. Run youtube-mcp-server auth logout again.',
      },
      clientFileRequired: {
        name: 'AUTH_CLIENT_FILE_REQUIRED',
        code: 3212,
        level: 'info',
        message:
          'First-time Google login requires --client-file <path>. Specify the desktop app JSON file.',
      },
      clientFileUnexpected: {
        name: 'AUTH_CLIENT_FILE_UNEXPECTED',
        code: 3213,
        level: 'info',
        message: 'Google client settings are already saved. Run login again without --client-file.',
      },
      clientFileUnreadable: {
        name: 'AUTH_CLIENT_FILE_UNREADABLE',
        code: 3214,
        level: 'warn',
        message: 'Cannot read the Google client file. Check the file path and read permissions.',
      },
      requestFailed: {
        name: 'AUTH_LOGIN_REQUEST_FAILED',
        code: 3216,
        level: 'error',
        message:
          'Could not prepare the Google login request. Restart login. If the problem persists, report the error code.',
      },
      listenerFailed: {
        name: 'AUTH_CALLBACK_LISTENER_FAILED',
        code: 3217,
        level: 'error',
        message:
          'The local login listener failed. Check that loopback connections are available and restart login.',
      },
      displayFailed: {
        name: 'AUTH_LOGIN_URL_DISPLAY_FAILED',
        code: 3218,
        level: 'error',
        message:
          'Could not display the Google consent URL. Check terminal output and restart login.',
      },
      consentDenied: {
        name: 'AUTH_CONSENT_DENIED',
        code: 3220,
        level: 'info',
        message: 'Google did not grant access. Restart login if you want to authorize access.',
      },
      consentFailed: {
        name: 'AUTH_CONSENT_FAILED',
        code: 3221,
        level: 'warn',
        message:
          'Google could not complete authorization. Restart login. If the problem persists, check the OAuth client settings.',
      },
      callbackTimeout: {
        name: 'AUTH_CALLBACK_TIMEOUT',
        code: 3222,
        level: 'warn',
        message:
          'Timed out waiting for the Google login callback. Restart login and complete consent in the browser.',
      },
      storedTokenRejected: {
        name: 'AUTH_STORED_TOKEN_REJECTED',
        code: 3202,
        level: 'warn',
        message:
          'Google rejected the saved refresh token. Run youtube-mcp-server auth login to reauthorize the affected channel.',
      },
      channelUnconfirmed: {
        name: 'AUTH_CHANNEL_UNCONFIRMED',
        code: 3205,
        level: 'warn',
        message:
          'Could not identify a single YouTube channel for this authorization. Restart login and confirm the intended channel.',
      },
      tokenExchangeFailed: {
        name: 'AUTH_TOKEN_EXCHANGE_FAILED',
        code: 3223,
        level: 'warn',
        message:
          'Could not exchange the Google authorization code. Restart login to obtain a new code.',
      },
      tokenRefreshFailed: {
        name: 'AUTH_TOKEN_REFRESH_FAILED',
        code: 3224,
        level: 'warn',
        message:
          'Could not verify the saved Google credential. Check the connection and try again.',
      },
      tokenTimeout: {
        name: 'AUTH_TOKEN_TIMEOUT',
        code: 3225,
        level: 'warn',
        message: 'The Google token request timed out. Check the connection and try again.',
      },
      tokenResponseInvalid: {
        name: 'AUTH_TOKEN_RESPONSE_INVALID',
        code: 3226,
        level: 'error',
        message:
          'Google returned an unusable token response. Try again. If the problem persists, report the error code.',
      },
      scopeNotGranted: {
        name: 'AUTH_SCOPE_NOT_GRANTED',
        code: 3227,
        level: 'warn',
        message:
          'YouTube read access was not granted. Restart login and approve the requested YouTube access.',
      },
      refreshTokenRequired: {
        name: 'AUTH_REFRESH_TOKEN_REQUIRED',
        code: 3228,
        level: 'warn',
        message:
          'No refresh token is available for this channel. Restart login and approve access for the intended channel.',
      },
    } as const),
  )('$name', ({ data: { name, code, level, message } }) => {
    const error = new AppError(name)

    expect(error.name).toBe(name)
    expect(error.code).toBe(code)
    expect(error.level).toBe(level)
    expect(error.message).toBe(message)
    expect(error.params).toEqual({})
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it(caseTitle(cases.writeScopeNotGranted), () => {
    const error = new AppError('AUTH_WRITE_SCOPE_NOT_GRANTED')

    expect(error.name).toBe('AUTH_WRITE_SCOPE_NOT_GRANTED')
    expect(error.code).toBe(3233)
    expect(error.level).toBe('warn')
    expect(error.message).toBe(
      'YouTube write access was not granted. Run youtube-mcp-server auth login and grant write access for the selected channel.',
    )
    expect(error.params).toStrictEqual({})
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it(caseTitle(cases.commentReadScopeNotGranted), () => {
    const error = new AppError('AUTH_COMMENT_READ_SCOPE_NOT_GRANTED')

    expect(error.name).toBe('AUTH_COMMENT_READ_SCOPE_NOT_GRANTED')
    expect(error.code).toBe(3236)
    expect(error.level).toBe('warn')
    expect(error.message).toBe(
      'Reading YouTube comments requires the youtube.force-ssl scope. Run youtube-mcp-server auth login and grant the requested access for the selected channel.',
    )
    expect(error.params).toStrictEqual({})
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it(caseTitle(cases.likedPlaylistIdUnavailable), () => {
    const error = new AppError('LIKED_PLAYLIST_ID_UNAVAILABLE')

    expect(error.name).toBe('LIKED_PLAYLIST_ID_UNAVAILABLE')
    expect(error.code).toBe(3234)
    expect(error.level).toBe('info')
    expect(error.message).toBe(
      'The YouTube API did not provide a Liked videos playlist ID for the selected channel. Check Liked videos on YouTube.',
    )
    expect(error.params).toStrictEqual({})
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it.each(
    caseRows(cases.revocationUnconfirmed, {
      timeout: 'timeout',
      requestFailed: 'request-failed',
      unexpectedResponse: 'unexpected-response',
    } as const),
  )('$name', ({ data: reason }) => {
    const error = new AppError('AUTH_REVOCATION_UNCONFIRMED', { params: { reason } })

    expect(error.name).toBe('AUTH_REVOCATION_UNCONFIRMED')
    expect(error.code).toBe(3231)
    expect(error.level).toBe('warn')
    expect(error.message).toBe(
      `Could not confirm Google token revocation (${reason}). Run youtube-mcp-server auth logout again.`,
    )
    expect(error.params).toStrictEqual({ reason })
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it.each(
    caseRows(cases.invalidAuthStoreRecord, {
      invalidJson: 'invalid-json',
      invalidState: 'invalid-state',
    } as const),
  )('$name', ({ data: reason }) => {
    const error = new AppError('AUTH_STORE_RECORD_INVALID', { params: { reason } })

    expect(error.name).toBe('AUTH_STORE_RECORD_INVALID')
    expect(error.code).toBe(3207)
    expect(error.level).toBe('error')
    expect(error.message).toBe(
      'Invalid Google connection record. Check the server version. If the problem persists, report the error code.',
    )
    expect(error.params).toEqual({ reason })
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it.each(
    caseRows(cases.invalidAuthClientFile, {
      invalidJson: 'invalid-client-json',
      invalidConfig: 'invalid-client-config',
    } as const),
  )('$name', ({ data: reason }) => {
    const error = new AppError('AUTH_CLIENT_FILE_INVALID', { params: { reason } })

    expect(error.name).toBe('AUTH_CLIENT_FILE_INVALID')
    expect(error.code).toBe(3215)
    expect(error.level).toBe('warn')
    expect(error.message).toBe(
      'Invalid Google client file. Use the JSON file for a desktop app OAuth client and try again.',
    )
    expect(error.params).toEqual({ reason })
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it.each(
    caseRows(cases.invalidAuthCallback, {
      stateMismatch: 'state-mismatch',
      invalidParameters: 'invalid-parameters',
      earlyCallback: 'early-callback',
    } as const),
  )('$name', ({ data: reason }) => {
    const error = new AppError('AUTH_CALLBACK_INVALID', { params: { reason } })

    expect(error.name).toBe('AUTH_CALLBACK_INVALID')
    expect(error.code).toBe(3219)
    expect(error.level).toBe('warn')
    expect(error.message).toBe(
      'Invalid Google login callback. Restart login and use the new consent URL.',
    )
    expect(error.params).toEqual({ reason })
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it.each(
    caseRows(cases.authChannelAccessDenied, {
      badRequest: 400,
      unauthorized: 401,
      forbidden: 403,
    }),
  )('$name', ({ data: httpStatus }) => {
    const error = new AppError('AUTH_CHANNEL_ACCESS_DENIED', { params: { httpStatus } })

    expect(error.name).toBe('AUTH_CHANNEL_ACCESS_DENIED')
    expect(error.code).toBe(3229)
    expect(error.level).toBe('warn')
    expect(error.message).toBe(
      `YouTube denied access to channel information (HTTP ${httpStatus}). Check the selected account and the YouTube API settings for the OAuth app, then restart login.`,
    )
    expect(error.params).toEqual({ httpStatus })
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it.each(
    caseRows(cases.playlistManagementTargetRejection, {
      unsupported: 'YouTube does not support this operation on the playlist',
      itemsDenied: 'YouTube denied access to the playlist items',
      playlistDenied: 'YouTube denied this operation on the playlist',
      settingsNotFound:
        'YouTube did not return the playlist when its current settings were requested',
      updateNotFound: 'YouTube could not find the playlist when the update was requested',
      deletionNotFound: 'YouTube could not find the playlist when deletion was requested',
    } as const),
  )('$name', ({ data: reason }) => {
    const error = new AppError('PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE', { params: { reason } })

    expect(error.code).toBe(3305)
    expect(error.level).toBe('info')
    expect(error.message).toBe(`${reason}. Check the channel and playlist ID.`)
    expect(error.params).toStrictEqual({ reason })
  })

  it.each(
    caseRows(cases.playlistUpdateRejection, {
      titleRequired: 'YouTube requires a playlist title',
      invalidDetails: 'YouTube rejected the playlist details',
    } as const),
  )('$name', ({ data: reason }) => {
    const error = new AppError('PLAYLIST_UPDATE_REJECTED', { params: { reason } })

    expect(error.code).toBe(3307)
    expect(error.level).toBe('info')
    expect(error.message).toBe(`${reason}. Check the title and description before editing again.`)
    expect(error.params).toStrictEqual({ reason })
  })

  it(caseTitle(cases.playlistItemNotFoundAtDeletion), () => {
    const error = new AppError('PLAYLIST_ITEM_NOT_FOUND_AT_DELETION')

    expect(error.code).toBe(3306)
    expect(error.level).toBe('info')
    expect(error.message).toBe('Playlist item not found at deletion time.')
    expect(error.params).toStrictEqual({})
  })

  it(caseTitle(cases.playlistUpdateConflict), () => {
    const error = new AppError('PLAYLIST_UPDATE_CONFLICT')

    expect(error.code).toBe(3308)
    expect(error.level).toBe('info')
    expect(error.message).toBe(
      'The playlist changed before this update. Check its current settings before editing it again.',
    )
    expect(error.params).toStrictEqual({})
  })

  it.each(
    caseRows(cases.playlistUpdateInputIncomplete, {
      originalLanguage: {
        reason: 'originalLanguageRequired',
        message: 'Specify originalLanguage before adding a translation to this playlist.',
      },
      translationTitle: {
        reason: 'translationTitleRequired',
        message: 'Specify title when adding a translation in a new language.',
      },
      originalTitle: {
        reason: 'originalTitleRequired',
        message:
          'Supply a title with at least one non-whitespace character for the new original language. Omit targetLanguage or set it to originalLanguage.',
      },
    } as const),
  )('$name', ({ data: { reason, message } }) => {
    const error = new AppError('PLAYLIST_UPDATE_INPUT_INCOMPLETE', { params: { reason } })

    expect(error.name).toBe('PLAYLIST_UPDATE_INPUT_INCOMPLETE')
    expect(error.code).toBe(3309)
    expect(error.level).toBe('info')
    expect(error.message).toBe(message)
    expect(error.params).toStrictEqual({ reason })
  })

  it.each(
    caseRows(cases.playlistWriteUnconfirmed, {
      playlists: {
        target: 'your playlists',
        message:
          'The write may have taken effect. Check your playlists on YouTube before deciding whether to try again.',
      },
      playlist: {
        target: 'the target playlist',
        message:
          'The write may have taken effect. Check the target playlist on YouTube before deciding whether to try again.',
      },
      movedItem: {
        target: 'the moved playlist item',
        message:
          'The move may have taken effect. Use list-playlist-items to check the current position of the same playlistItemId before deciding whether to try again.',
      },
    } as const),
  )('$name', ({ data: { target, message } }) => {
    const error = new AppError('PLAYLIST_WRITE_UNCONFIRMED', { params: { target } })

    expect(error.name).toBe('PLAYLIST_WRITE_UNCONFIRMED')
    expect(error.code).toBe(3304)
    expect(error.level).toBe('warn')
    expect(error.message).toBe(message)
    expect(error.params).toStrictEqual({ target })
  })

  it.each(
    caseRows(cases.playlistItemMoveRejected, {
      manualSort: {
        reason: 'manualSortRequired',
        message:
          'YouTube requires manual ordering for this move. Set the playlist to manual order on YouTube before moving the item.',
      },
      invalidPosition: {
        reason: 'invalidPlaylistItemPosition',
        message:
          'YouTube rejected the requested position. Use list-playlist-items to check the current playlist order and choose a valid position.',
      },
      itemNotFound: {
        reason: 'playlistItemNotFound',
        message:
          'YouTube could not find the playlist item when the move was requested. Use list-playlist-items to check the playlistItemId.',
      },
    } as const),
  )('$name', ({ data: { reason, message } }) => {
    const error = new AppError('PLAYLIST_ITEM_MOVE_REJECTED', { params: { reason } })

    expect(error.name).toBe('PLAYLIST_ITEM_MOVE_REJECTED')
    expect(error.code).toBe(3310)
    expect(error.level).toBe('info')
    expect(error.message).toBe(message)
    expect(error.params).toStrictEqual({ reason })
  })

  it.each(
    caseRows(cases.playlistItemMoveTargetInvalid, {
      empty: {
        params: { reason: 'positionOutOfRange', itemCount: 0 },
        message: 'The playlist is empty. There is no item to move.',
      },
      outOfRange: {
        params: { reason: 'positionOutOfRange', itemCount: 5 },
        message: 'Choose a playlistPosition from 1 to 5.',
      },
      missing: {
        params: { reason: 'notFound' },
        message:
          'The playlist item was not found. Use list-playlist-items to check the playlistItemId.',
      },
      differentPlaylist: {
        params: { reason: 'differentPlaylist' },
        message:
          'The item belongs to a different playlist. Use list-playlist-items on the target playlist to choose a playlistItemId.',
      },
    } as const),
  )('$name', ({ data: { params, message } }) => {
    const error = new AppError('PLAYLIST_ITEM_MOVE_TARGET_INVALID', { params })

    expect(error.name).toBe('PLAYLIST_ITEM_MOVE_TARGET_INVALID')
    expect(error.code).toBe(3311)
    expect(error.level).toBe('info')
    expect(error.message).toBe(message)
    expect(error.params).toStrictEqual(params)
  })

  it.each(
    caseRows(cases.videoAnalysisClassification, {
      invalidRange: {
        args: ['INPUT_INVALID_ANALYSIS_RANGE', { params: { durationSeconds: 600 } }],
        code: 2011,
        level: 'info',
        message:
          'Invalid analysis range for a video of 600 seconds. ' +
          'startSeconds must be less than 600, and endSeconds must be greater than startSeconds.',
      },
      notConfigured: {
        args: ['GEMINI_NOT_CONFIGURED'],
        code: 3401,
        level: 'info',
        message:
          'Video analysis requires a Gemini API key. Set YOUTUBE_MCP_GEMINI_API_KEY for the server and restart it.',
      },
      authError: {
        args: ['GEMINI_AUTH_ERROR'],
        code: 3402,
        level: 'error',
        message:
          'Gemini API authentication failed. Check YOUTUBE_MCP_GEMINI_API_KEY, and create a new key if the current one is invalid or blocked.',
      },
      quotaExceeded: {
        args: ['GEMINI_QUOTA_EXCEEDED'],
        code: 3403,
        level: 'warn',
        message:
          'The Gemini API usage limit or prepaid balance has been reached. Check the limits and billing status of the Google project that owns the API key.',
      },
      rateLimited: {
        args: ['GEMINI_RATE_LIMITED'],
        code: 3404,
        level: 'warn',
        message:
          'The Gemini API request limit has been exceeded. Wait before trying again. ' +
          'A daily limit can take several hours to reset.',
      },
      videoRejected: {
        args: ['GEMINI_VIDEO_REJECTED'],
        code: 3405,
        level: 'info',
        message:
          'Gemini could not use this video. Gemini accepts only public YouTube videos and may reject unlisted, private, members-only, or live videos. ' +
          'If every video fails with this error, check the API key and the billing status of its Google project.',
      },
      requestRejected: {
        args: ['GEMINI_REQUEST_REJECTED'],
        code: 3406,
        level: 'error',
        message:
          'Gemini rejected the analysis request. ' +
          'If the range starts in the last few seconds of the video, start earlier: the video can end before the length that YouTube reports. ' +
          'Otherwise, check that YOUTUBE_MCP_GEMINI_MODEL names an available model that accepts video, or unset it to use the default model. ' +
          'The same request will fail again without changes.',
      },
      timeout: {
        args: ['GEMINI_TIMEOUT', { params: { timeoutMs: 50_000 } }],
        code: 3407,
        level: 'warn',
        message:
          'The video analysis timed out after 50000 ms. Gemini may still charge for the request. ' +
          'Narrow the range or lower fps or mediaResolution before trying again.',
      },
      networkError: {
        args: ['GEMINI_NETWORK_ERROR'],
        code: 3408,
        level: 'warn',
        message: 'Failed to complete the Gemini API request. Try again later.',
      },
      apiError: {
        args: ['GEMINI_API_ERROR'],
        code: 3409,
        level: 'warn',
        message: 'The Gemini API did not complete the analysis. Try again later.',
      },
      invalidResponse: {
        args: ['GEMINI_RESPONSE_INVALID'],
        code: 3410,
        level: 'error',
        message: 'Gemini returned a response in an unexpected format. Try again.',
      },
      durationUnavailable: {
        args: ['VIDEO_DURATION_UNAVAILABLE'],
        code: 3411,
        level: 'info',
        message:
          'YouTube did not report the length of this video, so the analysis range cannot be determined. ' +
          'For a live or upcoming stream, try again after it ends and YouTube reports its length.',
      },
    } satisfies Record<
      string,
      { args: AppErrorArgs; code: number; level: 'info' | 'warn' | 'error'; message: string }
    >),
  )('$name', ({ data: { args, code, level, message } }) => {
    const error = new AppError(...args)

    expect(error.name).toBe(args[0])
    expect(error.code).toBe(code)
    expect(error.level).toBe(level)
    expect(error.message).toBe(message)
  })

  it(caseTitle(cases.invalidSearchConditions), () => {
    const reason = 'Set types to video only when using videoCaption.'
    const error = new AppError('INPUT_INVALID_SEARCH_CONDITIONS', {
      params: { reason },
      cause: new Error('private search terms'),
    })

    expect(error.name).toBe('INPUT_INVALID_SEARCH_CONDITIONS')
    expect(error.code).toBe(2014)
    expect(error.level).toBe('info')
    expect(error.message).toBe(
      'Invalid search conditions. Set types to video only when using videoCaption.',
    )
  })

  it(caseTitle(cases.invalidSearchCursor), () => {
    const error = new AppError('INPUT_INVALID_SEARCH_CURSOR', {
      cause: new Error('private page token'),
    })

    expect(error.name).toBe('INPUT_INVALID_SEARCH_CURSOR')
    expect(error.code).toBe(2015)
    expect(error.level).toBe('info')
    expect(error.message).toBe(
      'Invalid search cursor. Use the nextCursor from the previous page or restart the search with the original conditions.',
    )
  })

  it(caseTitle(cases.uniqueCodes), () => {
    const codes = Object.values(errorConfigs).map(({ code }) => code)

    expect(new Set(codes).size).toBe(codes.length)
  })
})
