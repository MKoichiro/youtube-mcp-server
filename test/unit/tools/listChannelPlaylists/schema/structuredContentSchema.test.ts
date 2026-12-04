import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, it } from 'vitest'

import { listChannelPlaylistsOutputSchema } from '#src/tools/listChannelPlaylists/schema/structuredContentSchema'
import { caseRows } from '#test/cases/helpers'
import { listChannelPlaylistsOutputSchemaSuite } from '#test/cases/unit/tools/listChannelPlaylists/schema/structuredContentSchema'

const cases = listChannelPlaylistsOutputSchemaSuite.cases
const validatePublicOutput = new AjvJsonSchemaValidator().getValidator(
  listChannelPlaylistsOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)
const channelId = 'UCabcdefghijklmnopqrstuv'
const emptyPage = { channelId, playlists: [], nextCursor: null }
const nextCursor = 'channel-playlists-page-2'
const playlistId = 'PL-study_1'
const playlist = { playlistId, title: 'Study', itemCount: 0 }

describe('listChannelPlaylistsOutputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      emptyFinal: emptyPage,
      emptyContinuation: { ...emptyPage, nextCursor },
      publicPlaylists: {
        channelId,
        playlists: [
          playlist,
          { playlistId: null, title: 'Study', itemCount: 7 },
          { playlistId: 'PL2', title: '', itemCount: null },
          { playlistId: 'PL3', title: null, itemCount: 2 },
        ],
        nextCursor,
      },
      unknownFields: {
        ...emptyPage,
        playlists: [{ playlistId: null, title: null, itemCount: null }],
      },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(true)
    expect(listChannelPlaylistsOutputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      missingChannelId: { playlists: [], nextCursor: null },
      nullChannelId: { ...emptyPage, channelId: null },
      wrongChannelPrefix: { ...emptyPage, channelId: 'PLabcdefghijklmnopqrstuv' },
      shortChannelId: { ...emptyPage, channelId: channelId.slice(0, -1) },
      invalidChannelCharacter: { ...emptyPage, channelId: 'UCabcdefghijklmnopqrstu/' },
      missingPlaylists: { channelId, nextCursor: null },
      nullPlaylists: { ...emptyPage, playlists: null },
      missingCursor: { channelId, playlists: [] },
      emptyCursor: { ...emptyPage, nextCursor: '' },
      numericCursor: { ...emptyPage, nextCursor: 1 },
      extraPageKey: { ...emptyPage, nextPageToken: 'raw-token' },
      nullRow: { ...emptyPage, playlists: [null] },
      extraRowKey: { ...emptyPage, playlists: [{ ...playlist, privacyStatus: 'public' }] },
      missingId: { ...emptyPage, playlists: [{ title: 'Study', itemCount: 0 }] },
      missingTitle: { ...emptyPage, playlists: [{ playlistId, itemCount: 0 }] },
      missingCount: { ...emptyPage, playlists: [{ playlistId, title: 'Study' }] },
      emptyPlaylistId: { ...emptyPage, playlists: [{ ...playlist, playlistId: '' }] },
      invalidPlaylistCharacter: { ...emptyPage, playlists: [{ ...playlist, playlistId: 'PL/1' }] },
      numericPlaylistId: { ...emptyPage, playlists: [{ ...playlist, playlistId: 42 }] },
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
    expect(listChannelPlaylistsOutputSchema.safeParse(data).success).toBe(false)
  })
})
