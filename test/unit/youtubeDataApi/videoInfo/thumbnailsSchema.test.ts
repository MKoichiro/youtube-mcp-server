import { describe, expect, it } from 'vitest'

import { thumbnailsSchema } from '#src/youtubeDataApi/videoInfo/videoValueSchemas'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { thumbnailsSchemaSuite } from '#test/cases/unit/youtubeDataApi/videoInfo/thumbnailsSchema'
import { createApiThumbnails } from '#test/helpers/youtube'

const cases = thumbnailsSchemaSuite.cases

const url = 'https://example.com/default.jpg'

/**
 * Check safeParse failure and extract only the relative paths and descriptions under test. The
 * parseVideosResponse tests cover AppError conversion and paths relative to the whole response.
 *
 * @param thumbnailsField - Thumbnail candidate map expected to fail validation.
 * @returns Relative paths and messages for the reported issues.
 * @throws Fails if the map is accepted or an issue lacks a message.
 */
const expectFailure = (thumbnailsField: unknown) => {
  const result = thumbnailsSchema.safeParse(thumbnailsField)

  expect(result.success).toBe(false)
  if (result.success) {
    throw new Error('Expected invalid thumbnails')
  }

  expect(result.error.issues.length).toBeGreaterThan(0)
  for (const issue of result.error.issues) {
    expect(issue.message).toMatch(/\S/)
  }

  return result.error.issues.map(({ path, message }) => ({ path, message }))
}

describe('thumbnailsSchema', () => {
  // Convert every entry when several thumbnail candidates are supplied.
  it(caseTitle(cases.allCandidates), () => {
    const thumbnailsField = createApiThumbnails()

    const result = thumbnailsSchema.safeParse(thumbnailsField)

    // Expect a successful two-element array preserving each URL, width and height.
    expect(result).toEqual({
      success: true,
      data: [
        { url: 'https://example.com/default.jpg', width: 120, height: 90 },
        { url: 'https://example.com/high.jpg', width: 480, height: 360 },
      ],
    })
  })

  // Check handling of undefined, null and empty-object inputs.
  it.each(
    caseRows(cases.absentCandidates, {
      undefined: { input: undefined },
      null: { input: null },
      emptyObject: { input: {} },
    }),
  )('$name', ({ data: { input } }) => {
    const result = thumbnailsSchema.safeParse(input)

    // Expect success true and an empty thumbnails array.
    expect(result).toEqual({ success: true, data: [] })
  })

  // Fill in both missing dimensions on a thumbnail.
  it(caseTitle(cases.missingDimensions), () => {
    const result = thumbnailsSchema.safeParse({ default: { url } })

    // Keep the URL and return null for both width and height.
    expect(result).toEqual({
      success: true,
      data: [{ url, width: null, height: null }],
    })
  })

  // Reject arrays, strings, numbers and booleans supplied as the thumbnail collection.
  it.each(
    caseRows(cases.invalidCollection, {
      array: { input: [] },
      string: { input: 'invalid' },
      number: { input: 0 },
      boolean: { input: false },
    }),
  )('$name', ({ data: { input } }) => {
    // Expect success false and an error message containing visible text.
    expectFailure(input)
  })

  // Reject invalid individual candidates including undefined, null and arrays.
  it.each(
    caseRows(cases.invalidCandidate, {
      undefined: { input: undefined },
      null: { input: null },
      array: { input: [] },
      string: { input: 'invalid' },
      number: { input: 0 },
      boolean: { input: false },
    }),
  )('$name', ({ data: { input } }) => {
    // Expect success false and an error message containing visible text for an invalid candidate.
    expectFailure({ default: input })
  })

  // Reject a candidate with no URL.
  it(caseTitle(cases.missingUrl), () => {
    // Expect success false and an error message containing visible text for a missing URL.
    expectFailure({ default: { width: 120, height: 90 } })
  })

  // Reject undefined, null, empty and non-string candidate URLs.
  it.each(
    caseRows(cases.invalidUrl, {
      undefined: { input: undefined },
      null: { input: null },
      empty: { input: '' },
      number: { input: 123 },
      boolean: { input: true },
      array: { input: [] },
      object: { input: {} },
    }),
  )('$name', ({ data: { input } }) => {
    // Expect success false and an error message containing visible text for an invalid URL.
    expectFailure({ default: { url: input, width: 120, height: 90 } })
  })

  describe.each(['width', 'height'] as const)('%s', (dimension) => {
    // Fill in only the missing dimension when width or height is absent.
    it(caseTitle(cases.dimensionFields[dimension].missing), () => {
      const thumbnail = dimension === 'width' ? { url, height: 90 } : { url, width: 120 }

      const result = thumbnailsSchema.safeParse({ default: thumbnail })

      // Preserve the URL and supplied dimension and return null for the missing dimension.
      expect(result).toEqual({
        success: true,
        data: [{ url, width: 120, height: 90, [dimension]: null }],
      })
    })

    // Normalize undefined and null width or height.
    it.each(
      caseRows(cases.dimensionFields[dimension].nullish, {
        undefined: { input: undefined },
        null: { input: null },
      }),
    )('$name', ({ data: { input } }) => {
      const result = thumbnailsSchema.safeParse({
        default: { url, width: 120, height: 90, [dimension]: input },
      })

      // Preserve the URL and other dimension and normalize the affected dimension to null.
      expect(result).toEqual({
        success: true,
        data: [{ url, width: 120, height: 90, [dimension]: null }],
      })
    })

    // Accept zero and the maximum safe integer for width or height.
    it.each(
      caseRows(cases.dimensionFields[dimension].boundary, {
        zero: 0,
        maximum: Number.MAX_SAFE_INTEGER,
      }),
    )('$name', ({ data: value }) => {
      const result = thumbnailsSchema.safeParse({
        default: { url, width: 120, height: 90, [dimension]: value },
      })

      // Expect success preserving zero or Number.MAX_SAFE_INTEGER as the dimension.
      expect(result).toEqual({
        success: true,
        data: [{ url, width: 120, height: 90, [dimension]: value }],
      })
    })

    // Reject out-of-range dimensions and numeric strings in width or height.
    it.each(
      caseRows(cases.dimensionFields[dimension].invalid, {
        negative: { input: -1 },
        fraction: { input: 0.5 },
        nan: { input: NaN },
        positiveInfinity: { input: Infinity },
        negativeInfinity: { input: -Infinity },
        unsafe: { input: Number.MAX_SAFE_INTEGER + 1 },
        numericString: { input: '120' },
        boolean: { input: true },
        array: { input: [] },
        object: { input: {} },
      }),
    )('$name', ({ data: { input } }) => {
      // Expect success false and an error message containing visible text for an invalid dimension.
      expectFailure({ default: { url, width: 120, height: 90, [dimension]: input } })
    })
  })

  // Fail the entire collection when an invalid candidate follows a valid one.
  it(caseTitle(cases.invalidFollowingCandidate), () => {
    // Expect success false and an error message containing visible text even with a valid first candidate.
    expectFailure({
      default: { url, width: 120, height: 90 },
      high: { url: '', width: 480, height: 360 },
    })
  })
})

describe('thumbnailsSchema error details', () => {
  // Define expected paths and descriptions within the test.
  // Check paths relative to this component independently of the production schema.
  it.each(
    caseRows(cases.errorDetails, {
      collection: {
        input: [],
        path: [],
        message: 'Expected an object',
      },
      candidate: {
        input: { default: null },
        path: [0],
        message: 'Expected a thumbnail object',
      },
      missingUrl: {
        input: { default: {} },
        path: [0, 'url'],
        message: 'Expected a string',
      },
      emptyUrl: {
        input: { default: { url: '' } },
        path: [0, 'url'],
        message: 'Expected a non-empty string',
      },
      numericWidth: {
        input: { default: { url, width: '120' } },
        path: [0, 'width'],
        message: 'Expected a finite number',
      },
      fractionalWidth: {
        input: { default: { url, width: 0.5 } },
        path: [0, 'width'],
        message: 'Expected an integer',
      },
      unsafeWidth: {
        input: { default: { url, width: Number.MAX_SAFE_INTEGER + 1 } },
        path: [0, 'width'],
        message: 'Expected a value within the safe integer range',
      },
      negativeWidth: {
        input: { default: { url, width: -1 } },
        path: [0, 'width'],
        message: 'Expected a non-negative value',
      },
      negativeHeight: {
        input: { default: { url, height: -1 } },
        path: [0, 'height'],
        message: 'Expected a non-negative value',
      },
    }),
  )('$name', ({ data: { input, path, message } }) => {
    const details = expectFailure(input)

    // The whole collection uses an empty path. Candidate and field paths begin with the candidate index.
    expect(details).toEqual([{ path, message }])
  })

  // Replace candidate names with array indexes and keep invalid input values out of the descriptions.
  it(caseTitle(cases.privateCandidateData), () => {
    const details = expectFailure({
      'private-candidate-name': { url, width: 'private-width-value' },
    })

    expect(details).toEqual([
      {
        path: [0, 'width'],
        message: 'Expected a finite number',
      },
    ])
    expect(JSON.stringify(details)).not.toContain('private-')
  })

  // Retain every issue across multiple invalid candidates and fields.
  it(caseTitle(cases.multipleInvalidFields), () => {
    const details = expectFailure({
      default: { url, width: -1, height: -1 },
      high: { url: '' },
    })

    // Keep width and height issues separate even when their descriptions match.
    // Index 1 comes from Object.values() and replaces the original candidate name high.
    // Check issue presence and counts without fixing the order of unrelated fields.
    expect(details).toEqual(
      expect.arrayContaining([
        {
          path: [0, 'width'],
          message: 'Expected a non-negative value',
        },
        {
          path: [0, 'height'],
          message: 'Expected a non-negative value',
        },
        {
          path: [1, 'url'],
          message: 'Expected a non-empty string',
        },
      ]),
    )
    expect(details).toHaveLength(3)
  })

  // A negative fraction violates both integer and nonnegative constraints.
  // Require both descriptions even though the issues share a path.
  it(caseTitle(cases.sameFieldIssues), () => {
    const details = expectFailure({
      default: { url, width: -0.5 },
    })

    expect(details).toEqual(
      expect.arrayContaining([
        {
          path: [0, 'width'],
          message: 'Expected an integer',
        },
        {
          path: [0, 'width'],
          message: 'Expected a non-negative value',
        },
      ]),
    )
    expect(details).toHaveLength(2)
  })
})

describe('thumbnailsSchema validation boundaries', () => {
  // Preserve nonempty strings verbatim without trimming or URL syntax validation.
  // Accept whitespace-only strings with a length of at least one.
  it.each(
    caseRows(cases.urlSyntaxBoundary, {
      relative: 'relative-thumbnail.jpg',
      plainText: 'not a URL',
      ftp: 'ftp://example.com/thumbnail.jpg',
      whitespace: '   ',
    }),
  )('$name', ({ data: thumbnailUrl }) => {
    expect(thumbnailsSchema.safeParse({ default: { url: thumbnailUrl } })).toEqual({
      success: true,
      data: [{ url: thumbnailUrl, width: null, height: null }],
    })
  })

  // Preserve enumeration order, required values and the original input when the API adds unknown candidates or fields.
  it(caseTitle(cases.unknownFieldsAndOrder), () => {
    const thumbnails = {
      futureSize: { url: 'https://example.com/future.jpg', height: 720, extra: 'ignored' },
      default: { url, width: 120, height: 90, extra: 'also ignored' },
    }
    const original = structuredClone(thumbnails)

    expect(thumbnailsSchema.safeParse(thumbnails)).toEqual({
      success: true,
      data: [
        { url: 'https://example.com/future.jpg', width: null, height: 720 },
        { url, width: 120, height: 90 },
      ],
    })
    expect(thumbnails).toEqual(original)
  })

  // In parsed JSON, "__proto__" is an enumerable own property.
  // Retain a candidate with this name on the same terms as ordinary candidates.
  it(caseTitle(cases.protoCandidate), () => {
    const thumbnails: unknown = JSON.parse('{"__proto__":{"url":"https://example.com/proto.jpg"}}')

    expect(thumbnailsSchema.safeParse(thumbnails)).toEqual({
      success: true,
      data: [
        {
          url: 'https://example.com/proto.jpg',
          width: null,
          height: null,
        },
      ],
    })
  })

  // Check that unusual candidate names still undergo content validation.
  it(caseTitle(cases.invalidProtoCandidate), () => {
    const thumbnails: unknown = JSON.parse('{"__proto__":{"url":""}}')
    const details = expectFailure(thumbnails)

    expect(details).toEqual([
      {
        path: [0, 'url'],
        message: 'Expected a non-empty string',
      },
    ])
  })

  // Propagate property-access exceptions separately from ordinary validation failures.
  it(caseTitle(cases.getterExceptions), () => {
    const cause = new Error('Property access failed')
    const thumbnailsFields = [
      {
        /**
         * Simulates failure while reading a thumbnail candidate.
         *
         * @returns Never returns normally.
         * @throws Throws the fixture's getter exception.
         */
        get default() {
          throw cause
        },
      },
      {
        default: {
          url,
          /**
           * Simulates failure while reading a thumbnail dimension.
           *
           * @returns Never returns normally.
           * @throws Throws the fixture's getter exception.
           */
          get width() {
            throw cause
          },
        },
      },
    ]

    for (const thumbnailsField of thumbnailsFields) {
      let caught: unknown

      try {
        thumbnailsSchema.safeParse(thumbnailsField)
      } catch (error) {
        caught = error
      }

      // Verify that the same exception object reaches the caller.
      // If no exception occurs, caught stays undefined and the assertion fails.
      expect(caught).toBe(cause)
    }
  })
})
