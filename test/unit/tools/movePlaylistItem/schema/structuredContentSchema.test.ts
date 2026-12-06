import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, expectTypeOf, it } from 'vitest'

import {
  movePlaylistItemOutputSchema,
  type MovePlaylistItemResult,
} from '#src/tools/movePlaylistItem/schema/structuredContentSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { movePlaylistItemOutputSchemaSuite } from '#test/cases/unit/tools/movePlaylistItem/schema/structuredContentSchema'

const cases = movePlaylistItemOutputSchemaSuite.cases
const validatePublicOutput = new AjvJsonSchemaValidator().getValidator(
  movePlaylistItemOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)
const playlistId = 'PLstudy'
const playlistItemId = 'item-B'
const target = { playlistId, playlistItemId }
const moved = { ...target, status: 'moved', playlistPosition: 1, error: null }
const notExecuted = {
  ...target,
  status: 'notExecuted',
  error: { code: 3305, message: 'Playlist unavailable.' },
}
const outOfRange = { code: 3311, message: 'Choose a position from 1 through 5.' }
const failed = {
  ...target,
  status: 'failed',
  error: { code: 3310, message: 'Manual ordering required.' },
}
const unconfirmed = {
  ...target,
  status: 'unconfirmed',
  error: { code: 3304, message: 'Check the current position of this entry.' },
}

describe('movePlaylistItemOutputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      first: moved,
      opaqueId: { ...moved, playlistItemId: 'A +/雪\nZ' },
      lastSafe: { ...moved, playlistPosition: Number.MAX_SAFE_INTEGER },
      notExecuted,
      outOfRange: { ...notExecuted, error: outOfRange },
      failed,
      quota: { ...failed, error: { code: 3007, message: 'Quota exceeded.' } },
      unconfirmed,
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(true)
    expect(movePlaylistItemOutputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.rejected, {
      missingPlaylist: { playlistItemId, status: 'failed', error: failed.error },
      playlistUrl: { ...moved, playlistId: 'https://www.youtube.com/playlist?list=PLstudy' },
      missingItem: { playlistId, status: 'failed', error: failed.error },
      emptyItem: { ...moved, playlistItemId: '' },
      joinedItems: { ...moved, playlistItemId: 'item-A,item-B' },
      paddedItem: { ...moved, playlistItemId: ' item-B ' },
      missingStatus: { ...target, error: failed.error },
      unknownStatus: { ...failed, status: 'removed' },
      missingError: { ...target, status: 'moved', playlistPosition: 1 },
      privateField: { ...failed, videoId: 'abcdef12345' },
      movedError: { ...moved, error: failed.error },
      missingPosition: { ...target, status: 'moved', error: null },
      zero: { ...moved, playlistPosition: 0 },
      fraction: { ...moved, playlistPosition: 1.5 },
      unsafe: { ...moved, playlistPosition: Number.MAX_SAFE_INTEGER + 1 },
      stringPosition: { ...moved, playlistPosition: '1' },
      nullPosition: { ...moved, playlistPosition: null },
      notExecutedPosition: { ...notExecuted, playlistPosition: 1 },
      failedPosition: { ...failed, playlistPosition: 1 },
      unconfirmedPosition: { ...unconfirmed, playlistPosition: 2 },
      unconfirmedNullPosition: { ...unconfirmed, playlistPosition: null },
      notExecutedNull: { ...notExecuted, error: null },
      failedNull: { ...failed, error: null },
      unconfirmedNull: { ...unconfirmed, error: null },
      notExecutedUnknown: { ...notExecuted, error: unconfirmed.error },
      notExecutedRejected: { ...notExecuted, error: failed.error },
      failedTarget: { ...failed, error: outOfRange },
      failedUnknown: { ...failed, error: unconfirmed.error },
      unconfirmedRejected: { ...unconfirmed, error: failed.error },
      missingCode: { ...notExecuted, error: { message: notExecuted.error.message } },
      missingMessage: { ...failed, error: { code: failed.error.code } },
      fractionalCode: { ...failed, error: { ...failed.error, code: 3310.5 } },
      invalidMessage: { ...unconfirmed, error: { ...unconfirmed.error, message: null } },
      privateErrorField: { ...failed, error: { ...failed.error, cause: 'response body' } },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(false)
    expect(movePlaylistItemOutputSchema.safeParse(data).success).toBe(false)
  })

  it(caseTitle(cases.parsedType), () => {
    type Target = { playlistId: string; playlistItemId: string }
    type PublicError = { code: number; message: string }
    type Expected = Target &
      (
        | { status: 'moved'; playlistPosition: number; error: null }
        | { status: 'notExecuted'; error: PublicError }
        | { status: 'failed'; error: PublicError }
        | { status: 'unconfirmed'; error: { code: 3304; message: string } }
      )
    expectTypeOf<MovePlaylistItemResult>().toExtend<Expected>()
    expectTypeOf<Expected>().toExtend<MovePlaylistItemResult>()
    expectTypeOf<
      Extract<MovePlaylistItemResult, { status: 'notExecuted' | 'failed' | 'unconfirmed' }>
    >().not.toHaveProperty('playlistPosition')
  })
})
