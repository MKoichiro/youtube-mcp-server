import { describe, expect, it } from 'vitest'

import { assessSubtitleAvailability } from '#src/ytDlp/subtitles/assessSubtitleAvailability'
import type { SubtitleCandidate } from '#src/ytDlp/subtitles/collectSubtitleCandidates'
import {
  normalizeSubtitleLanguage,
  selectSubtitleCandidate,
} from '#src/ytDlp/subtitles/selectSubtitleCandidate'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { selectSubtitleCandidateSuite } from '#test/cases/unit/ytDlp/subtitles/selectSubtitleCandidate'

const cases = selectSubtitleCandidateSuite.cases
const candidate = (language: string | null, tag: string): SubtitleCandidate => ({
  subtitleType: 'manual',
  language,
  tag,
  vttFormats: [],
})

describe('normalizeSubtitleLanguage', () => {
  it.each(
    caseRows(cases.normalizedLanguage, {
      canonical: { value: ' ZH-hant-tw ', expected: 'zh-Hant-TW' },
      missing: { value: null, expected: null },
      malformed: { value: 'en_US', expected: null },
      undetermined: { value: 'und', expected: null },
    }),
  )('$name', ({ data }) => {
    expect(normalizeSubtitleLanguage(data.value)).toBe(data.expected)
  })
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
    // 初期順・取得元タグのどちらも相手を先にして，言語の順位だけで逆転することを確かめる．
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

  it(caseTitle(cases.missingWebVtt), () => {
    const exact = candidate('en', 'en')
    const other = {
      ...candidate('ja', 'ja'),
      vttFormats: [{ ext: 'vtt', url: 'https://example.com/ja.vtt' }],
    }
    expect(selectSubtitleCandidate([other, exact], 'en')).toBe(exact)
  })

  it(caseTitle(cases.preferredGroup), () => {
    const endpoint = 'https://www.youtube.com/api/timedtext?'
    const availability = assessSubtitleAvailability({
      id: '12345678901',
      live_status: 'not_live',
      subtitles: { en: [{ ext: 'vtt', url: endpoint + 'lang=en' }] },
      automatic_captions: { ja: [{ ext: 'vtt', url: endpoint + 'kind=asr&lang=ja' }] },
    })
    expect(availability.status).toBe('candidates')
    if (availability.status === 'candidates') {
      expect(selectSubtitleCandidate(availability.candidates, 'ja')).toMatchObject({
        subtitleType: 'manual',
        language: 'en',
        tag: 'en',
      })
    }
  })

  it(caseTitle(cases.empty), () => {
    expect(() => selectSubtitleCandidate([], null)).toThrow(RangeError)
  })
})
