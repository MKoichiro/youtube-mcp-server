import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const parseVideosResponseSuite = {
  testFile: 'test/unit/youtubeDataApi/videoInfo/parseVideosResponse.test.ts',
  cases: {
    completeResponse: {
      id: 'unit.parseVideoInfo.completeResponse',
      title: 'converts a complete response into video information',
      condition: 'The response contains all supported metadata fields.',
      expectedResult:
        'Returns a Map with all metadata, two thumbnails, UTC timestamps, 3723 duration seconds, unchanged statistics strings, and a caption boolean.',
    },
    optionalObjects: {
      id: 'unit.parseVideoInfo.optionalObjects',
      title: 'normalizes absent or empty optional objects',
      condition: 'All optional parent objects are absent or empty.',
      expectedResult:
        'Returns minimal video information with the video ID, normalized URL, null optional fields, statistics and live details filled with null, no thumbnails, and no tags.',
      patterns: {
        missing: {
          label: 'missing objects',
          condition: 'None of the optional parent objects is present.',
        },
        undefined: {
          label: 'undefined objects',
          condition: 'All optional parent properties are explicitly undefined.',
        },
        null: {
          label: 'null objects',
          condition: 'All optional parent properties are null.',
        },
        empty: {
          label: 'empty objects',
          condition: 'All optional parent properties are empty objects.',
        },
      },
    },
    optionalFields: {
      id: 'unit.parseVideoInfo.optionalFields',
      title: 'normalizes nullish optional fields',
      condition:
        'All optional snippet, contentDetails, statistics, and liveStreamingDetails fields are nullish.',
      expectedResult:
        'Returns the same minimal video information with null fields and empty thumbnail and tag arrays.',
      patterns: {
        undefined: {
          label: 'undefined',
          condition: 'Each optional field is undefined.',
        },
        null: {
          label: 'null',
          condition: 'Each optional field is null.',
        },
      },
    },
    emptyTextAndZero: {
      id: 'unit.parseVideoInfo.emptyTextAndZero',
      title: 'preserves empty text fields and a zero duration',
      condition: 'The text fields are empty strings and the duration is zero seconds.',
      expectedResult:
        'Keeps the text fields as empty strings and durationSeconds as 0 in a successful result.',
    },
    allowedIdPunctuation: {
      id: 'unit.parseVideoInfo.allowedIdPunctuation',
      title: 'accepts video IDs containing a hyphen and an underscore',
      condition: 'The response ID contains a hyphen and underscore.',
      expectedResult: 'Preserves the ID and creates its corresponding normalized watch URL.',
    },
    invalidResponseStructure: {
      id: 'unit.parseVideoInfo.invalidResponseStructure',
      title: 'rejects invalid response structures',
      condition:
        'The response structure, items collection, video item, or required video ID is invalid.',
      expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
      patterns: {
        undefinedResponse: {
          label: 'undefined response',
          condition: 'The response is undefined.',
        },
        nullResponse: {
          label: 'null response',
          condition: 'The response is null.',
        },
        arrayResponse: {
          label: 'array response',
          condition: 'The response is an array.',
        },
        stringResponse: {
          label: 'string response',
          condition: 'The response is a string.',
        },
        numberResponse: {
          label: 'number response',
          condition: 'The response is a number.',
        },
        booleanResponse: {
          label: 'boolean response',
          condition: 'The response is a boolean.',
        },
        missingItems: {
          label: 'missing items',
          condition: 'The response has no items property.',
        },
        nullItems: {
          label: 'null items',
          condition: 'The items property is null.',
        },
        nonArrayItems: {
          label: 'non-array items',
          condition: 'The items property is an object rather than an array.',
        },
        nullVideo: {
          label: 'null video item',
          condition: 'The first video item is null.',
        },
        arrayVideo: {
          label: 'array video item',
          condition: 'The first video item is an array.',
        },
        stringVideo: {
          label: 'string video item',
          condition: 'The first video item is a string.',
        },
        missingVideoId: {
          label: 'missing video ID',
          condition: 'The first video item has no id property.',
        },
      },
    },
    invalidVideoId: {
      id: 'unit.parseVideoInfo.invalidVideoId',
      title: 'rejects invalid video IDs',
      condition: 'The video ID has an invalid type, length, or character.',
      expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
      patterns: {
        undefined: {
          label: 'undefined',
          condition: 'The video ID is undefined.',
        },
        null: {
          label: 'null',
          condition: 'The video ID is null.',
        },
        number: {
          label: 'a number',
          condition: 'The video ID is a number.',
        },
        empty: {
          label: 'an empty string',
          condition: 'The video ID is an empty string.',
        },
        short: {
          label: 'a short ID',
          condition: 'The video ID has 10 characters.',
        },
        long: {
          label: 'a long ID',
          condition: 'The video ID has 12 characters.',
        },
        invalidCharacter: {
          label: 'an invalid character',
          condition: 'The video ID contains an exclamation mark.',
        },
      },
    },
    optionalObjectsByField: {
      snippet: {
        invalidObject: {
          id: 'unit.parseVideoInfo.optionalObjectsByField.snippet.invalidObject',
          title: 'rejects invalid optional object types',
          condition: 'For snippet, an optional object is a non-nullish value with an invalid type.',
          expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
          patterns: {
            array: {
              label: 'an array',
              condition: 'The supplied field value is an array.',
            },
            string: {
              label: 'a string',
              condition: 'The supplied field value is a string.',
            },
            number: {
              label: 'a number',
              condition: 'The supplied field value is a number.',
            },
            boolean: {
              label: 'a boolean',
              condition: 'The supplied field value is a boolean.',
            },
          },
        },
      },
      contentDetails: {
        invalidObject: {
          id: 'unit.parseVideoInfo.optionalObjectsByField.contentDetails.invalidObject',
          title: 'rejects invalid optional object types',
          condition:
            'For contentDetails, an optional object is a non-nullish value with an invalid type.',
          expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
          patterns: {
            array: {
              label: 'an array',
              condition: 'The supplied field value is an array.',
            },
            string: {
              label: 'a string',
              condition: 'The supplied field value is a string.',
            },
            number: {
              label: 'a number',
              condition: 'The supplied field value is a number.',
            },
            boolean: {
              label: 'a boolean',
              condition: 'The supplied field value is a boolean.',
            },
          },
        },
      },
      statistics: {
        invalidObject: {
          id: 'unit.parseVideosResponse.optionalObjectsByField.statistics.invalidObject',
          title: 'rejects invalid optional object types',
          condition:
            'For statistics, an optional object is a non-nullish value with an invalid type.',
          expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
          patterns: {
            array: {
              label: 'an array',
              condition: 'The supplied field value is an array.',
            },
            string: {
              label: 'a string',
              condition: 'The supplied field value is a string.',
            },
            number: {
              label: 'a number',
              condition: 'The supplied field value is a number.',
            },
            boolean: {
              label: 'a boolean',
              condition: 'The supplied field value is a boolean.',
            },
          },
        },
      },
      liveStreamingDetails: {
        invalidObject: {
          id: 'unit.parseVideosResponse.optionalObjectsByField.liveStreamingDetails.invalidObject',
          title: 'rejects invalid optional object types',
          condition:
            'For liveStreamingDetails, an optional object is a non-nullish value with an invalid type.',
          expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
          patterns: {
            array: {
              label: 'an array',
              condition: 'The supplied field value is an array.',
            },
            string: {
              label: 'a string',
              condition: 'The supplied field value is a string.',
            },
            number: {
              label: 'a number',
              condition: 'The supplied field value is a number.',
            },
            boolean: {
              label: 'a boolean',
              condition: 'The supplied field value is a boolean.',
            },
          },
        },
      },
    },
    snippetFields: {
      title: {
        invalidText: {
          id: 'unit.parseVideoInfo.snippetFields.title.invalidText',
          title: 'rejects non-string snippet fields',
          condition: 'For title, a snippet text field has a non-nullish non-string value.',
          expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
          patterns: {
            number: {
              label: 'a number',
              condition: 'The supplied field value is a number.',
            },
            boolean: {
              label: 'a boolean',
              condition: 'The supplied field value is a boolean.',
            },
            array: {
              label: 'an array',
              condition: 'The supplied field value is an array.',
            },
            object: {
              label: 'an object',
              condition: 'The supplied field value is an object.',
            },
          },
        },
      },
      channelId: {
        invalidText: {
          id: 'unit.parseVideoInfo.snippetFields.channelId.invalidText',
          title: 'rejects non-string snippet fields',
          condition: 'For channelId, a snippet text field has a non-nullish non-string value.',
          expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
          patterns: {
            number: {
              label: 'a number',
              condition: 'The supplied field value is a number.',
            },
            boolean: {
              label: 'a boolean',
              condition: 'The supplied field value is a boolean.',
            },
            array: {
              label: 'an array',
              condition: 'The supplied field value is an array.',
            },
            object: {
              label: 'an object',
              condition: 'The supplied field value is an object.',
            },
          },
        },
      },
      channelTitle: {
        invalidText: {
          id: 'unit.parseVideoInfo.snippetFields.channelTitle.invalidText',
          title: 'rejects non-string snippet fields',
          condition: 'For channelTitle, a snippet text field has a non-nullish non-string value.',
          expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
          patterns: {
            number: {
              label: 'a number',
              condition: 'The supplied field value is a number.',
            },
            boolean: {
              label: 'a boolean',
              condition: 'The supplied field value is a boolean.',
            },
            array: {
              label: 'an array',
              condition: 'The supplied field value is an array.',
            },
            object: {
              label: 'an object',
              condition: 'The supplied field value is an object.',
            },
          },
        },
      },
      description: {
        invalidText: {
          id: 'unit.parseVideoInfo.snippetFields.description.invalidText',
          title: 'rejects non-string snippet fields',
          condition: 'For description, a snippet text field has a non-nullish non-string value.',
          expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
          patterns: {
            number: {
              label: 'a number',
              condition: 'The supplied field value is a number.',
            },
            boolean: {
              label: 'a boolean',
              condition: 'The supplied field value is a boolean.',
            },
            array: {
              label: 'an array',
              condition: 'The supplied field value is an array.',
            },
            object: {
              label: 'an object',
              condition: 'The supplied field value is an object.',
            },
          },
        },
      },
      publishedAt: {
        invalidText: {
          id: 'unit.parseVideoInfo.snippetFields.publishedAt.invalidText',
          title: 'rejects non-string snippet fields',
          condition: 'For publishedAt, a snippet text field has a non-nullish non-string value.',
          expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
          patterns: {
            number: {
              label: 'a number',
              condition: 'The supplied field value is a number.',
            },
            boolean: {
              label: 'a boolean',
              condition: 'The supplied field value is a boolean.',
            },
            array: {
              label: 'an array',
              condition: 'The supplied field value is an array.',
            },
            object: {
              label: 'an object',
              condition: 'The supplied field value is an object.',
            },
          },
        },
      },
      defaultLanguage: {
        invalidText: {
          id: 'unit.parseVideosResponse.snippetFields.defaultLanguage.invalidText',
          title: 'rejects non-string snippet fields',
          condition:
            'For defaultLanguage, a snippet text field has a non-nullish non-string value.',
          expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
          patterns: {
            number: {
              label: 'a number',
              condition: 'The supplied field value is a number.',
            },
            boolean: {
              label: 'a boolean',
              condition: 'The supplied field value is a boolean.',
            },
            array: {
              label: 'an array',
              condition: 'The supplied field value is an array.',
            },
            object: {
              label: 'an object',
              condition: 'The supplied field value is an object.',
            },
          },
        },
      },
      defaultAudioLanguage: {
        invalidText: {
          id: 'unit.parseVideosResponse.snippetFields.defaultAudioLanguage.invalidText',
          title: 'rejects non-string snippet fields',
          condition:
            'For defaultAudioLanguage, a snippet text field has a non-nullish non-string value.',
          expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
          patterns: {
            number: {
              label: 'a number',
              condition: 'The supplied field value is a number.',
            },
            boolean: {
              label: 'a boolean',
              condition: 'The supplied field value is a boolean.',
            },
            array: {
              label: 'an array',
              condition: 'The supplied field value is an array.',
            },
            object: {
              label: 'an object',
              condition: 'The supplied field value is an object.',
            },
          },
        },
      },
    },
    invalidPublicationDate: {
      id: 'unit.parseVideoInfo.invalidPublicationDate',
      title: 'rejects invalid publication date strings',
      condition: 'publishedAt is not a valid ISO 8601 timestamp with Z or a timezone offset.',
      expectedResult:
        'Returns YOUTUBE_RESPONSE_INVALID (3006) with exactly one valid-date-string issue at $.items.0.snippet.publishedAt.',
      patterns: {
        empty: {
          label: 'an empty string',
          condition: 'publishedAt is an empty string.',
        },
        invalid: {
          label: 'an unparseable date',
          condition: 'publishedAt contains text that Date cannot parse.',
        },
        missingTimezone: {
          label: 'a timestamp without a timezone',
          condition: 'publishedAt has neither Z nor a timezone offset.',
        },
        missingSeconds: {
          label: 'a timestamp without seconds',
          condition: 'publishedAt has Z but omits seconds.',
        },
        nonLeapDay: {
          label: 'February 29 in a non-leap year',
          condition: 'publishedAt specifies February 29, 2026.',
        },
        invalidFebruaryDay: {
          label: 'February 30',
          condition: 'publishedAt specifies February 30, which Date would normalize to March 2.',
        },
        invalidMonthDay: {
          label: 'April 31 with an offset',
          condition: 'publishedAt specifies April 31 with a +09:00 timezone offset.',
        },
        invalidHour: {
          label: 'hour 24',
          condition: 'publishedAt specifies 24:00:00, which Date would normalize to the next day.',
        },
        invalidOffset: {
          label: 'an offset outside the valid range',
          condition: 'publishedAt specifies a +24:00 timezone offset.',
        },
        basicOffset: {
          label: 'an offset without a colon',
          condition: 'publishedAt specifies +0900 instead of +09:00.',
        },
      },
    },
    invalidDurationType: {
      id: 'unit.parseVideoInfo.invalidDurationType',
      title: 'rejects invalid duration types',
      condition: 'The duration has a non-nullish non-string value.',
      expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
      patterns: {
        number: {
          label: 'a number',
          condition: 'The duration is a number.',
        },
        boolean: {
          label: 'a boolean',
          condition: 'The duration is a boolean.',
        },
        array: {
          label: 'an array',
          condition: 'The duration is an array.',
        },
        object: {
          label: 'an object',
          condition: 'The duration is an object.',
        },
      },
    },
    invalidDurationFormat: {
      id: 'unit.parseVideoInfo.invalidDurationFormat',
      title: 'reports invalid duration formats',
      condition: 'The duration string does not match the supported format.',
      expectedResult: 'Returns a duration-format issue at $.items.0.contentDetails.duration.',
      patterns: {
        empty: {
          label: 'an empty string',
          condition: 'The duration is an empty string.',
        },
        timePrefixOnly: {
          label: 'only the period and time prefixes',
          condition: 'The duration contains only PT.',
        },
      },
    },
    emptyThumbnailUrl: {
      id: 'unit.parseVideoInfo.emptyThumbnailUrl',
      title: 'reports an empty thumbnail URL as an invalid response',
      condition: 'The first thumbnail candidate contains an empty URL.',
      expectedResult: 'Returns one non-empty-string issue at $.items.0.snippet.thumbnails.0.url.',
    },
    unavailableVideo: {
      id: 'unit.parseVideoInfo.unavailableVideo',
      title: 'accepts an empty video collection while rejecting null items',
      condition: 'An empty items array is compared with a null items value.',
      expectedResult:
        'The empty array now produces a successful empty Map instead of the former 3005; null items still produces YOUTUBE_RESPONSE_INVALID at $.items.',
    },
    privateResponseData: {
      id: 'unit.parseVideoInfo.privateResponseData',
      title: 'reports the invalid field without copying private response data',
      condition: 'The title is an array containing private response text.',
      expectedResult:
        'The video result has a string-or-null issue at $.items.0.snippet.title, excludes private text from message and params, and has no own cause.',
    },
    unknownFields: {
      id: 'unit.parseVideoInfo.unknownFields',
      title: 'ignores unknown response fields without mutating the original response',
      condition:
        'Unknown fields appear at response, item, snippet, thumbnail, and contentDetails levels.',
      expectedResult:
        'Returns only supported values, normalizes absent fields, converts the duration to 120 seconds, and leaves the input unchanged.',
    },
    publicationOffset: {
      id: 'unit.parseVideoInfo.publicationOffset',
      title: 'normalizes a publication timestamp with an offset to a UTC ISO 8601 string',
      condition: 'publishedAt contains a +09:00 timezone offset.',
      expectedResult: 'Returns the UTC ISO 8601 publication string 2026-01-02T03:04:05.000Z.',
    },
    validPublicationDate: {
      id: 'unit.parseVideoInfo.validPublicationDate',
      title: 'normalizes valid publication timestamps to UTC',
      condition: 'publishedAt is a valid ISO 8601 timestamp with Z or a timezone offset.',
      expectedResult:
        'Returns the same instant as a UTC ISO 8601 string with millisecond precision.',
      patterns: {
        utc: {
          label: 'a UTC timestamp',
          condition: 'publishedAt is 2026-01-02T03:04:05Z.',
          expectedResult: 'Returns 2026-01-02T03:04:05.000Z.',
        },
        negativeOffset: {
          label: 'a negative offset that crosses midnight',
          condition: 'publishedAt is 2026-01-02T23:04:05-05:30.',
          expectedResult: 'Returns 2026-01-03T04:34:05.000Z.',
        },
        leapDay: {
          label: 'February 29 in a leap year',
          condition: 'publishedAt is 2024-02-29T12:00:00Z.',
          expectedResult: 'Returns 2024-02-29T12:00:00.000Z.',
        },
        fractionalSeconds: {
          label: 'fractional seconds beyond millisecond precision',
          condition: 'publishedAt is 2026-01-02T03:04:05.123456Z.',
          expectedResult: 'Returns 2026-01-02T03:04:05.123Z, truncating sub-millisecond digits.',
        },
      },
    },
    publicationDateOnly: {
      id: 'unit.parseVideoInfo.publicationDateOnly',
      title: 'rejects a date-only publication string',
      condition: 'publishedAt contains only the date 2026-01-02.',
      expectedResult:
        'Returns YOUTUBE_RESPONSE_INVALID with exactly one valid-date-string issue at $.items.0.snippet.publishedAt.',
    },
    publicationDateObject: {
      id: 'unit.parseVideoInfo.publicationDateObject',
      title: 'rejects a Date object in the publication field',
      condition: 'publishedAt is a Date object instead of a string.',
      expectedResult:
        'Returns YOUTUBE_RESPONSE_INVALID with a string-or-null issue at $.items.0.snippet.publishedAt.',
    },
    errorPath: {
      id: 'unit.parseVideoInfo.errorPath',
      title: 'reports precise paths for invalid response fields',
      condition: 'The response has a single structural or field validation problem.',
      expectedResult: 'Returns exactly the expected path and explanation in error.params.details.',
      patterns: {
        response: {
          label: 'the response root',
          condition: 'The entire response is null.',
          expectedResult: 'Returns exactly one issue at $: Expected a response object.',
        },
        videoItem: {
          label: 'the first video item',
          condition: 'The first video item is null.',
          expectedResult: 'Returns exactly one issue at $.items.0: Expected a video object.',
        },
        videoId: {
          label: 'the video ID',
          condition: 'The video ID is too short.',
          expectedResult:
            'Returns exactly one issue at $.items.0.id: Expected an 11-character video ID.',
        },
        snippet: {
          label: 'the snippet object',
          condition: 'snippet is an array.',
          expectedResult:
            'Returns exactly one issue at $.items.0.snippet: Expected a snippet object or null.',
        },
        publishedAt: {
          label: 'the publication date',
          condition: 'publishedAt is an invalid date string.',
          expectedResult:
            'Returns exactly one issue at $.items.0.snippet.publishedAt: Expected a valid date string.',
        },
        contentDetails: {
          label: 'the contentDetails object',
          condition: 'contentDetails is an array.',
          expectedResult:
            'Returns exactly one issue at $.items.0.contentDetails: Expected a contentDetails object or null.',
        },
        duration: {
          label: 'the duration field',
          condition: 'duration is a number.',
          expectedResult:
            'Returns exactly one issue at $.items.0.contentDetails.duration: Expected a string or null.',
        },
      },
    },
    snippetErrorPath: {
      id: 'unit.parseVideoInfo.snippetErrorPath',
      title: 'reports precise paths for invalid snippet fields',
      condition: 'A snippet text field contains a non-string value.',
      expectedResult: 'Returns a string-or-null issue at the exact snippet field path.',
      patterns: {
        title: {
          label: 'title',
          condition: 'snippet.title is an array.',
          expectedResult:
            'Returns one issue at $.items.0.snippet.title: Expected a string or null.',
        },
        channelId: {
          label: 'channelId',
          condition: 'snippet.channelId is an array.',
          expectedResult:
            'Returns one issue at $.items.0.snippet.channelId: Expected a string or null.',
        },
        channelTitle: {
          label: 'channelTitle',
          condition: 'snippet.channelTitle is an array.',
          expectedResult:
            'Returns one issue at $.items.0.snippet.channelTitle: Expected a string or null.',
        },
        description: {
          label: 'description',
          condition: 'snippet.description is an array.',
          expectedResult:
            'Returns one issue at $.items.0.snippet.description: Expected a string or null.',
        },
        publishedAt: {
          label: 'publishedAt',
          condition: 'snippet.publishedAt is an array.',
          expectedResult:
            'Returns one issue at $.items.0.snippet.publishedAt: Expected a string or null.',
        },
      },
    },
    durationRange: {
      id: 'unit.parseVideoInfo.durationRange',
      title: 'reports out-of-range durations as invalid responses',
      condition: 'The duration syntax is valid but its total seconds exceed the safe range.',
      expectedResult: 'Returns one safe-integer issue at $.items.0.contentDetails.duration.',
      patterns: {
        aboveSafeLimit: {
          label: 'just above the safe integer limit',
          condition: 'The seconds total is one above Number.MAX_SAFE_INTEGER.',
        },
        infinity: {
          label: 'seconds converted to Infinity',
          condition: 'A 400-digit seconds component converts to Infinity.',
        },
      },
    },
    largeMalformedDuration: {
      id: 'unit.parseVideoInfo.largeMalformedDuration',
      title: 'reports only the format problem for an invalid duration containing a large number',
      condition: 'A very large duration number has invalid trailing syntax.',
      expectedResult:
        'Returns only the duration-format issue at $.items.0.contentDetails.duration.',
    },
    multipleProblems: {
      id: 'unit.parseVideoInfo.multipleProblems',
      title: 'reports problems across the snippet, thumbnails, and duration of one video',
      condition:
        'One video has simultaneous title, date, thumbnail URL, thumbnail width, and duration problems.',
      expectedResult:
        'The video result collects all six expected issues, including two explanations for the width, regardless of issue order.',
    },
    parentAndSibling: {
      id: 'unit.parseVideoInfo.parentAndSibling',
      title:
        'reports an invalid parent and an independent sibling field without inventing child issues',
      condition:
        'snippet has an invalid parent type and contentDetails.duration has an invalid field type.',
      expectedResult:
        'Returns exactly two issues for snippet and duration without adding snippet child issues.',
    },
    getterExceptions: {
      id: 'unit.parseVideoInfo.getterExceptions',
      title: 'propagates property access errors without replacing them with validation failures',
      condition: 'Reading the top-level items property or a nested duration getter throws.',
      expectedResult: 'Propagates the exact original exception reference for both access points.',
    },
    batchMatching: {
      id: 'unit.parseVideosResponse.batchMatching',
      title: 'matches multiple returned videos by ID while preserving missing IDs',
      condition:
        'Two requested videos arrive in reverse order and a third requested video is absent.',
      expectedResult:
        'Returns two correctly keyed video entries and does not add an entry for the missing ID.',
    },
    idMismatch: {
      id: 'unit.parseVideosResponse.idMismatch',
      title: 'rejects response IDs that were not requested or appear more than once',
      condition: 'The response contains a video ID that violates the request correspondence.',
      expectedResult:
        'Returns 3006 with the exact item ID path and a fixed explanation, without copying IDs or adding a cause.',
      patterns: {
        notRequested: {
          label: 'video not requested',
          condition: 'The returned ID is not in the request.',
        },
        duplicate: {
          label: 'duplicate video',
          condition: 'The second item repeats the first requested ID.',
        },
      },
    },
    multipleIdProblems: {
      id: 'unit.parseVideosResponse.multipleIdProblems',
      title: 'retains all request and duplicate ID violations',
      condition: 'The same ID outside the request appears in both response entries.',
      expectedResult:
        'Returns three issues: both IDs are outside the request, and the second is also a duplicate.',
    },
    invalidLaterItem: {
      id: 'unit.parseVideosResponse.invalidLaterItem',
      title: 'keeps valid videos when a later video is malformed',
      condition: 'The first requested video is valid and the second has a non-string title.',
      expectedResult:
        'The first video succeeds and the second has 3006 at its title without copying private text.',
    },
    localizedText: {
      id: 'unit.parseVideosResponse.localizedText',
      title: 'selects localized text for a requested language and fills gaps with default text',
      condition: 'The snippet has default text, and the language and localized values vary.',
      expectedResult: 'Returns the title and description chosen for each combination.',
      patterns: {
        noLanguage: {
          label: 'no language',
          condition: 'The request has no language and the snippet has localized text.',
          expectedResult: 'Returns the default text.',
        },
        translated: {
          label: 'translated text',
          condition: 'The request has a language and localized has both values.',
          expectedResult: 'Returns the localized text.',
        },
        missing: {
          label: 'missing localized object',
          condition: 'The request has a language and the snippet has no localized value.',
          expectedResult: 'Returns the default text.',
        },
        null: {
          label: 'null localized object',
          condition: 'The request has a language and localized is null.',
          expectedResult: 'Returns the default text.',
        },
        titleOnly: {
          label: 'title only',
          condition: 'The request has a language and localized has only a title.',
          expectedResult: 'Returns the localized title and the default description.',
        },
        emptyText: {
          label: 'empty localized text',
          condition: 'The request has a language and localized has empty strings.',
          expectedResult: 'Keeps the empty strings instead of using the default text.',
        },
      },
    },
    invalidLocalized: {
      id: 'unit.parseVideosResponse.invalidLocalized',
      title: 'reports a localized value that is not an object as an invalid video',
      condition: 'The snippet localized value is a string.',
      expectedResult: 'The video result has one 3006 issue at $.items.0.snippet.localized.',
    },
    tags: {
      id: 'unit.parseVideosResponse.tags',
      title: 'preserves the tags returned by the API',
      condition: 'The snippet tags have a specific order, a duplicate, and an empty string.',
      expectedResult: 'Returns every tag unchanged and in the same order.',
    },
    invalidTags: {
      id: 'unit.parseVideosResponse.invalidTags',
      title: 'reports tags that are not an array of strings as an invalid video',
      condition: 'The snippet tags have an invalid type.',
      expectedResult: 'The video result has one 3006 issue at the invalid position.',
      patterns: {
        string: {
          label: 'a string',
          condition: 'The tags value is a string.',
          expectedResult: 'Returns an array-or-null issue at $.items.0.snippet.tags.',
        },
        object: {
          label: 'an object',
          condition: 'The tags value is an object.',
          expectedResult: 'Returns an array-or-null issue at $.items.0.snippet.tags.',
        },
        numberElement: {
          label: 'a number element',
          condition: 'The first tag is a number.',
          expectedResult: 'Returns a string issue at $.items.0.snippet.tags.0.',
        },
        nullElement: {
          label: 'a null element',
          condition: 'The first tag is null.',
          expectedResult: 'Returns a string issue at $.items.0.snippet.tags.0.',
        },
      },
    },
    statisticsValues: {
      id: 'unit.parseVideosResponse.statisticsValues',
      title: 'keeps statistics strings unchanged and fills missing counts with null',
      condition:
        'The statistics have the uint64 maximum view count, zero comments, and no like count.',
      expectedResult:
        'Returns the view and comment counts as the original strings and likeCount as null.',
    },
    invalidStatistics: {
      id: 'unit.parseVideosResponse.invalidStatistics',
      title: 'reports invalid statistics as an invalid video',
      condition: 'A statistics count is not a decimal string within the uint64 range.',
      expectedResult: 'The video result has one 3006 issue at the invalid count.',
      patterns: {
        number: {
          label: 'a number',
          condition: 'The view count is the number 123.',
          expectedResult: 'Returns a string issue at $.items.0.statistics.viewCount.',
        },
        negative: {
          label: 'a negative count',
          condition: 'The like count is "-1".',
          expectedResult: 'Returns a decimal-string issue at $.items.0.statistics.likeCount.',
        },
        aboveUint64Maximum: {
          label: 'a count above the uint64 maximum',
          condition: 'The comment count is 18446744073709551616.',
          expectedResult: 'Returns a range issue at $.items.0.statistics.commentCount.',
        },
      },
    },
    captionValues: {
      id: 'unit.parseVideosResponse.captionValues',
      title: 'converts the caption string to hasManualCaptions',
      condition: 'The contentDetails caption is one of the two strings that the API returns.',
      expectedResult: 'Returns the matching boolean as hasManualCaptions.',
      patterns: {
        trueString: {
          label: '"true"',
          condition: 'The caption is "true".',
          expectedResult: 'Returns hasManualCaptions as true.',
        },
        falseString: {
          label: '"false"',
          condition: 'The caption is "false".',
          expectedResult: 'Returns hasManualCaptions as false.',
        },
      },
    },
    invalidCaption: {
      id: 'unit.parseVideosResponse.invalidCaption',
      title: 'reports a boolean caption as an invalid video',
      condition: 'The contentDetails caption is the boolean true instead of a string.',
      expectedResult: 'The video result has one 3006 issue at $.items.0.contentDetails.caption.',
    },
    liveStatusValues: {
      id: 'unit.parseVideosResponse.liveStatusValues',
      title: 'returns the live broadcast status unchanged',
      condition: 'The snippet liveBroadcastContent is one of the three supported values.',
      expectedResult: 'Returns the same value as liveStatus.',
      patterns: {
        none: {
          label: 'none',
          condition: 'The status is none.',
        },
        upcoming: {
          label: 'upcoming',
          condition: 'The status is upcoming.',
        },
        live: {
          label: 'live',
          condition: 'The status is live.',
        },
      },
    },
    invalidLiveStatus: {
      id: 'unit.parseVideosResponse.invalidLiveStatus',
      title: 'reports an unsupported live broadcast status as an invalid video',
      condition: 'The snippet liveBroadcastContent is "completed".',
      expectedResult:
        'The video result has one 3006 issue at $.items.0.snippet.liveBroadcastContent.',
    },
    liveStreamingDetailsValues: {
      id: 'unit.parseVideosResponse.liveStreamingDetailsValues',
      title: 'normalizes live streaming times to UTC and fills missing times with null',
      condition:
        'The scheduled start time has a +09:00 offset, the actual start time is in UTC, and the end time is absent.',
      expectedResult: 'Returns both start times as UTC ISO 8601 strings and actualEndTime as null.',
    },
    invalidLiveStreamingDetails: {
      id: 'unit.parseVideosResponse.invalidLiveStreamingDetails',
      title: 'reports an invalid live streaming time as an invalid video',
      condition: 'The actual end time is a date without a time.',
      expectedResult:
        'The video result has one 3006 issue at $.items.0.liveStreamingDetails.actualEndTime.',
    },
    liveDuration: {
      id: 'unit.parseVideosResponse.liveDuration',
      title: 'returns null only for the zero duration of live and upcoming streams',
      condition: 'The live broadcast status and the duration are combined.',
      expectedResult:
        'durationSeconds is null only when the status is live or upcoming and the duration is zero.',
      patterns: {
        liveZero: {
          label: 'a live stream with zero duration',
          condition: 'The status is live and the duration is P0D.',
          expectedResult: 'Returns durationSeconds as null.',
        },
        upcomingZero: {
          label: 'an upcoming stream with zero duration',
          condition: 'The status is upcoming and the duration is P0D.',
          expectedResult: 'Returns durationSeconds as null.',
        },
        upcomingWithDuration: {
          label: 'an upcoming stream with a duration',
          condition: 'The status is upcoming and the duration is PT9S.',
          expectedResult: 'Returns durationSeconds as 9.',
        },
        noneZero: {
          label: 'a non-live video with zero duration',
          condition: 'The status is none and the duration is P0D.',
          expectedResult: 'Returns durationSeconds as 0.',
        },
        absentStatusZero: {
          label: 'zero duration without a status',
          condition: 'The status is absent and the duration is P0D.',
          expectedResult: 'Returns durationSeconds as 0.',
        },
      },
    },
  },
} as const satisfies CaseSuite
