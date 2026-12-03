import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, it } from 'vitest'

import { deletePlaylistOutputSchema } from '#src/tools/deletePlaylist/schema/structuredContentSchema'
import { caseRows } from '#test/cases/helpers'
import { deletePlaylistOutputSchemaSuite } from '#test/cases/unit/tools/deletePlaylist/schema/structuredContentSchema'

const cases = deletePlaylistOutputSchemaSuite.cases
const validatePublicOutput = new AjvJsonSchemaValidator().getValidator(
  deletePlaylistOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)
const playlistId = 'PL_A-12'
const missing = {
  code: 3305,
  message: 'YouTube could not find the playlist when deletion was requested.',
}
const deleted = { playlistId, status: 'deleted', error: null }
const notExecuted = {
  playlistId,
  status: 'notExecuted',
  error: { code: 3305, message: 'The target was absent from the owned playlists.' },
}
const failed = { playlistId, status: 'failed', error: missing }
const unconfirmed = {
  playlistId,
  status: 'unconfirmed',
  error: { code: 3304, message: 'Check the target playlist before trying again.' },
}

describe('deletePlaylistOutputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      deleted,
      notExecuted,
      failed,
      unconfirmed,
      denied: { ...notExecuted, error: { code: 3233, message: 'Write access required.' } },
      quota: { ...failed, error: { code: 3007, message: 'Quota exceeded.' } },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(true)
    expect(deletePlaylistOutputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      missingId: { status: 'failed', error: missing },
      missingStatus: { playlistId, error: null },
      missingError: { playlistId, status: 'deleted' },
      nullId: { ...failed, playlistId: null },
      emptyId: { ...deleted, playlistId: '' },
      url: { ...notExecuted, playlistId: 'https://www.youtube.com/playlist?list=PLstudy' },
      unknownStatus: { ...deleted, status: 'updated' },
      extraKey: { ...deleted, playlistUrl: 'https://www.youtube.com/playlist?list=PLstudy' },
      deletedError: { ...deleted, error: missing },
      notExecutedNull: { ...notExecuted, error: null },
      failedNull: { ...failed, error: null },
      unconfirmedNull: { ...unconfirmed, error: null },
      failedUnconfirmedCode: { ...failed, error: unconfirmed.error },
      notExecutedUnconfirmedCode: { ...notExecuted, error: unconfirmed.error },
      unconfirmedRejectionCode: { ...unconfirmed, error: missing },
      missingCode: { ...failed, error: { message: missing.message } },
      missingMessage: { ...failed, error: { code: missing.code } },
      fractionalCode: { ...failed, error: { ...missing, code: 3305.5 } },
      stringCode: { ...failed, error: { ...missing, code: '3305' } },
      invalidMessage: { ...unconfirmed, error: { ...unconfirmed.error, message: null } },
      internalError: { ...failed, error: { ...missing, cause: 'response body' } },
      unconfirmedExtraKey: { ...unconfirmed, retry: true },
      notExecutedExtraKey: { ...notExecuted, owner: 'channel-A' },
      unconfirmedInternalError: {
        ...unconfirmed,
        error: { ...unconfirmed.error, cause: 'timeout' },
      },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(false)
    expect(deletePlaylistOutputSchema.safeParse(data).success).toBe(false)
  })
})
