import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const normalizeVideoIdSuite = {
  testFile: 'test/unit/normalizeVideoId.test.ts',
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
        mobile: {
          label: 'm.youtube.com',
          condition: 'The URL uses m.youtube.com as its host.',
        },
        music: {
          label: 'music.youtube.com',
          condition: 'The URL uses music.youtube.com as its host.',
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
        shorts: {
          label: 'a Shorts URL',
          condition: 'A time query and a different v value do not replace the ID in the URL path.',
        },
        live: {
          label: 'a mobile live URL',
          condition: 'A time query and a different v value do not replace the ID in the URL path.',
        },
        embed: {
          label: 'an embed URL',
          condition: 'A time query and a different v value do not replace the ID in the URL path.',
        },
        legacy: {
          label: 'a legacy video URL',
          condition: 'A time query and a different v value do not replace the ID in the URL path.',
        },
        nocookie: {
          label: 'a privacy-enhanced embed URL',
          condition: 'A time query and a different v value do not replace the ID in the URL path.',
        },
        music: {
          label: 'a YouTube Music watch URL',
          condition: 'The time parameter precedes v on music.youtube.com.',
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
        shorts: {
          label: 'a Shorts URL',
          condition: 'The video URL contains a playback-time fragment.',
        },
        live: {
          label: 'a mobile live URL',
          condition: 'The video URL contains a playback-time fragment.',
        },
        embed: {
          label: 'an embed URL',
          condition: 'The video URL contains a playback-time fragment.',
        },
        legacy: {
          label: 'a legacy video URL',
          condition: 'The video URL contains a playback-time fragment.',
        },
        nocookie: {
          label: 'a privacy-enhanced embed URL',
          condition: 'The video URL contains a playback-time fragment.',
        },
        music: {
          label: 'a YouTube Music watch URL',
          condition: 'The music watch URL contains a playback-time fragment.',
        },
      },
    },
    pathHost: {
      id: 'unit.normalizeVideoId.pathHost',
      title: 'extracts IDs from supported path and host combinations',
      condition: 'The URL uses an explicitly supported hostname and video path over HTTP or HTTPS.',
      expectedResult: 'Returns only the complete video ID for both protocols.',
      patterns: {
        bareShorts: {
          label: 'youtube.com/shorts/ID',
          condition: 'The host is youtube.com and the path is /shorts/ID.',
        },
        wwwShorts: {
          label: 'www.youtube.com/shorts/ID',
          condition: 'The host is www.youtube.com and the path is /shorts/ID.',
        },
        mobileShorts: {
          label: 'm.youtube.com/shorts/ID',
          condition: 'The host is m.youtube.com and the path is /shorts/ID.',
        },
        bareLive: {
          label: 'youtube.com/live/ID',
          condition: 'The host is youtube.com and the path is /live/ID.',
        },
        wwwLive: {
          label: 'www.youtube.com/live/ID',
          condition: 'The host is www.youtube.com and the path is /live/ID.',
        },
        mobileLive: {
          label: 'm.youtube.com/live/ID',
          condition: 'The host is m.youtube.com and the path is /live/ID.',
        },
        bareEmbed: {
          label: 'youtube.com/embed/ID',
          condition: 'The host is youtube.com and the path is /embed/ID.',
        },
        wwwEmbed: {
          label: 'www.youtube.com/embed/ID',
          condition: 'The host is www.youtube.com and the path is /embed/ID.',
        },
        mobileEmbed: {
          label: 'm.youtube.com/embed/ID',
          condition: 'The host is m.youtube.com and the path is /embed/ID.',
        },
        bareLegacy: {
          label: 'youtube.com/v/ID',
          condition: 'The host is youtube.com and the path is /v/ID.',
        },
        wwwLegacy: {
          label: 'www.youtube.com/v/ID',
          condition: 'The host is www.youtube.com and the path is /v/ID.',
        },
        mobileLegacy: {
          label: 'm.youtube.com/v/ID',
          condition: 'The host is m.youtube.com and the path is /v/ID.',
        },
        nocookieBareEmbed: {
          label: 'youtube-nocookie.com/embed/ID',
          condition: 'The host is youtube-nocookie.com and the path is /embed/ID.',
        },
        nocookieWwwEmbed: {
          label: 'www.youtube-nocookie.com/embed/ID',
          condition: 'The host is www.youtube-nocookie.com and the path is /embed/ID.',
        },
      },
    },
    firstVideoQuery: {
      id: 'unit.normalizeVideoId.firstVideoQuery',
      title: 'uses the first v value in a watch URL',
      condition: 'The first v value is valid and the second is invalid.',
      expectedResult: 'Returns success with the first video ID.',
    },
    reservedNameAsId: {
      id: 'unit.normalizeVideoId.reservedNameAsId',
      title: 'limits reserved embed names to embed paths',
      condition:
        'An embed-reserved name is supplied as a syntactically valid ID outside an embed path.',
      expectedResult: 'Returns success without adding a global blacklist for video IDs.',
      patterns: {
        directPlaylist: {
          label: 'a direct videoseries ID',
          condition: 'The plain ID is videoseries.',
        },
        directLive: {
          label: 'a direct live_stream ID',
          condition: 'The plain ID is live_stream.',
        },
        watchPlaylist: {
          label: 'videoseries in a watch query',
          condition: 'The watch URL has v=videoseries.',
        },
        shortLive: {
          label: 'live_stream in a shortened URL',
          condition: 'The shortened URL has live_stream as its path.',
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
      condition: 'The URL uses a path outside the supported video URL formats.',
      expectedResult: 'Returns a failure result with a non-empty error message.',
      patterns: {
        idAsPath: {
          label: 'an ID directly in the path',
          condition: 'The video ID appears directly after the host.',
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
    unsupportedUrlFormat: {
      id: 'unit.normalizeVideoId.unsupportedUrlFormat',
      title: 'rejects unsupported host and path combinations',
      condition: 'The input uses a recognized YouTube hostname.',
      expectedResult:
        'Returns INPUT_UNSUPPORTED_URL (2004) without accepting another ID from the query.',
      patterns: {
        shortsMissingId: {
          label: 'a Shorts path without an ID',
          condition: 'A Shorts path has no ID.',
        },
        liveMissingId: {
          label: 'a live path without an ID',
          condition: 'A live path has no ID.',
        },
        embedMissingId: {
          label: 'an embed path without an ID',
          condition: 'An embed path has no ID.',
        },
        legacyMissingId: {
          label: 'a legacy path without an ID',
          condition: 'A legacy path has no ID.',
        },
        shortsTrailingSlash: {
          label: 'a trailing slash after a Shorts ID',
          condition: 'A Shorts path has a trailing slash.',
        },
        embedExtraPath: {
          label: 'an extra segment after an embed ID',
          condition: 'An embed path has an extra segment.',
        },
        lookalikePrefix: {
          label: 'a path beginning with live',
          condition: 'An 11-character path starts with live but is not /live/ID.',
        },
        nestedWatch: {
          label: 'a nested watch path',
          condition: 'A nested watch path has a valid v query.',
        },
        watchSuffix: {
          label: 'a watch path with a suffix',
          condition: 'A watch-like path has a valid v query.',
        },
        musicShorts: {
          label: 'a Shorts path on the music host',
          condition: 'The music host uses a Shorts path.',
        },
        musicLive: {
          label: 'a live path on the music host',
          condition: 'The music host uses a live path.',
        },
        musicEmbed: {
          label: 'an embed path on the music host',
          condition: 'The music host uses an embed path.',
        },
        musicLegacy: {
          label: 'a legacy path on the music host',
          condition: 'The music host uses a legacy path.',
        },
        musicWatchTrailingSlash: {
          label: 'a trailing slash on a music watch path',
          condition: 'The music watch path has a trailing slash.',
        },
        nocookieWatch: {
          label: 'a watch path on a privacy-enhanced host',
          condition: 'The privacy-enhanced host uses a watch path.',
        },
        nocookieShorts: {
          label: 'a Shorts path on a privacy-enhanced host',
          condition: 'The privacy-enhanced host uses a Shorts path.',
        },
        nocookieLive: {
          label: 'a live path on a privacy-enhanced host',
          condition: 'The privacy-enhanced host uses a live path.',
        },
        nocookieLegacy: {
          label: 'a legacy path on a privacy-enhanced host',
          condition: 'The privacy-enhanced host uses a legacy path.',
        },
        clip: {
          label: 'a clip URL',
          condition: 'The URL specifies a clip rather than a video ID.',
        },
        playlist: {
          label: 'a playlist URL',
          condition: 'The URL specifies a playlist.',
        },
        attribution: {
          label: 'an attribution link',
          condition: 'The URL wraps a watch URL in an attribution link.',
        },
        redirect: {
          label: 'a redirect link',
          condition: 'The URL wraps a watch URL in a redirect link.',
        },
      },
    },
    invalidPathVideoId: {
      id: 'unit.normalizeVideoId.invalidPathVideoId',
      title: 'rejects invalid IDs extracted from supported paths',
      condition: 'The input uses a recognized YouTube hostname.',
      expectedResult:
        'Returns INPUT_INVALID_VIDEO_ID (2005) without accepting another ID from the query.',
      patterns: {
        shortsShortId: {
          label: 'a short ID in a Shorts path',
          condition: 'A Shorts ID has fewer than 11 characters.',
        },
        liveLongId: {
          label: 'a long ID in a live path',
          condition: 'A live ID has more than 11 characters.',
        },
        embedCharacters: {
          label: 'a disallowed character in an embed ID',
          condition: 'An embed ID contains a disallowed character.',
        },
        legacyShortId: {
          label: 'a short ID in a legacy path',
          condition: 'A legacy path contains an invalid ID.',
        },
        encodedId: {
          label: 'a percent-encoded ID',
          condition: 'The embed ID contains a percent-encoded letter.',
        },
        nocookieShortId: {
          label: 'a short ID in a privacy-enhanced embed',
          condition: 'A privacy-enhanced embed contains an invalid ID.',
        },
        mixedShortsWatch: {
          label: 'watch inside a Shorts path',
          condition: 'A Shorts path contains watch and a valid v query.',
        },
        mixedLiveWatch: {
          label: 'watch inside a live path',
          condition: 'A live path contains watch and a valid v query.',
        },
        mixedEmbedWatch: {
          label: 'watch inside an embed path',
          condition: 'An embed path contains watch and a valid v query.',
        },
      },
    },
    reservedEmbedPath: {
      id: 'unit.normalizeVideoId.reservedEmbedPath',
      title: 'rejects reserved non-video embed paths',
      condition:
        'A supported ordinary or privacy-enhanced embed host uses a reserved 11-character path.',
      expectedResult: 'Returns INPUT_UNSUPPORTED_URL (2004) on every supported embed host.',
      patterns: {
        playlist: {
          label: 'a playlist embed',
          condition: 'The path is /embed/videoseries with a list query.',
        },
        channelLive: {
          label: 'a channel live embed',
          condition: 'The path is /embed/live_stream with a channel query.',
        },
      },
    },
    errorClassification: {
      id: 'unit.normalizeVideoId.errorClassification',
      title: 'classifies invalid inputs without publishing them',
      condition: 'The input violates an input, protocol, host, URL, or video-ID rule.',
      expectedResult:
        'Returns the expected error name/code at info level, empty params, and a message excluding the input.',
      patterns: {
        plainIdWhitespace: {
          label: 'whitespace around a plain ID',
          condition: 'A plain ID contains surrounding whitespace.',
          expectedResult:
            'Returns INPUT_INVALID_VIDEO (2001) at info level without publishing the input.',
        },
        unlistedSubdomain: {
          label: 'an unlisted YouTube subdomain',
          condition: 'An unlisted YouTube subdomain is supplied.',
          expectedResult:
            'Returns INPUT_UNSUPPORTED_HOST (2003) at info level without publishing the input.',
        },
        musicLookalikeHost: {
          label: 'a lookalike music host',
          condition: 'A lookalike hostname begins with music.youtube.com.',
          expectedResult:
            'Returns INPUT_UNSUPPORTED_HOST (2003) at info level without publishing the input.',
        },
        nocookieLookalikeHost: {
          label: 'a lookalike privacy-enhanced host',
          condition: 'A lookalike hostname begins with youtube-nocookie.com.',
          expectedResult:
            'Returns INPUT_UNSUPPORTED_HOST (2003) at info level without publishing the input.',
        },
        emptyFirstVideoQuery: {
          label: 'an empty first v value',
          condition: 'The first v value is empty and the second is valid.',
          expectedResult:
            'Returns INPUT_INVALID_VIDEO_ID (2005) at info level without publishing the input.',
        },
        musicMissingQuery: {
          label: 'a missing v value on the music host',
          condition: 'A music watch URL has no v query.',
          expectedResult:
            'Returns INPUT_UNSUPPORTED_URL (2004) at info level without publishing the input.',
        },
        musicEmptyQuery: {
          label: 'an empty v value on the music host',
          condition: 'A music watch URL has an empty v query.',
          expectedResult:
            'Returns INPUT_INVALID_VIDEO_ID (2005) at info level without publishing the input.',
        },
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
