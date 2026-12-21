import { describe, expectTypeOf, it } from 'vitest'

import type { AppError, AppErrorArgs, AppErrorOptions, ErrorName } from '#src/errors/index'
import type { failure } from '#src/result/index'
import { caseTitle } from '#test/cases/helpers'
import { errorParamsSuite } from '#test/cases/unit/errors/errorParams'

const cases = errorParamsSuite.cases

type ConstructorArgs = ConstructorParameters<typeof AppError>
type FailureArgs = Parameters<typeof failure>

// npm run typecheck verifies the expectTypeOf assertions.
// npm run check includes static type checks alongside Vitest execution.
describe('Application error parameter types', () => {
  it(caseTitle(cases.requiredParameters), () => {
    type ValidArgs =
      | ['YOUTUBE_HTTP_ERROR', { params: { httpStatus: number } }]
      | ['YOUTUBE_TIMEOUT', { params: { timeoutMs: number }; cause: unknown }]

    type InvalidArgs =
      | ['YOUTUBE_HTTP_ERROR']
      | ['YOUTUBE_HTTP_ERROR', undefined]
      | ['YOUTUBE_HTTP_ERROR', { cause: unknown }]
      | ['YOUTUBE_HTTP_ERROR', { params: { status: number } }]
      | ['YOUTUBE_HTTP_ERROR', { params: { httpStatus: string } }]
      | ['YOUTUBE_TIMEOUT']
      | ['YOUTUBE_TIMEOUT', { params: Record<string, never> }]
      | ['YOUTUBE_TIMEOUT', { params: { timeoutMs: string } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()

    // If any invalid case is accepted, Extract yields a type other than never.
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.playlistUnavailableParameters), () => {
    type Name = 'PLAYLIST_UNAVAILABLE'
    type Reason = 'access-denied' | 'not-found' | 'unsupported'
    type ValidArgs = [Name, { params: { httpStatus: number; reason: Reason } }]
    type InvalidArgs =
      | [Name]
      | [Name, undefined]
      | [Name, { cause: unknown }]
      | [Name, { params: undefined }]
      | [Name, { params: null }]
      | [Name, { params: Record<string, never> }]
      | [Name, { params: { status: number; reason: Reason } }]
      | [Name, { params: { reason: Reason } }]
      | [Name, { params: { httpStatus: null; reason: Reason } }]
      | [Name, { params: { httpStatus: undefined; reason: Reason } }]
      | [Name, { params: { httpStatus: string; reason: Reason } }]
      | [Name, { params: { httpStatus: number } }]
      | [Name, { params: { httpStatus: number; reason: null } }]
      | [Name, { params: { httpStatus: number; reason: undefined } }]
      | [Name, { params: { httpStatus: number; reason: 'unknown' } }]

    expectTypeOf<AppErrorOptions<Name>>().toEqualTypeOf<
      { readonly cause?: unknown } & {
        readonly params: { readonly httpStatus: number; readonly reason: Reason }
      }
    >()
    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.publicChannelUnavailableParameters), () => {
    type Name = 'PUBLIC_CHANNEL_UNAVAILABLE'
    type Reason =
      | 'Channel not found. Check the channel ID, handle, or URL'
      | 'The requested channel is closed'
      | 'The requested channel is suspended'
    type ValidArgs = [Name, { params: { reason: Reason } }]
    type InvalidArgs =
      | [Name]
      | [Name, { params: Record<string, never> }]
      | [Name, { params: { reason: string } }]
      | [Name, { params: { reason: null } }]
      | [Name, { params: { reason: undefined } }]

    expectTypeOf<AppErrorOptions<Name>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params: { readonly reason: Reason } }
    >()
    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.commentListParameters), () => {
    type FixedError = 'INPUT_INVALID_COMMENT_CURSOR' | 'YOUTUBE_COMMENTS_DISABLED'
    type Unavailable = 'YOUTUBE_COMMENT_TARGET_UNAVAILABLE'
    type Target = 'video' | 'channel' | 'parent comment' | 'comment thread' | 'reply'
    type ValidArgs = [FixedError] | [Unavailable, { params: { target: Target } }]
    type InvalidArgs =
      | [FixedError, { params: { target: Target } }]
      | [FixedError, { params: undefined }]
      | [Unavailable]
      | [Unavailable, { params: Record<string, never> }]
      | [Unavailable, { params: { target: string } }]
      | [Unavailable, { params: { target: null } }]
      | [Unavailable, { params: { target: undefined } }]

    expectTypeOf<AppErrorOptions<FixedError>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params?: never }
    >()
    expectTypeOf<AppErrorOptions<Unavailable>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params: { readonly target: Target } }
    >()
    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.commentWriteParameters), () => {
    type Rejected = 'COMMENT_WRITE_REJECTED'
    type Unconfirmed = 'COMMENT_WRITE_UNCONFIRMED'
    type Operation = 'post' | 'reply' | 'update' | 'delete'
    type ValidArgs =
      | [Rejected, { params: { reason: 'invalidCommentMetadata' } }]
      | [Unconfirmed, { params: { operation: Operation; reason: 'connection lost' } }]
    type InvalidArgs =
      | [Rejected]
      | [Rejected, { params: { reason: string } }]
      | [Rejected, { params: { reason: 'connection lost' } }]
      | [Unconfirmed]
      | [Unconfirmed, { params: { reason: 'connection lost' } }]
      | [Unconfirmed, { params: { operation: string; reason: 'connection lost' } }]
      | [Unconfirmed, { params: { operation: Operation; reason: string } }]
      | [Unconfirmed, { params: { operation: Operation; reason: 'invalidCommentMetadata' } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.playlistManagementTargetParameters), () => {
    type Name = 'PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE'
    type Reason =
      | 'This reserved playlist cannot be managed with this tool'
      | 'YouTube does not support this operation on the playlist'
      | 'YouTube denied access to the playlist items'
      | 'YouTube denied this operation on the playlist'
      | 'YouTube did not return the playlist when its current settings were requested'
      | 'YouTube could not find the playlist when the update was requested'
      | 'YouTube could not find the playlist when deletion was requested'
      | 'The playlist was not found among those owned by the selected channel'
    expectTypeOf<AppErrorOptions<Name>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params: { readonly reason: Reason } }
    >()
    type ValidArgs = [Name, { params: { reason: Reason } }]
    type InvalidArgs =
      | [Name]
      | [Name, { params: Record<string, never> }]
      | [Name, { params: { reason: string } }]
      | [Name, { params: { reason: null } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.playlistManagementWriteParameters), () => {
    type Update = 'PLAYLIST_UPDATE_REJECTED'
    type Reason = 'YouTube requires a playlist title' | 'YouTube rejected the playlist details'
    type FixedError = 'PLAYLIST_ITEM_NOT_FOUND_AT_DELETION' | 'PLAYLIST_UPDATE_CONFLICT'
    type ValidArgs = [Update, { params: { reason: Reason } }] | [FixedError]
    type InvalidArgs =
      | [Update]
      | [Update, { params: Record<string, never> }]
      | [Update, { params: { reason: string } }]
      | [Update, { params: { reason: null } }]
      | [FixedError, { params: { reason: Reason } }]
      | [FixedError, { params: undefined }]

    expectTypeOf<AppErrorOptions<Update>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params: { readonly reason: Reason } }
    >()
    expectTypeOf<AppErrorOptions<FixedError>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params?: never }
    >()
    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.playlistUpdateInputParameters), () => {
    type Name = 'PLAYLIST_UPDATE_INPUT_INCOMPLETE'
    type Reason = 'originalLanguageRequired' | 'translationTitleRequired' | 'originalTitleRequired'
    type ValidArgs = [Name, { params: { reason: Reason } }]
    type InvalidArgs =
      | [Name]
      | [Name, { params: Record<string, never> }]
      | [Name, { params: { reason: string } }]
      | [Name, { params: { reason: 'ambiguousTranslation' | 'previousLanguageUnknown' } }]
      | [Name, { params: { reason: null } }]

    expectTypeOf<AppErrorOptions<Name>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params: { readonly reason: Reason } }
    >()
    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.playlistMoveRejectionParameters), () => {
    type Name = 'PLAYLIST_ITEM_MOVE_REJECTED'
    type Reason = 'manualSortRequired' | 'invalidPlaylistItemPosition' | 'playlistItemNotFound'
    type ValidArgs = [Name, { params: { reason: Reason } }]
    type InvalidArgs =
      | [Name]
      | [Name, { params: Record<string, never> }]
      | [Name, { params: { reason: 'playlistOperationUnsupported' } }]
      | [Name, { params: { reason: string } }]
      | [Name, { params: { reason: null } }]
      | [Name, { params: { reason: undefined } }]

    expectTypeOf<AppErrorOptions<Name>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params: { readonly reason: Reason } }
    >()
    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.playlistMoveTargetParameters), () => {
    type Name = 'PLAYLIST_ITEM_MOVE_TARGET_INVALID'
    type MembershipReason = 'notFound' | 'differentPlaylist'
    type ValidArgs =
      | [Name, { params: { reason: 'positionOutOfRange'; itemCount: number } }]
      | [Name, { params: { reason: MembershipReason } }]
    type InvalidArgs =
      | [Name]
      | [Name, { params: Record<string, never> }]
      | [Name, { params: { reason: 'positionOutOfRange' } }]
      | [Name, { params: { reason: 'positionOutOfRange'; itemCount: string } }]
      | [Name, { params: { reason: MembershipReason; itemCount: number } }]
      | [Name, { params: { reason: MembershipReason; itemCount: undefined } }]
      | [Name, { params: { reason: 'playlistItemNotFound' } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.playlistWriteUnconfirmedParameters), () => {
    type Name = 'PLAYLIST_WRITE_UNCONFIRMED'
    type Target = 'your playlists' | 'the target playlist' | 'the moved playlist item'
    type ValidArgs = [Name, { params: { target: Target } }]
    type InvalidArgs =
      | [Name]
      | [Name, { params: Record<string, never> }]
      | [Name, { params: { target: string } }]
      | [Name, { params: { target: null } }]
      | [Name, { params: { target: undefined } }]

    expectTypeOf<AppErrorOptions<Name>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params: { readonly target: Target } }
    >()
    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.httpConfigurationParameters), () => {
    type ValidArgs =
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: 'HTTP_PORT' } }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: 'HTTP_ALLOWED_HOSTS' } }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: 'HTTP_ALLOWED_ORIGINS' } }]

    type InvalidArgs =
      | ['CONFIG_INVALID_HTTP_CONFIG']
      | ['CONFIG_INVALID_HTTP_CONFIG', undefined]
      | ['CONFIG_INVALID_HTTP_CONFIG', { cause: unknown }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: undefined }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: null }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: string }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: Record<string, never> }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: undefined } }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: null } }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: number } }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: string } }]
      | ['CONFIG_INVALID_HTTP_CONFIG', { params: { fieldName: 'YOUTUBE_API_KEY' } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
    expectTypeOf<AppErrorOptions<'CONFIG_INVALID_HTTP_CONFIG'>>().toEqualTypeOf<
      { readonly cause?: unknown } & {
        readonly params: {
          readonly fieldName: 'HTTP_PORT' | 'HTTP_ALLOWED_HOSTS' | 'HTTP_ALLOWED_ORIGINS'
        }
      }
    >()
  })

  it(caseTitle(cases.httpServerParameters), () => {
    type ValidArgs =
      | ['HTTP_SERVER_ERROR']
      | ['HTTP_SERVER_ERROR', undefined]
      | ['HTTP_SERVER_ERROR', Record<string, never>]
      | ['HTTP_SERVER_ERROR', { cause: unknown }]
      | ['HTTP_SERVER_ERROR', { cause: undefined }]

    type InvalidArgs =
      | ['HTTP_SERVER_ERROR', { params: Record<string, never> }]
      | ['HTTP_SERVER_ERROR', { params: undefined }]
      | ['HTTP_SERVER_ERROR', { params: null }]
      | ['HTTP_SERVER_ERROR', { params: { fieldName: 'HTTP_PORT' } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
    expectTypeOf<AppErrorOptions<'HTTP_SERVER_ERROR'>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params?: never }
    >()
  })

  it(caseTitle(cases.transcriptSelectionParameters), () => {
    type SubtitleType = 'manual' | 'automatic'
    type ValidArgs =
      | ['TRANSCRIPT_STREAM_UNAVAILABLE', { params: { state: 'live' | 'upcoming' } }]
      | ['TRANSCRIPT_LIST_MISSING', { params: { subtitleType: SubtitleType } }]
      | ['TRANSCRIPT_CANDIDATES_UNRESOLVED', { params: { subtitleType: SubtitleType } }]

    type InvalidArgs =
      | ['TRANSCRIPT_STREAM_UNAVAILABLE']
      | ['TRANSCRIPT_STREAM_UNAVAILABLE', { params: { state: 'post_live' } }]
      | ['TRANSCRIPT_LIST_MISSING', { params: { subtitleType: 'translated' } }]
      | ['TRANSCRIPT_CANDIDATES_UNRESOLVED', { params: { subtitleType: string } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.transcriptLimitParameters), () => {
    type OutputLimit = {
      readonly stage: 'list' | 'download'
      readonly stream: 'stdout' | 'stderr'
      readonly limitBytes: number
    }
    expectTypeOf<AppErrorOptions<'TRANSCRIPT_PROCESS_OUTPUT_TOO_LARGE'>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params: OutputLimit }
    >()

    type ValidArgs =
      | ['TRANSCRIPT_WEBVTT_TOO_LARGE', { params: { limitBytes: number } }]
      | ['TRANSCRIPT_STORE_LIMIT_EXCEEDED', { params: { limitBytes: number } }]
      | ['TRANSCRIPT_PAGE_TOO_LARGE', { params: { limitCharacters: number } }]
      | ['TRANSCRIPT_TIMEOUT', { params: { timeoutMs: number } }]

    type InvalidArgs =
      | ['TRANSCRIPT_WEBVTT_TOO_LARGE', { params: { limitCharacters: number } }]
      | ['TRANSCRIPT_STORE_LIMIT_EXCEEDED', { params: { limitBytes: string } }]
      | ['TRANSCRIPT_PAGE_TOO_LARGE', { params: { limitBytes: number } }]
      | ['TRANSCRIPT_TIMEOUT', { cause: unknown }]
      | ['TRANSCRIPT_TIMEOUT', { params: { timeoutMs: string } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.transcriptNoParameters), () => {
    type Name =
      | 'INPUT_INVALID_TRANSCRIPT_CURSOR'
      | 'TRANSCRIPT_PREPARATION_FAILED'
      | 'TRANSCRIPT_LIST_FAILED'
      | 'TRANSCRIPT_LIST_INVALID'
      | 'TRANSCRIPT_LIVE_STATUS_UNKNOWN'
      | 'TRANSCRIPT_ARCHIVE_PROCESSING'
      | 'TRANSCRIPT_NO_SUBTITLES'
      | 'TRANSCRIPT_WEBVTT_UNAVAILABLE'
      | 'TRANSCRIPT_DOWNLOAD_FAILED'
      | 'TRANSCRIPT_WEBVTT_INVALID'
      | 'TRANSCRIPT_RESULT_UNAVAILABLE'
      | 'TRANSCRIPT_NO_MATCHING_SUBTITLES'
      | 'TRANSCRIPT_LIST_INCOMPLETE'

    expectTypeOf<AppErrorOptions<Name>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params?: never }
    >()
  })

  it(caseTitle(cases.videoAnalysisParameters), () => {
    expectTypeOf<AppErrorOptions<'INPUT_INVALID_ANALYSIS_RANGE'>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params: { readonly durationSeconds: number } }
    >()
    expectTypeOf<AppErrorOptions<'GEMINI_TIMEOUT'>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params: { readonly timeoutMs: number } }
    >()

    type ValidArgs =
      | ['INPUT_INVALID_ANALYSIS_RANGE', { params: { durationSeconds: number } }]
      | ['GEMINI_TIMEOUT', { params: { timeoutMs: number }; cause: unknown }]

    type InvalidArgs =
      | ['INPUT_INVALID_ANALYSIS_RANGE']
      | ['INPUT_INVALID_ANALYSIS_RANGE', { params: Record<string, never> }]
      | ['INPUT_INVALID_ANALYSIS_RANGE', { params: { durationSeconds: null } }]
      | ['GEMINI_TIMEOUT', { cause: unknown }]
      | ['GEMINI_TIMEOUT', { params: { timeoutMs: string } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.videoAnalysisNoParameters), () => {
    type Name =
      | 'GEMINI_NOT_CONFIGURED'
      | 'GEMINI_AUTH_ERROR'
      | 'GEMINI_QUOTA_EXCEEDED'
      | 'GEMINI_RATE_LIMITED'
      | 'GEMINI_VIDEO_REJECTED'
      | 'GEMINI_REQUEST_REJECTED'
      | 'GEMINI_NETWORK_ERROR'
      | 'GEMINI_API_ERROR'
      | 'GEMINI_RESPONSE_INVALID'
      | 'VIDEO_DURATION_UNAVAILABLE'

    expectTypeOf<AppErrorOptions<Name>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params?: never }
    >()
  })

  it(caseTitle(cases.searchParameters), () => {
    type ValidArgs =
      | ['INPUT_INVALID_SEARCH_CONDITIONS', { params: { reason: string } }]
      | ['INPUT_INVALID_SEARCH_CURSOR']
      | ['INPUT_INVALID_SEARCH_CURSOR', { cause: unknown }]

    type InvalidArgs =
      | ['INPUT_INVALID_SEARCH_CONDITIONS']
      | ['INPUT_INVALID_SEARCH_CONDITIONS', { params: Record<string, never> }]
      | ['INPUT_INVALID_SEARCH_CONDITIONS', { params: { reason: number } }]
      | ['INPUT_INVALID_SEARCH_CURSOR', { params: { reason: string } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.authStoreAndLoginParameters), () => {
    expectTypeOf<AppErrorOptions<'AUTH_STORE_RECORD_INVALID'>>().toEqualTypeOf<
      { readonly cause?: unknown } & {
        readonly params: { readonly reason: 'invalid-json' | 'invalid-state' }
      }
    >()

    type LoginError =
      | 'AUTH_LOGIN_ABORTED'
      | 'AUTH_REVOCATION_IN_PROGRESS'
      | 'AUTH_REGISTRATION_CHANGED'
      | 'AUTH_CHANNEL_TOKEN_MISMATCH'

    expectTypeOf<AppErrorOptions<LoginError>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params?: never }
    >()
  })

  it(caseTitle(cases.channelSelectionParameters), () => {
    expectTypeOf<AppErrorOptions<'AUTH_CONNECTION_REQUIRED'>>().toEqualTypeOf<
      { readonly cause?: unknown } & {
        readonly params: { readonly loginCommand: 'auth login --client-file <path>' | 'auth login' }
      }
    >()
    expectTypeOf<AppErrorOptions<'AUTH_CHANNEL_SELECTION_ABORTED'>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params?: never }
    >()
  })

  it(caseTitle(cases.logoutParameters), () => {
    expectTypeOf<AppErrorOptions<'AUTH_REVOCATION_UNCONFIRMED'>>().toEqualTypeOf<
      { readonly cause?: unknown } & {
        readonly params: { readonly reason: 'timeout' | 'request-failed' | 'unexpected-response' }
      }
    >()
    expectTypeOf<AppErrorOptions<'AUTH_LOGOUT_ABORTED'>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params?: never }
    >()
  })

  it(caseTitle(cases.authClientFileParameters), () => {
    expectTypeOf<AppErrorOptions<'AUTH_CLIENT_FILE_INVALID'>>().toEqualTypeOf<
      { readonly cause?: unknown } & {
        readonly params: { readonly reason: 'invalid-client-json' | 'invalid-client-config' }
      }
    >()

    type ClientFileError =
      'AUTH_CLIENT_FILE_REQUIRED' | 'AUTH_CLIENT_FILE_UNEXPECTED' | 'AUTH_CLIENT_FILE_UNREADABLE'

    expectTypeOf<AppErrorOptions<ClientFileError>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params?: never }
    >()
  })

  it(caseTitle(cases.authConsentParameters), () => {
    expectTypeOf<AppErrorOptions<'AUTH_CALLBACK_INVALID'>>().toEqualTypeOf<
      { readonly cause?: unknown } & {
        readonly params: {
          readonly reason: 'state-mismatch' | 'invalid-parameters' | 'early-callback'
        }
      }
    >()

    type ConsentError =
      | 'AUTH_LOGIN_REQUEST_FAILED'
      | 'AUTH_CALLBACK_LISTENER_FAILED'
      | 'AUTH_LOGIN_URL_DISPLAY_FAILED'
      | 'AUTH_CONSENT_DENIED'
      | 'AUTH_CONSENT_FAILED'
      | 'AUTH_CALLBACK_TIMEOUT'

    expectTypeOf<AppErrorOptions<ConsentError>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params?: never }
    >()
  })

  it(caseTitle(cases.authTokenAndChannelParameters), () => {
    expectTypeOf<AppErrorOptions<'AUTH_CHANNEL_ACCESS_DENIED'>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params: { readonly httpStatus: number } }
    >()

    type TokenOrChannelError =
      | 'AUTH_STORED_TOKEN_REJECTED'
      | 'AUTH_CHANNEL_UNCONFIRMED'
      | 'AUTH_TOKEN_EXCHANGE_FAILED'
      | 'AUTH_TOKEN_REFRESH_FAILED'
      | 'AUTH_TOKEN_TIMEOUT'
      | 'AUTH_TOKEN_RESPONSE_INVALID'
      | 'AUTH_SCOPE_NOT_GRANTED'
      | 'AUTH_WRITE_SCOPE_NOT_GRANTED'
      | 'AUTH_COMMENT_READ_SCOPE_NOT_GRANTED'
      | 'AUTH_EXPECTED_CHANNEL_MISMATCH'
      | 'AUTH_REFRESH_TOKEN_REQUIRED'

    expectTypeOf<AppErrorOptions<TokenOrChannelError>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params?: never }
    >()
  })

  it(caseTitle(cases.optionalParameters), () => {
    type ValidArgs =
      | ['YOUTUBE_RESPONSE_INVALID']
      | ['YOUTUBE_RESPONSE_INVALID', undefined]
      | ['YOUTUBE_RESPONSE_INVALID', Record<string, never>]
      | ['YOUTUBE_RESPONSE_INVALID', { cause: unknown }]
      | ['YOUTUBE_RESPONSE_INVALID', { params: { reason: 'unverified-playlist-privacy' } }]
      | [
          'YOUTUBE_RESPONSE_INVALID',
          {
            params: {
              readonly details: readonly {
                readonly path: string
                readonly message: string
              }[]
            }
          },
        ]

    type InvalidArgs =
      | ['YOUTUBE_RESPONSE_INVALID', { params: undefined }]
      | ['YOUTUBE_RESPONSE_INVALID', { params: null }]
      | ['YOUTUBE_RESPONSE_INVALID', { params: Record<string, never> }]
      | ['YOUTUBE_RESPONSE_INVALID', { params: { reason: string } }]
      | ['YOUTUBE_RESPONSE_INVALID', { params: { reason: undefined } }]
      | [
          'YOUTUBE_RESPONSE_INVALID',
          { params: { reason: 'unverified-playlist-privacy'; details: [] } },
        ]
      | ['YOUTUBE_RESPONSE_INVALID', { params: { details: string } }]
      | ['YOUTUBE_RESPONSE_INVALID', { params: { details: { message: string }[] } }]
      | ['YOUTUBE_RESPONSE_INVALID', { params: { details: { path: string }[] } }]
      | ['YOUTUBE_RESPONSE_INVALID', { params: { details: { path: number; message: string }[] } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.noParameters), () => {
    type ValidArgs =
      | ['INPUT_INVALID_VIDEO']
      | ['INPUT_INVALID_VIDEO', undefined]
      | ['INPUT_INVALID_CHANNEL_REFERENCE']
      | ['INPUT_INVALID_CHANNEL_REFERENCE', { cause: unknown }]
      | ['YOUTUBE_NETWORK_ERROR', { cause: unknown }]
      | ['UNEXPECTED_ERROR', { cause: undefined }]

    type InvalidArgs =
      | ['INPUT_INVALID_VIDEO', { params: Record<string, never> }]
      | ['INPUT_INVALID_VIDEO', { params: undefined }]
      | ['INPUT_INVALID_CHANNEL_REFERENCE', { params: Record<string, never> }]
      | ['INPUT_INVALID_CHANNEL_REFERENCE', { params: undefined }]
      | ['YOUTUBE_NETWORK_ERROR', { params: { httpStatus: number } }]
      | ['UNEXPECTED_ERROR', { params: { details: string } }]

    expectTypeOf<ValidArgs>().toExtend<ConstructorArgs>()
    expectTypeOf<ValidArgs>().toExtend<FailureArgs>()
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.classificationPairs), () => {
    type InvalidArgs =
      | ['UNKNOWN_ERROR']
      | ['YOUTUBE_HTTP_ERROR', { params: { timeoutMs: number } }]
      | ['YOUTUBE_TIMEOUT', { params: { httpStatus: number } }]
      | ['YOUTUBE_HTTP_ERROR' | 'YOUTUBE_TIMEOUT', { params: { httpStatus: number } }]
      | ['YOUTUBE_HTTP_ERROR' | 'YOUTUBE_RESPONSE_INVALID']
      | [ErrorName]

    // Require callers to narrow the category before supplying category-specific parameters.
    expectTypeOf<Extract<InvalidArgs, ConstructorArgs>>().toBeNever()
    expectTypeOf<Extract<InvalidArgs, FailureArgs>>().toBeNever()
  })

  it(caseTitle(cases.optionsTypes), () => {
    expectTypeOf<ConstructorArgs>().toEqualTypeOf<AppErrorArgs>()
    expectTypeOf<FailureArgs>().toEqualTypeOf<AppErrorArgs>()

    expectTypeOf<AppErrorOptions<'YOUTUBE_HTTP_ERROR'>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params: { readonly httpStatus: number } }
    >()
    expectTypeOf<AppErrorOptions<'YOUTUBE_RESPONSE_INVALID'>>().toEqualTypeOf<
      { readonly cause?: unknown } & {
        readonly params?:
          | {
              readonly details: readonly { readonly path: string; readonly message: string }[]
              readonly reason?: never
            }
          | { readonly reason: 'unverified-playlist-privacy'; readonly details?: never }
      }
    >()
    expectTypeOf<AppErrorOptions<'INPUT_INVALID_VIDEO'>>().toEqualTypeOf<
      { readonly cause?: unknown } & { readonly params?: never }
    >()
  })
})
