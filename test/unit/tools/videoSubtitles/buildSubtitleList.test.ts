import { assert, describe, expect, it } from 'vitest'

import { buildSubtitleList } from '#src/tools/videoSubtitles/buildSubtitleList'
import { subtitleRowSchema } from '#src/tools/videoSubtitles/subtitleRowSchema'
import {
  collectSubtitleCandidates,
  type SubtitleInfo,
} from '#src/ytDlp/subtitles/collectSubtitleCandidates'
import { caseTitle } from '#test/cases/helpers'
import { buildSubtitleListSuite } from '#test/cases/unit/tools/videoSubtitles/buildSubtitleList'
import { frenchAndEnglishSubtitles } from '#test/fixtures/subtitleInfo'

const cases = buildSubtitleListSuite.cases
const endpoint = 'https://www.youtube.com/api/timedtext?'
const candidate = { status: 'candidate', unavailableReason: null }
const unsupported = { status: 'unavailable', unavailableReason: 'noSupportedFormat' }
const missingUrl = { status: 'unavailable', unavailableReason: 'missingDownloadUrl' }

/**
 * Extracts both complete groups used for a public list.
 *
 * @param info - Synthetic subtitle metadata without gaps.
 * @returns Both groups after checking for missing lists and unresolved tags.
 */
const completeGroups = (info: SubtitleInfo) => {
  const { manual, automatic } = collectSubtitleCandidates(info)
  assert.isDefined(manual)
  assert.isDefined(automatic)
  expect(manual.unresolvedTags).toEqual([])
  expect(automatic.unresolvedTags).toEqual([])
  return { manual, automatic }
}

describe('buildSubtitleList', () => {
  it(caseTitle(cases.original), () => {
    const groups = completeGroups(frenchAndEnglishSubtitles)
    const rows = buildSubtitleList(groups)
    expect(rows).toStrictEqual([
      { language: 'en', subtitleType: 'automatic', ...candidate },
      { language: 'fr', subtitleType: 'manual', ...unsupported },
    ])
    expect(rows.map((row) => subtitleRowSchema.parse(row))).toStrictEqual(rows)
    expect(groups.automatic.candidates.map(({ tag }) => tag)).toStrictEqual(['en-orig', 'en'])
  })

  it(caseTitle(cases.order), () => {
    const english = { ext: 'srv3', url: endpoint + 'lang=en' }
    const groups = completeGroups({
      id: frenchAndEnglishSubtitles.id,
      subtitles: {
        unknown: [{ ext: 'vtt', url: 'https://example.com/a' }],
        traditional: [{ ext: 'vtt', url: endpoint + 'lang=zh-Hant' }],
        british: [{ ext: 'vtt', url: endpoint + 'lang=en-GB' }],
        another: [{ ext: 'vtt', url: 'https://example.com/b' }],
        unsupported: [english],
        simplified: [{ ext: 'vtt', url: endpoint + 'lang=zh-Hans' }],
        missing: [english, { ext: 'vtt' }],
        original: [{ ext: 'vtt', url: endpoint + 'lang=EN', http_headers: { private: 'hidden' } }],
      },
      automatic_captions: {
        unknown: [{ ext: 'vtt', url: endpoint + 'kind=asr' }],
        en: [{ ext: 'vtt', url: endpoint + 'kind=asr&lang=en' }],
      },
    })
    const before = structuredClone(groups)
    const expected = [
      { language: 'en', subtitleType: 'manual', ...candidate },
      { language: 'en', subtitleType: 'manual', ...missingUrl },
      { language: 'en', subtitleType: 'manual', ...unsupported },
      { language: 'en', subtitleType: 'automatic', ...candidate },
      { language: 'en-GB', subtitleType: 'manual', ...candidate },
      { language: 'zh-Hans', subtitleType: 'manual', ...candidate },
      { language: 'zh-Hant', subtitleType: 'manual', ...candidate },
      { language: null, subtitleType: 'manual', ...candidate },
      { language: null, subtitleType: 'automatic', ...candidate },
    ]
    expect(buildSubtitleList(groups)).toStrictEqual(expected)
    expect(groups).toStrictEqual(before)
    expect(
      buildSubtitleList({
        manual: { ...groups.manual, candidates: groups.manual.candidates.toReversed() },
        automatic: { ...groups.automatic, candidates: groups.automatic.candidates.toReversed() },
      }),
    ).toStrictEqual(expected)
  })

  it(caseTitle(cases.empty), () => {
    const groups = completeGroups({
      id: frenchAndEnglishSubtitles.id,
      subtitles: {},
      automatic_captions: {},
    })
    expect(buildSubtitleList(groups)).toStrictEqual([])
  })
})
