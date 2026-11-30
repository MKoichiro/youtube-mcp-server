import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { describe, expect, it } from 'vitest'

import { addVideosToPlaylistOutputSchema } from '#src/tools/addVideosToPlaylist/schema/structuredContentSchema'
import { caseRows } from '#test/cases/helpers'
import { addVideosToPlaylistOutputSchemaSuite } from '#test/cases/unit/tools/addVideosToPlaylist/schema/structuredContentSchema'

const cases = addVideosToPlaylistOutputSchemaSuite.cases
const validatePublicOutput = new AjvJsonSchemaValidator().getValidator(
  addVideosToPlaylistOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)
const playlistId = 'PL_A-12'
const playlistUrl = 'https://www.youtube.com/playlist?list=PL_A-12'
const input = '01234567890'
const videoError = { code: 2001, message: 'Invalid video reference.' }
const targetError = { code: 3302, message: 'Check the playlist.' }
const channelError = { code: 3210, message: 'The selected channel changed.' }
const uncertainError = { code: 3304, message: 'Check the target playlist.' }
const added = { input, status: 'added', playlistItemId: 'item-A', error: null }
const videoFailed = {
  input: ' invalid ',
  status: 'failed',
  playlistItemId: null,
  error: videoError,
}
const targetFailed = { input, status: 'failed', playlistItemId: null, error: targetError }
const unconfirmed = { input, status: 'unconfirmed', playlistItemId: null, error: uncertainError }
const notExecuted = { input, status: 'notExecuted', playlistItemId: null, error: null }
const complete = { playlistId, playlistUrl, items: [added], stopReason: null }

describe('addVideosToPlaylistOutputSchema', () => {
  it.each(
    caseRows(cases.accepted, {
      added: complete,
      ten: {
        ...complete,
        items: Array.from({ length: 10 }, (_, i) => ({ ...added, playlistItemId: `item-${i}` })),
      },
      mixed: { ...complete, items: [added, videoFailed, { ...added, playlistItemId: 'item-B' }] },
      allFailed: { ...complete, items: [videoFailed, videoFailed] },
      finalRejected: { ...complete, items: [added, targetFailed], stopReason: targetError },
      rejectedBeforeEnd: {
        ...complete,
        items: [targetFailed, notExecuted],
        stopReason: targetError,
      },
      unconfirmed: {
        ...complete,
        items: [added, unconfirmed, notExecuted, notExecuted],
        stopReason: uncertainError,
      },
      finalUnconfirmed: { ...complete, items: [unconfirmed], stopReason: uncertainError },
      beforeFirst: { ...complete, items: [notExecuted, notExecuted], stopReason: targetError },
      beforeNext: { ...complete, items: [videoFailed, notExecuted], stopReason: channelError },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(true)
    expect(addVideosToPlaylistOutputSchema.parse(data)).toStrictEqual(data)
  })

  it.each(
    caseRows(cases.invalidShape, {
      missingPlaylistId: { playlistUrl, items: [added], stopReason: null },
      missingUrl: { playlistId, items: [added], stopReason: null },
      invalidPlaylistId: {
        ...complete,
        playlistId: 'PL A',
        playlistUrl: 'https://www.youtube.com/playlist?list=PL A',
      },
      missingItems: { playlistId, playlistUrl, stopReason: null },
      missingReason: { playlistId, playlistUrl, items: [added] },
      empty: { ...complete, items: [] },
      eleven: { ...complete, items: Array.from({ length: 11 }, () => added) },
      unknownStatus: { ...complete, items: [{ ...added, status: 'created' }] },
      missingInput: {
        ...complete,
        items: [{ status: 'added', playlistItemId: 'item-A', error: null }],
      },
      missingItemId: {
        ...complete,
        items: [{ status: 'notExecuted', input, error: null }],
        stopReason: channelError,
      },
      missingItemError: {
        ...complete,
        items: [{ status: 'added', input, playlistItemId: 'item-A' }],
      },
      noStatus: { ...complete, items: [{ input, playlistItemId: 'item-A', error: null }] },
      emptyItemId: { ...complete, items: [{ ...added, playlistItemId: '' }] },
      addedError: { ...complete, items: [{ ...added, error: targetError }] },
      failedId: { ...complete, items: [{ ...videoFailed, playlistItemId: 'item-A' }] },
      failedNoError: { ...complete, items: [{ ...videoFailed, error: null }] },
      unconfirmedId: {
        ...complete,
        items: [{ ...unconfirmed, playlistItemId: 'item-A' }],
        stopReason: uncertainError,
      },
      unconfirmedNoError: {
        ...complete,
        items: [{ ...unconfirmed, error: null }],
        stopReason: uncertainError,
      },
      unsentError: {
        ...complete,
        items: [{ ...notExecuted, error: channelError }],
        stopReason: channelError,
      },
      unsentId: {
        ...complete,
        items: [{ ...notExecuted, playlistItemId: 'item-A' }],
        stopReason: channelError,
      },
      internalRoot: { ...complete, response: 'private' },
      internalItem: { ...complete, items: [{ ...videoFailed, scope: 'video' }] },
      internalError: {
        ...complete,
        items: [{ ...videoFailed, error: { ...videoError, cause: 'private' } }],
      },
      internalReason: {
        ...complete,
        items: [notExecuted],
        stopReason: { ...channelError, name: 'private' },
      },
      missingErrorCode: {
        ...complete,
        items: [{ ...videoFailed, error: { message: videoError.message } }],
      },
      missingErrorMessage: { ...complete, items: [notExecuted], stopReason: { code: 3210 } },
      fractionalCode: {
        ...complete,
        items: [{ ...videoFailed, error: { ...videoError, code: 3301.5 } }],
      },
    }),
  )('$name', ({ data }) => {
    expect(validatePublicOutput(data).valid).toBe(false)
    expect(addVideosToPlaylistOutputSchema.safeParse(data).success).toBe(false)
  })

  it.each(
    caseRows(cases.inconsistent, {
      differentPlaylist: {
        ...complete,
        playlistUrl: 'https://www.youtube.com/playlist?list=PLother',
      },
      extraUrlParameter: { ...complete, playlistUrl: playlistUrl + '&si=share' },
      missingUncertainReason: { ...complete, items: [unconfirmed] },
      missingUnsentReason: { ...complete, items: [notExecuted] },
      afterUnsent: { ...complete, items: [notExecuted, added], stopReason: channelError },
      afterUnconfirmed: {
        ...complete,
        items: [unconfirmed, videoFailed],
        stopReason: uncertainError,
      },
      twiceUnconfirmed: {
        ...complete,
        items: [unconfirmed, unconfirmed],
        stopReason: uncertainError,
      },
      addedLast: { ...complete, stopReason: channelError },
      wrongCode: { ...complete, items: [targetFailed], stopReason: { ...targetError, code: 3301 } },
      wrongMessage: {
        ...complete,
        items: [unconfirmed],
        stopReason: { ...uncertainError, message: 'Different message.' },
      },
    }),
  )('$name', ({ data }) => {
    expect(addVideosToPlaylistOutputSchema.safeParse(data).success).toBe(false)
  })
})
