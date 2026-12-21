import { describe, expect, it } from 'vitest'

import { checkSubtitleStream } from '#src/ytDlp/subtitles/checkSubtitleStream'
import { caseRows } from '#test/cases/helpers'
import { checkSubtitleStreamSuite } from '#test/cases/unit/ytDlp/subtitles/checkSubtitleStream'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = checkSubtitleStreamSuite.cases
const id = '12345678901'

describe('checkSubtitleStream', () => {
  it.each(
    caseRows(cases.liveState, {
      live: { state: { live_status: 'is_live', is_live: true }, status: 'live' },
      flagOnly: { state: { is_live: true }, status: 'live' },
      statusOnly: { state: { live_status: 'is_live' }, status: 'live' },
      upcoming: { state: { live_status: 'is_upcoming', is_live: false }, status: 'upcoming' },
      conflictingLive: {
        state: { live_status: 'is_live', is_live: false },
        status: 'unknown-live-status',
      },
      conflictingArchive: {
        state: { live_status: 'was_live', is_live: true },
        status: 'unknown-live-status',
      },
      missing: { state: { is_live: false }, status: 'unknown-live-status' },
      unrecognized: { state: { live_status: 'other' }, status: 'unknown-live-status' },
    }),
  )('$name', ({ data }) => {
    const error = expectFailureResult(
      checkSubtitleStream({ id, ...data.state, subtitles: { en: [{ ext: 'vtt' }] } }),
    )
    if (data.status === 'unknown-live-status') {
      expect(error.code).toBe(3104)
      expect(error.params).toStrictEqual({})
    } else {
      expect(error.code).toBe(3105)
      expect(error.params).toStrictEqual({ state: data.status })
    }
  })

  it.each(
    caseRows(cases.supported, {
      normal: 'not_live',
      archived: 'was_live',
      processing: 'post_live',
    }),
  )('$name', ({ data }) => {
    expect(
      checkSubtitleStream({ id, live_status: data, subtitles: {}, automatic_captions: {} }),
    ).toStrictEqual({ ok: true, data: undefined })
  })
})
