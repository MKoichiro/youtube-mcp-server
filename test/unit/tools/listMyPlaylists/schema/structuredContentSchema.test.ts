import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, it } from 'vitest'

import { listMyPlaylistsOutputSchema } from '#src/tools/listMyPlaylists/schema/structuredContentSchema'
import { caseRows } from '#test/cases/helpers'
import { listMyPlaylistsOutputSchemaSuite } from '#test/cases/unit/tools/listMyPlaylists/schema/structuredContentSchema'

const cases = listMyPlaylistsOutputSchemaSuite.cases
const validatePublicOutput = new AjvJsonSchemaValidator().getValidator(
  listMyPlaylistsOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)
const playlistId = 'PL1234567890abcdefghijklmnopqrstuv'
const emptyPage = { playlists: [], nextCursor: null }
const playlist = { playlistId, title: 'Review', itemCount: 0 }

describe('listMyPlaylistsOutputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      empty: emptyPage,
      continuation: {
        playlists: [playlist, { playlistId: null, title: 'Study', itemCount: null }],
        nextCursor: 'my-lists-page-2',
      },
      unknown: { ...emptyPage, playlists: [{ playlistId: null, title: null, itemCount: null }] },
      sameTitle: {
        ...emptyPage,
        playlists: [playlist, { ...playlist, playlistId: 'PL2', itemCount: 3 }],
      },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(true)
    expect(listMyPlaylistsOutputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      missingArray: { nextCursor: null },
      nullArray: { ...emptyPage, playlists: null },
      missingCursor: { playlists: [] },
      invalidCursor: { ...emptyPage, nextCursor: 2 },
      unknownPageKey: { ...emptyPage, extra: true },
      nullRow: { ...emptyPage, playlists: [null] },
      unknownRowKey: { ...emptyPage, playlists: [{ ...playlist, extra: true }] },
      missingId: { ...emptyPage, playlists: [{ title: 'Study', itemCount: 1 }] },
      missingTitle: { ...emptyPage, playlists: [{ playlistId, itemCount: 0 }] },
      missingCount: { ...emptyPage, playlists: [{ playlistId, title: null }] },
      invalidId: { ...emptyPage, playlists: [{ ...playlist, playlistId: 42 }] },
      invalidTitle: { ...emptyPage, playlists: [{ ...playlist, title: false }] },
      negativeCount: { ...emptyPage, playlists: [{ ...playlist, itemCount: -1 }] },
      fractionalCount: { ...emptyPage, playlists: [{ ...playlist, itemCount: 0.5 }] },
      stringCount: { ...emptyPage, playlists: [{ ...playlist, itemCount: '0' }] },
      unsafeCount: {
        ...emptyPage,
        playlists: [{ ...playlist, itemCount: Number.MAX_SAFE_INTEGER + 1 }],
      },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(false)
    expect(listMyPlaylistsOutputSchema.safeParse(data).success).toBe(false)
  })
})
