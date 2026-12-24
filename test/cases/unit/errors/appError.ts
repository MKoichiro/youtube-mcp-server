import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const appErrorSuite = {
  testFile: 'test/unit/errors/appError.test.ts',
  cases: {
    nativeCause: {
      id: 'unit.errors.nativeCause',
      title: 'retains a native cause without exposing it in the public message',
      condition: 'A body error wraps an Error containing a private response and API key.',
      expectedResult:
        'The wrapper retains the original cause and stack, exposes code 3004, and uses only the fixed public message.',
    },
    nonErrorCause: {
      id: 'unit.errors.nonErrorCause',
      title: 'preserves non-Error causes without formatting them',
      condition: 'UNEXPECTED_ERROR receives an explicit non-Error cause.',
      expectedResult:
        'The own cause property preserves the exact value, while the public message and code remain fixed.',
      patterns: {
        string: {
          label: 'a string cause',
          condition: 'The cause is private thrown text.',
        },
        number: {
          label: 'a numeric cause',
          condition: 'The cause is the number 42.',
        },
        boolean: {
          label: 'a boolean cause',
          condition: 'The cause is false.',
        },
        null: {
          label: 'a null cause',
          condition: 'The cause is null.',
        },
        undefined: {
          label: 'an explicit undefined cause',
          condition: 'The cause is explicitly undefined.',
        },
      },
    },
    formattedParameters: {
      id: 'unit.errors.formattedParameters',
      title: 'formats named parameters and keeps other parameters available for logging',
      condition: 'An HTTP error receives a status and an additional retry delay.',
      expectedResult:
        'The message uses HTTP 403, code 3003 and level warn are exposed, and the complete params object is retained.',
    },
    constructionSite: {
      id: 'unit.errors.constructionSite',
      title: 'captures the construction site without including the AppError constructor',
      condition: 'A named function constructs an AppError.',
      expectedResult:
        'The first stack frame identifies the caller and excludes the AppError constructor.',
    },
    timeoutCause: {
      id: 'unit.errors.timeoutCause',
      title: 'reports the timeout while keeping its original abort cause separate',
      condition:
        'A timeout error receives a 10000 ms duration and a DOMException containing a private URL.',
      expectedResult:
        'The public message contains only the duration, code is 3001, and the abort cause remains available separately.',
    },
    independentDefaults: {
      id: 'unit.errors.independentDefaults',
      title: 'creates independent default parameters without an own cause',
      condition: 'Two input errors are created without options.',
      expectedResult: 'Each has its own empty params object and no own cause property.',
    },
    fixedMessage: {
      id: 'unit.errors.fixedMessage',
      title: 'keeps the message fixed when the retained parameters change',
      condition: 'The retained HTTP status parameter is changed after construction.',
      expectedResult:
        'params reflects the mutation, but the public message remains fixed at HTTP 403.',
    },
    structuredDetails: {
      id: 'unit.errors.structuredDetails',
      title: 'retains structured validation details separately from the fixed public message',
      condition: 'A response validation error receives structured detail paths and messages.',
      expectedResult:
        'The public message stays fixed and the original params and details references are preserved.',
    },
    optionalDetails: {
      id: 'unit.errors.optionalDetails',
      title: 'accepts a response validation error without optional diagnostic details',
      condition: 'YOUTUBE_RESPONSE_INVALID is constructed without options.',
      expectedResult:
        'The classification and fixed message are retained, params is empty, and cause is absent.',
    },
    unverifiedPlaylistPrivacy: {
      id: 'unit.errors.unverifiedPlaylistPrivacy',
      title: 'selects the public message for unverified playlist privacy',
      condition:
        'A response validation error receives the explicit unverified-playlist-privacy reason.',
      expectedResult:
        'Keeps the response error name, code 3006, error level and original params, and gives the fixed playlist privacy message with no cause.',
    },
    inheritedPrivacyReason: {
      id: 'unit.errors.inheritedPrivacyReason',
      title: 'uses the standard validation message for an inherited privacy reason',
      condition:
        'The params object has its own validation details and inherits the privacy reason.',
      expectedResult: 'Uses the standard response validation message and retains the diagnostics.',
    },
    httpConfigurationFields: {
      id: 'unit.errors.httpConfigurationFields',
      title: 'retains each HTTP configuration field with a fixed public error',
      condition:
        'CONFIG_INVALID_HTTP_CONFIG is constructed with only a fieldName parameter and no cause.',
      expectedResult:
        'The error exposes code 1002, level error, the fixed message, only the supplied fieldName parameter, and no own cause.',
      patterns: {
        port: {
          label: 'HTTP_PORT',
          condition: 'The fieldName is HTTP_PORT.',
        },
        hosts: {
          label: 'HTTP_ALLOWED_HOSTS',
          condition: 'The fieldName is HTTP_ALLOWED_HOSTS.',
        },
        origins: {
          label: 'HTTP_ALLOWED_ORIGINS',
          condition: 'The fieldName is HTTP_ALLOWED_ORIGINS.',
        },
      },
    },
    httpServerCause: {
      id: 'unit.errors.httpServerCause',
      title: 'retains the HTTP server cause separately from the fixed public error',
      condition: 'HTTP_SERVER_ERROR wraps an Error containing a private HTTP listener address.',
      expectedResult:
        'The error exposes code 9003, level error, the fixed message and empty params, while preserving the original cause and stack.',
    },
    classification: {
      id: 'unit.errors.classification',
      title: 'exposes the configured error code and level',
      condition:
        'An application error is constructed with valid arguments for a configured classification.',
      expectedResult:
        'The name, public code, and recommended level match the independent expected mapping.',
      patterns: {
        missingApiKey: {
          label: 'CONFIG_MISSING_API_KEY',
          condition: 'The name is CONFIG_MISSING_API_KEY.',
          expectedResult: 'The code is 1001 and level is error.',
        },
        invalidHttpConfig: {
          label: 'CONFIG_INVALID_HTTP_CONFIG',
          condition: 'The name is CONFIG_INVALID_HTTP_CONFIG.',
          expectedResult: 'The code is 1002 and level is error.',
        },
        invalidVideo: {
          label: 'INPUT_INVALID_VIDEO',
          condition: 'The name is INPUT_INVALID_VIDEO.',
          expectedResult: 'The code is 2001 and level is info.',
        },
        unsupportedProtocol: {
          label: 'INPUT_UNSUPPORTED_PROTOCOL',
          condition: 'The name is INPUT_UNSUPPORTED_PROTOCOL.',
          expectedResult: 'The code is 2002 and level is info.',
        },
        unsupportedHost: {
          label: 'INPUT_UNSUPPORTED_HOST',
          condition: 'The name is INPUT_UNSUPPORTED_HOST.',
          expectedResult: 'The code is 2003 and level is info.',
        },
        unsupportedUrl: {
          label: 'INPUT_UNSUPPORTED_URL',
          condition: 'The name is INPUT_UNSUPPORTED_URL.',
          expectedResult: 'The code is 2004 and level is info.',
        },
        invalidVideoId: {
          label: 'INPUT_INVALID_VIDEO_ID',
          condition: 'The name is INPUT_INVALID_VIDEO_ID.',
          expectedResult: 'The code is 2005 and level is info.',
        },
        timeout: {
          label: 'YOUTUBE_TIMEOUT',
          condition: 'The name is YOUTUBE_TIMEOUT.',
          expectedResult: 'The code is 3001 and level is warn.',
        },
        networkError: {
          label: 'YOUTUBE_NETWORK_ERROR',
          condition: 'The name is YOUTUBE_NETWORK_ERROR.',
          expectedResult: 'The code is 3002 and level is warn.',
        },
        httpError: {
          label: 'YOUTUBE_HTTP_ERROR',
          condition: 'The name is YOUTUBE_HTTP_ERROR.',
          expectedResult: 'The code is 3003 and level is warn.',
        },
        bodyError: {
          label: 'YOUTUBE_BODY_ERROR',
          condition: 'The name is YOUTUBE_BODY_ERROR.',
          expectedResult: 'The code is 3004 and level is warn.',
        },
        unavailable: {
          label: 'VIDEO_UNAVAILABLE',
          condition: 'The name is VIDEO_UNAVAILABLE.',
          expectedResult: 'The code is 3005 and level is info.',
        },
        invalidResponse: {
          label: 'YOUTUBE_RESPONSE_INVALID',
          condition: 'The name is YOUTUBE_RESPONSE_INVALID.',
          expectedResult: 'The code is 3006 and level is error.',
        },
        unexpectedError: {
          label: 'UNEXPECTED_ERROR',
          condition: 'The name is UNEXPECTED_ERROR.',
          expectedResult: 'The code is 9001 and level is error.',
        },
        mcpRuntimeError: {
          label: 'MCP_RUNTIME_ERROR',
          condition: 'The name is MCP_RUNTIME_ERROR.',
          expectedResult: 'The code is 9002 and level is error.',
        },
        httpServerError: {
          label: 'HTTP_SERVER_ERROR',
          condition: 'The name is HTTP_SERVER_ERROR.',
          expectedResult: 'The code is 9003 and level is error.',
        },
      },
    },
    invalidPlaylist: {
      id: 'unit.errors.invalidPlaylist',
      title: 'guides the user to a playlist ID or playlist page URL',
      condition: 'An INPUT_INVALID_PLAYLIST error is constructed.',
      expectedResult:
        'The code is 2007, the level is info, and the message gives an example of a supported playlist page URL.',
    },
    invalidPlaylistCursor: {
      id: 'unit.errors.invalidPlaylistCursor',
      title: 'guides the user to restart playlist pagination on the selected channel',
      condition: 'An INPUT_INVALID_PLAYLIST_CURSOR error is constructed.',
      expectedResult:
        'The code is 2008, the level is info, and the public message explains how to restart the same tool.',
    },
    invalidChannelReference: {
      id: 'unit.errors.invalidChannelReference',
      title: 'guides the user to a channel ID, handle, or channel URL',
      condition: 'An INPUT_INVALID_CHANNEL_REFERENCE error is constructed.',
      expectedResult:
        'The name is retained, the code is 2009, the level is info, and the message lists all three supported reference forms.',
    },
    invalidCommentCursor: {
      id: 'unit.errors.invalidCommentCursor',
      title: 'guides the user to restart comment pagination on the selected channel',
      condition: 'INPUT_INVALID_COMMENT_CURSOR is constructed without options.',
      expectedResult:
        'Code 2010 and level info accompany instructions to restart the tool with its first-page arguments. Params is empty and cause is absent.',
    },
    commentsDisabled: {
      id: 'unit.errors.commentsDisabled',
      title: 'reports disabled comments for the requested target',
      condition: 'YOUTUBE_COMMENTS_DISABLED is constructed without options.',
      expectedResult:
        'Code 3013 and level info accompany the message that comments are disabled. Params is empty and cause is absent.',
    },
    commentTargetUnavailable: {
      id: 'unit.errors.commentTargetUnavailable',
      title: 'identifies the unavailable target of a comment lookup',
      condition: 'YOUTUBE_COMMENT_TARGET_UNAVAILABLE is constructed with a supported target.',
      expectedResult:
        'Code 3014 and level info accompany guidance to check the target ID and channel access. The message and params identify the supplied target, and cause is absent.',
      patterns: {
        video: { label: 'video', condition: 'The request targeted a video.' },
        channel: { label: 'channel', condition: 'The request targeted a channel.' },
        parentComment: {
          label: 'parent comment',
          condition: 'The request targeted the parent comment of a reply list.',
        },
        thread: { label: 'comment thread', condition: 'The request targeted one thread by ID.' },
        reply: { label: 'reply', condition: 'The request targeted a reply by its own ID.' },
      },
    },
    commentWriteUnconfirmed: {
      id: 'unit.errors.commentWriteUnconfirmed',
      title: 'warns that an unconfirmed write might have taken effect',
      condition: 'The response to an edit contains a different original text.',
      expectedResult:
        'Code 3606 and level warn accompany the operation, reason and guidance to check YouTube before trying again.',
    },
    commentDeletionRejected: {
      id: 'unit.errors.commentDeletionRejected',
      title: 'explains a rejected deletion without assuming the cause',
      condition: 'YouTube cannot process the deletion, with no further evidence about the target.',
      expectedResult:
        'Code 3607 and level info accompany instructions to check the ID and selected channel without claiming the comment was deleted or belongs to someone else.',
    },
    publicChannelUnavailable: {
      id: 'unit.errors.publicChannelUnavailable',
      title: 'reports why the requested public channel is unavailable',
      condition: 'PUBLIC_CHANNEL_UNAVAILABLE is constructed with a supported reason.',
      expectedResult:
        'Each reason produces code 3235, level info, and the corresponding message ending in a period. The reason is retained in params.',
      patterns: {
        notFound: {
          label: 'channel not found',
          condition: 'The reason says to check the channel ID, handle, or URL.',
        },
        closed: { label: 'channel closed', condition: 'The reason says the channel is closed.' },
        suspended: {
          label: 'channel suspended',
          condition: 'The reason says the channel is suspended.',
        },
      },
    },
    playlistUnavailable: {
      id: 'unit.errors.playlistUnavailable',
      title: 'retains the playlist failure reason and HTTP status with the same public message',
      condition: 'PLAYLIST_UNAVAILABLE is constructed with an HTTP status and an internal reason.',
      expectedResult:
        'All reasons produce code 3206, level info, and the same playlist and channel guidance. The parameters retain both the HTTP status and the reason.',
      patterns: {
        forbidden: {
          label: 'access denied',
          condition: 'The status is 403 and the reason is access-denied.',
        },
        notFound: {
          label: 'not found',
          condition: 'The status is 404 and the reason is not-found.',
        },
        unsupported: {
          label: 'unsupported listing',
          condition: 'The status is 400 and the reason is unsupported.',
        },
      },
    },
    transcriptClassification: {
      id: 'unit.errors.transcriptClassification',
      title: 'reports the public transcript error with its code, level, and message',
      condition: 'An application error is constructed for a known transcript failure.',
      expectedResult:
        'The error exposes the expected name, code, level, and complete public message with any supplied parameters substituted.',
      patterns: {
        invalidCursor: {
          label: 'invalid cursor',
          condition: 'The supplied cursor is invalid.',
          expectedResult:
            'The error has code 2006, level info, and the public message for this condition.',
        },
        preparation: {
          label: 'preparation failure',
          condition: 'The server cannot prepare yt-dlp.',
          expectedResult:
            'The error has code 3101, level error, and the public message for this condition.',
        },
        listFailure: {
          label: 'list retrieval failure',
          condition: 'The subtitle list cannot be retrieved.',
          expectedResult:
            'The error has code 3102, level warn, and the public message for this condition.',
        },
        invalidList: {
          label: 'invalid list data',
          condition: 'The retrieved list is invalid for the video.',
          expectedResult:
            'The error has code 3103, level error, and the public message for this condition.',
        },
        unknownLiveStatus: {
          label: 'unknown live status',
          condition: 'The live status of the video cannot be determined.',
          expectedResult:
            'The error has code 3104, level warn, and the public message for this condition.',
        },
        live: {
          label: 'live stream',
          condition: 'The stream is currently live.',
          expectedResult:
            'The error has code 3105, level info, and the public message for this condition.',
        },
        upcoming: {
          label: 'upcoming stream',
          condition: 'The stream has not started.',
          expectedResult:
            'The error has code 3105, level info, and the public message for this condition.',
        },
        archiveProcessing: {
          label: 'recording in progress',
          condition: 'The stream has ended and the recording is still being processed.',
          expectedResult:
            'The error has code 3106, level info, and the public message for this condition.',
        },
        missingManualList: {
          label: 'missing manual list',
          condition: 'The response contains no manual subtitle list.',
          expectedResult:
            'The error has code 3107, level warn, and the public message for this condition.',
        },
        missingAutomaticList: {
          label: 'missing automatic list',
          condition: 'The response contains no automatic subtitle list.',
          expectedResult:
            'The error has code 3107, level warn, and the public message for this condition.',
        },
        unresolvedManual: {
          label: 'unresolved manual subtitles',
          condition: 'Eligibility cannot be determined for the manual list.',
          expectedResult:
            'The error has code 3108, level warn, and the public message for this condition.',
        },
        unresolvedAutomatic: {
          label: 'unresolved automatic subtitles',
          condition: 'Eligibility cannot be determined for the automatic list.',
          expectedResult:
            'The error has code 3108, level warn, and the public message for this condition.',
        },
        noSubtitles: {
          label: 'no eligible subtitles',
          condition: 'Both lists have been checked and contain no eligible subtitles.',
          expectedResult:
            'The error has code 3109, level info, and the public message for this condition.',
        },
        download: {
          label: 'download failure',
          condition: 'Retrieving the selected subtitle failed.',
          expectedResult:
            'The error has code 3111, level warn, and the public message for this condition.',
        },
        listOutput: {
          label: 'list output exceeds limit',
          condition:
            'Standard output for the list command exceeds its configured limit of 8192 bytes.',
          expectedResult:
            'The error has code 3112, level warn, and the public message for this condition.',
        },
        downloadDiagnostics: {
          label: 'download diagnostics exceed limit',
          condition:
            'Standard error for the download command exceeds its configured limit of 4096 bytes.',
          expectedResult:
            'The error has code 3112, level warn, and the public message for this condition.',
        },
        webVttSize: {
          label: 'WebVTT input too large',
          condition: 'Reading the WebVTT file exceeds the configured limit of 6000 bytes.',
          expectedResult:
            'The error has code 3113, level warn, and the public message for this condition.',
        },
        invalidWebVtt: {
          label: 'invalid WebVTT',
          condition: 'The WebVTT document cannot be parsed.',
          expectedResult:
            'The error has code 3114, level warn, and the public message for this condition.',
        },
        pageSize: {
          label: 'page too large',
          condition:
            'No transcript page fits within the configured response limit of 2000 characters.',
          expectedResult:
            'The error has code 3115, level warn, and the public message for this condition.',
        },
        storeSize: {
          label: 'transcript too large to store',
          condition: 'The entire transcript exceeds the configured storage limit of 9000 bytes.',
          expectedResult:
            'The error has code 3116, level warn, and the public message for this condition.',
        },
        missingResult: {
          label: 'saved result unavailable',
          condition: 'A valid cursor refers to a transcript that the store can no longer provide.',
          expectedResult:
            'The error has code 3117, level info, and the public message for this condition.',
        },
        timeout: {
          label: 'request timeout',
          condition: 'The entire transcript request exceeded its configured deadline of 4500 ms.',
          expectedResult:
            'The error has code 3118, level warn, and the public message for this condition.',
        },
        noMatchingSubtitles: {
          label: 'no matching subtitles',
          condition: 'No downloadable track satisfies the requested criteria.',
          expectedResult: 'The error has code 3119, level info, and a fixed public message.',
        },
        incompleteList: {
          label: 'incomplete list',
          condition: 'A final warning reports missing subtitle languages.',
          expectedResult: 'The error has code 3120, level warn, and no private warning details.',
        },
      },
    },
    connectionRequired: {
      id: 'unit.errors.connectionRequired',
      title: 'shows the login command for the current client configuration',
      condition: 'AUTH_CONNECTION_REQUIRED is constructed with the login command.',
      expectedResult:
        'The public error has code 3201, level info, and the exact command for recovery. Only loginCommand is in params and cause is absent.',
      patterns: {
        firstLogin: {
          label: 'first login',
          condition: 'The client configuration has never been saved.',
          expectedResult: 'The message instructs the user to run auth login --client-file <path>.',
        },
        savedConfig: {
          label: 'saved configuration',
          condition: 'Client settings are available but no channel is registered.',
          expectedResult: 'The message instructs the user to run auth login without a file option.',
        },
      },
    },
    authStoreClassification: {
      id: 'unit.errors.authStoreClassification',
      title: 'reports the Google connection or credential store failure and its recovery action',
      condition: 'A Google connection or credential store error is constructed without options.',
      expectedResult:
        'The name, code, level and fixed recovery message match the failure, params is empty, and cause is absent.',
      patterns: {
        locked: {
          label: 'locked credential store',
          condition: 'The name is AUTH_STORE_LOCKED.',
          expectedResult:
            'Code 3203 and level warn instruct the user to unlock the store and retry.',
        },
        unavailable: {
          label: 'unavailable credential store',
          condition: 'The name is AUTH_STORE_UNAVAILABLE.',
          expectedResult:
            'Code 3204 and level error instruct the user to check secure storage availability and configuration.',
        },
        loginAborted: {
          label: 'interrupted login',
          condition: 'The name is AUTH_LOGIN_ABORTED.',
          expectedResult: 'Code 3208 and level info instruct the user to restart login.',
        },
        revocationInProgress: {
          label: 'revocation in progress',
          condition: 'The name is AUTH_REVOCATION_IN_PROGRESS.',
          expectedResult:
            'Code 3209 and level warn instruct the user to finish logout, then log in.',
        },
        registrationChanged: {
          label: 'changed registration',
          condition: 'The name is AUTH_REGISTRATION_CHANGED.',
          expectedResult:
            'Code 3210 and level warn instruct the user to wait and retry the command.',
        },
        tokenMismatch: {
          label: 'channel token mismatch',
          condition: 'The name is AUTH_CHANNEL_TOKEN_MISMATCH.',
          expectedResult:
            'Code 3211 and level warn instruct the user to restart login and confirm the channel.',
        },
        selectionAborted: {
          label: 'interrupted channel selection',
          condition: 'The name is AUTH_CHANNEL_SELECTION_ABORTED.',
          expectedResult: 'Code 3230 and level info instruct the user to run auth use again.',
        },
        logoutAborted: {
          label: 'interrupted logout',
          condition: 'The name is AUTH_LOGOUT_ABORTED.',
          expectedResult: 'Code 3232 and level info instruct the user to run auth logout again.',
        },
        clientFileRequired: {
          label: 'missing client file option',
          condition: 'The name is AUTH_CLIENT_FILE_REQUIRED.',
          expectedResult:
            'Code 3212 and level info tell the user to supply the desktop app file on first login.',
        },
        clientFileUnexpected: {
          label: 'unexpected client file option',
          condition: 'The name is AUTH_CLIENT_FILE_UNEXPECTED.',
          expectedResult:
            'Code 3213 and level info tell the user to omit the option for saved settings.',
        },
        clientFileUnreadable: {
          label: 'unreadable client file',
          condition: 'The name is AUTH_CLIENT_FILE_UNREADABLE.',
          expectedResult:
            'Code 3214 and level warn tell the user to check the path and read permissions.',
        },
        requestFailed: {
          label: 'login request preparation',
          condition: 'The name is AUTH_LOGIN_REQUEST_FAILED.',
          expectedResult:
            'Code 3216, level error. Restart login and report the error code if preparation keeps failing.',
        },
        listenerFailed: {
          label: 'callback listener failure',
          condition: 'The name is AUTH_CALLBACK_LISTENER_FAILED.',
          expectedResult: 'Code 3217, level error. Check loopback connectivity and restart login.',
        },
        displayFailed: {
          label: 'consent URL display failure',
          condition: 'The name is AUTH_LOGIN_URL_DISPLAY_FAILED.',
          expectedResult: 'Code 3218, level error. Check terminal output and restart login.',
        },
        consentDenied: {
          label: 'consent denied',
          condition: 'The name is AUTH_CONSENT_DENIED.',
          expectedResult: 'Code 3220, level info. Restart login if access is desired.',
        },
        consentFailed: {
          label: 'authorization failure',
          condition: 'The name is AUTH_CONSENT_FAILED.',
          expectedResult:
            'Code 3221, level warn. Restart login and check OAuth client settings if the problem persists.',
        },
        callbackTimeout: {
          label: 'callback timeout',
          condition: 'The name is AUTH_CALLBACK_TIMEOUT.',
          expectedResult:
            'Code 3222, level warn. Restart login and complete consent in the browser.',
        },
        storedTokenRejected: {
          label: 'rejected saved token',
          condition: 'The name is AUTH_STORED_TOKEN_REJECTED.',
          expectedResult:
            'Code 3202, level warn. Google rejected the saved refresh token. Run youtube-mcp-server auth login to reauthorize the affected channel.',
        },
        channelUnconfirmed: {
          label: 'unconfirmed channel',
          condition: 'The name is AUTH_CHANNEL_UNCONFIRMED.',
          expectedResult:
            'Code 3205, level warn. Could not identify a single YouTube channel for this authorization. Restart login and confirm the intended channel.',
        },
        tokenExchangeFailed: {
          label: 'authorization code exchange failure',
          condition: 'The name is AUTH_TOKEN_EXCHANGE_FAILED.',
          expectedResult:
            'Code 3223, level warn. Could not exchange the Google authorization code. Restart login to obtain a new code.',
        },
        tokenRefreshFailed: {
          label: 'credential verification failure',
          condition: 'The name is AUTH_TOKEN_REFRESH_FAILED.',
          expectedResult:
            'Code 3224, level warn. Could not verify the saved Google credential. Check the connection and try again.',
        },
        tokenTimeout: {
          label: 'token timeout',
          condition: 'The name is AUTH_TOKEN_TIMEOUT.',
          expectedResult:
            'Code 3225, level warn. The Google token request timed out. Check the connection and try again.',
        },
        tokenResponseInvalid: {
          label: 'invalid token response',
          condition: 'The name is AUTH_TOKEN_RESPONSE_INVALID.',
          expectedResult:
            'Code 3226, level error. Google returned an unusable token response. Try again. If the problem persists, report the error code.',
        },
        scopeNotGranted: {
          label: 'YouTube read access not granted',
          condition: 'The name is AUTH_SCOPE_NOT_GRANTED.',
          expectedResult:
            'Code 3227, level warn. YouTube read access was not granted. Restart login and approve the requested YouTube access.',
        },
        refreshTokenRequired: {
          label: 'missing refresh token',
          condition: 'The name is AUTH_REFRESH_TOKEN_REQUIRED.',
          expectedResult:
            'Code 3228, level warn. No refresh token is available for this channel. Restart login and approve access for the intended channel.',
        },
      },
    },
    writeScopeNotGranted: {
      id: 'unit.errors.writeScopeNotGranted',
      title: 'explains how to grant write access for the selected channel',
      condition: 'AUTH_WRITE_SCOPE_NOT_GRANTED is constructed without options.',
      expectedResult:
        'Code 3233 and level warn accompany the auth login instruction for the selected channel. Params is empty and cause is absent.',
    },
    commentReadScopeNotGranted: {
      id: 'unit.errors.commentReadScopeNotGranted',
      title: 'explains how to grant comment reading access for the selected channel',
      condition: 'AUTH_COMMENT_READ_SCOPE_NOT_GRANTED is constructed without options.',
      expectedResult:
        'Code 3236 and level warn accompany the required youtube.force-ssl scope and auth login instruction. Params is empty and cause is absent.',
    },
    likedPlaylistIdUnavailable: {
      id: 'unit.errors.likedPlaylistIdUnavailable',
      title: 'reports that the selected channel has no available Liked videos playlist ID',
      condition: 'LIKED_PLAYLIST_ID_UNAVAILABLE is constructed without options.',
      expectedResult:
        'Code 3234 and level info accompany the instruction to check Liked videos on YouTube. Params is empty and cause is absent.',
    },
    revocationUnconfirmed: {
      id: 'unit.errors.revocationUnconfirmed',
      title: 'reports why revocation was unconfirmed and how to retry logout',
      condition: 'AUTH_REVOCATION_UNCONFIRMED is constructed with a revocation failure reason.',
      expectedResult:
        'Code 3231 and level warn report the reason and instruct the user to run auth logout again. Params contains only the reason and cause is absent.',
      patterns: {
        timeout: { label: 'timeout', condition: 'The reason is timeout.' },
        requestFailed: { label: 'request failed', condition: 'The reason is request-failed.' },
        unexpectedResponse: {
          label: 'unexpected response',
          condition: 'The reason is unexpected-response.',
        },
      },
    },
    invalidAuthStoreRecord: {
      id: 'unit.errors.invalidAuthStoreRecord',
      title: 'exposes a fixed record error with a diagnostic reason',
      condition: 'AUTH_STORE_RECORD_INVALID is constructed with a supported reason.',
      expectedResult:
        'The name, code 3207, level error and recovery message are fixed. Only the reason is kept in params, and cause is absent.',
      patterns: {
        invalidJson: {
          label: 'invalid JSON',
          condition: 'The reason is invalid-json.',
          expectedResult: 'The diagnostic reason identifies invalid JSON syntax.',
        },
        invalidState: {
          label: 'invalid state',
          condition: 'The reason is invalid-state.',
          expectedResult: 'The diagnostic reason identifies an invalid record structure.',
        },
      },
    },
    invalidAuthClientFile: {
      id: 'unit.errors.invalidAuthClientFile',
      title:
        'identifies an invalid client file with a fixed recovery message and diagnostic reason',
      condition: 'AUTH_CLIENT_FILE_INVALID is constructed with a supported reason.',
      expectedResult:
        'The name, code 3215, level warn and message to use a desktop app JSON file are fixed. Only the reason is kept in params, and cause is absent.',
      patterns: {
        invalidJson: {
          label: 'invalid client JSON',
          condition: 'The reason is invalid-client-json.',
          expectedResult: 'The diagnostic reason identifies invalid UTF-8 or JSON.',
        },
        invalidConfig: {
          label: 'invalid client configuration',
          condition: 'The reason is invalid-client-config.',
          expectedResult: 'The diagnostic reason identifies an invalid desktop app configuration.',
        },
      },
    },
    invalidAuthCallback: {
      id: 'unit.errors.invalidAuthCallback',
      title: 'reports an invalid callback with a fixed recovery message and diagnostic reason',
      condition: 'AUTH_CALLBACK_INVALID is constructed with a supported reason.',
      expectedResult:
        'The name, code 3219, level warn and recovery message are fixed. Only the reason is kept in params, and cause is absent.',
      patterns: {
        stateMismatch: {
          label: 'state mismatch',
          condition: 'The reason is state-mismatch.',
          expectedResult: 'The diagnostic reason identifies a failed state check.',
        },
        invalidParameters: {
          label: 'invalid parameters',
          condition: 'The reason is invalid-parameters.',
          expectedResult: 'The diagnostic reason identifies malformed callback parameters.',
        },
        earlyCallback: {
          label: 'early callback',
          condition: 'The reason is early-callback.',
          expectedResult:
            'The diagnostic reason identifies a callback that arrived before the consent URL was ready.',
        },
      },
    },
    authChannelAccessDenied: {
      id: 'unit.errors.authChannelAccessDenied',
      title: 'reports denied OAuth channel access with the actual HTTP status',
      condition: 'AUTH_CHANNEL_ACCESS_DENIED is constructed with the HTTP status.',
      expectedResult:
        'Code 3229 and level warn identify denied channel access. The recovery message includes the actual status, params contains only that status, and cause is absent.',
      patterns: {
        badRequest: {
          label: 'bad request',
          condition: 'The HTTP status is 400.',
          expectedResult: 'The message and params contain 400.',
        },
        unauthorized: {
          label: 'unauthorized',
          condition: 'The HTTP status is 401.',
          expectedResult: 'The message and params contain 401.',
        },
        forbidden: {
          label: 'forbidden',
          condition: 'The HTTP status is 403.',
          expectedResult: 'The message and params contain 403.',
        },
      },
    },
    playlistManagementTargetRejection: {
      id: 'unit.errors.playlistManagementTargetRejection',
      title: 'explains why the playlist management target was unavailable',
      condition:
        'The target was absent when its settings were requested, or YouTube rejected a dispatched write.',
      expectedResult:
        'Code 3305 and level info accompany the reason and guidance to check the channel and playlist ID.',
      patterns: {
        unsupported: {
          label: 'unsupported operation',
          condition: 'The requested operation is unsupported for the playlist.',
        },
        itemsDenied: {
          label: 'item access denied',
          condition: 'YouTube denied access to the playlist items.',
        },
        playlistDenied: {
          label: 'playlist operation denied',
          condition: 'YouTube denied the requested operation on the playlist.',
        },
        settingsNotFound: {
          label: 'playlist missing during the settings lookup',
          condition:
            'Reading the current settings returned no playlist before the update was sent.',
        },
        updateNotFound: {
          label: 'playlist missing at update',
          condition: 'YouTube could not find the playlist for an update.',
        },
        deletionNotFound: {
          label: 'playlist missing at deletion',
          condition: 'YouTube could not find the playlist for deletion.',
        },
      },
    },
    playlistUpdateRejection: {
      id: 'unit.errors.playlistUpdateRejection',
      title: 'explains which playlist update details YouTube rejected',
      condition: 'An update was rejected because of its playlist details.',
      expectedResult:
        'Code 3307 and level info accompany the reason and guidance to check the title and description.',
      patterns: {
        titleRequired: {
          label: 'title required',
          condition: 'YouTube required a playlist title.',
        },
        invalidDetails: {
          label: 'invalid details',
          condition: 'YouTube rejected the details without identifying a particular field.',
        },
      },
    },
    playlistItemNotFoundAtDeletion: {
      id: 'unit.errors.playlistItemNotFoundAtDeletion',
      title: 'identifies a missing playlist item at deletion time',
      condition: 'The playlist item was not found when its deletion was requested.',
      expectedResult: 'Code 3306 and level info identify the missing item with a fixed message.',
    },
    playlistUpdateConflict: {
      id: 'unit.errors.playlistUpdateConflict',
      title: 'explains how to recover from a conflicting playlist update',
      condition: 'A concurrent change invalidated the version used in an update.',
      expectedResult:
        'Code 3308 and level info accompany guidance to check the current settings before editing again.',
    },
    playlistUpdateInputIncomplete: {
      id: 'unit.errors.playlistUpdateInputIncomplete',
      title: 'identifies the input needed before sending a playlist update',
      condition: 'Preparing the update requires another input from the caller.',
      expectedResult: 'Returns code 3309, level info, the supplied reason and its fixed guidance.',
      patterns: {
        originalLanguage: {
          label: 'original language required',
          condition: 'Adding a translation requires the original language.',
          expectedResult: 'Directs the caller to supply originalLanguage.',
        },
        translationTitle: {
          label: 'new translation title required',
          condition: 'A translation is being added without a title.',
          expectedResult: 'Directs the caller to supply a title for the new translation.',
        },
        originalTitle: {
          label: 'new original title required',
          condition: 'The translation becoming the original lacks a usable title.',
          expectedResult:
            'Explains how to supply a title with a non-whitespace character for the new original language.',
        },
      },
    },
    playlistWriteUnconfirmed: {
      id: 'unit.errors.playlistWriteUnconfirmed',
      title: 'identifies what to check after an unconfirmed playlist write',
      condition: 'The effect of a dispatched write is unknown.',
      expectedResult: 'Returns code 3304, level warn, the supplied target and the guidance for it.',
      patterns: {
        playlists: {
          label: 'channel playlists',
          condition: 'The target is your playlists.',
          expectedResult: 'Directs the caller to check their playlists on YouTube.',
        },
        playlist: {
          label: 'target playlist',
          condition: 'The target is a single playlist.',
          expectedResult: 'Directs the caller to check the target playlist on YouTube.',
        },
        movedItem: {
          label: 'moved playlist item',
          condition: 'The target is the moved playlist item.',
          expectedResult:
            'Directs the caller to use list-playlist-items to check the current position of the same playlistItemId.',
        },
      },
    },
    playlistItemMoveRejected: {
      id: 'unit.errors.playlistItemMoveRejected',
      title: 'explains how to resolve a rejected playlist item move',
      condition: 'YouTube rejected the move with a recognized reason.',
      expectedResult: 'Returns code 3310, level info, the supplied reason and its fixed guidance.',
      patterns: {
        manualSort: {
          label: 'manual ordering required',
          condition: 'The reason is manualSortRequired.',
          expectedResult: 'Directs the caller to set the playlist to manual order on YouTube.',
        },
        invalidPosition: {
          label: 'invalid playlist position',
          condition: 'The reason is invalidPlaylistItemPosition.',
          expectedResult:
            'Directs the caller to check the current playlist order and choose a valid position.',
        },
        itemNotFound: {
          label: 'playlist item not found',
          condition: 'The reason is playlistItemNotFound.',
          expectedResult: 'Directs the caller to list the items and check the playlistItemId.',
        },
      },
    },
    playlistItemMoveTargetInvalid: {
      id: 'unit.errors.playlistItemMoveTargetInvalid',
      title: 'explains why a move target failed its checks before dispatch',
      condition: 'The requested position or playlist item failed the move checks.',
      expectedResult: 'Returns code 3311, level info, the supplied params and public guidance.',
      patterns: {
        empty: {
          label: 'empty playlist',
          condition: 'The ownership check reports zero entries.',
          expectedResult: 'Explains that the playlist contains no item to move.',
        },
        outOfRange: {
          label: 'position beyond the end of a playlist',
          condition: 'The playlist contains five entries and the destination exceeds that count.',
          expectedResult: 'Gives the valid one-based range from 1 to 5.',
        },
        missing: {
          label: 'missing playlist item',
          condition: 'The lookup returns no playlist item.',
          expectedResult: 'Directs the caller to list the items and check the playlistItemId.',
        },
        differentPlaylist: {
          label: 'item in a different playlist',
          condition: 'The returned item belongs to a different playlist.',
          expectedResult: 'Directs the caller to choose an item from the target playlist.',
        },
      },
    },
    videoAnalysisClassification: {
      id: 'unit.errors.videoAnalysisClassification',
      title: 'reports the public video analysis error with its code, level, and message',
      condition: 'An application error is constructed for a known video analysis failure.',
      expectedResult:
        'The error exposes the expected name, code, level, and complete public message with any supplied parameters substituted.',
      patterns: {
        invalidRange: {
          label: 'invalid analysis range',
          condition: 'The requested range does not fit a 600-second video.',
          expectedResult:
            'The error has code 2011, level info, and a message that states the video length twice.',
        },
        notConfigured: {
          label: 'missing Gemini API key',
          condition: 'Video analysis is requested while no Gemini API key is configured.',
          expectedResult:
            'The error has code 3401, level info, and a message that names YOUTUBE_MCP_GEMINI_API_KEY.',
        },
        authError: {
          label: 'Gemini authentication failure',
          condition: 'Gemini rejects the configured API key.',
          expectedResult:
            'The error has code 3402, level error, and the public message for this condition.',
        },
        quotaExceeded: {
          label: 'Gemini usage limit',
          condition: 'The Gemini usage limit or prepaid balance has been reached.',
          expectedResult:
            'The error has code 3403, level warn, and the public message for this condition.',
        },
        rateLimited: {
          label: 'Gemini rate limit',
          condition:
            'Gemini rejects the request because of a request limit, such as a daily limit.',
          expectedResult:
            'The error has code 3404, level warn, and the public message for this condition.',
        },
        videoRejected: {
          label: 'video rejected by Gemini',
          condition: 'Gemini cannot use the requested video.',
          expectedResult:
            'The error has code 3405, level info, and the public message for this condition.',
        },
        requestRejected: {
          label: 'request rejected by Gemini',
          condition:
            'Gemini rejects a request that would fail again unchanged, such as one for an unknown model.',
          expectedResult:
            'The error has code 3406, level error, and the public message for this condition.',
        },
        timeout: {
          label: 'analysis timeout',
          condition: 'The analysis exceeds a deadline of 50000 ms.',
          expectedResult:
            'The error has code 3407, level warn, and a message that states the deadline and possible charges.',
        },
        networkError: {
          label: 'Gemini network failure',
          condition: 'The Gemini request cannot be completed over the network.',
          expectedResult:
            'The error has code 3408, level warn, and the public message for this condition.',
        },
        apiError: {
          label: 'other Gemini API failure',
          condition: 'Gemini fails in a way not covered by the other classifications.',
          expectedResult:
            'The error has code 3409, level warn, and the public message for this condition.',
        },
        invalidResponse: {
          label: 'invalid Gemini response',
          condition: 'The Gemini response does not match the expected format.',
          expectedResult:
            'The error has code 3410, level error, and the public message for this condition.',
        },
        durationUnavailable: {
          label: 'unknown video length',
          condition: 'YouTube returns the video without a known length.',
          expectedResult:
            'The error has code 3411, level info, and a message with guidance for live and upcoming streams.',
        },
      },
    },
    invalidSearchConditions: {
      id: 'unit.errors.invalidSearchConditions',
      title: 'explains how to correct conflicting search conditions',
      condition:
        'A public reason names the conflicting arguments and a private cause contains search terms.',
      expectedResult:
        'Code 2014 at level info includes the public reason and excludes the private cause.',
    },
    invalidSearchCursor: {
      id: 'unit.errors.invalidSearchCursor',
      title: 'explains how to recover from an invalid search cursor',
      condition: 'An invalid search cursor error wraps a cause containing a private page token.',
      expectedResult:
        'Code 2015 at level info suggests using the previous nextCursor or restarting the search without exposing the token.',
    },
    retiredSubtitleCode: {
      id: 'unit.errors.transcriptClassification.noWebVtt',
      title: 'reserves the retired WebVTT error number',
      condition: 'The server excludes unavailable tracks before subtitle selection.',
      expectedResult: 'No error category uses 3110.',
    },
    uniqueCodes: {
      id: 'unit.errors.uniqueCodes',
      title: 'assigns a distinct public code to every error classification',
      condition: 'The error catalog includes all existing and transcript classifications.',
      expectedResult:
        'The number of distinct codes equals the number of configured classifications.',
    },
  },
} as const satisfies CaseSuite
