import { describe, expect, it } from 'vitest'

import type { SubtitleCandidate } from '#src/ytDlp/subtitles/collectSubtitleCandidates'
import { selectSubtitleCandidate } from '#src/ytDlp/subtitles/selectSubtitleCandidate'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { selectSubtitleCandidateSuite } from '#test/cases/unit/ytDlp/subtitles/selectSubtitleCandidate'

const cases = selectSubtitleCandidateSuite.cases

/**
 * Create a manual subtitle candidate for language ranking.
 *
 * @param language - Normalized language or null for an unknown language.
 * @param tag - Source language tag identifying the candidate.
 * @returns A downloadable track eligible for comparison.
 */
const candidate = (language: string | null, tag: string): SubtitleCandidate => ({
  subtitleType: 'manual',
  language,
  tag,
  vttFormatCount: 1,
  vttFormats: [{ ext: 'vtt', url: 'https://example.com/track.vtt' }],
  download: { status: 'candidate', unavailableReason: null },
})

describe('selectSubtitleCandidate', () => {
  it.each(
    caseRows(cases.ranking, {
      exact: { audio: ' en-us ', winner: ' en-US ', other: 'en-GB' },
      primary: { audio: 'zh-Hant-TW', winner: 'zh-Hans-CN', other: 'af' },
      known: { audio: 'fr', winner: 'ja', other: null },
      invalidSubtitle: { audio: 'fr', winner: 'ja', other: 'not_a_locale' },
      noAudio: { audio: null, winner: 'de', other: 'ja' },
      invalidAudio: { audio: 'not_a_locale', winner: 'de', other: 'ja' },
      basicTie: { audio: 'en', winner: 'en-CA', other: 'en-US' },
    }),
  )('$name', ({ data }) => {
    const winner = candidate(data.winner, 'z')
    const other = candidate(data.other, 'a')
    // Give the competing candidate the earlier position and source tag to isolate language ranking.
    const inputs = Object.freeze([other, winner])
    expect(selectSubtitleCandidate(inputs, data.audio)).toBe(winner)
    expect(winner.language).toBe(data.winner)
  })

  it(caseTitle(cases.providerTag), () => {
    const late = candidate('EN-us', 'z')
    const early = candidate('en-US', 'A')
    expect(selectSubtitleCandidate([late, early], 'en-US')).toBe(early)
  })

  it(caseTitle(cases.unknown), () => {
    const later = candidate(null, 'en')
    const earlier = candidate('bad_language', 'aa')
    expect(selectSubtitleCandidate([later, earlier], 'en')).toBe(earlier)
  })

  it(caseTitle(cases.sourceOrder), () => {
    const first = {
      ...candidate('en-US', 'en'),
      vttFormats: [{ ext: 'vtt', url: 'https://example.com/first.vtt' }],
    }
    const second = {
      ...candidate('en-us', 'en'),
      vttFormats: [{ ext: 'vtt', url: 'https://example.com/second.vtt' }],
    }
    expect(selectSubtitleCandidate([first, second], null)).toBe(first)
    expect(selectSubtitleCandidate([second, first], null)).toBe(second)
  })

  it(caseTitle(cases.empty), () => {
    expect(() => selectSubtitleCandidate([], null)).toThrow(RangeError)
  })
})
