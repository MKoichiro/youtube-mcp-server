import { describe, expect, it } from 'vitest'

import { assessSubtitleAvailability } from '#src/ytDlp/subtitles/assessSubtitleAvailability'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { assessSubtitleAvailabilitySuite } from '#test/cases/unit/ytDlp/subtitles/assessSubtitleAvailability'

const cases = assessSubtitleAvailabilitySuite.cases
const id = '12345678901'
const manualVtt = { ext: 'vtt', url: 'https://www.youtube.com/api/timedtext?lang=en' }
const automaticVtt = { ext: 'vtt', url: 'https://www.youtube.com/api/timedtext?kind=asr&lang=ja' }
const automatic = { ja: [automaticVtt] }
const video = { id, live_status: 'not_live' }
const downloadable = {
  vttFormatCount: 1,
  download: { status: 'candidate', unavailableReason: null },
}

describe('assessSubtitleAvailability', () => {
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
    expect(
      assessSubtitleAvailability({ id, ...data.state, subtitles: { en: [manualVtt] } }),
    ).toStrictEqual({ status: data.status })
  })

  it.each(
    caseRows(cases.empty, {
      normal: { live_status: 'not_live', status: 'no-subtitles' },
      archived: { live_status: 'was_live', status: 'no-subtitles' },
      processing: { live_status: 'post_live', status: 'archive-processing' },
    }),
  )('$name', ({ data }) => {
    expect(
      assessSubtitleAvailability({
        id,
        live_status: data.live_status,
        subtitles: {},
        automatic_captions: {},
      }),
    ).toStrictEqual({ status: data.status })
  })

  it(caseTitle(cases.manual), () => {
    // Pass all confirmed candidates to language selection in original order even alongside unresolved entries.
    expect(
      assessSubtitleAvailability({
        ...video,
        subtitles: { pending: [], 'en-alt': [manualVtt], de: [{ ext: 'vtt' }] },
        automatic_captions: automatic,
      }),
    ).toStrictEqual({
      status: 'candidates',
      candidates: [
        {
          subtitleType: 'manual',
          tag: 'en-alt',
          language: 'en',
          ...downloadable,
          vttFormats: [manualVtt],
        },
        {
          subtitleType: 'manual',
          tag: 'de',
          language: null,
          vttFormatCount: 1,
          vttFormats: [],
          download: { status: 'unavailable', unavailableReason: 'missingDownloadUrl' },
        },
      ],
    })
  })

  it(caseTitle(cases.noManualVtt), () => {
    expect(
      assessSubtitleAvailability({
        ...video,
        subtitles: { en: [{ ext: 'srt' }] },
        automatic_captions: automatic,
      }),
    ).toStrictEqual({
      status: 'candidates',
      candidates: [
        {
          subtitleType: 'manual',
          tag: 'en',
          language: null,
          vttFormatCount: 0,
          vttFormats: [],
          download: { status: 'unavailable', unavailableReason: 'noSupportedFormat' },
        },
      ],
    })
  })

  it(caseTitle(cases.recording), () => {
    expect(
      assessSubtitleAvailability({
        id,
        live_status: 'post_live',
        subtitles: {},
        automatic_captions: { pending: [], ...automatic },
      }),
    ).toStrictEqual({
      status: 'candidates',
      candidates: [
        {
          subtitleType: 'automatic',
          tag: 'ja',
          language: 'ja',
          ...downloadable,
          vttFormats: [automaticVtt],
        },
      ],
    })
  })

  it.each(
    caseRows(cases.incompleteList, {
      manualMissing: {
        input: { automatic_captions: automatic },
        result: { status: 'missing-list', subtitleType: 'manual' },
      },
      manualUnresolved: {
        input: { subtitles: { fr: [], ja: [] }, automatic_captions: automatic },
        result: { status: 'unresolved-tags', subtitleType: 'manual', tags: ['fr', 'ja'] },
      },
      automaticMissing: {
        input: { subtitles: {} },
        result: { status: 'missing-list', subtitleType: 'automatic' },
      },
      automaticUnresolved: {
        input: { subtitles: {}, automatic_captions: { ja: [] } },
        result: { status: 'unresolved-tags', subtitleType: 'automatic', tags: ['ja'] },
      },
    }),
  )('$name', ({ data }) => {
    expect(
      assessSubtitleAvailability({ id, live_status: 'post_live', ...data.input }),
    ).toStrictEqual(data.result)
  })
})
