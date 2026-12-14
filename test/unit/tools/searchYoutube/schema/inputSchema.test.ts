import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  type SearchYoutubeInput,
  searchYoutubeInputSchema,
} from '#src/tools/searchYoutube/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { searchYoutubeInputSchemaSuite } from '#test/cases/unit/tools/searchYoutube/schema/inputSchema'

const cases = searchYoutubeInputSchemaSuite.cases
const publicSchema = searchYoutubeInputSchema['~standard'].jsonSchema.input({
  target: 'draft-2020-12',
})
const validatePublicInput = new AjvJsonSchemaValidator().getValidator(publicSchema)
const cursor = 'previous-page'

describe('searchYoutubeInputSchema', () => {
  it(caseTitle(cases.publicShape), () => {
    const properties = {
      q: { type: 'string' },
      types: {
        type: 'array',
        minItems: 1,
        items: { type: 'string', enum: ['video', 'channel', 'playlist'] },
      },
      channel: { type: 'string' },
      order: { enum: ['relevance', 'date', 'rating', 'viewCount', 'title', 'videoCount'] },
      safeSearch: { enum: ['none', 'moderate', 'strict'] },
      regionCode: { type: 'string' },
      relevanceLanguage: { type: 'string' },
      publishedAfter: { type: 'string' },
      publishedBefore: { type: 'string' },
      topicId: { type: 'string' },
      channelType: { enum: ['any', 'show'] },
      location: { type: 'string' },
      locationRadius: { type: 'string' },
      videoCategoryId: { type: 'string' },
      videoDuration: { enum: ['any', 'short', 'medium', 'long'] },
      videoDefinition: { enum: ['any', 'standard', 'high'] },
      videoDimension: { enum: ['any', '2d', '3d'] },
      videoCaption: { enum: ['any', 'closedCaption', 'none'] },
      eventType: { enum: ['none', 'upcoming', 'live', 'completed'] },
      videoType: { enum: ['any', 'movie', 'episode'] },
      videoLicense: { enum: ['any', 'youtube', 'creativeCommon'] },
      videoEmbeddable: { enum: ['any', 'true'] },
      videoSyndicated: { enum: ['any', 'true'] },
      videoPaidProductPlacement: { enum: ['any', 'true'] },
      pageSize: { type: 'integer', minimum: 1, maximum: 50 },
      cursor: { type: 'string' },
    }
    expect(publicSchema).toMatchObject({ type: 'object', additionalProperties: false, properties })
    expect(new Set(Object.keys(publicSchema.properties ?? {}))).toEqual(
      new Set(Object.keys(properties)),
    )
    expect(publicSchema).not.toHaveProperty('properties.pageSize.default')
  })

  it.each(
    caseRows(cases.accepted, {
      query: { q: '  京都|散歩 -夜  ' },
      order: { order: 'date' },
      single: { types: ['playlist'], pageSize: 1 },
      multiple: { types: ['video', 'channel', 'playlist', 'video'], pageSize: 50 },
      channel: { channelType: 'show', order: 'videoCount' },
      video: {
        channel: '@YouTubeCreators',
        safeSearch: 'moderate',
        regionCode: 'JP',
        relevanceLanguage: 'zh-Hant',
        publishedAfter: '2026-10-01T00:00:00+09:00',
        publishedBefore: '2026-11-01T00:00:00Z',
        topicId: '/m/04rlf',
        location: '34.9858,135.7588',
        locationRadius: '5km',
        videoCategoryId: '10',
        videoDuration: 'medium',
        videoDefinition: 'high',
        videoDimension: '2d',
        videoCaption: 'closedCaption',
        eventType: 'completed',
        videoType: 'episode',
        videoLicense: 'creativeCommon',
        videoEmbeddable: 'true',
        videoSyndicated: 'any',
        videoPaidProductPlacement: 'true',
      },
      deferredFormats: { publishedAfter: 'yesterday', location: 'center' },
      empty: {},
      sizeOnly: { pageSize: 10 },
      emptyQuery: { q: '' },
      blankQuery: { q: ' \t　' },
      conflict: { types: ['playlist'], videoCaption: 'closedCaption' },
      continuation: { cursor },
      emptyCursor: { cursor: '' },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(true)
    expect(searchYoutubeInputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      scalar: { types: 'video' },
      emptyTypes: { types: [] },
      unknownType: { types: ['video', 'shorts'] },
      unknownOrder: { order: 'popular' },
      unknownCaption: { videoCaption: 'true' },
      booleanFilter: { videoEmbeddable: true },
      numericChannel: { channel: 7 },
      numericCategory: { videoCategoryId: 10 },
      numericRadius: { locationRadius: 5 },
      coordinates: { location: [34.9858, 135.7588] },
      zero: { pageSize: 0 },
      overLimit: { pageSize: 51 },
      fraction: { pageSize: 1.5 },
      stringSize: { pageSize: '10' },
      nullQuery: { q: null },
      nullCursor: { cursor: null },
      numericCursor: { cursor: 1 },
      cursorQuery: { cursor, q: 'Kyoto' },
      cursorSize: { cursor, pageSize: 1 },
      cursorFilter: { cursor: '', videoDuration: 'any' },
      unknownContinuation: { cursor, other: true },
      nested: { filters: { videoCaption: 'closedCaption' } },
      privateSearch: { forMine: true },
      fixedPart: { part: ['snippet'] },
      rawToken: { pageToken: cursor },
      nullInput: null,
      arrayInput: [],
    }),
  )('$name', ({ data }) => {
    expect(validatePublicInput(data).valid).toBe(false)
    expect(searchYoutubeInputSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.explicitUndefined, {
      query: { q: undefined },
      size: { q: 'Kyoto', pageSize: undefined },
      cursor: { cursor: undefined },
      continuation: { cursor, types: undefined },
    }),
  )('$name', ({ data }) => {
    expect(searchYoutubeInputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.parsedType), () => {
    type Parsed = ReturnType<typeof searchYoutubeInputSchema.parse>
    type Valid = { order: 'date' } | { types: ['video']; pageSize: number } | { cursor: string }
    type Invalid =
      | { types: string }
      | { types: ['shorts'] }
      | { videoEmbeddable: boolean }
      | { q: undefined }
      | { cursor: undefined }
      | { cursor: string; q: string }
      | { cursor: string; pageSize: number }
      | { cursor: string; order: 'date' }

    expectTypeOf<Parsed>().toExtend<SearchYoutubeInput>()
    expectTypeOf<SearchYoutubeInput>().toExtend<Parsed>()
    expectTypeOf<Valid>().toExtend<Parsed>()
    expectTypeOf<Extract<Invalid, Parsed>>().toBeNever()
  })
})
