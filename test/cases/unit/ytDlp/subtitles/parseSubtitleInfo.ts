import type { CaseSuite } from '#test/cases/types'

/** Check what information subtitle parsing retains and how it handles malformed external input. */
export const parseSubtitleInfoSuite = {
  testFile: 'test/unit/ytDlp/subtitles/parseSubtitleInfo.test.ts',
  cases: {
    candidates: {
      id: 'unit.parseSubtitleInfo.candidates',
      title: 'preserves subtitle candidates and their original order',
      condition:
        'Manual and automatic subtitles contain multiple tags and formats, including translated URLs.',
      expectedResult:
        'Returns both categories, tag order, format order, URLs, protocol, and live state in the success data.',
    },
    downloadSettings: {
      id: 'unit.parseSubtitleInfo.downloadSettings',
      title: 'preserves video and format download settings independently',
      condition:
        'Manual and automatic formats have different headers and boolean, string, or ordered list values for impersonate.',
      expectedResult:
        'Keeps settings on their original objects, including absent keys, empty headers, explicit null, and false.',
    },
    nullVideoHeaders: {
      id: 'unit.parseSubtitleInfo.nullVideoHeaders',
      title: 'preserves explicit null video headers alongside format headers',
      condition: 'The video headers are null and a subtitle format has its own headers.',
      expectedResult: 'Retains the null and the format headers in their respective locations.',
    },
    invalidDownloadSettings: {
      id: 'unit.parseSubtitleInfo.invalidDownloadSettings',
      title: 'rejects invalid subtitle download settings',
      condition: 'The document contains malformed video headers or format settings.',
      expectedResult: 'Returns failure 3103 with the validation error as its cause.',
      patterns: {
        videoHeaderValue: {
          label: 'numeric video header',
          condition: 'A video header is a number.',
        },
        formatHeaderValue: { label: 'null format header', condition: 'A format header is null.' },
        headerArray: { label: 'header array', condition: 'Video headers are an array of strings.' },
        invalidTarget: { label: 'numeric target', condition: 'The impersonate value is a number.' },
        mixedTargets: {
          label: 'mixed target list',
          condition: 'The impersonate array contains a boolean among the strings.',
        },
      },
    },
    unrelatedFields: {
      id: 'unit.parseSubtitleInfo.unrelatedFields',
      title: 'omits fields unrelated to subtitle selection',
      condition: 'Video metadata and subtitle formats contain additional fields.',
      expectedResult: 'Returns the requested subtitle information without unrelated fields.',
    },
    missingLists: {
      id: 'unit.parseSubtitleInfo.missingLists',
      title: 'preserves missing subtitle lists',
      condition: 'Both subtitle list keys are absent.',
      expectedResult: 'Both keys remain absent instead of becoming empty lists.',
    },
    emptyLists: {
      id: 'unit.parseSubtitleInfo.emptyLists',
      title: 'preserves explicitly empty subtitle lists',
      condition: 'Both subtitle lists are empty objects.',
      expectedResult: 'Both empty objects remain present.',
    },
    emptyFormats: {
      id: 'unit.parseSubtitleInfo.emptyFormats',
      title: 'preserves a tag without formats',
      condition: 'A subtitle tag contains an empty format array.',
      expectedResult: 'Retains the tag and its empty array.',
    },
    optionalValues: {
      id: 'unit.parseSubtitleInfo.optionalValues',
      title: 'preserves absent and null optional values',
      condition: 'The video ID and subtitle format extension are valid.',
      expectedResult: 'Keeps absent keys absent and explicit null values unchanged.',
      patterns: {
        omitted: {
          label: 'omitted values',
          condition: 'Live state, URL, and protocol keys are absent.',
        },
        null: {
          label: 'null values',
          condition: 'Live state, URL, and protocol keys explicitly contain null.',
        },
      },
    },
    liveStates: {
      id: 'unit.parseSubtitleInfo.liveStates',
      title: 'passes live state to the later eligibility check',
      condition: 'The response contains a valid live status string and boolean flag.',
      expectedResult: 'Preserves both values without rejecting or reclassifying the video.',
      patterns: {
        live: { label: 'live video', condition: 'The video is currently live.' },
        archive: { label: 'archived stream', condition: 'The stream has ended.' },
      },
    },
    invalidJson: {
      id: 'unit.parseSubtitleInfo.invalidJson',
      title: 'rejects malformed JSON',
      condition: 'The standard output is not complete JSON.',
      expectedResult: 'Returns failure 3103 with the JSON syntax error as its cause.',
    },
    unexpectedException: {
      id: 'unit.parseSubtitleInfo.unexpectedException',
      title: 'propagates an unexpected exception from the JSON parser',
      condition: 'The JSON parser throws a TypeError.',
      expectedResult: 'Throws the same exception instance.',
    },
    invalidDocument: {
      id: 'unit.parseSubtitleInfo.invalidDocument',
      title: 'rejects a non-object document',
      condition: 'The standard output is valid JSON.',
      expectedResult: 'Returns failure 3103 with the validation error as its cause.',
      patterns: {
        null: { label: 'null', condition: 'The document is null.' },
        array: { label: 'array', condition: 'The document is an array.' },
        primitive: { label: 'number', condition: 'The document is a number.' },
      },
    },
    invalidId: {
      id: 'unit.parseSubtitleInfo.invalidId',
      title: 'rejects missing or malformed video IDs',
      condition: 'The document is an object.',
      expectedResult: 'Returns failure 3103 with the validation error as its cause.',
      patterns: {
        missing: { label: 'missing ID', condition: 'The ID key is absent.' },
        short: { label: 'short ID', condition: 'The ID has fewer than eleven characters.' },
        invalidCharacter: {
          label: 'invalid character',
          condition: 'The eleven-character ID contains a forbidden character.',
        },
      },
    },
    unexpectedId: {
      id: 'unit.parseSubtitleInfo.unexpectedId',
      title: 'rejects a valid ID belonging to a different video',
      condition: 'The response ID is valid but differs from the requested video ID.',
      expectedResult: 'Returns failure 3103 with empty parameters and no cause.',
    },
    invalidLists: {
      id: 'unit.parseSubtitleInfo.invalidLists',
      title: 'rejects malformed subtitle lists',
      condition: 'The response belongs to the requested video.',
      expectedResult: 'Returns failure 3103 with the validation error as its cause.',
      patterns: {
        manualNull: { label: 'null manual list', condition: 'The manual subtitle list is null.' },
        automaticNull: {
          label: 'null automatic list',
          condition: 'The automatic subtitle list is null.',
        },
        collectionArray: {
          label: 'array instead of tag map',
          condition: 'A subtitle list is an array.',
        },
        emptyTag: { label: 'empty tag', condition: 'A subtitle tag is an empty string.' },
        formatsObject: {
          label: 'non-array formats',
          condition: 'A subtitle tag contains an object instead of a format array.',
        },
        nullFormat: { label: 'null format', condition: 'A format array contains null.' },
      },
    },
    invalidFormat: {
      id: 'unit.parseSubtitleInfo.invalidFormat',
      title: 'rejects malformed subtitle formats',
      condition: 'A subtitle tag contains a format object.',
      expectedResult: 'Returns failure 3103 with the validation error as its cause.',
      patterns: {
        missingExtension: {
          label: 'missing extension',
          condition: 'The extension key is absent.',
        },
        emptyExtension: {
          label: 'empty extension',
          condition: 'The extension is an empty string.',
        },
        invalidExtension: {
          label: 'numeric extension',
          condition: 'The extension is a number.',
        },
        emptyUrl: { label: 'empty URL', condition: 'The URL is an empty string.' },
        invalidUrl: { label: 'numeric URL', condition: 'The URL is a number.' },
        invalidProtocol: {
          label: 'boolean protocol',
          condition: 'The protocol is a boolean.',
        },
      },
    },
    invalidLiveState: {
      id: 'unit.parseSubtitleInfo.invalidLiveState',
      title: 'rejects live state values of the wrong type',
      condition: 'The response belongs to the requested video.',
      expectedResult: 'Returns failure 3103 with the validation error as its cause.',
      patterns: {
        status: { label: 'numeric status', condition: 'The live status is a number.' },
        flag: { label: 'string flag', condition: 'The live flag is a string.' },
      },
    },
  },
} as const satisfies CaseSuite
