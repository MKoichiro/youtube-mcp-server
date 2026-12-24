import { assert, describe, expect, it } from 'vitest'

import { decideSubtitleSelection } from '#src/tools/getVideoTranscript/decideSubtitleSelection'
import { subtitlePreferencesSchema } from '#src/tools/getVideoTranscript/schema/subtitlePreferencesSchema'
import { selectSubtitleCandidate } from '#src/ytDlp/subtitles/selectSubtitleCandidate'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { decideSubtitleSelectionSuite } from '#test/cases/unit/tools/getVideoTranscript/decideSubtitleSelection'
import { frenchAndEnglishSubtitles } from '#test/fixtures/subtitleInfo'
import { createSubtitleInventory as inventory } from '#test/fixtures/subtitleInventory'

const cases = decideSubtitleSelectionSuite.cases
const { id, subtitles: unsupported, automatic_captions: automatic } = frenchAndEnglishSubtitles
const endpoint = 'https://www.youtube.com/api/timedtext?lang='
const ja = [{ ext: 'vtt', url: endpoint + 'ja' }]
const en = [{ ext: 'vtt', url: endpoint + 'en' }]
const uk = [{ ext: 'vtt', url: endpoint + 'en-GB' }]
const us = [{ ext: 'vtt', url: endpoint + 'en-US' }]
const unknown = [{ ext: 'vtt', url: 'https://example.com/captions' }]
const both = { id, live_status: 'not_live', subtitles: { ja }, automatic_captions: automatic }
const empty = { ...both, subtitles: {}, automatic_captions: {} }
const languages = ['en', 'ja']

describe('decideSubtitleSelection', () => {
  it.each(
    caseRows(cases.emptyDefault, {
      normal: { live_status: 'not_live', status: 'no-subtitles' },
      archived: { live_status: 'was_live', status: 'no-subtitles' },
      processing: { live_status: 'post_live', status: 'archive-processing' },
    }),
  )('$name', ({ data }) => {
    expect(
      decideSubtitleSelection(inventory({ ...empty, live_status: data.live_status }), {}),
    ).toStrictEqual({ status: data.status })
  })

  it(caseTitle(cases.manual), () => {
    const listed = inventory({
      ...both,
      subtitles: { pending: [], 'en-alt': en, de: [{ ext: 'vtt' }] },
    })
    expect(decideSubtitleSelection(listed, {})).toStrictEqual({
      status: 'unresolved-tags',
      subtitleType: 'manual',
    })
  })

  it(caseTitle(cases.noManualVtt), () => {
    const listed = inventory({ ...both, subtitles: { en: [{ ext: 'srt' }] } })
    const result = decideSubtitleSelection(listed, {})
    assert(result.status === 'candidates')
    expect(result.candidates.map(({ subtitleType }) => subtitleType)).toEqual([
      'automatic',
      'automatic',
    ])
  })

  it(caseTitle(cases.recording), () => {
    const listed = inventory({ ...both, live_status: 'post_live', subtitles: {} })
    const result = decideSubtitleSelection(listed, {})
    assert(result.status === 'candidates')
    expect(result.candidates.map(({ tag }) => tag)).toEqual(['en-orig', 'en'])
  })

  it.each(
    caseRows(cases.incompleteList, {
      manualMissing: {
        input: { automatic_captions: automatic },
        result: { status: 'missing-list', subtitleType: 'manual' },
      },
      manualUnresolved: {
        input: { subtitles: { fr: [], ja: [] }, automatic_captions: automatic },
        result: { status: 'unresolved-tags', subtitleType: 'manual' },
      },
      automaticMissing: {
        input: { subtitles: {} },
        result: { status: 'missing-list', subtitleType: 'automatic' },
      },
      automaticUnresolved: {
        input: { subtitles: {}, automatic_captions: { ja: [] } },
        result: { status: 'unresolved-tags', subtitleType: 'automatic' },
      },
    }),
  )('$name', ({ data }) => {
    expect(
      decideSubtitleSelection(inventory({ id, live_status: 'post_live', ...data.input }), {}),
    ).toStrictEqual(data.result)
  })

  it(caseTitle(cases.missingWebVtt), () => {
    const listed = inventory({
      ...empty,
      subtitles: { en: [{ ext: 'srt', url: endpoint + 'en' }], ja },
    })
    const result = decideSubtitleSelection(listed, {}, 'en')
    assert(result.status === 'candidates')
    expect(result.candidates.map(({ tag }) => tag)).toEqual(['ja'])
    expect(selectSubtitleCandidate(result.candidates, result.audioLanguage).tag).toBe('ja')
  })

  it(caseTitle(cases.preferredGroup), () => {
    const result = decideSubtitleSelection(inventory(both), {}, 'en')
    assert(result.status === 'candidates')
    expect(selectSubtitleCandidate(result.candidates, result.audioLanguage)).toMatchObject({
      subtitleType: 'manual',
      language: 'ja',
      tag: 'ja',
    })
  })

  it.each(
    caseRows(cases.priority, {
      requested: { info: both, preferences: { languages }, tags: ['en-orig', 'en'] },
      manual: { info: both, preferences: { languages, subtitleType: 'manual' }, tags: ['ja'] },
      automatic: {
        info: both,
        preferences: { subtitleType: 'automatic' },
        tags: ['en-orig', 'en'],
      },
      defaults: { info: both, preferences: {}, tags: ['ja'] },
      both: {
        info: { ...both, subtitles: { ja, english: en } },
        preferences: { languages },
        tags: ['english'],
      },
      unavailable: { info: frenchAndEnglishSubtitles, preferences: {}, tags: ['en-orig', 'en'] },
      fallback: {
        info: frenchAndEnglishSubtitles,
        preferences: { languages: ['fr', 'en'] },
        tags: ['en-orig', 'en'],
      },
    }),
  )('$name', ({ data }) => {
    const result = decideSubtitleSelection(
      inventory(data.info),
      subtitlePreferencesSchema.parse(data.preferences),
    )
    assert(result.status === 'candidates')
    expect(result.candidates.map(({ tag }) => tag)).toStrictEqual(data.tags)
    expect(result.audioLanguage).toBeNull()
  })

  it.each(
    caseRows(cases.incomplete, {
      higher: {
        listed: inventory({ id, subtitles: { ja } }),
        preferences: { languages },
        expected: { status: 'missing-list', subtitleType: 'automatic' },
      },
      manual: {
        listed: inventory({ ...both, subtitles: { pending: [] } }),
        preferences: { languages: ['en'] },
        expected: { status: 'unresolved-tags', subtitleType: 'manual' },
      },
      same: {
        listed: inventory({ ...both, subtitles: { en, pending: [] } }),
        preferences: { languages },
        expected: { status: 'unresolved-tags', subtitleType: 'manual' },
      },
      noMatch: {
        listed: inventory({ ...both, subtitles: {} }, 'automatic'),
        preferences: { subtitleType: 'manual' },
        expected: { status: 'incomplete-list' },
      },
      first: {
        listed: inventory({ id, subtitles: { pending: [] } }),
        preferences: { subtitleType: 'automatic' },
        expected: { status: 'missing-list', subtitleType: 'automatic' },
      },
      unknown: {
        listed: inventory(both, 'unknown'),
        preferences: {},
        expected: { status: 'incomplete-list' },
      },
    }),
  )('$name', ({ data }) => {
    const result = decideSubtitleSelection(
      data.listed,
      subtitlePreferencesSchema.parse(data.preferences),
    )
    expect(result).toStrictEqual(data.expected)
  })

  it.each(
    caseRows(cases.sufficient, {
      lower: {
        listed: inventory({ id, subtitles: { en } }),
        preferences: { languages },
        tags: ['en'],
      },
      outside: {
        listed: inventory(both, 'manual'),
        preferences: { subtitleType: 'automatic' },
        tags: ['en-orig', 'en'],
      },
    }),
  )('$name', ({ data }) => {
    const result = decideSubtitleSelection(
      data.listed,
      subtitlePreferencesSchema.parse(data.preferences),
    )
    assert(result.status === 'candidates')
    expect(result.candidates.map(({ tag }) => tag)).toStrictEqual(data.tags)
  })

  it.each(
    caseRows(cases.noMatch, {
      kind: { info: both, preferences: { languages: ['en'], subtitleType: 'manual' } },
      unavailable: { info: frenchAndEnglishSubtitles, preferences: { languages: ['fr'] } },
      all: { info: { ...empty, subtitles: unsupported }, preferences: {} },
      unknown: { info: { ...empty, subtitles: { unknown } }, preferences: { languages: ['en'] } },
      region: { info: { ...empty, subtitles: { us } }, preferences: { languages: ['en-GB'] } },
    }),
  )('$name', ({ data }) => {
    const listed = inventory(data.info)
    const before = structuredClone(listed.groups)
    const result = decideSubtitleSelection(
      listed,
      subtitlePreferencesSchema.parse(data.preferences),
    )
    expect(result).toStrictEqual({ status: 'no-match', groups: before })
  })

  it.each(
    caseRows(cases.empty, {
      normal: { info: empty, status: 'no-subtitles' },
      processing: { info: { ...empty, live_status: 'post_live' }, status: 'archive-processing' },
    }),
  )('$name', ({ data }) => {
    expect(decideSubtitleSelection(inventory(data.info), { languages })).toStrictEqual({
      status: data.status,
    })
  })

  it(caseTitle(cases.ties), () => {
    const listed = inventory({ ...empty, subtitles: { us, second: uk, first: uk } })
    const result = decideSubtitleSelection(listed, { languages: ['en'] }, 'en-US')
    assert(result.status === 'candidates')
    expect(result.audioLanguage).toBeNull()
    expect(result.candidates.map(({ tag }) => tag)).toEqual(['us', 'second', 'first'])
    expect(selectSubtitleCandidate(result.candidates, result.audioLanguage).tag).toBe('first')
    const regional = decideSubtitleSelection(listed, { languages: ['en-US', 'en'] })
    assert(regional.status === 'candidates')
    expect(regional.candidates.map(({ tag }) => tag)).toEqual(['us'])
  })

  it.each(
    caseRows(cases.audio, {
      unread: { subtitles: { us, uk }, audio: undefined, winner: null, count: 2 },
      absent: { subtitles: { us, uk }, audio: null, winner: 'uk', count: 2 },
      known: { subtitles: { us, uk }, audio: 'en-US', winner: 'us', count: 2 },
      unknown: { subtitles: { unknown }, audio: undefined, winner: 'unknown', count: 1 },
      mixed: { subtitles: { unknown, en }, audio: undefined, winner: 'en', count: 2 },
      duplicate: {
        subtitles: { first: en, second: en },
        audio: undefined,
        winner: 'first',
        count: 2,
      },
      unavailable: { subtitles: { en, ...unsupported }, audio: undefined, winner: 'en', count: 1 },
    }),
  )('$name', ({ data }) => {
    const listed = inventory({ ...both, subtitles: data.subtitles })
    const result = decideSubtitleSelection(listed, {}, data.audio)
    if (data.winner === null) {
      assert(result.status === 'needs-audio-language')
      expect(result.candidates.map(({ tag }) => tag)).toStrictEqual(['us', 'uk'])
      return
    }
    assert(result.status === 'candidates')
    expect(result.candidates).toHaveLength(data.count)
    expect(result.audioLanguage).toBe(data.audio ?? null)
    expect(selectSubtitleCandidate(result.candidates, result.audioLanguage).tag).toBe(data.winner)
  })

  it(caseTitle(cases.cancel), () => {
    const reason = new Error('Cancelled')
    let checks = 0
    expect(() =>
      decideSubtitleSelection(inventory(both), { languages }, undefined, () => {
        if (++checks === 2) {
          throw reason
        }
      }),
    ).toThrow(reason)
  })
})
