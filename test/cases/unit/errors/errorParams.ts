import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const errorParamsSuite = {
  testFile: 'test/unit/errors/errorParams.test.ts',
  cases: {
    requiredParameters: {
      id: 'unit.error-params.requiredParameters',
      title: 'requires numeric HTTP status and timeout parameters',
      condition:
        'Constructor and failure argument types are checked with valid, missing, and incorrectly typed required parameters.',
      expectedResult:
        'HTTP errors require a numeric httpStatus and timeout errors require a numeric timeoutMs.',
    },
    playlistUnavailableParameters: {
      id: 'unit.error-params.playlistUnavailableParameters',
      title: 'requires both a numeric HTTP status and a supported playlist failure reason',
      condition:
        'The AppError and failure signatures receive each supported reason or an invalid shape, including omitted, null, undefined, or incorrectly typed fields and an unknown reason.',
      expectedResult:
        'Both signatures require a numeric httpStatus and one of access-denied, not-found, or unsupported. Both fields are readonly and cause is optional.',
    },
    publicChannelUnavailableParameters: {
      id: 'unit.error-params.publicChannelUnavailableParameters',
      title: 'requires a supported reason for an unavailable public channel',
      condition:
        'The AppError constructor and failure signatures receive a supported reason, omit options or reason, or supply an arbitrary string, null, or undefined.',
      expectedResult:
        'Both signatures require one of the three public reasons for a missing, closed, or suspended channel.',
    },
    commentListParameters: {
      id: 'unit.error-params.commentListParameters',
      title: 'restricts unavailable comment targets and excludes params for fixed comment errors',
      condition:
        'The constructor and failure signatures receive missing, valid, or invalid targets and parameters for fixed comment errors.',
      expectedResult:
        'An unavailable target requires video, channel, parent comment, comment thread, or reply. An invalid cursor and disabled comments accept no params.',
    },
    commentWriteParameters: {
      id: 'unit.error-params.commentWriteParameters',
      title: 'limits public comment write errors to known operations and reasons',
      condition:
        'The constructor and failure signatures receive valid or missing parameters, arbitrary strings and reasons from the other error category.',
      expectedResult:
        'A rejection requires a recognized rejection reason. An unconfirmed write requires a supported operation and a distinct, safe reason.',
    },
    playlistManagementTargetParameters: {
      id: 'unit.error-params.playlistManagementTargetParameters',
      title: 'requires a supported reason for an unavailable management target',
      condition:
        'The AppError constructor and failure signatures are checked with known ownership, settings lookup, and dispatch rejection reasons, missing parameters, and invalid reason types.',
      expectedResult:
        'Both signatures require one of the supported reasons and reject omitted, missing, arbitrary string, or null reasons.',
    },
    playlistManagementWriteParameters: {
      id: 'unit.error-params.playlistManagementWriteParameters',
      title: 'requires a reason for rejected updates and excludes params for fixed write errors',
      condition:
        'Both creation signatures are checked with valid reasons, omitted or invalid reasons, and params supplied to fixed errors.',
      expectedResult:
        'Rejected updates require one of two reasons. A missing item at deletion and a version conflict accept only an optional cause.',
    },
    playlistUpdateInputParameters: {
      id: 'unit.error-params.playlistUpdateInputParameters',
      title: 'requires one of the three missing playlist input reasons',
      condition:
        'The constructor and failure signatures receive each missing input reason, omitted parameters, or an invalid reason.',
      expectedResult:
        'Both signatures accept only the three missing input reasons and exclude errors caused by invalid playlist data.',
    },
    playlistMoveRejectionParameters: {
      id: 'unit.error-params.playlistMoveRejectionParameters',
      title: 'requires a recognized reason for a rejected playlist item move',
      condition:
        'The constructor and failure signatures receive each move reason, missing parameters, or an unsupported reason.',
      expectedResult:
        'Both signatures require manualSortRequired, invalidPlaylistItemPosition, or playlistItemNotFound.',
    },
    playlistMoveTargetParameters: {
      id: 'unit.error-params.playlistMoveTargetParameters',
      title: 'requires the item count only for an out-of-range destination',
      condition:
        'The constructor and failure signatures receive range and membership reasons with a matching or mismatched itemCount, an unknown reason, or missing parameters.',
      expectedResult:
        'Both signatures require a numeric itemCount for positionOutOfRange and forbid the field for notFound and differentPlaylist.',
    },
    playlistWriteUnconfirmedParameters: {
      id: 'unit.error-params.playlistWriteUnconfirmedParameters',
      title: 'requires a supported target for an unconfirmed playlist write',
      condition:
        'The constructor and failure signatures receive a playlist collection, target playlist, or moved item as the target, omit it, or supply an invalid value.',
      expectedResult:
        'Both signatures accept exactly the three write targets and require the target parameter.',
    },
    httpConfigurationParameters: {
      id: 'unit.error-params.httpConfigurationParameters',
      title: 'requires one of the three HTTP configuration field names',
      condition:
        'CONFIG_INVALID_HTTP_CONFIG argument types use each supported fieldName or omit params, omit fieldName, or supply an invalid type or name.',
      expectedResult:
        'Both creation signatures require params with one of the three field names, and the options type preserves the required readonly fields.',
    },
    httpServerParameters: {
      id: 'unit.error-params.httpServerParameters',
      title: 'allows an optional HTTP server cause and rejects parameters',
      condition:
        'HTTP_SERVER_ERROR argument types omit options, supply a cause, or supply params including explicit undefined and null.',
      expectedResult:
        'Both creation signatures accept omitted options and arbitrary causes, while the options type and both signatures reject params.',
    },
    transcriptSelectionParameters: {
      id: 'unit.error-params.transcriptSelectionParameters',
      title: 'accepts only the stream states and subtitle types used in selection failures',
      condition:
        'The constructor and failure signatures receive supported states or subtitle types, omitted options, or unsupported values.',
      expectedResult:
        'Both signatures require live or upcoming for the stream state and manual or automatic for the subtitle type.',
    },
    transcriptLimitParameters: {
      id: 'unit.error-params.transcriptLimitParameters',
      title: 'requires the units and output identifiers of each transcript limit',
      condition:
        'Output options are checked for stage, stream, and byte limit. Other limit arguments use bytes, characters, or milliseconds.',
      expectedResult:
        'Process output requires the listed stage, stream, and numeric byte limit. File, storage, page, and timeout errors require their own numeric fields.',
    },
    transcriptNoParameters: {
      id: 'unit.error-params.transcriptNoParameters',
      title: 'allows only an optional cause for transcript errors without parameters',
      condition:
        'The options of each transcript classification with a fixed public message are compared with cause-only options.',
      expectedResult: 'Each classification accepts a cause and excludes params.',
    },
    videoAnalysisParameters: {
      id: 'unit.error-params.videoAnalysisParameters',
      title: 'requires the video length and deadline for video analysis errors',
      condition:
        'Analysis range and Gemini timeout errors receive their parameters, omitted or empty params, or values of the wrong type.',
      expectedResult:
        'Each error requires its own field: a numeric durationSeconds or a numeric timeoutMs. Omitted, empty, or wrongly typed params are rejected.',
    },
    videoAnalysisNoParameters: {
      id: 'unit.error-params.videoAnalysisNoParameters',
      title: 'allows only an optional cause for video analysis errors without parameters',
      condition:
        'The options of each Gemini and video length classification with a fixed public message are compared with cause-only options.',
      expectedResult: 'Each classification accepts a cause and excludes params.',
    },
    searchParameters: {
      id: 'unit.error-params.searchParameters',
      title:
        'requires a reason for invalid search conditions and excludes search cursor parameters',
      condition:
        'The AppError and failure arguments for search errors are checked at compile time.',
      expectedResult:
        'Invalid conditions require a string reason. Invalid cursors accept only an optional cause.',
    },
    authStoreAndLoginParameters: {
      id: 'unit.error-params.authStoreAndLoginParameters',
      title: 'restricts record errors to two reasons and excludes login error parameters',
      condition: 'Options for the record and login classifications are checked at compile time.',
      expectedResult:
        'Record errors require an invalid-json or invalid-state reason. The four login classifications accept no params.',
    },
    channelSelectionParameters: {
      id: 'unit.error-params.channelSelectionParameters',
      title: 'restricts login recovery commands and excludes parameters for interrupted selection',
      condition:
        'Options for required login and interrupted selection are checked at compile time.',
      expectedResult:
        'Required login accepts only the two fixed login commands in params. Interrupted selection excludes params.',
    },
    logoutParameters: {
      id: 'unit.error-params.logoutParameters',
      title:
        'restricts unconfirmed revocation reasons and excludes parameters for interrupted logout',
      condition: 'Both logout error option types are checked at compile time.',
      expectedResult:
        'Unconfirmed revocation requires a timeout, request-failed or unexpected-response reason. Interrupted logout excludes params.',
    },
    authClientFileParameters: {
      id: 'unit.error-params.authClientFileParameters',
      title: 'restricts client file diagnostics to the two content validation failures',
      condition:
        'The options for the four client file classifications are checked at compile time.',
      expectedResult:
        'Content validation requires an invalid-client-json or invalid-client-config reason. Missing, unexpected and unreadable file errors accept no params.',
    },
    authConsentParameters: {
      id: 'unit.error-params.authConsentParameters',
      title: 'restricts invalid callback reasons and excludes parameters for other consent errors',
      condition: 'Options for browser consent and callback errors are checked at compile time.',
      expectedResult:
        'Invalid callbacks require a state-mismatch, invalid-parameters or early-callback reason. The six other classifications accept no params.',
    },
    authTokenAndChannelParameters: {
      id: 'unit.error-params.authTokenAndChannelParameters',
      title:
        'requires the HTTP status for denied channel access and excludes other token diagnostics',
      condition:
        'Options for token and channel verification errors, including an unexpected selected channel and missing comment reading and write access, are checked at compile time.',
      expectedResult:
        'Denied channel access requires a numeric HTTP status. The other token and channel classifications, including missing write access, accept no params.',
    },
    optionalParameters: {
      id: 'unit.error-params.optionalParameters',
      title: 'allows response diagnostics or the public playlist privacy reason',
      condition:
        'Response validation arguments omit params, supply details, supply a reason, or combine both fields.',
      expectedResult:
        'Both creation signatures accept omitted params, valid details, or the known reason. They reject unknown reasons, malformed details, and a reason combined with details.',
    },
    noParameters: {
      id: 'unit.error-params.noParameters',
      title: 'rejects parameters for classifications that only accept an optional cause',
      condition:
        'Fixed errors, including INPUT_INVALID_CHANNEL_REFERENCE, receive omitted options, arbitrary causes, or unexpected params.',
      expectedResult:
        'Omitted options and arbitrary causes are accepted, while params objects are rejected.',
    },
    classificationPairs: {
      id: 'unit.error-params.classificationPairs',
      title: 'keeps classification names paired with their own parameter types',
      condition:
        'Argument types combine mismatched classifications and params or an unresolved union of names with one parameter shape.',
      expectedResult:
        'Mismatched pairs and unresolved name unions are rejected by the constructor and failure signatures.',
    },
    optionsTypes: {
      id: 'unit.error-params.optionsTypes',
      title: 'shares classification-specific options across both creation signatures',
      condition:
        'AppErrorOptions for individual classifications and the public constructor and failure argument types are compared.',
      expectedResult:
        'Options preserve required and optional fields, including the two exclusive parameter shapes for response validation. Both creation signatures use AppErrorArgs.',
    },
  },
} as const satisfies CaseSuite
