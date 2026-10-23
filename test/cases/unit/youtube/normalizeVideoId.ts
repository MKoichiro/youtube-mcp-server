import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const normalizeVideoIdSuite = {
  testFile: 'test/unit/youtube/normalizeVideoId.test.ts',
  cases: {
    directVideoId: {
      id: 'unit.normalizeVideoId.directVideoId',
      title: 'returns the video ID for a valid video ID input',
      condition: 'The input is a valid plain video ID.',
      expectedResult: 'Returns success with the same video ID.',
    },
    allowedPunctuation: {
      id: 'unit.normalizeVideoId.allowedPunctuation',
      title: 'accepts video IDs containing permitted punctuation',
      condition: 'The video ID contains permitted punctuation.',
      expectedResult: 'Returns success with the original video ID unchanged.',
      patterns: {
        hyphen: {
          label: 'a hyphen',
          condition: 'The video ID contains a hyphen.',
        },
        underscore: {
          label: 'an underscore',
          condition: 'The video ID contains an underscore.',
        },
        both: {
          label: 'a hyphen and an underscore',
          condition: 'The video ID contains a hyphen and an underscore.',
        },
      },
    },
    watchHost: {
      id: 'unit.normalizeVideoId.watchHost',
      title: 'extracts video IDs from supported watch hosts',
      condition: 'A watch URL uses a supported hostname.',
      expectedResult: 'Returns the video ID from the v query parameter.',
      patterns: {
        bare: {
          label: 'youtube.com',
          condition: 'The URL uses youtube.com as its host.',
        },
        www: {
          label: 'www.youtube.com',
          condition: 'The URL uses www.youtube.com as its host.',
        },
      },
    },
    shortHost: {
      id: 'unit.normalizeVideoId.shortHost',
      title: 'extracts video IDs from supported shortened hosts',
      condition: 'A shortened URL uses a supported hostname.',
      expectedResult: 'Returns the video ID from the URL path.',
      patterns: {
        bare: {
          label: 'youtu.be',
          condition: 'The URL uses youtu.be as its host.',
        },
        www: {
          label: 'www.youtu.be',
          condition: 'The URL uses www.youtu.be as its host.',
        },
      },
    },
    webProtocol: {
      id: 'unit.normalizeVideoId.webProtocol',
      title: 'accepts supported web protocols',
      condition: 'The YouTube URL uses a supported protocol.',
      expectedResult: 'Returns success with the requested video ID.',
      patterns: {
        http: {
          label: 'HTTP',
          condition: 'The URL uses HTTP.',
        },
        https: {
          label: 'HTTPS',
          condition: 'The URL uses HTTPS.',
        },
      },
    },
    extraQuery: {
      id: 'unit.normalizeVideoId.extraQuery',
      title: 'ignores additional query parameters',
      condition: 'The URL includes an additional playback-time query parameter.',
      expectedResult: 'Returns only the video ID, independently of query order and URL form.',
      patterns: {
        afterVideo: {
          label: 'time after the video query',
          condition: 'The time parameter follows v in a watch URL.',
        },
        beforeVideo: {
          label: 'time before the video query',
          condition: 'The time parameter precedes v in a watch URL.',
        },
        shortUrl: {
          label: 'time on a shortened URL',
          condition: 'A shortened URL contains the time parameter.',
        },
      },
    },
    fragment: {
      id: 'unit.normalizeVideoId.fragment',
      title: 'ignores URL fragments',
      condition: 'A supported URL includes a playback-time fragment.',
      expectedResult: 'Returns the video ID without the fragment.',
      patterns: {
        watch: {
          label: 'watch URL',
          condition: 'A watch URL contains the fragment.',
        },
        short: {
          label: 'shortened URL',
          condition: 'A shortened URL contains the fragment.',
        },
      },
    },
    emptyInput: {
      id: 'unit.normalizeVideoId.emptyInput',
      title: 'returns a failure result for an empty input',
      condition: 'The input is an empty string.',
      expectedResult: 'Returns a failure result with a non-empty error message.',
    },
    invalidUrl: {
      id: 'unit.normalizeVideoId.invalidUrl',
      title: 'rejects invalid URLs',
      condition: 'The input is not a valid supported URL.',
      expectedResult: 'Returns a failure result with a non-empty error message.',
      patterns: {
        malformed: {
          label: 'malformed URL',
          condition: 'The input is arbitrary text rather than a URL.',
        },
        missingProtocol: {
          label: 'URL without a protocol',
          condition: 'The watch URL omits its protocol.',
        },
      },
    },
    unsupportedProtocol: {
      id: 'unit.normalizeVideoId.unsupportedProtocol',
      title: 'rejects non-HTTP(S) URLs',
      condition: 'The URL uses a protocol other than HTTP or HTTPS.',
      expectedResult: 'Returns a failure result with a non-empty error message.',
      patterns: {
        ftp: {
          label: 'FTP',
          condition: 'The shortened URL uses FTP.',
        },
        webSocket: {
          label: 'WebSocket',
          condition: 'The watch URL uses WebSocket.',
        },
      },
    },
    unsupportedHost: {
      id: 'unit.normalizeVideoId.unsupportedHost',
      title: 'rejects non-YouTube hosts',
      condition: 'The URL hostname is not a supported YouTube host.',
      expectedResult: 'Returns a failure result with a non-empty error message.',
      patterns: {
        unrelated: {
          label: 'an unrelated host',
          condition: 'The host is example.com.',
        },
        lookalike: {
          label: 'a lookalike subdomain',
          condition: 'The host is youtube.com.example.com.',
        },
      },
    },
    unsupportedPath: {
      id: 'unit.normalizeVideoId.unsupportedPath',
      title: 'rejects unsupported YouTube URL paths',
      condition: 'The URL uses a path outside the supported watch format.',
      expectedResult: 'Returns a failure result with a non-empty error message.',
      patterns: {
        idAsPath: {
          label: 'an ID directly in the path',
          condition: 'The video ID appears directly after the host.',
        },
        shorts: {
          label: 'a Shorts path',
          condition: 'The URL uses the shorts path.',
        },
        embed: {
          label: 'an embed path',
          condition: 'The URL uses the embed path.',
        },
      },
    },
    missingVideoQuery: {
      id: 'unit.normalizeVideoId.missingVideoQuery',
      title: 'returns a failure result when a watch URL has no "v" parameter',
      condition: 'The watch URL contains a time parameter but no v parameter.',
      expectedResult: 'Returns a failure result with a non-empty error message.',
    },
    emptyVideoId: {
      id: 'unit.normalizeVideoId.emptyVideoId',
      title: 'rejects empty video IDs in URLs',
      condition: 'A supported URL has an empty video ID.',
      expectedResult: 'Returns a failure result with a non-empty error message.',
      patterns: {
        watch: {
          label: 'empty watch query value',
          condition: 'The watch URL has an empty v value.',
        },
        short: {
          label: 'empty shortened path',
          condition: 'The shortened URL has an empty path.',
        },
      },
    },
    invalidLength: {
      id: 'unit.normalizeVideoId.invalidLength',
      title: 'rejects video IDs with invalid lengths',
      condition: 'A plain or URL-embedded video ID has a length other than 11.',
      expectedResult: 'Returns a failure result with a non-empty error message.',
      patterns: {
        directShort: {
          label: 'a 10-character direct ID',
          condition: 'A direct video ID has 10 characters.',
        },
        directLong: {
          label: 'a 12-character direct ID',
          condition: 'A direct video ID has 12 characters.',
        },
        watchShort: {
          label: 'a 10-character watch ID',
          condition: 'The watch URL video ID has 10 characters.',
        },
        watchLong: {
          label: 'a 12-character watch ID',
          condition: 'The watch URL video ID has 12 characters.',
        },
        shortUrlShort: {
          label: 'a 10-character shortened-URL ID',
          condition: 'The shortened URL video ID has 10 characters.',
        },
        shortUrlLong: {
          label: 'a 12-character shortened-URL ID',
          condition: 'The shortened URL video ID has 12 characters.',
        },
      },
    },
    invalidCharacters: {
      id: 'unit.normalizeVideoId.invalidCharacters',
      title: 'rejects video IDs containing invalid characters',
      condition: 'A plain or URL-embedded video ID contains an exclamation mark.',
      expectedResult: 'Returns a failure result with a non-empty error message.',
      patterns: {
        direct: {
          label: 'a direct ID',
          condition: 'The exclamation mark occurs in a direct video ID.',
        },
        watch: {
          label: 'a watch URL',
          condition: 'The exclamation mark occurs in a watch URL video ID.',
        },
        short: {
          label: 'a shortened URL',
          condition: 'The exclamation mark occurs in a shortened URL video ID.',
        },
      },
    },
    extraShortPath: {
      id: 'unit.normalizeVideoId.extraShortPath',
      title: 'returns a failure result for a shortened URL with extra path segments',
      condition: 'The shortened URL has an extra segment after the video ID.',
      expectedResult: 'Returns a failure result with a non-empty error message.',
    },
    errorClassification: {
      id: 'unit.normalizeVideoId.errorClassification',
      title: 'classifies invalid inputs without publishing them',
      condition: 'The input violates an input, protocol, host, URL, or video-ID rule.',
      expectedResult:
        'Returns the expected error name/code at info level, empty params, and a message excluding the input.',
      patterns: {
        invalidInput: {
          label: 'unparseable input',
          condition: 'The input is private text that cannot be parsed as a URL.',
          expectedResult:
            'Returns INPUT_INVALID_VIDEO (2001) at info level without publishing the input.',
        },
        protocol: {
          label: 'FTP protocol',
          condition: 'The URL uses FTP.',
          expectedResult:
            'Returns INPUT_UNSUPPORTED_PROTOCOL (2002) at info level without publishing the input.',
        },
        host: {
          label: 'private non-YouTube host',
          condition: 'The URL uses a private non-YouTube host.',
          expectedResult:
            'Returns INPUT_UNSUPPORTED_HOST (2003) at info level without publishing the input.',
        },
        hostInUserInfo: {
          label: 'YouTube hostname in user information',
          condition: 'youtube.com appears as user information before a private host.',
          expectedResult:
            'Returns INPUT_UNSUPPORTED_HOST (2003) at info level without publishing the input.',
        },
        mobileHost: {
          label: 'mobile YouTube hostname',
          condition: 'The URL uses m.youtube.com.',
          expectedResult:
            'Returns INPUT_UNSUPPORTED_HOST (2003) at info level without publishing the input.',
        },
        shortsPath: {
          label: 'a Shorts path',
          condition: 'The URL uses the shorts path.',
          expectedResult:
            'Returns INPUT_UNSUPPORTED_URL (2004) at info level without publishing the input.',
        },
        missingVideoQuery: {
          label: 'a missing v parameter',
          condition: 'The watch URL has no v parameter.',
          expectedResult:
            'Returns INPUT_UNSUPPORTED_URL (2004) at info level without publishing the input.',
        },
        watchTrailingSlash: {
          label: 'a trailing slash on watch',
          condition: 'The watch path ends with a slash.',
          expectedResult:
            'Returns INPUT_UNSUPPORTED_URL (2004) at info level without publishing the input.',
        },
        emptyVideoQuery: {
          label: 'an empty v parameter',
          condition: 'The watch URL has an empty v value.',
          expectedResult:
            'Returns INPUT_INVALID_VIDEO_ID (2005) at info level without publishing the input.',
        },
        invalidShortId: {
          label: 'an invalid shortened-URL ID',
          condition: 'The shortened URL contains an invalid video ID.',
          expectedResult:
            'Returns INPUT_INVALID_VIDEO_ID (2005) at info level without publishing the input.',
        },
        shortTrailingSlash: {
          label: 'a trailing slash after a shortened-URL ID',
          condition: 'The shortened URL has a slash after its video ID.',
          expectedResult:
            'Returns INPUT_INVALID_VIDEO_ID (2005) at info level without publishing the input.',
        },
      },
    },
  },
} as const satisfies CaseSuite
