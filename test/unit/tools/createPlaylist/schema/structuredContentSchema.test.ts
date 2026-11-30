import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, it } from 'vitest'

import { createPlaylistOutputSchema } from '#src/tools/createPlaylist/schema/structuredContentSchema'
import { caseRows } from '#test/cases/helpers'
import { createPlaylistOutputSchemaSuite } from '#test/cases/unit/tools/createPlaylist/schema/structuredContentSchema'

const cases = createPlaylistOutputSchemaSuite.cases
const validatePublicOutput = new AjvJsonSchemaValidator().getValidator(
  createPlaylistOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)
const playlistId = 'PL_A-12'
const playlistUrl = 'https://www.youtube.com/playlist?list=PL_A-12'
const error = { code: 3303, message: 'YouTube rejected playlist creation.' }
const created = { status: 'created', playlistId, playlistUrl, error: null }
const failed = { status: 'failed', playlistId: null, playlistUrl: null, error }
const notExecuted = {
  ...failed,
  status: 'notExecuted',
  error: { code: 3210, message: 'Channel registrations changed.' },
}
const unconfirmed = {
  ...failed,
  status: 'unconfirmed',
  error: { code: 3304, message: 'Check your playlists before trying again.' },
}

describe('createPlaylistOutputSchema', () => {
  it.each(caseRows(cases.accepted, { created, failed, notExecuted, unconfirmed }))(
    '$name',
    ({ data }) => {
      expect(validatePublicOutput(data).valid).toBe(true)
      expect(createPlaylistOutputSchema.parse(data)).toStrictEqual(data)
    },
  )

  it.each(
    caseRows(cases.rejected, {
      missingStatus: { playlistId, playlistUrl, error: null },
      missingId: { status: 'created', playlistUrl, error: null },
      missingUrl: { status: 'created', playlistId, error: null },
      missingError: { status: 'created', playlistId, playlistUrl },
      unknownStatus: { ...created, status: 'added' },
      unknownKey: { ...failed, response: 'private' },
      invalidId: {
        ...created,
        playlistId: 'PL A',
        playlistUrl: 'https://www.youtube.com/playlist?list=PL A',
      },
      emptyId: {
        ...created,
        playlistId: '',
        playlistUrl: 'https://www.youtube.com/playlist?list=',
      },
      createdNullId: { ...created, playlistId: null },
      createdNullUrl: { ...created, playlistUrl: null },
      createdError: { ...created, error },
      failedId: { ...failed, playlistId },
      unconfirmedUrl: { ...unconfirmed, playlistUrl },
      notExecutedNullError: { ...notExecuted, error: null },
      missingCode: { ...failed, error: { message: error.message } },
      missingMessage: { ...failed, error: { code: error.code } },
      nonInteger: { ...failed, error: { ...error, code: 3303.5 } },
      invalidMessage: { ...failed, error: { ...error, message: 7 } },
      internalError: { ...failed, error: { ...error, cause: 'upstream body' } },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(false)
    expect(createPlaylistOutputSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.invalidUrl, {
      differentId: 'https://www.youtube.com/playlist?list=PL_other',
      extraParameter: playlistUrl + '&si=share',
      wrongOrigin: 'https://example.com/playlist?list=PL_A-12',
    }),
  )('$name', ({ data }) => {
    // Matching the URL to the ID is a cross-field rule checked by Zod.
    const result = createPlaylistOutputSchema.safeParse({ ...created, playlistUrl: data })
    expect(result.error?.issues.map((issue) => issue.path)).toContainEqual(['playlistUrl'])
  })
})
