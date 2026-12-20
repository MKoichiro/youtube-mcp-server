import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const mapYoutubeApiErrorSuite = {
  testFile: 'test/unit/youtubeDataApi/mapYoutubeApiError.test.ts',
  cases: {
    quotaReasons: {
      id: 'unit.mapYoutubeApiError.quotaReasons',
      title: 'classifies each supported quota reason from both error formats',
      condition:
        'HTTP 403 supplies the reason in error.errors or a Google ErrorInfo entry with the required type and domain.',
      expectedResult:
        'Returns AppError YOUTUBE_QUOTA_EXCEEDED (3007, warn), with only the HTTP status in params and no cause.',
      patterns: {
        quotaExceeded: {
          label: 'quotaExceeded',
          condition: 'The reason is quotaExceeded.',
        },
        dailyLimitExceeded: {
          label: 'dailyLimitExceeded',
          condition: 'The reason is dailyLimitExceeded.',
        },
        dailyLimitExceededUnreg: {
          label: 'dailyLimitExceededUnreg',
          condition: 'The reason is dailyLimitExceededUnreg.',
        },
      },
    },
    rateReasons: {
      id: 'unit.mapYoutubeApiError.rateReasons',
      title: 'classifies each supported rate reason from both error formats',
      condition:
        'HTTP 403 and 429 supply the reason in error.errors or a valid Google ErrorInfo entry.',
      expectedResult:
        'Returns AppError YOUTUBE_RATE_LIMITED (3011, warn), with only the HTTP status in params and no cause.',
      patterns: {
        rateLimitExceeded: {
          label: 'rateLimitExceeded',
          condition: 'The reason is rateLimitExceeded.',
        },
        userRateLimitExceeded: {
          label: 'userRateLimitExceeded',
          condition: 'The reason is userRateLimitExceeded.',
        },
        concurrentLimitExceeded: {
          label: 'concurrentLimitExceeded',
          condition: 'The reason is concurrentLimitExceeded.',
        },
      },
    },
    authReasons: {
      id: 'unit.mapYoutubeApiError.authReasons',
      title: 'classifies each supported authentication reason from both error formats',
      condition:
        'Generic API-key requests and the first API-key playlist item request receive the same reason. HTTP 400 and 403 supply the reason in error.errors or a valid Google ErrorInfo entry.',
      expectedResult:
        'Returns AppError YOUTUBE_AUTH_ERROR (3008, error), with only the HTTP status in params and no cause.',
      patterns: {
        keyInvalid: {
          label: 'keyInvalid',
          condition: 'The reason is keyInvalid.',
        },
        keyExpired: {
          label: 'keyExpired',
          condition: 'The reason is keyExpired.',
        },
        apiKeyInvalid: {
          label: 'API_KEY_INVALID',
          condition: 'The reason is API_KEY_INVALID.',
        },
      },
    },
    permissionReasons: {
      id: 'unit.mapYoutubeApiError.permissionReasons',
      title: 'classifies each supported permission reason from both error formats',
      condition:
        'Generic API-key requests and the first API-key playlist item request receive the same reason. HTTP 400 and 403 supply the reason in error.errors or a valid Google ErrorInfo entry.',
      expectedResult:
        'Returns AppError YOUTUBE_PERMISSION_ERROR (3009, error), with only the HTTP status in params and no cause.',
      patterns: {
        accessNotConfigured: {
          label: 'accessNotConfigured',
          condition: 'The reason is accessNotConfigured.',
        },
        insufficientPermissions: {
          label: 'insufficientPermissions',
          condition: 'The reason is insufficientPermissions.',
        },
        forbidden: {
          label: 'forbidden',
          condition: 'The reason is forbidden.',
        },
        serviceDisabled: {
          label: 'SERVICE_DISABLED',
          condition: 'The reason is SERVICE_DISABLED.',
        },
        apiKeyServiceBlocked: {
          label: 'API_KEY_SERVICE_BLOCKED',
          condition: 'The reason is API_KEY_SERVICE_BLOCKED.',
        },
        apiKeyHttpReferrerBlocked: {
          label: 'API_KEY_HTTP_REFERRER_BLOCKED',
          condition: 'The reason is API_KEY_HTTP_REFERRER_BLOCKED.',
        },
        apiKeyIpAddressBlocked: {
          label: 'API_KEY_IP_ADDRESS_BLOCKED',
          condition: 'The reason is API_KEY_IP_ADDRESS_BLOCKED.',
        },
        apiKeyAndroidAppBlocked: {
          label: 'API_KEY_ANDROID_APP_BLOCKED',
          condition: 'The reason is API_KEY_ANDROID_APP_BLOCKED.',
        },
        apiKeyIosAppBlocked: {
          label: 'API_KEY_IOS_APP_BLOCKED',
          condition: 'The reason is API_KEY_IOS_APP_BLOCKED.',
        },
      },
    },
    languageReasons: {
      id: 'unit.mapYoutubeApiError.languageReasons',
      title: 'classifies each supported language reason from both error formats',
      condition: 'HTTP 400 supplies the reason in error.errors or a valid Google ErrorInfo entry.',
      expectedResult:
        'Returns AppError YOUTUBE_LANGUAGE_REJECTED (3012, info), with only the HTTP status in params and no cause.',
      patterns: {
        invalidLanguage: {
          label: 'invalidLanguage',
          condition: 'The reason is invalidLanguage.',
        },
        unsupportedLanguageCode: {
          label: 'unsupportedLanguageCode',
          condition: 'The reason is unsupportedLanguageCode.',
        },
      },
    },
    statusFallback: {
      id: 'unit.mapYoutubeApiError.statusFallback',
      title: 'classifies HTTP status when no usable reason is available',
      condition: 'The body is unavailable or contains an unknown reason.',
      expectedResult:
        'Uses the HTTP status fallback, preserves that status in params, and adds no cause.',
      patterns: {
        notModified: {
          label: '304',
          condition: 'The HTTP status is 304.',
          expectedResult: 'Returns YOUTUBE_HTTP_ERROR (3003, warn).',
        },
        badRequest: {
          label: '400',
          condition: 'The HTTP status is 400.',
          expectedResult: 'Returns YOUTUBE_HTTP_ERROR (3003, warn).',
        },
        unauthorized: {
          label: '401',
          condition: 'The HTTP status is 401.',
          expectedResult: 'Returns YOUTUBE_AUTH_ERROR (3008, error).',
        },
        forbidden: {
          label: '403',
          condition: 'The HTTP status is 403.',
          expectedResult:
            'Returns YOUTUBE_PERMISSION_ERROR (3009, error), without assuming quota exhaustion.',
        },
        notFound: {
          label: '404',
          condition: 'The HTTP status is 404 and the optional reason is videoNotFound.',
          expectedResult: 'Returns YOUTUBE_HTTP_ERROR (3003, warn), not VIDEO_UNAVAILABLE (3005).',
        },
        rateLimited: {
          label: '429',
          condition: 'The HTTP status is 429.',
          expectedResult: 'Returns YOUTUBE_RATE_LIMITED (3011, warn).',
        },
        serverErrorStart: {
          label: '500',
          condition: 'The HTTP status is 500, the start of the server error range.',
          expectedResult: 'Returns YOUTUBE_API_ERROR (3010, warn).',
        },
        serverErrorEnd: {
          label: '599',
          condition: 'The HTTP status is 599, the end of the server error range.',
          expectedResult: 'Returns YOUTUBE_API_ERROR (3010, warn).',
        },
      },
    },
    statusRestrictions: {
      id: 'unit.mapYoutubeApiError.statusRestrictions',
      title: 'applies reason rules only to their supported HTTP statuses',
      condition: 'A recognized reason is supplied with an HTTP status outside its rule.',
      expectedResult: 'Ignores that reason and uses the actual HTTP status fallback.',
      patterns: {
        quotaOnBadRequest: {
          label: 'quota reason on HTTP 400',
          condition: 'HTTP 400 contains quotaExceeded.',
          expectedResult: 'Returns YOUTUBE_HTTP_ERROR (3003).',
        },
        rateOnBadRequest: {
          label: 'rate reason on HTTP 400',
          condition: 'HTTP 400 contains rateLimitExceeded.',
          expectedResult: 'Returns YOUTUBE_HTTP_ERROR (3003).',
        },
        authOnRateLimit: {
          label: 'authentication reason on HTTP 429',
          condition: 'HTTP 429 contains keyInvalid.',
          expectedResult: 'Returns YOUTUBE_RATE_LIMITED (3011).',
        },
        permissionOnNotFound: {
          label: 'permission reason on HTTP 404',
          condition: 'HTTP 404 contains forbidden.',
          expectedResult: 'Returns YOUTUBE_HTTP_ERROR (3003).',
        },
        languageOnForbidden: {
          label: 'language reason on HTTP 403',
          condition: 'HTTP 403 contains invalidLanguage.',
          expectedResult: 'Returns YOUTUBE_PERMISSION_ERROR (3009).',
        },
      },
    },
    reasonPriority: {
      id: 'unit.mapYoutubeApiError.reasonPriority',
      title: 'uses rule priority independently of reason order and source',
      condition:
        'Competing reasons are split across both formats and reversed for HTTP 400, 403, 429, and 503.',
      expectedResult:
        'Server errors win first; applicable quota, rate, authentication, and permission rules win over lower-priority reasons regardless of ordering.',
    },
    playlistUnavailable: {
      id: 'unit.mapYoutubeApiError.playlistUnavailable',
      title: 'classifies only a matching playlist item status and reason',
      condition:
        'Both list methods receive the same reason on the first and subsequent pages. The item method uses both API-key and OAuth access and also receives a different HTTP status.',
      expectedResult:
        'Only the matching item request returns 3206 with the HTTP status and the internal reason. The other method uses its status fallback and the mismatched status returns 3003.',
      patterns: {
        unsupported: {
          label: 'unsupported operation',
          condition: 'HTTP 400 contains playlistOperationUnsupported.',
          expectedResult: 'The playlist item error records unsupported.',
        },
        inaccessible: {
          label: 'inaccessible playlist',
          condition: 'HTTP 403 contains playlistItemsNotAccessible.',
          expectedResult: 'The playlist item error records access-denied.',
        },
        history: {
          label: 'watch history',
          condition: 'HTTP 403 contains watchHistoryNotAccessible.',
          expectedResult: 'The playlist item error records unsupported.',
        },
        later: {
          label: 'watch later',
          condition: 'HTTP 403 contains watchLaterNotAccessible.',
          expectedResult: 'The playlist item error records unsupported.',
        },
        missing: {
          label: 'missing playlist',
          condition: 'HTTP 404 contains playlistNotFound.',
          expectedResult: 'The playlist item error records not-found.',
        },
      },
    },
    playlistCursor: {
      id: 'unit.mapYoutubeApiError.playlistCursor',
      title: 'classifies an upstream invalid page token for the actual page request',
      condition:
        'Both OAuth list methods and API-key playlist item requests receive invalidPageToken in Google ErrorInfo.',
      expectedResult: 'Only a continuation request with HTTP 400 returns 2008 and empty params.',
      patterns: {
        continued: {
          label: 'continuation on 400',
          condition: 'The SDK sent a page token and received HTTP 400.',
        },
        first: {
          label: 'first page on 400',
          condition: 'The SDK sent no page token and received HTTP 400.',
          expectedResult: 'Returns HTTP error 3003 with status 400.',
        },
        forbidden: {
          label: 'continuation on 403',
          condition: 'The SDK sent a page token and received HTTP 403.',
          expectedResult: 'Returns permission error 3009 with status 403.',
        },
        notFound: {
          label: 'continuation on 404',
          condition: 'The SDK sent a page token and received HTTP 404.',
          expectedResult: 'Returns HTTP error 3003 with status 404.',
        },
      },
    },
    searchConditions: {
      id: 'unit.mapYoutubeApiError.searchConditions',
      title: 'recognizes a rejected search condition',
      condition:
        'Both Google error formats carry the reason and a private message on first and continued search pages.',
      expectedResult:
        'Search HTTP 400 returns 2014 with fixed guidance and no cause. HTTP 403 returns 3009. Generic API-key and playlist item requests keep 3003 on HTTP 400.',
      patterns: {
        badRequest: { label: 'bad request', condition: 'The reason is badRequest.' },
        filter: { label: 'search filter', condition: 'The reason is invalidSearchFilter.' },
        combination: { label: 'filter combination', condition: 'The reason is invalidFilters.' },
      },
    },
    searchCursor: {
      id: 'unit.mapYoutubeApiError.searchCursor',
      title: 'recognizes a rejected token only on a continued search',
      condition:
        'Google ErrorInfo reports invalidPageToken on first and continued searches. The continued HTTP 400 may also include badRequest.',
      expectedResult:
        'Only the continued HTTP 400 returns 2015 with empty params and no private message or cause. The first page returns 3003 and HTTP 403 returns 3009.',
    },
    subscriptionCursor: {
      id: 'unit.mapYoutubeApiError.subscriptionCursor',
      title: 'distinguishes a subscription cursor from internal pagination',
      condition:
        'OAuth listings and targeted checks receive invalidPageToken on initial and continued requests.',
      expectedResult:
        'Only a continued listing with HTTP 400 returns 2017 and restart guidance without request data. Checks retain HTTP errors. API keys are excluded by the context type.',
    },
    searchFallback: {
      id: 'unit.mapYoutubeApiError.searchFallback',
      title: 'keeps an unclassified search failure as an HTTP error',
      condition:
        'A first or continued search receives HTTP 400 with no body or an unknown reason and a message mentioning badRequest and invalidPageToken.',
      expectedResult: 'Returns 3003 with the HTTP status and no cause.',
    },
    searchPriority: {
      id: 'unit.mapYoutubeApiError.searchPriority',
      title: 'preserves shared error priorities for a search',
      condition:
        'First and continued searches receive invalidSearchFilter and invalidPageToken together with another reason in Google ErrorInfo.',
      expectedResult: 'Uses the shared classification with only the HTTP status in params.',
      patterns: {
        auth: {
          label: 'API key',
          condition: 'HTTP 400 includes API_KEY_INVALID.',
          expectedResult: 'Returns 3008.',
        },
        config: {
          label: 'API configuration',
          condition: 'HTTP 400 includes SERVICE_DISABLED.',
          expectedResult: 'Returns 3009.',
        },
        permission: {
          label: 'permissions',
          condition: 'HTTP 400 includes insufficientPermissions.',
          expectedResult: 'Returns 3009.',
        },
        quota: {
          label: 'quota',
          condition: 'HTTP 403 includes quotaExceeded.',
          expectedResult: 'Returns 3007.',
        },
        rate: {
          label: 'rate limit',
          condition: 'HTTP 403 includes rateLimitExceeded.',
          expectedResult: 'Returns 3011.',
        },
        server: {
          label: 'server failure',
          condition: 'HTTP 503 includes quotaExceeded.',
          expectedResult: 'Returns 3010.',
        },
      },
    },
    commentTarget: {
      id: 'unit.mapYoutubeApiError.commentTarget',
      title: 'matches a missing comment target to the requested resource',
      condition:
        'Each of the three comment lookups receives the same HTTP 404 reason. The matching lookup also receives that reason on HTTP 403.',
      expectedResult:
        'Only the matching lookup returns 3014 with the requested target. The other lookups return 3003. HTTP 403 returns 3009.',
      patterns: {
        video: { label: 'video', condition: 'The reason is videoNotFound.' },
        channel: { label: 'channel', condition: 'The reason is channelNotFound.' },
        parent: { label: 'parent comment', condition: 'The reason is commentNotFound.' },
      },
    },
    commentCursor: {
      id: 'unit.mapYoutubeApiError.commentCursor',
      title: 'identifies an invalid comment continuation token',
      condition:
        'Google ErrorInfo reports invalidPageToken on HTTP 400 for the first and subsequent pages and on HTTP 403 for the subsequent page.',
      expectedResult:
        'The continued HTTP 400 returns 2010 with empty params. The first page returns 3003 and HTTP 403 returns 3009.',
      patterns: {
        threads: { label: 'threads', condition: 'The request lists video comment threads.' },
        replies: { label: 'replies', condition: 'The request lists replies to a parent comment.' },
      },
    },
    commentsDisabled: {
      id: 'unit.mapYoutubeApiError.commentsDisabled',
      title: 'recognizes disabled comments on a thread listing',
      condition:
        'Video and channel thread listings receive commentsDisabled on HTTP 403 and 404. Reply and playlist item listings receive it on HTTP 403.',
      expectedResult:
        'HTTP 403 on either thread listing returns 3013 with empty params. Their HTTP 404 returns 3003. Reply and playlist item listings return 3009.',
    },
    commentFallback: {
      id: 'unit.mapYoutubeApiError.commentFallback',
      title: 'uses the HTTP fallback for general comment lookup failures',
      condition:
        'All three lookups receive a 403 with forbidden and a 404 that mentions videoNotFound only in the message.',
      expectedResult: 'HTTP 403 returns permission error 3009. HTTP 404 returns HTTP error 3003.',
    },
    commentPriority: {
      id: 'unit.mapYoutubeApiError.commentPriority',
      title: 'preserves shared YouTube error priorities for a thread listing',
      condition: 'The response reports commentsDisabled in its error entries.',
      expectedResult:
        'Applies the shared quota, rate, or server error with the response status in params.',
      patterns: {
        quota: {
          label: 'quota',
          condition: 'HTTP 403 also reports quotaExceeded and rateLimitExceeded.',
          expectedResult: 'Returns 3007.',
        },
        rate: {
          label: 'rate',
          condition: 'HTTP 403 also reports rateLimitExceeded.',
          expectedResult: 'Returns 3011.',
        },
        tooMany: {
          label: 'HTTP 429',
          condition: 'HTTP 429 has no other reason.',
          expectedResult: 'Returns 3011.',
        },
        server: {
          label: 'server',
          condition: 'HTTP 503 also reports quotaExceeded.',
          expectedResult: 'Returns 3010.',
        },
      },
    },
    commentContextType: {
      id: 'unit.mapYoutubeApiError.commentContextType',
      title: 'restricts comment requests to OAuth and disallows pagination for lookups by ID',
      condition:
        'The authentication method, thread request target and page token flags are checked at compile time.',
      expectedResult:
        'Both methods require OAuth. Thread requests specify a video, channel or comment thread. Thread and reply lookups by ID require a false page token flag.',
    },
    commentWriteTarget: {
      id: 'unit.mapYoutubeApiError.commentWriteTarget',
      title: 'identifies a missing target after sending a comment request',
      condition:
        'The operation receives a method-specific reason on HTTP 404 and 403. A deletion receives the same reason on 404.',
      expectedResult:
        'HTTP 404 returns 3014 with the appropriate target. HTTP 403 returns 3009. The deletion uses the generic HTTP error 3003.',
      patterns: {
        video: { label: 'video', condition: 'A new parent comment receives videoNotFound.' },
        channel: { label: 'channel', condition: 'A new parent comment receives channelNotFound.' },
        parent: {
          label: 'reply destination',
          condition: 'A reply receives parentCommentNotFound.',
        },
        editParent: {
          label: 'parent edit',
          condition: 'An edit to a parent receives commentNotFound.',
        },
        editReply: {
          label: 'reply edit',
          condition: 'An edit to a reply receives commentNotFound.',
        },
      },
    },
    commentWriteRejected: {
      id: 'unit.mapYoutubeApiError.commentWriteRejected',
      title: 'explains why YouTube rejected a comment request',
      condition:
        'A write receives a known reason in either error format with a private message on HTTP 400 and 403. A read receives the same reason on 400.',
      expectedResult:
        'Only the HTTP 400 write returns 3607 with guidance specific to the method and reason, without the private message or cause. HTTP 403 returns 3009 and the read returns 3003.',
      patterns: {
        required: { label: 'empty text', condition: 'A post receives commentTextRequired.' },
        long: { label: 'long text', condition: 'A reply receives commentTextTooLong.' },
        video: { label: 'missing video', condition: 'A post receives channelOrVideoIdMissing.' },
        parent: { label: 'missing parent', condition: 'A reply receives parentIdMissing.' },
        metadata: { label: 'metadata', condition: 'A reply edit receives invalidCommentMetadata.' },
        reply: { label: 'unsupported reply', condition: 'A reply receives operationNotSupported.' },
        edit: { label: 'unsupported edit', condition: 'An edit receives operationNotSupported.' },
        process: { label: 'post failure', condition: 'A post receives processingFailure.' },
        deletion: {
          label: 'ambiguous deletion',
          condition: 'A deletion receives processingFailure.',
        },
      },
    },
    commentWriteFallback: {
      id: 'unit.mapYoutubeApiError.commentWriteFallback',
      title: 'keeps common authentication and limit handling on all comment writes',
      condition:
        'The four methods receive missing or unknown reasons, disabled comments, conflicting limits and reasons from other methods.',
      expectedResult:
        'OAuth 401 and unrelated 400 reasons give 3003. Permission denial gives 3009. Disabled comments give 3013, with quota 3007 and rate limits 3011 taking precedence. Private reasons stay private.',
    },
    commentWriteContext: {
      id: 'unit.mapYoutubeApiError.commentWriteContext',
      title: 'restricts comment rejections to dispatched writes',
      condition:
        'The write context, allowed authentication, page token flag and required edit and deletion targets are checked at compile time.',
      expectedResult:
        'Only OAuth with no page token is allowed. Changes to existing comments require a target. Writes cannot be passed as read contexts.',
    },
    channelLookup: {
      id: 'unit.mapYoutubeApiError.channelLookup',
      title: 'classifies an authenticated channel lookup',
      condition: 'The tool calls channels.list using OAuth and sends no page token.',
      expectedResult:
        'Returns the public error for the HTTP response with its status and no cause.',
      patterns: {
        unauthorized: {
          label: 'key reason on an OAuth request',
          condition: 'HTTP 401 contains keyInvalid.',
          expectedResult: 'Returns HTTP error 3003.',
        },
        forbidden: {
          label: 'playlist item access reason',
          condition: 'HTTP 403 contains playlistItemsNotAccessible.',
          expectedResult: 'Returns permission error 3009.',
        },
        missingPlaylist: {
          label: 'missing playlist reason',
          condition: 'HTTP 404 contains playlistNotFound.',
          expectedResult: 'Returns HTTP error 3003.',
        },
        token: {
          label: 'invalid token on a first-page request',
          condition: 'HTTP 400 contains invalidPageToken.',
          expectedResult: 'Returns HTTP error 3003.',
        },
        quota: {
          label: 'quota exceeded',
          condition: 'HTTP 403 contains quotaExceeded.',
          expectedResult: 'Returns quota error 3007.',
        },
      },
    },
    publicChannelLookup: {
      id: 'unit.mapYoutubeApiError.publicChannelLookup',
      title: 'classifies a public channel lookup using the server API key',
      condition: 'An API-key channels.list request receives an HTTP error for a handle lookup.',
      expectedResult:
        'Returns the fixed public error with only the HTTP status in params and no upstream message or cause.',
      patterns: {
        unauthorized: {
          label: 'unauthorized without a reason',
          condition: 'HTTP 401 contains no structured reason.',
          expectedResult: 'Returns API-key authentication error 3008.',
        },
        invalidKey: {
          label: 'invalid API key',
          condition: 'HTTP 400 contains keyInvalid.',
          expectedResult: 'Returns API-key authentication error 3008.',
        },
        quota: {
          label: 'quota exceeded together with an invalid key',
          condition: 'HTTP 403 contains keyInvalid and quotaExceeded.',
          expectedResult: 'Returns quota error 3007.',
        },
      },
    },
    publicChannelUnavailable: {
      id: 'unit.mapYoutubeApiError.publicChannelUnavailable',
      title: 'classifies an explicit channel rejection only for public channel requests',
      condition:
        'The same structured rejection is passed to API-key channel and playlist listings and to other request contexts.',
      expectedResult:
        'Public channel requests return 3235 with only the fixed reason. OAuth, playlist item and generic API-key requests keep their HTTP or permission classification.',
      patterns: {
        missing: { label: 'missing channel', condition: 'HTTP 404 contains channelNotFound.' },
        closed: { label: 'closed channel', condition: 'HTTP 403 contains channelClosed.' },
        suspended: { label: 'suspended channel', condition: 'HTTP 403 contains channelSuspended.' },
      },
    },
    publicChannelFallback: {
      id: 'unit.mapYoutubeApiError.publicChannelFallback',
      title: 'preserves common errors for public channel requests',
      condition:
        'API-key channel and playlist listings receive a misleading message and the given structured reasons.',
      expectedResult:
        'Uses the existing classification with the actual HTTP status and no upstream cause.',
      patterns: {
        wrongForbidden: {
          label: 'not found on HTTP 403',
          condition: 'Only channelNotFound is present.',
          expectedResult: 'Returns permission error 3009.',
        },
        wrongNotFound: {
          label: 'closed on HTTP 404',
          condition: 'Only channelClosed is present.',
          expectedResult: 'Returns HTTP error 3003.',
        },
        noReason: {
          label: 'message without a reason',
          condition: 'HTTP 404 mentions channelNotFound only in the message.',
          expectedResult: 'Returns HTTP error 3003.',
        },
        quota: {
          label: 'quota takes precedence',
          condition: 'HTTP 403 includes channelClosed and quotaExceeded.',
          expectedResult: 'Returns quota error 3007.',
        },
        rate: {
          label: 'rate limit takes precedence',
          condition: 'HTTP 403 includes channelClosed and rateLimitExceeded.',
          expectedResult: 'Returns rate error 3011.',
        },
        auth: {
          label: 'API key takes precedence',
          condition: 'HTTP 403 includes channelClosed and keyInvalid.',
          expectedResult: 'Returns authentication error 3008.',
        },
        config: {
          label: 'API configuration takes precedence',
          condition: 'HTTP 403 includes channelClosed and SERVICE_DISABLED.',
          expectedResult: 'Returns permission error 3009.',
        },
        server: {
          label: 'server failure takes precedence',
          condition: 'HTTP 503 includes channelClosed.',
          expectedResult: 'Returns server error 3010.',
        },
      },
    },
    playlistFallback: {
      id: 'unit.mapYoutubeApiError.playlistFallback',
      title: 'uses the appropriate HTTP or permission error for listing requests',
      condition:
        'Both OAuth list methods receive a continued request failure with unrelated reasons in the body message.',
      expectedResult: 'Uses the HTTP status and the structured reason to choose the public error.',
      patterns: {
        unauthorized: {
          label: 'unauthorized OAuth request',
          condition: 'HTTP 401 contains keyInvalid.',
          expectedResult: 'Returns 3003 instead of advising the user about an API key.',
        },
        authReason: {
          label: 'API key reason',
          condition: 'HTTP 400 contains keyInvalid.',
          expectedResult: 'Returns 3003.',
        },
        languageReason: {
          label: 'language reason',
          condition: 'HTTP 400 contains invalidLanguage.',
          expectedResult: 'Returns 3003.',
        },
        permission: {
          label: 'permission reason',
          condition: 'HTTP 400 contains insufficientPermissions.',
          expectedResult: 'Returns 3009.',
        },
        forbidden: {
          label: 'unclassified forbidden response',
          condition: 'HTTP 403 has no recognized reason.',
          expectedResult: 'Returns 3009.',
        },
        notFound: {
          label: 'unclassified missing response',
          condition: 'HTTP 404 has no recognized reason.',
          expectedResult: 'Returns 3003.',
        },
      },
    },
    playlistPriority: {
      id: 'unit.mapYoutubeApiError.playlistPriority',
      title: 'resolves competing reasons across both response formats',
      condition:
        'API-key and OAuth playlist item requests receive the same response on a continued page. Competing reasons are supplied in both orders.',
      expectedResult:
        'Returns the highest priority classification without copying the response body.',
      patterns: {
        server: {
          label: 'server failure',
          condition: 'HTTP 503 includes playlist, quota, and invalid key reasons.',
          expectedResult: 'Returns 3010.',
        },
        tooMany: {
          label: 'too many requests',
          condition: 'HTTP 429 includes playlist, cursor, and invalid key reasons.',
          expectedResult: 'Returns 3011.',
        },
        quota: {
          label: 'quota before rate or playlist',
          condition: 'HTTP 403 includes playlist, rate, quota, and invalid key reasons.',
          expectedResult: 'Returns 3007.',
        },
        rate: {
          label: 'rate before playlist',
          condition: 'HTTP 403 includes playlist, rate, and disabled service reasons.',
          expectedResult: 'Returns 3011.',
        },
        cursor: {
          label: 'cursor before playlist',
          condition: 'HTTP 400 includes playlist and cursor reasons.',
          expectedResult: 'Returns 2008.',
        },
        playlist: {
          label: 'playlist before general permission',
          condition: 'HTTP 403 includes forbidden and playlistItemsNotAccessible.',
          expectedResult: 'Returns 3206 with reason access-denied.',
        },
        unauthorized: {
          label: 'unauthorized response',
          condition: 'HTTP 401 includes a reason that does not identify a key error.',
          expectedResult: 'API-key access returns 3008. OAuth returns 3003.',
        },
        badKeyWithDenial: {
          label: 'invalid key before a key restriction or playlist denial',
          condition:
            'HTTP 403 includes playlistItemsNotAccessible, API_KEY_SERVICE_BLOCKED, and keyInvalid.',
          expectedResult:
            'API-key access returns 3008. OAuth returns 3206 with reason access-denied.',
        },
        configWithDenial: {
          label: 'key restriction before playlist denial',
          condition: 'HTTP 403 includes playlistItemsNotAccessible and API_KEY_IP_ADDRESS_BLOCKED.',
          expectedResult:
            'API-key access returns 3009. OAuth returns 3206 with reason access-denied.',
        },
        badKeyWithCursor: {
          label: 'invalid key before an invalid page token',
          condition: 'HTTP 400 includes invalidPageToken and API_KEY_INVALID.',
          expectedResult: 'API-key access returns 3008. OAuth returns 2008.',
        },
        configWithCursor: {
          label: 'service configuration before an invalid page token',
          condition: 'HTTP 400 includes SERVICE_DISABLED and invalidPageToken.',
          expectedResult: 'API-key access returns 3009. OAuth returns 2008.',
        },
        permissionWithDenial: {
          label: 'playlist denial before general permission',
          condition: 'HTTP 403 includes insufficientPermissions and playlistItemsNotAccessible.',
          expectedResult: 'Both methods return 3206 with reason access-denied.',
        },
        keyOnNotFound: {
          label: 'playlist missing with a key reason on HTTP 404',
          condition: 'HTTP 404 includes playlistNotFound and API_KEY_INVALID.',
          expectedResult: 'Both methods return 3206 with reason not-found.',
        },
        history: {
          label: 'watch history before access denial',
          condition: 'HTTP 403 includes watchHistoryNotAccessible and playlistItemsNotAccessible.',
          expectedResult: 'Returns 3206 with reason unsupported in either order.',
        },
        later: {
          label: 'watch later before access denial',
          condition: 'HTTP 403 includes watchLaterNotAccessible and playlistItemsNotAccessible.',
          expectedResult: 'Returns 3206 with reason unsupported in either order.',
        },
      },
    },
    otherContexts: {
      id: 'unit.mapYoutubeApiError.otherContexts',
      title: 'keeps playlist classifications out of other YouTube requests',
      condition:
        'Other request contexts receive invalidPageToken on 400, playlistNotFound on 404 and playlistItemsNotAccessible on 403.',
      expectedResult:
        'Both contexts return 3003 for statuses 400 and 404. The forbidden response follows its own context.',
      patterns: {
        apiKey: {
          label: 'API key request',
          condition: 'The request uses an API key.',
          expectedResult: 'HTTP 403 returns the permission error 3009.',
        },
        login: {
          label: 'channel login',
          condition: 'The request checks the login channel.',
          expectedResult: 'HTTP 403 returns the channel access error 3229.',
        },
      },
    },
    errorInfoMetadata: {
      id: 'unit.mapYoutubeApiError.errorInfoMetadata',
      title: 'requires both the Google ErrorInfo type and domain',
      condition:
        'HTTP 400 details contain keyInvalid with missing, null, or incorrect type and domain values.',
      expectedResult:
        'Returns YOUTUBE_HTTP_ERROR (3003) for every unrecognized metadata combination.',
    },
    malformedBodies: {
      id: 'unit.mapYoutubeApiError.malformedBodies',
      title: 'keeps status fallback for absent or malformed error containers',
      condition:
        'HTTP 403 receives undefined, null, primitives, arrays, missing error, or non-array errors and details.',
      expectedResult:
        'Returns YOUTUBE_PERMISSION_ERROR (3009) without throwing or inferring quota exhaustion.',
    },
    malformedEntries: {
      id: 'unit.mapYoutubeApiError.malformedEntries',
      title: 'ignores malformed and unknown entries without losing valid reasons',
      condition:
        'Both formats contain invalid entries and non-string, unknown, case-changed, or padded reasons; valid reasons are appended or supplied alongside a malformed container in the other format.',
      expectedResult:
        'Invalid entries alone use status fallback; valid reasons remain usable despite invalid sibling entries or a malformed container in the other format.',
    },
    publicErrorBoundary: {
      id: 'unit.mapYoutubeApiError.publicErrorBoundary',
      title: 'keeps fixed public messages and excludes the original error payload',
      condition:
        'All seven HTTP classifications receive bodies containing a conflicting error.code, private messages, and unrelated secret fields.',
      expectedResult:
        'Returns the expected fixed message, real HTTP status only in params, and no cause or private payload; the original body is unchanged.',
    },
    requiredStatusType: {
      id: 'unit.mapYoutubeApiError.requiredStatusType',
      title: 'requires numeric httpStatus parameters for every added classification',
      condition:
        'AppErrorArgs is checked for all six new names with valid, missing, null, undefined, and string parameters.',
      expectedResult:
        'Type checking accepts numeric httpStatus and rejects every omitted or incorrectly typed required parameter.',
    },
  },
} as const satisfies CaseSuite
