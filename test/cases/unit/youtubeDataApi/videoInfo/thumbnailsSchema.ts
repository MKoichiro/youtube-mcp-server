import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const thumbnailsSchemaSuite = {
  testFile: 'test/unit/youtubeDataApi/videoInfo/thumbnailsSchema.test.ts',
  cases: {
    allCandidates: {
      id: 'unit.thumbnailsSchema.allCandidates',
      title: 'converts all thumbnail candidates into an array',
      condition: 'Two valid thumbnail candidates are supplied.',
      expectedResult:
        'Returns an array containing both candidates with their URL, width, and height unchanged.',
    },
    absentCandidates: {
      id: 'unit.thumbnailsSchema.absentCandidates',
      title: 'returns empty arrays for absent thumbnails',
      condition: 'The thumbnail collection is nullish or empty.',
      expectedResult: 'Succeeds with an empty array.',
      patterns: {
        undefined: {
          label: 'undefined',
          condition: 'The collection is undefined.',
        },
        null: {
          label: 'null',
          condition: 'The collection is null.',
        },
        emptyObject: {
          label: 'an empty object',
          condition: 'The collection is an empty object.',
        },
      },
    },
    missingDimensions: {
      id: 'unit.thumbnailsSchema.missingDimensions',
      title: 'sets both dimensions to null when they are missing',
      condition: 'A thumbnail contains a URL but neither width nor height.',
      expectedResult: 'Preserves the URL and sets both dimensions to null.',
    },
    invalidCollection: {
      id: 'unit.thumbnailsSchema.invalidCollection',
      title: 'rejects invalid thumbnail collection types',
      condition: 'The entire thumbnail collection is not an object.',
      expectedResult: 'Fails with at least one non-empty issue message.',
      patterns: {
        array: {
          label: 'an array',
          condition: 'The collection is an array.',
        },
        string: {
          label: 'a string',
          condition: 'The collection is a string.',
        },
        number: {
          label: 'a number',
          condition: 'The collection is a number.',
        },
        boolean: {
          label: 'a boolean',
          condition: 'The collection is a boolean.',
        },
      },
    },
    invalidCandidate: {
      id: 'unit.thumbnailsSchema.invalidCandidate',
      title: 'rejects invalid thumbnail candidate types',
      condition: 'A candidate is not a non-null object.',
      expectedResult: 'Fails with at least one non-empty issue message.',
      patterns: {
        undefined: {
          label: 'undefined',
          condition: 'The candidate is undefined.',
        },
        null: {
          label: 'null',
          condition: 'The candidate is null.',
        },
        array: {
          label: 'an array',
          condition: 'The candidate is an array.',
        },
        string: {
          label: 'a string',
          condition: 'The candidate is a string.',
        },
        number: {
          label: 'a number',
          condition: 'The candidate is a number.',
        },
        boolean: {
          label: 'a boolean',
          condition: 'The candidate is a boolean.',
        },
      },
    },
    missingUrl: {
      id: 'unit.thumbnailsSchema.missingUrl',
      title: 'returns a failure result when the URL is missing',
      condition: 'A candidate has dimensions but no URL.',
      expectedResult: 'Fails with at least one non-empty issue message.',
    },
    invalidUrl: {
      id: 'unit.thumbnailsSchema.invalidUrl',
      title: 'rejects invalid thumbnail URLs',
      condition: 'A candidate URL is absent, empty, or has a non-string type.',
      expectedResult: 'Fails with at least one non-empty issue message.',
      patterns: {
        undefined: {
          label: 'undefined',
          condition: 'The URL is undefined.',
        },
        null: {
          label: 'null',
          condition: 'The URL is null.',
        },
        empty: {
          label: 'an empty string',
          condition: 'The URL is an empty string.',
        },
        number: {
          label: 'a number',
          condition: 'The URL is a number.',
        },
        boolean: {
          label: 'a boolean',
          condition: 'The URL is a boolean.',
        },
        array: {
          label: 'an array',
          condition: 'The URL is an array.',
        },
        object: {
          label: 'an object',
          condition: 'The URL is an object.',
        },
      },
    },
    dimensionFields: {
      width: {
        missing: {
          id: 'unit.thumbnailsSchema.dimensionFields.width.missing',
          title: 'normalizes a missing value to null',
          condition:
            'For width, one dimension is missing while the URL and other dimension are present.',
          expectedResult:
            'Sets only the missing dimension to null, preserving the URL and other dimension.',
        },
        nullish: {
          id: 'unit.thumbnailsSchema.dimensionFields.width.nullish',
          title: 'normalizes nullish dimensions to null',
          condition:
            'For width, one dimension is nullish while the URL and other dimension are present.',
          expectedResult:
            'Sets the selected dimension to null and preserves the URL and other dimension.',
          patterns: {
            undefined: {
              label: 'undefined',
              condition: 'The width is undefined.',
            },
            null: {
              label: 'null',
              condition: 'The width is null.',
            },
          },
        },
        boundary: {
          id: 'unit.thumbnailsSchema.dimensionFields.width.boundary',
          title: 'preserves valid boundary dimensions',
          condition: 'For width, one dimension is a valid non-negative safe integer boundary.',
          expectedResult: 'Preserves the boundary value, URL, and other dimension.',
          patterns: {
            zero: {
              label: 'zero',
              condition: 'The width is zero.',
            },
            maximum: {
              label: 'Number.MAX_SAFE_INTEGER',
              condition: 'The width is Number.MAX_SAFE_INTEGER.',
            },
          },
        },
        invalid: {
          id: 'unit.thumbnailsSchema.dimensionFields.width.invalid',
          title: 'rejects invalid dimension values',
          condition: 'For width, one dimension violates the non-negative safe-integer constraint.',
          expectedResult: 'Fails with at least one non-empty issue message.',
          patterns: {
            negative: {
              label: 'a negative number',
              condition: 'The width is a negative number.',
            },
            fraction: {
              label: 'a fractional number',
              condition: 'The width is a fractional number.',
            },
            nan: {
              label: 'NaN',
              condition: 'The width is NaN.',
            },
            positiveInfinity: {
              label: 'positive infinity',
              condition: 'The width is positive infinity.',
            },
            negativeInfinity: {
              label: 'negative infinity',
              condition: 'The width is negative infinity.',
            },
            unsafe: {
              label: 'an unsafe integer',
              condition: 'The width is an unsafe integer.',
            },
            numericString: {
              label: 'a numeric string',
              condition: 'The width is a numeric string.',
            },
            boolean: {
              label: 'a boolean',
              condition: 'The width is a boolean.',
            },
            array: {
              label: 'an array',
              condition: 'The width is an array.',
            },
            object: {
              label: 'an object',
              condition: 'The width is an object.',
            },
          },
        },
      },
      height: {
        missing: {
          id: 'unit.thumbnailsSchema.dimensionFields.height.missing',
          title: 'normalizes a missing value to null',
          condition:
            'For height, one dimension is missing while the URL and other dimension are present.',
          expectedResult:
            'Sets only the missing dimension to null, preserving the URL and other dimension.',
        },
        nullish: {
          id: 'unit.thumbnailsSchema.dimensionFields.height.nullish',
          title: 'normalizes nullish dimensions to null',
          condition:
            'For height, one dimension is nullish while the URL and other dimension are present.',
          expectedResult:
            'Sets the selected dimension to null and preserves the URL and other dimension.',
          patterns: {
            undefined: {
              label: 'undefined',
              condition: 'The height is undefined.',
            },
            null: {
              label: 'null',
              condition: 'The height is null.',
            },
          },
        },
        boundary: {
          id: 'unit.thumbnailsSchema.dimensionFields.height.boundary',
          title: 'preserves valid boundary dimensions',
          condition: 'For height, one dimension is a valid non-negative safe integer boundary.',
          expectedResult: 'Preserves the boundary value, URL, and other dimension.',
          patterns: {
            zero: {
              label: 'zero',
              condition: 'The height is zero.',
            },
            maximum: {
              label: 'Number.MAX_SAFE_INTEGER',
              condition: 'The height is Number.MAX_SAFE_INTEGER.',
            },
          },
        },
        invalid: {
          id: 'unit.thumbnailsSchema.dimensionFields.height.invalid',
          title: 'rejects invalid dimension values',
          condition: 'For height, one dimension violates the non-negative safe-integer constraint.',
          expectedResult: 'Fails with at least one non-empty issue message.',
          patterns: {
            negative: {
              label: 'a negative number',
              condition: 'The height is a negative number.',
            },
            fraction: {
              label: 'a fractional number',
              condition: 'The height is a fractional number.',
            },
            nan: {
              label: 'NaN',
              condition: 'The height is NaN.',
            },
            positiveInfinity: {
              label: 'positive infinity',
              condition: 'The height is positive infinity.',
            },
            negativeInfinity: {
              label: 'negative infinity',
              condition: 'The height is negative infinity.',
            },
            unsafe: {
              label: 'an unsafe integer',
              condition: 'The height is an unsafe integer.',
            },
            numericString: {
              label: 'a numeric string',
              condition: 'The height is a numeric string.',
            },
            boolean: {
              label: 'a boolean',
              condition: 'The height is a boolean.',
            },
            array: {
              label: 'an array',
              condition: 'The height is an array.',
            },
            object: {
              label: 'an object',
              condition: 'The height is an object.',
            },
          },
        },
      },
    },
    invalidFollowingCandidate: {
      id: 'unit.thumbnailsSchema.invalidFollowingCandidate',
      title: 'returns a failure result when an invalid candidate follows a valid candidate',
      condition: 'A valid candidate is followed by one with an empty URL.',
      expectedResult: 'Rejects the whole collection with at least one non-empty issue message.',
    },
    errorDetails: {
      id: 'unit.thumbnailsSchema.errorDetails',
      title: 'reports explanations and locations for thumbnail failures',
      condition: 'The collection, candidate, URL, or dimension contains one validation problem.',
      expectedResult: 'Returns exactly one issue with the expected relative path and explanation.',
      patterns: {
        collection: {
          label: 'the entire input',
          condition: 'The entire thumbnail input is an array.',
          expectedResult: 'Returns exactly one issue at []: Expected an object.',
        },
        candidate: {
          label: 'a candidate',
          condition: 'The first candidate is null.',
          expectedResult: 'Returns exactly one issue at [0]: Expected a thumbnail object.',
        },
        missingUrl: {
          label: 'a missing URL',
          condition: 'The first candidate has no URL.',
          expectedResult: 'Returns exactly one issue at [0, url]: Expected a string.',
        },
        emptyUrl: {
          label: 'an empty URL',
          condition: 'The first candidate URL is empty.',
          expectedResult: 'Returns exactly one issue at [0, url]: Expected a non-empty string.',
        },
        numericWidth: {
          label: 'a numeric string as width',
          condition: 'The first candidate width is a numeric string.',
          expectedResult: 'Returns exactly one issue at [0, width]: Expected a finite number.',
        },
        fractionalWidth: {
          label: 'a fractional width',
          condition: 'The first candidate width is fractional.',
          expectedResult: 'Returns exactly one issue at [0, width]: Expected an integer.',
        },
        unsafeWidth: {
          label: 'an unsafe integer as width',
          condition: 'The first candidate width exceeds Number.MAX_SAFE_INTEGER.',
          expectedResult:
            'Returns exactly one issue at [0, width]: Expected a value within the safe integer range.',
        },
        negativeWidth: {
          label: 'a negative width',
          condition: 'The first candidate width is negative.',
          expectedResult: 'Returns exactly one issue at [0, width]: Expected a non-negative value.',
        },
        negativeHeight: {
          label: 'a negative height',
          condition: 'The first candidate height is negative.',
          expectedResult:
            'Returns exactly one issue at [0, height]: Expected a non-negative value.',
        },
      },
    },
    privateCandidateData: {
      id: 'unit.thumbnailsSchema.privateCandidateData',
      title: 'reports an indexed field path without copying an external candidate name or value',
      condition: 'A private candidate name contains a private invalid width value.',
      expectedResult:
        'Reports Expected a finite number at [0, width] and excludes private names and values from serialized details.',
    },
    multipleInvalidFields: {
      id: 'unit.thumbnailsSchema.multipleInvalidFields',
      title: 'reports all invalid fields across multiple candidates',
      condition: 'The first candidate has negative dimensions and a second has an empty URL.',
      expectedResult:
        'Retains exactly three expected issues with indexed field paths, independently of issue order.',
    },
    sameFieldIssues: {
      id: 'unit.thumbnailsSchema.sameFieldIssues',
      title: 'preserves multiple explanations for the same field',
      condition: 'A width is both fractional and negative.',
      expectedResult:
        'Retains both integer and non-negative explanations for [0, width], with exactly two issues.',
    },
    urlSyntaxBoundary: {
      id: 'unit.thumbnailsSchema.urlSyntaxBoundary',
      title: 'preserves non-empty URL strings without syntax validation',
      condition: 'The URL string is non-empty but does not need to be an HTTP URL.',
      expectedResult: 'Preserves the exact string and normalizes missing dimensions to null.',
      patterns: {
        relative: {
          label: 'a relative path',
          condition: 'The URL string is a relative image path.',
        },
        plainText: {
          label: 'plain text',
          condition: 'The URL string is plain text.',
        },
        ftp: {
          label: 'an FTP URL',
          condition: 'The URL string uses FTP.',
        },
        whitespace: {
          label: 'whitespace only',
          condition: 'The URL string consists entirely of spaces.',
        },
      },
    },
    unknownFieldsAndOrder: {
      id: 'unit.thumbnailsSchema.unknownFieldsAndOrder',
      title:
        'ignores unknown entry fields and preserves candidate order without mutating the input',
      condition: 'Candidates use an unknown size name, extra fields, and a missing dimension.',
      expectedResult:
        'Keeps candidate order and required values, normalizes the missing width, omits extra fields, and leaves the input unchanged.',
    },
    protoCandidate: {
      id: 'unit.thumbnailsSchema.protoCandidate',
      title: 'preserves a thumbnail candidate named __proto__ in a JSON object',
      condition: 'A JSON object has its own enumerable __proto__ candidate.',
      expectedResult: 'Preserves the candidate URL and fills both missing dimensions with null.',
    },
    invalidProtoCandidate: {
      id: 'unit.thumbnailsSchema.invalidProtoCandidate',
      title: 'rejects an invalid candidate named __proto__ in a JSON object',
      condition: 'An own enumerable __proto__ candidate has an empty URL.',
      expectedResult: 'Returns the non-empty-string issue at [0, url].',
    },
    getterExceptions: {
      id: 'unit.thumbnailsSchema.getterExceptions',
      title: 'propagates the original exception from candidate and field getters',
      condition: 'A candidate getter or nested width getter throws.',
      expectedResult: 'Propagates the exact original exception reference for both access points.',
    },
  },
} as const satisfies CaseSuite
