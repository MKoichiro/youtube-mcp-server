import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const handleGetVideoInfoSuite = {
  testFile: 'test/integration/tools/getVideoInfo/handleGetVideoInfo.test.ts',
  cases: {
    successfulResponse: {
      id: 'integration.getVideoInfo.successfulResponse',
      title: 'converts a YouTube API response into an MCP result for a video URL',
      condition:
        'A shortened video URL with a start time is supplied and the real SDK receives complete valid metadata from the local HTTP fixture.',
      expectedResult:
        'The MCP result contains one item with the input, normalized video metadata, and matching JSON text; one GET request uses the normalized ID, API key, and required parts, and a success completion is logged.',
    },
    additionalUrlFormats: {
      id: 'integration.getVideoInfo.additionalUrlFormats',
      title: 'returns the same video metadata for an additional URL format',
      condition:
        'A watch URL and an additional URL identify the same video; the real SDK receives the same metadata from the local HTTP fixture.',
      expectedResult:
        'Both MCP results are successful and differ only in their input strings; each GET request uses the same video ID without forwarding display or sharing parameters from the input URL.',
      patterns: {
        shorts: {
          label: 'a Shorts URL',
          condition: 'The Shorts URL also has a conflicting v parameter and a share parameter.',
        },
        live: {
          label: 'a live URL',
          condition: 'The live URL contains a sharing token.',
        },
        embed: {
          label: 'an embed URL',
          condition: 'The embed URL contains a start time and a fragment.',
        },
        legacy: {
          label: 'a legacy v path',
          condition: 'The URL identifies the video in a legacy v path.',
        },
        mobile: {
          label: 'a mobile watch URL',
          condition: 'The watch URL uses m.youtube.com and contains a start time.',
        },
        music: {
          label: 'a YouTube Music watch URL',
          condition: 'The watch URL uses music.youtube.com and contains a playlist parameter.',
        },
        privacyEmbed: {
          label: 'a privacy-enhanced embed URL',
          condition: 'The embed URL uses www.youtube-nocookie.com and contains a start time.',
        },
      },
    },
    rejectedUrlFormats: {
      id: 'integration.getVideoInfo.rejectedUrlFormats',
      title: 'returns an input error item for an unsupported or invalid URL without an API request',
      condition: 'The supplied URL violates a host, path, or video-ID rule.',
      expectedResult:
        'A successful array contains one item with the expected input error, the call completes successfully, and no request reaches the local HTTP fixture.',
      patterns: {
        unsupportedHost: {
          label: 'a lookalike host',
          condition: 'A valid Shorts path is supplied on youtube.com.example.com.',
          expectedResult: 'Returns an item with input error 2003 and sends no HTTP request.',
        },
        emptyPathId: {
          label: 'a missing Shorts ID',
          condition: 'The Shorts path has no video ID.',
          expectedResult: 'Returns an item with input error 2004 and sends no HTTP request.',
        },
        invalidPathId: {
          label: 'an invalid live video ID',
          condition: 'The live path contains a three-character ID.',
          expectedResult: 'Returns an item with input error 2005 and sends no HTTP request.',
        },
        mixedWatchPath: {
          label: 'a watch query inside an embed path',
          condition: 'The embed path contains watch even though the query has a valid v value.',
          expectedResult: 'Returns an item with input error 2005 and sends no HTTP request.',
        },
        musicEmbed: {
          label: 'an unsupported Music path',
          condition: 'The music.youtube.com host is supplied with an embed path.',
          expectedResult: 'Returns an item with input error 2004 and sends no HTTP request.',
        },
        playlistEmbed: {
          label: 'a playlist embed',
          condition: 'The nocookie embed path specifies videoseries instead of a video.',
          expectedResult: 'Returns an item with input error 2004 and sends no HTTP request.',
        },
        channelLiveEmbed: {
          label: 'a channel-based live embed',
          condition: 'The embed path specifies live_stream with a channel parameter.',
          expectedResult: 'Returns an item with input error 2004 and sends no HTTP request.',
        },
      },
    },
    invalidVideo: {
      id: 'integration.getVideoInfo.invalidVideo',
      title: 'returns an input error item without an HTTP request for an invalid video',
      condition: 'The video string is neither a valid URL nor a valid video ID.',
      expectedResult:
        'A successful array contains one item with input error 2001, the call completes successfully, and no request reaches the local HTTP fixture.',
    },
    multipleVideos: {
      id: 'integration.getVideoInfo.multipleVideos',
      title: 'returns input-ordered items for valid, invalid, duplicate, and missing videos',
      condition:
        'Five inputs mix a URL, an invalid string, a second URL, a duplicate ID, and a video the API omits, and the fixture returns the videos in reverse order.',
      expectedResult:
        'One request sends the three unique IDs, and the five items follow the input order with their video information, input error, or null result.',
    },
    perInputOptions: {
      id: 'integration.getVideoInfo.perInputOptions',
      title: 'applies description and tag options to each input independently',
      condition:
        'Two inputs for the same video use different local options, and a third input inherits the global options; the local HTTP fixture returns both videos.',
      expectedResult:
        'The first item has a shortened description and tags, the second omits the description, its flag, and tags, and the third has the full description and an empty tag list; one request sends the two unique IDs.',
    },
    defaultOptions: {
      id: 'integration.getVideoInfo.defaultOptions',
      title: 'limits descriptions to 500 characters and omits tags by default',
      condition: 'Two inputs without options receive descriptions of 501 and 500 characters.',
      expectedResult:
        'The longer description is shortened to 500 characters with the flag set, the description at the limit is unchanged with the flag unset, and no result has tags.',
    },
    preferredLanguage: {
      id: 'integration.getVideoInfo.preferredLanguage',
      title: 'requests the preferred language and selects the localized text',
      condition:
        'The global language is ja; one returned video has localized text and the other has only its default text.',
      expectedResult:
        'One request sends hl=ja through the real SDK, the first item has the localized title and description, and the second keeps its default text.',
    },
    omittedLanguage: {
      id: 'integration.getVideoInfo.omittedLanguage',
      title: 'omits hl and returns the default text without a language',
      condition: 'No language is supplied and the response contains a localized title.',
      expectedResult: 'The request has no hl parameter and the item has the default title.',
    },
    rejectedLanguage: {
      id: 'integration.getVideoInfo.rejectedLanguage',
      title: 'returns a language error when YouTube rejects the language code',
      condition: 'The fixture answers hl=xx with HTTP 400 and reason unsupportedLanguageCode.',
      expectedResult:
        'One MCP error reports language error 3012 with status 400, after exactly one request containing the supplied language.',
    },
    httpFailure: {
      id: 'integration.getVideoInfo.httpFailure',
      title: 'returns an MCP error for an unsuccessful HTTP response',
      condition: 'The real SDK receives HTTP 403 with an empty JSON object from the local fixture.',
      expectedResult:
        'One MCP error reports permission error 3009; one error-level completion retains status 403 without a cause, after exactly one HTTP request.',
    },
    noVideos: {
      id: 'integration.getVideoInfo.noVideos',
      title: 'returns a null result when the API response contains no videos',
      condition: 'The YouTube response contains an empty items array.',
      expectedResult:
        'A successful array contains one item with null result and error after exactly one SDK request reaches the local HTTP fixture.',
    },
    absentMetadata: {
      id: 'integration.getVideoInfo.absentMetadata',
      title: 'returns all output fields when optional metadata is absent',
      condition: 'The API supplies only the required video ID and omits all optional metadata.',
      expectedResult:
        'All output keys of the item result are present, missing values become null or an empty thumbnail array, statistics and live streaming details are objects of null values, and the structured result matches its JSON text.',
    },
    invalidResponse: {
      id: 'integration.getVideoInfo.invalidResponse',
      title: 'distinguishes a successful API request from a failed response validation',
      condition:
        'The HTTP request and JSON decoding succeed, but the response contains a numeric video ID.',
      expectedResult:
        'Request completion is logged as successful, while one tool failure reports YOUTUBE_RESPONSE_INVALID with code 3006.',
    },
    mismatchedVideoId: {
      id: 'integration.getVideoInfo.mismatchedVideoId',
      title: 'rejects an API response for a different video ID',
      condition:
        'The real SDK receives a valid video response whose ID differs from the requested video ID.',
      expectedResult:
        'The tool returns response error 3006 and logs a fixed mismatch detail without exposing either ID or video metadata.',
    },
    allValidationDetails: {
      id: 'integration.getVideoInfo.allValidationDetails',
      title: 'logs all validation details while returning one fixed item error',
      condition:
        'One response contains an invalid title, a fractional negative thumbnail width, and an invalid duration.',
      expectedResult:
        'The item has one fixed error 3006; one warning log retains all four validation details without copying private input values.',
    },
    partialResponseFailure: {
      id: 'integration.getVideoInfo.partialResponseFailure',
      title: 'keeps a valid video when another returned video is invalid',
      condition: 'One response contains a valid video and a video with an unexpected duration.',
      expectedResult:
        'The valid video is returned, the other input has error 3006 without the private value, one warning is logged, and the call completes successfully.',
    },
    invalidJsonBody: {
      id: 'integration.getVideoInfo.invalidJsonBody',
      title: 'returns a body error without exposing an invalid JSON response',
      condition: 'An HTTP 200 response body contains private text that is not valid JSON.',
      expectedResult:
        'The MCP result identifies body error 3004 and excludes the response text; the completion retains a SyntaxError cause, records failure, and only one HTTP request is sent.',
    },
    networkFailure: {
      id: 'integration.getVideoInfo.networkFailure',
      title: 'returns a network error without exposing the external failure',
      condition:
        'The local HTTP fixture closes the socket before sending response headers, causing the real SDK request to reject.',
      expectedResult:
        'The fixed MCP error identifies 3002 without exposing the SDK message, API key, or request URL; the warning retains the exact SDK rejection object and the fixture receives one request.',
    },
  },
} as const satisfies CaseSuite
