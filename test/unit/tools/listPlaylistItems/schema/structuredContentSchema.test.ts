import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  listPlaylistItemsOutputSchema,
  type ListPlaylistItemsPage,
} from '#src/tools/listPlaylistItems/schema/structuredContentSchema'
import {
  type PlaylistItemsPage,
  playlistItemsPageSchema,
} from '#src/tools/playlistPagination/playlistItemsPageSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { listPlaylistItemsOutputSchemaSuite } from '#test/cases/unit/tools/listPlaylistItems/schema/structuredContentSchema'

const cases = listPlaylistItemsOutputSchemaSuite.cases
const validatePublicOutput = new AjvJsonSchemaValidator().getValidator(
  listPlaylistItemsOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)
const playlistId = 'PL1234567890abcdefghijklmnopqrstuv'
const emptyPage = { playlistId, items: [], nextCursor: null }
const video = { videoId: '01234567890', title: 'Exercise' }
const occurrence = { playlistItemId: 'item-A', playlistPosition: 1 }
const item = { ...video, ...occurrence }
const inputError = { input: 'broken', error: { code: 2001, message: 'Invalid video.' } }
const matchResult = { ...emptyPage, items: [item], inputErrors: [] }

describe('listPlaylistItemsOutputSchema', () => {
  it(caseTitle(cases.rowContracts), () => {
    expectTypeOf<PlaylistItemsPage['items'][number]>().toEqualTypeOf<{
      videoId: string | null
      title: string | null
    }>()
    expectTypeOf<ListPlaylistItemsPage['items'][number]>().toEqualTypeOf<{
      playlistItemId: string | null
      playlistPosition: number | null
      videoId: string | null
      title: string | null
    }>()
    type Output = ReturnType<typeof listPlaylistItemsOutputSchema.parse>
    type Search = Extract<Output, { inputErrors: unknown[] }>
    expectTypeOf<Exclude<Output, Search>>().toEqualTypeOf<ListPlaylistItemsPage>()
    expectTypeOf<Search['nextCursor']>().toBeNull()
    expectTypeOf<Search['items'][number]>().toEqualTypeOf<{
      playlistItemId: string
      playlistPosition: number
      videoId: string
      title: string | null
    }>()
    expectTypeOf<Search['inputErrors'][number]>().toEqualTypeOf<{
      input: string
      error: { code: number; message: string }
    }>()
    const likedPage = { ...emptyPage, items: [video] }
    const regularPage = { ...emptyPage, items: [item] }
    expect(playlistItemsPageSchema.safeParse(likedPage).success).toBe(true)
    expect(playlistItemsPageSchema.safeParse(regularPage).success).toBe(false)
    expect(listPlaylistItemsOutputSchema.safeParse(likedPage).success).toBe(false)
    expect(listPlaylistItemsOutputSchema.safeParse(regularPage).success).toBe(true)
  })

  it.each(
    caseRows(cases.accepted, {
      empty: emptyPage,
      matchEmpty: { ...emptyPage, inputErrors: [] },
      matchMixed: { ...matchResult, items: [{ ...item, title: null }], inputErrors: [inputError] },
      continuation: {
        playlistId,
        items: [item, { ...video, playlistItemId: 'item-B', playlistPosition: 3 }],
        nextCursor: 'videos-page-2',
      },
      missing: {
        ...emptyPage,
        items: [
          { ...item, title: null },
          { ...item, playlistItemId: null, videoId: null },
          { ...item, playlistPosition: null },
          { playlistItemId: null, playlistPosition: null, videoId: null, title: null },
        ],
      },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(true)
    expect(listPlaylistItemsOutputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      missingArray: { playlistId, nextCursor: null },
      nullArray: { ...emptyPage, items: null },
      missingCursor: { playlistId, items: [] },
      invalidCursor: { ...emptyPage, nextCursor: 2 },
      unknownPageKey: { ...emptyPage, extra: true },
      nullRow: { ...emptyPage, items: [null] },
      unknownRowKey: { ...emptyPage, items: [{ ...item, extra: true }] },
      missingPlaylistId: { items: [], nextCursor: null },
      nullPlaylistId: { ...emptyPage, playlistId: null },
      missingVideoId: { ...emptyPage, items: [{ ...occurrence, title: 'Study' }] },
      missingTitle: { ...emptyPage, items: [{ ...occurrence, videoId: null }] },
      missingItemId: { ...emptyPage, items: [{ ...video, playlistPosition: 1 }] },
      missingPosition: { ...emptyPage, items: [{ ...video, playlistItemId: 'item-A' }] },
      emptyItemId: { ...emptyPage, items: [{ ...item, playlistItemId: '' }] },
      invalidItemId: { ...emptyPage, items: [{ ...item, playlistItemId: 1 }] },
      zeroPosition: { ...emptyPage, items: [{ ...item, playlistPosition: 0 }] },
      fractionalPosition: { ...emptyPage, items: [{ ...item, playlistPosition: 1.5 }] },
      stringPosition: { ...emptyPage, items: [{ ...item, playlistPosition: '1' }] },
      invalidVideoId: { ...emptyPage, items: [{ ...item, videoId: 42 }] },
      invalidTitle: { ...emptyPage, items: [{ ...item, title: false }] },
      matchCursor: { ...matchResult, nextCursor: 'next' },
      matchNullItemId: { ...matchResult, items: [{ ...item, playlistItemId: null }] },
      matchNullPosition: { ...matchResult, items: [{ ...item, playlistPosition: null }] },
      matchNullVideo: { ...matchResult, items: [{ ...item, videoId: null }] },
      matchMalformedVideo: { ...matchResult, items: [{ ...item, videoId: 'short' }] },
      matchNullErrors: { ...matchResult, inputErrors: null },
      matchMissingInput: { ...matchResult, inputErrors: [{ error: inputError.error }] },
      matchMissingError: { ...matchResult, inputErrors: [{ input: 'broken' }] },
      matchMissingCode: {
        ...matchResult,
        inputErrors: [{ ...inputError, error: { message: 'Invalid video.' } }],
      },
      matchFractionalCode: {
        ...matchResult,
        inputErrors: [{ ...inputError, error: { ...inputError.error, code: 1.5 } }],
      },
      matchMissingMessage: {
        ...matchResult,
        inputErrors: [{ ...inputError, error: { code: 2001 } }],
      },
      matchExtraError: {
        ...matchResult,
        inputErrors: [
          { ...inputError, error: { ...inputError.error, name: 'INPUT_INVALID_VIDEO' } },
        ],
      },
      matchExtraInput: { ...matchResult, inputErrors: [{ ...inputError, index: 1 }] },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(false)
    expect(listPlaylistItemsOutputSchema.safeParse(data).success).toBe(false)
  })
})
