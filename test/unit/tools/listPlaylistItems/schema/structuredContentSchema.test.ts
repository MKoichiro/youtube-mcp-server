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
const item = { videoId: '01234567890', title: 'Exercise' }

describe('listPlaylistItemsOutputSchema', () => {
  it(caseTitle(cases.sharedSchema), () => {
    expect(listPlaylistItemsOutputSchema).toBe(playlistItemsPageSchema)
    expectTypeOf<ListPlaylistItemsPage>().toEqualTypeOf<PlaylistItemsPage>()
  })

  it.each(
    caseRows(cases.accepted, {
      empty: emptyPage,
      continuation: {
        playlistId,
        items: [item, { videoId: null, title: 'Notes' }, item],
        nextCursor: 'videos-page-2',
      },
      missing: {
        ...emptyPage,
        items: [
          { ...item, title: null },
          { videoId: null, title: 'Notes' },
          { videoId: null, title: null },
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
      missingVideoId: { ...emptyPage, items: [{ title: 'Study' }] },
      missingTitle: { ...emptyPage, items: [{ videoId: null }] },
      invalidVideoId: { ...emptyPage, items: [{ ...item, videoId: 42 }] },
      invalidTitle: { ...emptyPage, items: [{ ...item, title: false }] },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(false)
    expect(listPlaylistItemsOutputSchema.safeParse(data).success).toBe(false)
  })
})
