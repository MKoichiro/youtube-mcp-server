import { describe, expect, it } from 'vitest'

import { success } from '#src/result/index'
import { parseVideosResponse } from '#src/youtubeDataApi/videoInfo/parseVideosResponse'
import type { VideoMetadata, VideosRequest } from '#src/youtubeDataApi/videoInfo/types'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseVideosResponseSuite } from '#test/cases/unit/youtubeDataApi/videoInfo/parseVideosResponse'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'
import { createApiThumbnails } from '#test/helpers/youtube'

const cases = parseVideosResponseSuite.cases
const videoIds = [YTF.VIDEO_ID.DEFAULT]
const videosRequest: VideosRequest = { videoIds, includeDescription: true, includeTags: true }
const japaneseRequest: VideosRequest = { ...videosRequest, language: 'ja' }

/**
 * Builds a videos.list response containing one item.
 *
 * @param item - Fields to merge into the default item. Omit to return only its ID.
 * @returns The API response fixture.
 */
const createResponse = (item: Record<string, unknown> = {}) => ({
  items: [{ id: YTF.VIDEO_ID.DEFAULT, ...item }],
})

const expectedMinimalVideoInfo: VideoMetadata = {
  videoId: YTF.VIDEO_ID.DEFAULT,
  title: null,
  channelId: null,
  channelTitle: null,
  description: null,
  publishedAt: null,
  durationSeconds: null,
  thumbnails: [],
  normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
  statistics: { viewCount: null, likeCount: null, commentCount: null },
  hasManualCaptions: null,
  defaultLanguage: null,
  defaultAudioLanguage: null,
  liveStatus: null,
  liveStreamingDetails: { scheduledStartTime: null, actualStartTime: null, actualEndTime: null },
  tags: [],
}

/**
 * Build a Map of successful video results from ID and information pairs.
 *
 * @param entries - Expected metadata paired with each video ID.
 * @returns A map keyed by ID with a successful result for each video.
 */
const videoResults = (entries: readonly (readonly [string, VideoMetadata])[]) =>
  new Map(entries.map(([videoId, videoInfo]) => [videoId, success(videoInfo)]))

/**
 * Map validation issues on any field to the same application error category. Check the failure
 * before returning its error for detailed assertions.
 *
 * @param data - Unvalidated response to parse.
 * @param requestedIds - IDs requested by the fixture, defaulting to the shared ID list.
 * @returns The response validation error.
 * @throws Fails if the parser succeeds or reports a different error.
 */
const expectFailure = (data: unknown, requestedIds: readonly string[] = videoIds) => {
  const result = parseVideosResponse(data, { ...videosRequest, videoIds: requestedIds })

  const error = expectFailureResult(result)
  expect(error).toMatchObject({
    name: 'YOUTUBE_RESPONSE_INVALID',
    code: 3006,
    message: 'Invalid YouTube API response.',
  })

  return error
}

/**
 * Extract the successful Map and verify the correspondence between videos and IDs.
 *
 * @param data - Unvalidated response to parse.
 * @param requestedIds - IDs requested by the fixture, defaulting to the shared ID list.
 * @returns The parsed map of per-video results.
 * @throws Fails if the parser returns a request-wide error.
 */
const expectSuccess = (data: unknown, requestedIds: readonly string[] = videoIds) => {
  const result = parseVideosResponse(data, { ...videosRequest, videoIds: requestedIds })
  expect(result.ok).toBe(true)
  if (!result.ok) {
    throw result.error
  }
  return result.data
}

/**
 * Check that the overall response is valid and only the named video failed.
 *
 * @param data - Unvalidated response to parse.
 * @param videoId - ID whose item should fail, defaulting to the fixture video.
 * @param requestedIds - IDs requested by the fixture, defaulting to the shared ID list.
 * @returns The item's response validation error.
 * @throws Fails if the batch fails, the video is missing, or the item lacks the expected failure.
 */
const expectItemFailure = (
  data: unknown,
  videoId: string = YTF.VIDEO_ID.DEFAULT,
  requestedIds: readonly string[] = videoIds,
) => {
  const videoResult = expectSuccess(data, requestedIds).get(videoId)
  if (videoResult === undefined) {
    throw new Error('Expected a result for the requested video.')
  }

  const error = expectFailureResult(videoResult)
  expect(error).toMatchObject({
    name: 'YOUTUBE_RESPONSE_INVALID',
    code: 3006,
    message: 'Invalid YouTube API response.',
  })

  return error
}

describe('parseVideosResponse', () => {
  // Convert a response containing every video field.
  it(caseTitle(cases.completeResponse), () => {
    const data = createResponse({
      snippet: {
        title: 'Test video',
        channelId: 'UCabcdefghijklmnopqrstuv',
        channelTitle: 'Test channel',
        description: 'Test description',
        publishedAt: YTF.PUBLISHED_AT.DEFAULT,
        thumbnails: createApiThumbnails(),
        tags: ['Test tag'],
        defaultLanguage: 'en',
        defaultAudioLanguage: 'en-US',
        liveBroadcastContent: 'none',
      },
      contentDetails: { duration: 'PT1H2M3S', caption: 'true' },
      statistics: { viewCount: '9007199254740993', likeCount: '123', commentCount: '0' },
      liveStreamingDetails: {
        scheduledStartTime: '2026-01-02T12:00:00+09:00',
        actualStartTime: '2026-01-02T12:01:02+09:00',
        actualEndTime: '2026-01-02T13:03:05+09:00',
      },
    })

    const result = parseVideosResponse(data, videosRequest)

    // Expect UTC ISO 8601 dates, a duration of 3723 seconds, original statistics strings and boolean caption availability.
    // Expect a successful result containing every field.
    expect(result).toEqual({
      ok: true,
      data: videoResults([
        [
          YTF.VIDEO_ID.DEFAULT,
          {
            ...expectedMinimalVideoInfo,
            title: 'Test video',
            channelId: 'UCabcdefghijklmnopqrstuv',
            channelTitle: 'Test channel',
            description: 'Test description',
            publishedAt: '2026-01-02T03:04:05.000Z',
            durationSeconds: 3723,
            thumbnails: [
              { url: 'https://example.com/default.jpg', width: 120, height: 90 },
              { url: 'https://example.com/high.jpg', width: 480, height: 360 },
            ],
            normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
            statistics: { viewCount: '9007199254740993', likeCount: '123', commentCount: '0' },
            hasManualCaptions: true,
            defaultLanguage: 'en',
            defaultAudioLanguage: 'en-US',
            liveStatus: 'none',
            liveStreamingDetails: {
              scheduledStartTime: '2026-01-02T03:00:00.000Z',
              actualStartTime: '2026-01-02T03:01:02.000Z',
              actualEndTime: '2026-01-02T04:03:05.000Z',
            },
            tags: ['Test tag'],
          },
        ],
      ]),
    })
  })

  // Check defaults for absent, undefined, null and empty optional objects.
  it.each(
    caseRows(cases.optionalObjects, {
      missing: { item: {} },
      undefined: {
        item: {
          snippet: undefined,
          contentDetails: undefined,
          statistics: undefined,
          liveStreamingDetails: undefined,
        },
      },
      null: {
        item: { snippet: null, contentDetails: null, statistics: null, liveStreamingDetails: null },
      },
      empty: {
        item: { snippet: {}, contentDetails: {}, statistics: {}, liveStreamingDetails: {} },
      },
    }),
  )('$name', ({ data: { item } }) => {
    const result = parseVideosResponse(createResponse(item), videosRequest)

    // Build minimal information with the ID, canonical URL and nulls or empty arrays for missing fields.
    expect(result).toEqual({
      ok: true,
      data: videoResults([[YTF.VIDEO_ID.DEFAULT, expectedMinimalVideoInfo]]),
    })
  })

  // Normalize undefined and null optional fields to the shared representation.
  it.each(
    caseRows(cases.optionalFields, {
      undefined: { value: undefined },
      null: { value: null },
    }),
  )('$name', ({ data: { value } }) => {
    const result = parseVideosResponse(
      createResponse({
        snippet: {
          title: value,
          channelId: value,
          channelTitle: value,
          description: value,
          publishedAt: value,
          thumbnails: value,
          tags: value,
          defaultLanguage: value,
          defaultAudioLanguage: value,
          liveBroadcastContent: value,
        },
        contentDetails: { duration: value, caption: value },
        statistics: { viewCount: value, likeCount: value, commentCount: value },
        liveStreamingDetails: {
          scheduledStartTime: value,
          actualStartTime: value,
          actualEndTime: value,
        },
      }),
      videosRequest,
    )

    // Expect a successful minimal result with optional values set to null or empty arrays.
    expect(result).toEqual({
      ok: true,
      data: videoResults([[YTF.VIDEO_ID.DEFAULT, expectedMinimalVideoInfo]]),
    })
  })

  // Preserve empty text and a zero duration as supplied values.
  it(caseTitle(cases.emptyTextAndZero), () => {
    const result = parseVideosResponse(
      createResponse({
        snippet: { title: '', channelId: '', channelTitle: '', description: '' },
        contentDetails: { duration: 'PT0S' },
      }),
      videosRequest,
    )

    // Expect a successful result containing empty text and a duration of zero.
    expect(result).toEqual({
      ok: true,
      data: videoResults([
        [
          YTF.VIDEO_ID.DEFAULT,
          {
            ...expectedMinimalVideoInfo,
            title: '',
            channelId: '',
            channelTitle: '',
            description: '',
            durationSeconds: 0,
          },
        ],
      ]),
    })
  })

  // Accept a valid video ID containing a hyphen and underscore.
  it(caseTitle(cases.allowedIdPunctuation), () => {
    const result = parseVideosResponse(createResponse({ id: 'abc_def-GhI' }), {
      ...videosRequest,
      videoIds: ['abc_def-GhI'],
    })

    // Preserve the ID and use it in the canonical URL.
    expect(result).toEqual({
      ok: true,
      data: videoResults([
        [
          'abc_def-GhI',
          {
            ...expectedMinimalVideoInfo,
            videoId: 'abc_def-GhI',
            normalizedVideoUrl: 'https://www.youtube.com/watch?v=abc_def-GhI',
          },
        ],
      ]),
    })
  })

  // Reject invalid response structures, malformed video items and missing IDs.
  it.each(
    caseRows(cases.invalidResponseStructure, {
      undefinedResponse: { data: undefined },
      nullResponse: { data: null },
      arrayResponse: { data: [] },
      stringResponse: { data: 'invalid' },
      numberResponse: { data: 123 },
      booleanResponse: { data: true },
      missingItems: { data: {} },
      nullItems: { data: { items: null } },
      nonArrayItems: { data: { items: {} } },
      nullVideo: { data: { items: [null] } },
      arrayVideo: { data: { items: [[]] } },
      stringVideo: { data: { items: ['invalid'] } },
      missingVideoId: { data: { items: [{}] } },
    }),
  )('$name', ({ data: { data } }) => {
    // Return ok false and an error message containing visible text.
    expectFailure(data)
  })

  // Reject missing IDs and IDs with an invalid type, length or character.
  it.each(
    caseRows(cases.invalidVideoId, {
      undefined: { value: undefined },
      null: { value: null },
      number: { value: 123 },
      empty: { value: '' },
      short: { value: 'abcdefghij' },
      long: { value: 'abcdefghijkl' },
      invalidCharacter: { value: 'abcdefghij!' },
    }),
  )('$name', ({ data: { value } }) => {
    // Expect ok false and an error message containing visible text for an invalid ID.
    expectFailure(createResponse({ id: value }))
  })

  describe.each(['snippet', 'contentDetails', 'statistics', 'liveStreamingDetails'] as const)(
    '%s',
    (field) => {
      // Reject arrays, strings, numbers and booleans where an optional video object is expected.
      it.each(
        caseRows(cases.optionalObjectsByField[field].invalidObject, {
          array: { value: [] },
          string: { value: 'invalid' },
          number: { value: 123 },
          boolean: { value: true },
        }),
      )('$name', ({ data: { value } }) => {
        // Return ok false and an error message containing visible text for an invalid optional object.
        expectItemFailure(createResponse({ [field]: value }))
      })
    },
  )

  describe.each([
    'title',
    'channelId',
    'channelTitle',
    'description',
    'publishedAt',
    'defaultLanguage',
    'defaultAudioLanguage',
  ] as const)('snippet.%s', (field) => {
    // Reject numbers, booleans, arrays and objects in snippet string fields.
    it.each(
      caseRows(cases.snippetFields[field].invalidText, {
        number: { value: 123 },
        boolean: { value: true },
        array: { value: [] },
        object: { value: {} },
      }),
    )('$name', ({ data: { value } }) => {
      // Return ok false and an error message containing visible text for an invalid field type.
      expectItemFailure(createResponse({ snippet: { [field]: value } }))
    })
  })

  // Reject malformed dates and nonexistent dates or times that Date would normalize.
  it.each(
    caseRows(cases.invalidPublicationDate, {
      empty: '',
      invalid: 'not-a-date',
      missingTimezone: '2026-01-02T12:00:00',
      missingSeconds: '2026-01-02T12:00Z',
      nonLeapDay: '2026-02-29T12:00:00Z',
      invalidFebruaryDay: '2026-02-30T12:00:00Z',
      invalidMonthDay: '2026-04-31T12:00:00+09:00',
      invalidHour: '2026-01-02T24:00:00Z',
      invalidOffset: '2026-01-02T12:00:00+24:00',
      basicOffset: '2026-01-02T12:00:00+0900',
    }),
  )('$name', ({ data: publishedAt }) => {
    // Report the publication date path and the same fixed message for each invalid format.
    const error = expectItemFailure(createResponse({ snippet: { publishedAt } }))

    expect(error.params).toEqual({
      details: [{ path: '$.items.0.snippet.publishedAt', message: 'Expected a valid date string' }],
    })
  })

  // Reject numbers, booleans, arrays and objects as durations.
  it.each(
    caseRows(cases.invalidDurationType, {
      number: { value: 123 },
      boolean: { value: true },
      array: { value: [] },
      object: { value: {} },
    }),
  )('$name', ({ data: { value } }) => {
    // Return ok false and an error message containing visible text for an invalid duration type.
    expectItemFailure(createResponse({ contentDetails: { duration: value } }))
  })

  // Report the path and description of a malformed duration during whole-video validation.
  it.each(
    caseRows(cases.invalidDurationFormat, {
      empty: '',
      timePrefixOnly: 'PT',
    }),
  )('$name', ({ data: duration }) => {
    const error = expectItemFailure(createResponse({ contentDetails: { duration } }))

    expect(error.params).toEqual({
      details: [
        {
          path: '$.items.0.contentDetails.duration',
          message:
            'Expected an ISO 8601 duration with non-negative integer days, hours, minutes, or seconds',
        },
      ],
    })
  })

  // Preserve the original field path when thumbnail candidate names become array indexes.
  it(caseTitle(cases.emptyThumbnailUrl), () => {
    const error = expectItemFailure(
      createResponse({ snippet: { thumbnails: { default: { url: '' } } } }),
    )

    expect(error.params).toEqual({
      details: [
        {
          path: '$.items.0.snippet.thumbnails.0.url',
          message: 'Expected a non-empty string',
        },
      ],
    })
  })
})

describe('parseVideosResponse error classification', () => {
  // Distinguish an empty array of unavailable videos from response-wide validation failure.
  it(caseTitle(cases.unavailableVideo), () => {
    // Since v0.2.0, a missing video produces a successful empty Map and no legacy error 3005.
    expect(parseVideosResponse({ items: [] }, videosRequest)).toEqual({ ok: true, data: new Map() })

    expect(expectFailure({ items: null }).params).toEqual({
      details: [{ path: '$.items', message: 'Expected an array' }],
    })
  })

  // Retain only invalid field paths and fixed descriptions, excluding values from external responses.
  it(caseTitle(cases.privateResponseData), () => {
    const error = expectItemFailure(createResponse({ snippet: { title: ['private-title-value'] } }))

    expect(error.params).toEqual({
      details: [{ path: '$.items.0.snippet.title', message: 'Expected a string or null' }],
    })
    expect(error.message).not.toContain('private-title-value')
    expect(JSON.stringify(error.params)).not.toContain('private-title-value')
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })
})

describe('parseVideosResponse response boundaries', () => {
  // Exclude unknown output fields and preserve the original response when normalizing optional fields.
  it(caseTitle(cases.unknownFields), () => {
    const data = {
      ...createResponse({
        snippet: {
          title: 'Test title',
          unknown: 'private-snippet-field',
          thumbnails: { custom: { url: 'https://example.com/custom.jpg', unknown: 'ignored' } },
        },
        contentDetails: { duration: 'PT2M', unknown: 'private-duration-field' },
        unknown: 'private-item-field',
      }),
      unknown: 'private-response-field',
    }
    const original = structuredClone(data)

    expect(parseVideosResponse(data, videosRequest)).toEqual({
      ok: true,
      data: videoResults([
        [
          YTF.VIDEO_ID.DEFAULT,
          {
            ...expectedMinimalVideoInfo,
            title: 'Test title',
            durationSeconds: 120,
            thumbnails: [{ url: 'https://example.com/custom.jpg', width: null, height: null }],
          },
        ],
      ]),
    })
    expect(data).toEqual(original)
  })

  // Preserve the API's tag order, duplicates and empty strings.
  it(caseTitle(cases.tags), () => {
    const tags = ['second', 'first', 'first', '']

    expect(parseVideosResponse(createResponse({ snippet: { tags } }), videosRequest)).toEqual({
      ok: true,
      data: videoResults([[YTF.VIDEO_ID.DEFAULT, { ...expectedMinimalVideoInfo, tags }]]),
    })
  })

  // Flag only the affected video for a malformed tags array and return the path and fixed description.
  it.each(
    caseRows(cases.invalidTags, {
      string: {
        tags: 'invalid',
        path: '$.items.0.snippet.tags',
        message: 'Expected an array or null',
      },
      object: { tags: {}, path: '$.items.0.snippet.tags', message: 'Expected an array or null' },
      numberElement: { tags: [1], path: '$.items.0.snippet.tags.0', message: 'Expected a string' },
      nullElement: { tags: [null], path: '$.items.0.snippet.tags.0', message: 'Expected a string' },
    }),
  )('$name', ({ data: { tags, path, message } }) => {
    const error = expectItemFailure(createResponse({ snippet: { tags } }))

    expect(error.params).toEqual({ details: [{ path, message }] })
  })

  // Use localized text when a language is requested and fall back per missing field.
  it.each(
    caseRows(cases.localizedText, {
      noLanguage: {
        request: videosRequest,
        localized: { title: 'localized title', description: 'localized description' },
        title: 'default title',
        description: 'default description',
      },
      translated: {
        request: japaneseRequest,
        localized: { title: 'localized title', description: 'localized description' },
        title: 'localized title',
        description: 'localized description',
      },
      missing: {
        request: japaneseRequest,
        localized: undefined,
        title: 'default title',
        description: 'default description',
      },
      null: {
        request: japaneseRequest,
        localized: null,
        title: 'default title',
        description: 'default description',
      },
      titleOnly: {
        request: japaneseRequest,
        localized: { title: 'localized title' },
        title: 'localized title',
        description: 'default description',
      },
      emptyText: {
        request: japaneseRequest,
        localized: { title: '', description: '' },
        title: '',
        description: '',
      },
    }),
  )('$name', ({ data: { request, localized, title, description } }) => {
    const data = createResponse({
      snippet: { title: 'default title', description: 'default description', localized },
    })

    expect(parseVideosResponse(data, request)).toEqual({
      ok: true,
      data: videoResults([
        [YTF.VIDEO_ID.DEFAULT, { ...expectedMinimalVideoInfo, title, description }],
      ]),
    })
  })

  // Flag only the affected video when localized is not an object.
  it(caseTitle(cases.invalidLocalized), () => {
    const error = expectItemFailure(createResponse({ snippet: { localized: 'invalid' } }))

    expect(error.params).toEqual({
      details: [
        { path: '$.items.0.snippet.localized', message: 'Expected a localized object or null' },
      ],
    })
  })

  // Convert the publication timestamp's offset to an ISO 8601 UTC string for the same instant.
  it(caseTitle(cases.publicationOffset), () => {
    const result = parseVideosResponse(
      createResponse({ snippet: { publishedAt: '2026-01-02T12:04:05+09:00' } }),
      videosRequest,
    )

    expect(result).toEqual({
      ok: true,
      data: videoResults([
        [
          YTF.VIDEO_ID.DEFAULT,
          {
            ...expectedMinimalVideoInfo,
            publishedAt: '2026-01-02T03:04:05.000Z',
          },
        ],
      ]),
    })
  })

  // Accept Z, negative offsets, leap days and fractional seconds and return UTC at millisecond precision.
  it.each(
    caseRows(cases.validPublicationDate, {
      utc: { input: '2026-01-02T03:04:05Z', expected: '2026-01-02T03:04:05.000Z' },
      negativeOffset: {
        input: '2026-01-02T23:04:05-05:30',
        expected: '2026-01-03T04:34:05.000Z',
      },
      leapDay: { input: '2024-02-29T12:00:00Z', expected: '2024-02-29T12:00:00.000Z' },
      fractionalSeconds: {
        input: '2026-01-02T03:04:05.123456Z',
        expected: '2026-01-02T03:04:05.123Z',
      },
    }),
  )('$name', ({ data: { input, expected } }) => {
    expect(
      parseVideosResponse(createResponse({ snippet: { publishedAt: input } }), videosRequest),
    ).toEqual({
      ok: true,
      data: videoResults([
        [YTF.VIDEO_ID.DEFAULT, { ...expectedMinimalVideoInfo, publishedAt: expected }],
      ]),
    })
  })

  // Reject date-only strings instead of supplying a publication time.
  it(caseTitle(cases.publicationDateOnly), () => {
    const error = expectItemFailure(createResponse({ snippet: { publishedAt: '2026-01-02' } }))

    expect(error.params).toEqual({
      details: [{ path: '$.items.0.snippet.publishedAt', message: 'Expected a valid date string' }],
    })
  })

  // Require a string even for values from which JavaScript could construct a Date.
  it(caseTitle(cases.publicationDateObject), () => {
    const error = expectItemFailure(
      createResponse({ snippet: { publishedAt: new Date('2026-01-02T00:00:00.000Z') } }),
    )

    expect(error.params).toEqual({
      details: [{ path: '$.items.0.snippet.publishedAt', message: 'Expected a string or null' }],
    })
  })

  // Return locations and descriptions that distinguish structural, field and value errors.
  // Use fixed expected paths that express array indexes with dots, independently of production path formatting.
  it.each(
    caseRows(cases.errorPath, {
      response: {
        data: null,
        wholeResponse: true,
        path: '$',
        message: 'Expected a response object',
      },
      videoItem: {
        data: { items: [null] },
        wholeResponse: true,
        path: '$.items.0',
        message: 'Expected a video object',
      },
      videoId: {
        data: createResponse({ id: 'too-short' }),
        wholeResponse: true,
        path: '$.items.0.id',
        message: 'Expected an 11-character video ID',
      },
      snippet: {
        data: createResponse({ snippet: [] }),
        wholeResponse: false,
        path: '$.items.0.snippet',
        message: 'Expected a snippet object or null',
      },
      publishedAt: {
        data: createResponse({ snippet: { publishedAt: 'invalid-date' } }),
        wholeResponse: false,
        path: '$.items.0.snippet.publishedAt',
        message: 'Expected a valid date string',
      },
      contentDetails: {
        data: createResponse({ contentDetails: [] }),
        wholeResponse: false,
        path: '$.items.0.contentDetails',
        message: 'Expected a contentDetails object or null',
      },
      duration: {
        data: createResponse({ contentDetails: { duration: 123 } }),
        wholeResponse: false,
        path: '$.items.0.contentDetails.duration',
        message: 'Expected a string or null',
      },
    }),
  )('$name', ({ data: { data, wholeResponse, path, message } }) => {
    const error = wholeResponse ? expectFailure(data) : expectItemFailure(data)

    expect(error.params).toEqual({ details: [{ path, message }] })
  })

  // Report each text field at its own path to avoid attributing errors to adjacent fields.
  it.each(
    caseRows(cases.snippetErrorPath, {
      title: 'title',
      channelId: 'channelId',
      channelTitle: 'channelTitle',
      description: 'description',
      publishedAt: 'publishedAt',
    }),
  )('$name', ({ data: field }) => {
    const error = expectItemFailure(createResponse({ snippet: { [field]: [] } }))

    expect(error.params).toEqual({
      details: [{ path: `$.items.0.snippet.${field}`, message: 'Expected a string or null' }],
    })
  })

  // Keep range overflow in the same category as format errors but give it its own description.
  // Classify both finite overflow and Infinity as range issues.
  it.each(
    caseRows(cases.durationRange, {
      aboveSafeLimit: 'PT9007199254740992S',
      infinity: 'PT' + '9'.repeat(400) + 'S',
    }),
  )('$name', ({ data: duration }) => {
    const error = expectItemFailure(createResponse({ contentDetails: { duration } }))

    expect(error.params).toEqual({
      details: [
        {
          path: '$.items.0.contentDetails.duration',
          message: 'Expected total seconds to be a safe integer',
        },
      ],
    })
  })

  // Reject malformed syntax before post-conversion range validation, even with very large digits.
  it(caseTitle(cases.largeMalformedDuration), () => {
    // cspell:disable-next-line
    const duration = 'PT' + '9'.repeat(400) + 'Sextra'
    const error = expectItemFailure(createResponse({ contentDetails: { duration } }))

    expect(error.params).toEqual({
      details: [
        {
          path: '$.items.0.contentDetails.duration',
          message:
            'Expected an ISO 8601 duration with non-negative integer days, hours, minutes, or seconds',
        },
      ],
    })
  })
})

describe('parseVideosResponse additional metadata', () => {
  // Keep statistics as strings even beyond the safe integer range. Normalize missing values to null.
  it(caseTitle(cases.statisticsValues), () => {
    const data = createResponse({
      statistics: { viewCount: '18446744073709551615', commentCount: '0' },
    })

    expect(parseVideosResponse(data, videosRequest)).toEqual({
      ok: true,
      data: videoResults([
        [
          YTF.VIDEO_ID.DEFAULT,
          {
            ...expectedMinimalVideoInfo,
            statistics: { viewCount: '18446744073709551615', likeCount: null, commentCount: '0' },
          },
        ],
      ]),
    })
  })

  // Flag only the affected video for a statistic outside the digit-string format and return its path and fixed description.
  it.each(
    caseRows(cases.invalidStatistics, {
      number: { statistics: { viewCount: 123 }, field: 'viewCount', message: 'Expected a string' },
      negative: {
        statistics: { likeCount: '-1' },
        field: 'likeCount',
        message: 'Expected a non-negative decimal integer string',
      },
      aboveUint64Maximum: {
        statistics: { commentCount: '18446744073709551616' },
        field: 'commentCount',
        message: 'Expected a value within the unsigned 64-bit integer range',
      },
    }),
  )('$name', ({ data: { statistics, field, message } }) => {
    const error = expectItemFailure(createResponse({ statistics }))

    expect(error.params).toEqual({
      details: [{ path: `$.items.0.statistics.${field}`, message }],
    })
  })

  // Convert the caption string to a boolean indicating the availability of non-automated captions.
  it.each(
    caseRows(cases.captionValues, {
      trueString: { caption: 'true', hasManualCaptions: true },
      falseString: { caption: 'false', hasManualCaptions: false },
    }),
  )('$name', ({ data: { caption, hasManualCaptions } }) => {
    const data = createResponse({ contentDetails: { caption } })

    expect(parseVideosResponse(data, videosRequest)).toEqual({
      ok: true,
      data: videoResults([
        [YTF.VIDEO_ID.DEFAULT, { ...expectedMinimalVideoInfo, hasManualCaptions }],
      ]),
    })
  })

  // Reject a boolean caption value for that video without coercion.
  it(caseTitle(cases.invalidCaption), () => {
    const error = expectItemFailure(createResponse({ contentDetails: { caption: true } }))

    expect(error.params).toEqual({
      details: [
        { path: '$.items.0.contentDetails.caption', message: 'Expected "true", "false", or null' },
      ],
    })
  })

  // Return the API's three live broadcast statuses unchanged.
  it.each(
    caseRows(cases.liveStatusValues, {
      none: 'none' as const,
      upcoming: 'upcoming' as const,
      live: 'live' as const,
    }),
  )('$name', ({ data: liveStatus }) => {
    const data = createResponse({ snippet: { liveBroadcastContent: liveStatus } })

    expect(parseVideosResponse(data, videosRequest)).toEqual({
      ok: true,
      data: videoResults([[YTF.VIDEO_ID.DEFAULT, { ...expectedMinimalVideoInfo, liveStatus }]]),
    })
  })

  // Flag other live statuses for that video without converting them to empty values.
  it(caseTitle(cases.invalidLiveStatus), () => {
    const error = expectItemFailure(
      createResponse({ snippet: { liveBroadcastContent: 'completed' } }),
    )

    expect(error.params).toEqual({
      details: [
        {
          path: '$.items.0.snippet.liveBroadcastContent',
          message: 'Expected "none", "upcoming", "live", or null',
        },
      ],
    })
  })

  // Convert broadcast timestamps to UTC using their offsets and missing timestamps to null.
  it(caseTitle(cases.liveStreamingDetailsValues), () => {
    const data = createResponse({
      liveStreamingDetails: {
        scheduledStartTime: '2026-11-14T21:00:00+09:00',
        actualStartTime: '2026-11-14T12:01:02Z',
      },
    })

    expect(parseVideosResponse(data, videosRequest)).toEqual({
      ok: true,
      data: videoResults([
        [
          YTF.VIDEO_ID.DEFAULT,
          {
            ...expectedMinimalVideoInfo,
            liveStreamingDetails: {
              scheduledStartTime: '2026-11-14T12:00:00.000Z',
              actualStartTime: '2026-11-14T12:01:02.000Z',
              actualEndTime: null,
            },
          },
        ],
      ]),
    })
  })

  // Flag only the affected video for a broadcast timestamp outside the date-time string format.
  it(caseTitle(cases.invalidLiveStreamingDetails), () => {
    const error = expectItemFailure(
      createResponse({ liveStreamingDetails: { actualEndTime: '2026-11-14' } }),
    )

    expect(error.params).toEqual({
      details: [
        {
          path: '$.items.0.liveStreamingDetails.actualEndTime',
          message: 'Expected a valid date string',
        },
      ],
    })
  })

  // Convert zero to null only for live or upcoming videos with undetermined duration and preserve other durations.
  it.each(
    caseRows(cases.liveDuration, {
      liveZero: { liveStatus: 'live' as const, duration: 'P0D', durationSeconds: null },
      upcomingZero: { liveStatus: 'upcoming' as const, duration: 'P0D', durationSeconds: null },
      upcomingWithDuration: {
        liveStatus: 'upcoming' as const,
        duration: 'PT9S',
        durationSeconds: 9,
      },
      noneZero: { liveStatus: 'none' as const, duration: 'P0D', durationSeconds: 0 },
      absentStatusZero: { liveStatus: undefined, duration: 'P0D', durationSeconds: 0 },
    }),
  )('$name', ({ data: { liveStatus, duration, durationSeconds } }) => {
    const data = createResponse({
      snippet: { liveBroadcastContent: liveStatus },
      contentDetails: { duration },
    })

    expect(parseVideosResponse(data, videosRequest)).toEqual({
      ok: true,
      data: videoResults([
        [
          YTF.VIDEO_ID.DEFAULT,
          { ...expectedMinimalVideoInfo, liveStatus: liveStatus ?? null, durationSeconds },
        ],
      ]),
    })
  })
})

describe('parseVideosResponse multiple validation problems', () => {
  // Collect issues from other fields that can be checked independently when one field fails.
  // Check issue paths, descriptions and counts independently of enumeration order.
  it(caseTitle(cases.multipleProblems), () => {
    const error = expectItemFailure(
      createResponse({
        snippet: {
          title: false,
          publishedAt: 'invalid-date',
          thumbnails: { default: { url: '', width: -0.5 } },
        },
        contentDetails: { duration: 'PT' },
      }),
    )

    expect(error.params.details).toEqual(
      expect.arrayContaining([
        { path: '$.items.0.snippet.title', message: 'Expected a string or null' },
        { path: '$.items.0.snippet.publishedAt', message: 'Expected a valid date string' },
        { path: '$.items.0.snippet.thumbnails.0.url', message: 'Expected a non-empty string' },
        // Retain both the integer and nonnegative constraint issues even at the same path.
        { path: '$.items.0.snippet.thumbnails.0.width', message: 'Expected an integer' },
        { path: '$.items.0.snippet.thumbnails.0.width', message: 'Expected a non-negative value' },
        {
          path: '$.items.0.contentDetails.duration',
          message:
            'Expected an ISO 8601 duration with non-negative integer days, hours, minutes, or seconds',
        },
      ]),
    )
    expect(error.params.details).toHaveLength(6)
  })

  // An invalid parent type prevents checking its own fields while leaving independent parents available for validation.
  it(caseTitle(cases.parentAndSibling), () => {
    const error = expectItemFailure(
      createResponse({ snippet: 123, contentDetails: { duration: false } }),
    )

    expect(error.params.details).toEqual(
      expect.arrayContaining([
        { path: '$.items.0.snippet', message: 'Expected a snippet object or null' },
        { path: '$.items.0.contentDetails.duration', message: 'Expected a string or null' },
      ]),
    )
    expect(error.params.details).toHaveLength(2)
  })
})

describe('parseVideosResponse unexpected exceptions', () => {
  // Distinguish a throwing getter from a type or value validation failure.
  // Propagate the same exception from both the response root and nested transformations.
  it(caseTitle(cases.getterExceptions), () => {
    const cause = new Error('Unexpected property access failure')
    const inputs: unknown[] = [
      {
        /**
         * Simulates failure while reading the response envelope.
         *
         * @returns Never returns normally.
         * @throws Throws the fixture's getter exception.
         */
        get items() {
          throw cause
        },
      },
      createResponse({
        contentDetails: {
          /**
           * Simulates failure while reading an individual video's duration.
           *
           * @returns Never returns normally.
           * @throws Throws the fixture's getter exception.
           */
          get duration() {
            throw cause
          },
        },
      }),
    ]

    for (const data of inputs) {
      let caught: unknown
      try {
        parseVideosResponse(data, videosRequest)
      } catch (error) {
        caught = error
      }

      // Check exception identity independently of matching message text.
      expect(caught).toBe(cause)
    }
  })
})

describe('parseVideosResponse batch matching', () => {
  it(caseTitle(cases.batchMatching), () => {
    const secondId = 'abcdefghijk'
    const missingId = 'ylpSBJYdRGA'
    const data = {
      items: [
        { id: secondId, snippet: { title: 'Second video' } },
        { id: YTF.VIDEO_ID.DEFAULT, snippet: { title: 'First video' } },
      ],
    }

    // Index by ID independently of response order and leave missing IDs absent.
    const videos = expectSuccess(data, [YTF.VIDEO_ID.DEFAULT, secondId, missingId])

    expect(videos.size).toBe(2)
    expect(videos.get(YTF.VIDEO_ID.DEFAULT)).toEqual(
      success({ ...expectedMinimalVideoInfo, title: 'First video' }),
    )
    expect(videos.get(secondId)).toEqual(
      success({
        ...expectedMinimalVideoInfo,
        videoId: secondId,
        title: 'Second video',
        normalizedVideoUrl: `https://www.youtube.com/watch?v=${secondId}`,
      }),
    )
    expect(videos.has(missingId)).toBe(false)
  })

  it.each(
    caseRows(cases.idMismatch, {
      notRequested: {
        items: [{ id: 'abcdefghijk' }],
        index: 0,
        message: 'Video ID was not requested',
      },
      duplicate: {
        items: [{ id: YTF.VIDEO_ID.DEFAULT }, { id: YTF.VIDEO_ID.DEFAULT }],
        index: 1,
        message: 'Duplicate video ID in response',
      },
    }),
  )('$name', ({ data: { items, index, message } }) => {
    const error = expectFailure({ items })

    // Report the location and fixed message instead of dropping response IDs or overwriting Map entries.
    expect(error.params).toEqual({ details: [{ path: `$.items.${index}.id`, message }] })
    expect(JSON.stringify(error.params)).not.toContain(YTF.VIDEO_ID.DEFAULT)
    expect(JSON.stringify(error.params)).not.toContain('abcdefghijk')
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it(caseTitle(cases.multipleIdProblems), () => {
    const error = expectFailure({
      items: [{ id: 'abcdefghijk' }, { id: 'abcdefghijk' }],
    })

    // Retain both issues when an unexpected ID occurs twice.
    expect(error.params.details).toEqual([
      { path: '$.items.0.id', message: 'Video ID was not requested' },
      { path: '$.items.1.id', message: 'Video ID was not requested' },
      { path: '$.items.1.id', message: 'Duplicate video ID in response' },
    ])
  })

  it(caseTitle(cases.invalidLaterItem), () => {
    const data = {
      items: [
        { id: YTF.VIDEO_ID.DEFAULT },
        { id: 'abcdefghijk', snippet: { title: ['private-title-value'] } },
      ],
    }
    const requestedIds = [YTF.VIDEO_ID.DEFAULT, 'abcdefghijk']

    const error = expectItemFailure(data, 'abcdefghijk', requestedIds)

    // Preserve valid video results from the same response when one item contains an invalid value.
    expect(expectSuccess(data, requestedIds).get(YTF.VIDEO_ID.DEFAULT)).toEqual(
      success(expectedMinimalVideoInfo),
    )
    expect(error.params).toEqual({
      details: [{ path: '$.items.1.snippet.title', message: 'Expected a string or null' }],
    })
    expect(JSON.stringify(error.params)).not.toContain('private-title-value')
  })
})
