import type { CaseSuite } from '#test/cases/types'

/** Check the fixed transcript cursor format, boundary values and invalid input. */
export const transcriptCursorCodecSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/transcriptCursorCodec.test.ts',
  cases: {
    accepted: {
      id: 'unit.transcriptCursorCodec.accepted',
      title: 'encodes and decodes the fixed cursor format',
      condition: 'The payload has version 1, a UUID v4, and nonnegative safe integer positions.',
      expectedResult:
        'Matches the independently encoded fixed JSON, restores all fields, and stays within the 256-character base64url limit without padding.',
      patterns: {
        ordinary: {
          label: 'ordinary positions',
          condition: 'The segment index and text offset are positive integers.',
        },
        zero: {
          label: 'zero positions',
          condition: 'Both positions are zero.',
        },
        maximum: {
          label: 'maximum safe positions',
          condition:
            'Both positions equal Number.MAX_SAFE_INTEGER; their existence in stored data is not checked here.',
        },
        uppercase: {
          label: 'uppercase UUID',
          condition: 'Hexadecimal letters in the UUID use uppercase and retain their case.',
        },
        mixedCase: {
          label: 'mixed-case UUID',
          condition: 'The UUID contains both uppercase and lowercase hexadecimal letters.',
        },
      },
    },
    orderedFrozen: {
      id: 'unit.transcriptCursorCodec.orderedFrozen',
      title: 'does not mutate frozen input or depend on insertion order',
      condition:
        'The payload and its position are frozen, and both objects have a different insertion order from the cursor format.',
      expectedResult:
        'Returns the same fixed cursor while preserving the input values and key order.',
    },
    negativeZero: {
      id: 'unit.transcriptCursorCodec.negativeZero',
      title: 'normalizes internal negative zero to zero',
      condition: 'Both position values passed directly to the encoder are negative zero.',
      expectedResult:
        'Produces the zero-position cursor and decodes to positive zero in both fields.',
    },
    invalidShape: {
      id: 'unit.transcriptCursorCodec.invalidShape',
      title: 'rejects malformed payload objects in both directions',
      condition: 'The payload is serializable JSON but violates required object fields or types.',
      expectedResult:
        'The encoder throws ZodError; the independently encoded JSON decodes to null.',
      patterns: {
        nullRoot: {
          label: 'null root',
          condition: 'The entire payload is null.',
        },
        arrayRoot: {
          label: 'array root',
          condition: 'The root is an array.',
        },
        stringRoot: {
          label: 'string root',
          condition: 'The root is a string.',
        },
        numberRoot: {
          label: 'number root',
          condition: 'The root is a number.',
        },
        unknownRoot: {
          label: 'unknown root field',
          condition: 'An extra key appears on the root object.',
        },
        missingVersion: {
          label: 'missing version',
          condition: 'The version key is absent.',
        },
        missingId: {
          label: 'missing ID',
          condition: 'The transcriptId key is absent.',
        },
        missingPosition: {
          label: 'missing position',
          condition: 'The position key is absent.',
        },
        nullPosition: {
          label: 'null position',
          condition: 'The position value is null.',
        },
        arrayPosition: {
          label: 'array position',
          condition: 'The position value is an array.',
        },
        stringPosition: {
          label: 'string position',
          condition: 'The position value is a string.',
        },
        unknownPosition: {
          label: 'unknown position field',
          condition: 'An extra key appears inside position.',
        },
        missingSegment: {
          label: 'missing segment index',
          condition: 'The segmentIndex key is absent.',
        },
        missingOffset: {
          label: 'missing text offset',
          condition: 'The textOffset key is absent.',
        },
      },
    },
    invalidVersion: {
      id: 'unit.transcriptCursorCodec.invalidVersion',
      title: 'rejects unsupported or coerced versions',
      condition: 'The payload otherwise has valid fields.',
      expectedResult:
        'The encoder throws ZodError and the independently encoded JSON decodes to null.',
      patterns: {
        unsupported: {
          label: 'unsupported version',
          condition: 'The version is the number 2.',
        },
        string: {
          label: 'string version',
          condition: 'The version is the string "1".',
        },
        null: {
          label: 'null version',
          condition: 'The version is null.',
        },
      },
    },
    invalidId: {
      id: 'unit.transcriptCursorCodec.invalidId',
      title: 'requires an unmodified UUID v4 string',
      condition: 'The payload otherwise has valid fields.',
      expectedResult:
        'The encoder throws ZodError and the independently encoded JSON decodes to null without trimming or coercing the ID.',
      patterns: {
        null: {
          label: 'null ID',
          condition: 'The ID is null.',
        },
        number: {
          label: 'numeric ID',
          condition: 'The ID is a number.',
        },
        empty: {
          label: 'empty ID',
          condition: 'The ID is an empty string.',
        },
        short: {
          label: 'short ID',
          condition: 'The UUID is missing its final character.',
        },
        otherVersion: {
          label: 'different UUID version',
          condition: 'The UUID has version 1.',
        },
        variant: {
          label: 'invalid UUID variant',
          condition: 'The variant field starts with 7.',
        },
        nil: {
          label: 'nil UUID',
          condition: 'All UUID digits are zero.',
        },
        whitespace: {
          label: 'whitespace around UUID',
          condition: 'The UUID has surrounding spaces.',
        },
      },
    },
    invalidPosition: {
      id: 'unit.transcriptCursorCodec.invalidPosition',
      title: 'rejects invalid position values without coercion',
      condition: 'One position is invalid while the other is zero.',
      expectedResult:
        'The encoder throws ZodError and the independently encoded JSON decodes to null.',
      patterns: {
        negativeSegment: {
          label: 'negative segment index',
          condition: 'The segment index is negative.',
        },
        fractionalSegment: {
          label: 'fractional segment index',
          condition: 'The segment index is 0.5.',
        },
        stringSegment: {
          label: 'string segment index',
          condition: 'The segment index is the string "0".',
        },
        nullSegment: {
          label: 'null segment index',
          condition: 'The segment index is null.',
        },
        booleanSegment: {
          label: 'boolean segment index',
          condition: 'The segment index is false.',
        },
        unsafeSegment: {
          label: 'unsafe segment index',
          condition: 'The segment index exceeds Number.MAX_SAFE_INTEGER.',
        },
        negativeOffset: {
          label: 'negative text offset',
          condition: 'The text offset is negative.',
        },
        fractionalOffset: {
          label: 'fractional text offset',
          condition: 'The text offset is 0.5.',
        },
        stringOffset: {
          label: 'string text offset',
          condition: 'The text offset is the string "0".',
        },
        nullOffset: {
          label: 'null text offset',
          condition: 'The text offset is null.',
        },
        booleanOffset: {
          label: 'boolean text offset',
          condition: 'The text offset is false.',
        },
        unsafeOffset: {
          label: 'unsafe text offset',
          condition: 'The text offset exceeds Number.MAX_SAFE_INTEGER.',
        },
      },
    },
    internalValues: {
      id: 'unit.transcriptCursorCodec.internalValues',
      title: 'rejects invalid internal values before serialization',
      condition:
        'A direct encoder input includes values that JSON cannot preserve as the intended payload.',
      expectedResult: 'Throws ZodError before producing a cursor.',
      patterns: {
        undefinedRoot: {
          label: 'undefined root',
          condition: 'The entire input is undefined.',
        },
        undefinedVersion: {
          label: 'undefined version',
          condition: 'The required version is explicitly undefined.',
        },
        undefinedId: {
          label: 'undefined ID',
          condition: 'The required ID is explicitly undefined.',
        },
        undefinedPosition: {
          label: 'undefined position',
          condition: 'The required position is explicitly undefined.',
        },
        undefinedSegment: {
          label: 'undefined segment index',
          condition: 'The required segment index is explicitly undefined.',
        },
        undefinedOffset: {
          label: 'undefined text offset',
          condition: 'The required text offset is explicitly undefined.',
        },
        nan: {
          label: 'NaN position',
          condition: 'The segment index is NaN.',
        },
        infinity: {
          label: 'infinite position',
          condition: 'The text offset is positive infinity.',
        },
        negativeInfinity: {
          label: 'negative infinite position',
          condition: 'The segment index is negative infinity.',
        },
        bigint: {
          label: 'bigint position',
          condition: 'The text offset is a bigint.',
        },
      },
    },
    invalidText: {
      id: 'unit.transcriptCursorCodec.invalidText',
      title: 'rejects invalid cursor text before accepting its payload',
      condition: 'The cursor text violates the outer base64url or length contract.',
      expectedResult: 'Returns null without throwing.',
      patterns: {
        empty: {
          label: 'empty string',
          condition: 'The cursor is empty.',
        },
        padding: {
          label: 'base64 padding',
          condition: 'Padding characters follow an otherwise valid cursor.',
        },
        space: {
          label: 'space in cursor',
          condition: 'A space precedes a valid cursor.',
        },
        newline: {
          label: 'newline in cursor',
          condition: 'A newline follows a valid cursor.',
        },
        standardAlphabet: {
          label: 'standard base64 alphabet',
          condition: 'A plus sign replaces a character in a valid cursor.',
        },
        nonAscii: {
          label: 'non-ASCII cursor',
          condition: 'A Japanese character is present.',
        },
        impossibleLength: {
          label: 'impossible base64 length',
          condition: 'Only one base64url character is present.',
        },
        atLimit: {
          label: 'invalid text at maximum length',
          condition:
            'The cursor consists of exactly 256 ASCII characters but has no valid payload.',
        },
        aboveLimit: {
          label: 'text above maximum length',
          condition: 'The cursor contains 257 ASCII characters.',
        },
        unusedBits: {
          label: 'nonzero unused base64 bits',
          condition:
            'The final character has different unused bits while decoding to the same bytes.',
        },
      },
    },
    invalidJson: {
      id: 'unit.transcriptCursorCodec.invalidJson',
      title: 'rejects malformed JSON inside valid base64url text',
      condition: 'The decoded bytes do not contain one valid JSON document.',
      expectedResult: 'Returns null without throwing.',
      patterns: {
        empty: {
          label: 'empty decoded text',
          condition: 'No JSON text is present.',
        },
        incomplete: {
          label: 'incomplete object',
          condition: 'The object is truncated.',
        },
        trailingComma: {
          label: 'trailing comma',
          condition: 'A trailing comma appears before the final brace.',
        },
        twoDocuments: {
          label: 'two documents',
          condition: 'A second JSON document follows the first.',
        },
        undefined: {
          label: 'undefined literal',
          condition: 'The decoded text is the JavaScript undefined literal.',
        },
        controlCharacter: {
          label: 'unescaped control character',
          condition: 'The UUID contains a literal newline inside its JSON string.',
        },
        infiniteNumber: {
          label: 'infinite JSON number',
          condition: 'An exponent overflows to infinity after JSON parsing.',
        },
      },
    },
    nonCanonicalJson: {
      id: 'unit.transcriptCursorCodec.nonCanonicalJson',
      title: 'rejects equivalent but non-canonical JSON spellings',
      condition: 'The decoded document can be parsed but was not serialized in the encoder format.',
      expectedResult: 'Returns null even when parsing alone would produce valid payload values.',
      patterns: {
        whitespace: {
          label: 'JSON whitespace',
          condition: 'Whitespace surrounds the otherwise canonical JSON.',
        },
        rootOrder: {
          label: 'root key order',
          condition: 'The root keys are in a different order.',
        },
        positionOrder: {
          label: 'position key order',
          condition: 'The position keys are in a different order.',
        },
        duplicateRoot: {
          label: 'duplicate root key',
          condition: 'An earlier unsupported version is overwritten by a later version 1.',
        },
        duplicatePosition: {
          label: 'duplicate position key',
          condition: 'An earlier invalid offset is overwritten by a later offset 0.',
        },
        escapedKey: {
          label: 'escaped field name',
          condition: 'A Unicode escape spells part of the version key.',
        },
        escapedId: {
          label: 'escaped ID value',
          condition: 'A Unicode escape spells the first UUID digit.',
        },
        negativeZero: {
          label: 'negative zero spelling',
          condition: 'The JSON spells an offset as -0.',
        },
        decimal: {
          label: 'decimal integer spelling',
          condition: 'The JSON spells an offset as 0.0.',
        },
        exponent: {
          label: 'exponent spelling',
          condition: 'The JSON spells an offset as 0e0.',
        },
        roundedFraction: {
          label: 'fraction rounded to integer',
          condition: 'A fractional decimal rounds to a safe integer during JSON parsing.',
        },
        versionDecimal: {
          label: 'decimal version spelling',
          condition: 'The JSON spells version 1 as 1.0.',
        },
        byteOrderMark: {
          label: 'UTF-8 byte order mark',
          condition: 'A byte order mark precedes the JSON document.',
        },
      },
    },
    invalidUtf8: {
      id: 'unit.transcriptCursorCodec.invalidUtf8',
      title: 'rejects invalid UTF-8 hidden by a duplicate field',
      condition:
        'An invalid UTF-8 byte appears in an earlier transcriptId value that a later valid transcriptId would overwrite.',
      expectedResult:
        'Returns null even though replacement decoding and JSON parsing would otherwise recover a valid payload.',
    },
  },
} as const satisfies CaseSuite
