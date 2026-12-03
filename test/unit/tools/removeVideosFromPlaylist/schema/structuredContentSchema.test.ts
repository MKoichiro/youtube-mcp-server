import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, it } from 'vitest'

import { removeVideosFromPlaylistOutputSchema } from '#src/tools/removeVideosFromPlaylist/schema/structuredContentSchema'
import { caseRows } from '#test/cases/helpers'
import { removeVideosFromPlaylistOutputSchemaSuite } from '#test/cases/unit/tools/removeVideosFromPlaylist/schema/structuredContentSchema'

const cases = removeVideosFromPlaylistOutputSchemaSuite.cases
const validatePublicOutput = new AjvJsonSchemaValidator().getValidator(
  removeVideosFromPlaylistOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)
const playlistId = 'PL_A-12'
const missingError = { code: 3306, message: 'Playlist item not found at deletion time.' }
const uncertainError = { code: 3304, message: 'Check the target playlist.' }
const channelError = { code: 3210, message: 'The selected channel changed.' }
const targetError = { code: 3305, message: 'Check playlist access.' }
const permissionError = { code: 3233, message: 'Write access was not granted.' }
const removed = { playlistItemId: 'item-A', status: 'removed', error: null }
const absent = { playlistItemId: 'item-B', status: 'notFound', error: null }
const missingAtDeletion = { playlistItemId: 'item-C', status: 'failed', error: missingError }
const unsent = { playlistItemId: 'item-D', status: 'notExecuted', error: null }
const rejected = { playlistItemId: 'item-E', status: 'failed', error: targetError }
const unconfirmed = { playlistItemId: 'item-F', status: 'unconfirmed', error: uncertainError }

/**
 * Builds a candidate result for runtime and public schema validation.
 *
 * @param items - Ordered entry results, including intentionally invalid rows.
 * @param stopReason - The candidate operation-wide error, or null for a completed removal.
 * @returns The result body to validate.
 */
const result = (items: unknown[], stopReason: unknown = null) => ({ playlistId, items, stopReason })

describe('removeVideosFromPlaylistOutputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      one: result([removed]),
      mixed: result([absent, missingAtDeletion, removed]),
      allAbsent: result([absent, { ...absent, playlistItemId: 'item-Z' }]),
      allMissingAtDeletion: result([
        missingAtDeletion,
        { ...missingAtDeletion, playlistItemId: 'item-Z' },
      ]),
      many: result(
        Array.from({ length: 51 }, (_, index) => ({
          ...removed,
          playlistItemId: `entry-${index}`,
        })),
      ),
      opaque: result([{ ...removed, playlistItemId: 'A.+/ 雪_Z' }]),
      beforeFirst: result([unsent, { ...unsent, playlistItemId: 'item-Z' }], permissionError),
      beforeNext: result([removed, unsent, absent], channelError),
      rejected: result([rejected, absent, unsent], targetError),
      finalRejected: result([removed, rejected], targetError),
      unconfirmed: result([removed, unconfirmed, unsent, absent], uncertainError),
      finalUnconfirmed: result([removed, unconfirmed], uncertainError),
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(true)
    expect(removeVideosFromPlaylistOutputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.invalidShape, {
      missingPlaylist: { items: [removed], stopReason: null },
      playlistUrl: {
        ...result([removed]),
        playlistId: 'https://www.youtube.com/playlist?list=PLstudy',
      },
      missingItems: { playlistId, stopReason: null },
      empty: result([]),
      missingReason: { playlistId, items: [removed] },
      missingId: result([{ status: 'removed', error: null }]),
      missingStatus: result([{ playlistItemId: 'item-A', error: null }]),
      missingError: result([{ playlistItemId: 'item-A', status: 'removed' }]),
      emptyId: result([{ ...removed, playlistItemId: '' }]),
      invalidId: result([{ ...removed, playlistItemId: 'item-A,item-B' }]),
      unknownStatus: result([{ ...removed, status: 'added' }]),
      removedError: result([{ ...removed, error: targetError }]),
      absentError: result([{ ...absent, error: missingError }]),
      unsentError: result([{ ...unsent, error: channelError }], channelError),
      failedWithoutError: result([{ ...rejected, error: null }], targetError),
      unknownWithoutError: result([{ ...unconfirmed, error: null }], uncertainError),
      fractionalCode: result(
        [{ ...rejected, error: { ...targetError, code: 3305.5 } }],
        targetError,
      ),
      missingMessage: result([unsent], { code: 3210 }),
      extraRoot: {
        ...result([removed]),
        playlistUrl: 'https://www.youtube.com/playlist?list=PLstudy',
      },
      extraRow: result([{ ...missingAtDeletion, scope: 'item' }]),
      extraError: result([{ ...missingAtDeletion, error: { ...missingError, cause: 'private' } }]),
      extraReason: result([unsent], { ...channelError, name: 'private' }),
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(false)
    expect(removeVideosFromPlaylistOutputSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.inconsistent, {
      duplicate: result([
        removed,
        absent,
        { ...missingAtDeletion, playlistItemId: removed.playlistItemId },
      ]),
      noStopRow: result([removed, absent], channelError),
      unsentNoReason: result([unsent]),
      uncertainNoReason: result([unconfirmed]),
      rejectionNoReason: result([rejected]),
      localStop: result([unsent], missingError),
      uncertainCodeOnUnsent: result([unsent], uncertainError),
      uncertainCodeOnFailure: result([{ ...rejected, error: uncertainError }], uncertainError),
      incorrectUncertainty: result([{ ...unconfirmed, error: targetError }], targetError),
      differentCode: result([rejected], { ...targetError, code: 3210 }),
      differentMessage: result([unconfirmed], { ...uncertainError, message: 'Different message.' }),
      removedAfterStop: result([rejected, absent, removed], targetError),
      failedAfterStop: result([unsent, missingAtDeletion], channelError),
      uncertainAfterStop: result(
        [unconfirmed, { ...unconfirmed, playlistItemId: 'item-Z' }],
        uncertainError,
      ),
    }),
  )('$name', ({ data }) => {
    expect(removeVideosFromPlaylistOutputSchema.safeParse(data).success).toBe(false)
  })
})
