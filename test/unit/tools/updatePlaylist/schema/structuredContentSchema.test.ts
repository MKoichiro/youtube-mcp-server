import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, it } from 'vitest'

import { updatePlaylistOutputSchema } from '#src/tools/updatePlaylist/schema/structuredContentSchema'
import { caseRows } from '#test/cases/helpers'
import { updatePlaylistOutputSchemaSuite } from '#test/cases/unit/tools/updatePlaylist/schema/structuredContentSchema'

const cases = updatePlaylistOutputSchemaSuite.cases
const validatePublicOutput = new AjvJsonSchemaValidator().getValidator(
  updatePlaylistOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)
const playlistId = 'PL_A-12'
const conflict = { code: 3308, message: 'The playlist changed before this update.' }
const updated = { playlistId, status: 'updated', error: null }
const notExecuted = {
  playlistId,
  status: 'notExecuted',
  error: { code: 3305, message: 'The current settings were unavailable.' },
}
const failed = { playlistId, status: 'failed', error: conflict }
const unconfirmed = {
  playlistId,
  status: 'unconfirmed',
  error: { code: 3304, message: 'Check the target playlist before trying again.' },
}

describe('updatePlaylistOutputSchema', () => {
  it.each(caseRows(cases.accepted, { updated, notExecuted, failed, unconfirmed }))(
    '$name',
    ({ data }) => {
      expect(validatePublicOutput(data).valid).toBe(true)
      expect(updatePlaylistOutputSchema.parse(data)).toStrictEqual(data)
    },
  )

  it.each(
    caseRows(cases.rejected, {
      missingId: { status: 'failed', error: conflict },
      missingStatus: { playlistId, error: null },
      missingError: { playlistId, status: 'updated' },
      nullId: { ...failed, playlistId: null },
      emptyId: { ...updated, playlistId: '' },
      url: { ...notExecuted, playlistId: 'https://www.youtube.com/playlist?list=PLstudy' },
      unknownStatus: { ...updated, status: 'deleted' },
      extraKey: { ...updated, playlistUrl: 'https://www.youtube.com/playlist?list=PLstudy' },
      updatedError: { ...updated, error: conflict },
      notExecutedNull: { ...notExecuted, error: null },
      failedNull: { ...failed, error: null },
      unconfirmedNull: { ...unconfirmed, error: null },
      failedUnconfirmedCode: { ...failed, error: unconfirmed.error },
      notExecutedUnconfirmedCode: { ...notExecuted, error: unconfirmed.error },
      unconfirmedRejectionCode: { ...unconfirmed, error: conflict },
      missingCode: { ...failed, error: { message: conflict.message } },
      missingMessage: { ...failed, error: { code: conflict.code } },
      fractionalCode: { ...failed, error: { ...conflict, code: 3308.5 } },
      invalidMessage: { ...unconfirmed, error: { ...unconfirmed.error, message: null } },
      internalError: { ...failed, error: { ...conflict, cause: 'response body' } },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(false)
    expect(updatePlaylistOutputSchema.safeParse(data).success).toBe(false)
  })
})
