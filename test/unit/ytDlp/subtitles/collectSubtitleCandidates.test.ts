import { describe, expect, it } from 'vitest'

import { collectSubtitleCandidates } from '#src/ytDlp/subtitles/collectSubtitleCandidates'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { collectSubtitleCandidatesSuite } from '#test/cases/unit/ytDlp/subtitles/collectSubtitleCandidates'

const cases = collectSubtitleCandidatesSuite.cases
const id = '12345678901'
const endpoint = 'https://www.youtube.com/api/timedtext?'
const emptyGroup = { candidates: [], unresolvedTags: [] }
const downloadable = { status: 'candidate', unavailableReason: null }
const oneWebVtt = { vttFormatCount: 1, download: downloadable }

describe('collectSubtitleCandidates', () => {
  it.each(
    caseRows(cases.absence, {
      bothMissing: { input: {}, manual: undefined, automatic: undefined },
      manualEmpty: { input: { subtitles: {} }, manual: emptyGroup, automatic: undefined },
      automaticEmpty: {
        input: { automatic_captions: {} },
        manual: undefined,
        automatic: emptyGroup,
      },
    }),
  )('$name', ({ data }) => {
    expect(collectSubtitleCandidates({ id, ...data.input })).toStrictEqual({
      manual: data.manual,
      automatic: data.automatic,
    })
  })

  it(caseTitle(cases.groups), () => {
    const french = { ext: 'vtt', url: endpoint + 'lang=fr' }
    const english = { ext: 'vtt', url: endpoint + 'lang=en' }
    const englishAutomatic = { ext: 'vtt', url: endpoint + 'lang=en&kind=asr' }
    const result = collectSubtitleCandidates({
      id,
      subtitles: { fr: [french], en: [english] },
      automatic_captions: { en: [englishAutomatic] },
    })
    expect(result).toStrictEqual({
      manual: {
        candidates: [
          { subtitleType: 'manual', tag: 'fr', language: 'fr', ...oneWebVtt, vttFormats: [french] },
          {
            subtitleType: 'manual',
            tag: 'en',
            language: 'en',
            ...oneWebVtt,
            vttFormats: [english],
          },
        ],
        unresolvedTags: [],
      },
      automatic: {
        candidates: [
          {
            subtitleType: 'automatic',
            tag: 'en',
            language: 'en',
            ...oneWebVtt,
            vttFormats: [englishAutomatic],
          },
        ],
        unresolvedTags: [],
      },
    })
  })

  it(caseTitle(cases.mixedFormats), () => {
    const first = { ext: 'vtt', url: endpoint + 'kind=asr&lang=en&variant=2', protocol: 'https' }
    const second = { ext: 'vtt', url: endpoint + 'kind=asr&lang=en&variant=1' }
    const formats = [
      { ext: 'vtt', url: 'https://example.com/manifest' },
      first,
      { ext: 'srt', url: endpoint + 'kind=asr&lang=en' },
      { ext: 'vtt', url: endpoint + 'kind=asr&lang=en&tlang=ja' },
      second,
    ]
    const result = collectSubtitleCandidates({ id, automatic_captions: { 'en-orig': formats } })
    expect(result.automatic).toStrictEqual({
      candidates: [
        {
          subtitleType: 'automatic',
          tag: 'en-orig',
          language: 'en',
          vttFormatCount: 2,
          vttFormats: [first, second],
          download: downloadable,
        },
      ],
      unresolvedTags: [],
    })
  })

  it(caseTitle(cases.excluded), () => {
    const autoTranslation = { ext: 'vtt', url: endpoint + 'lang=en&tlang=ja' }
    const original = { ext: 'vtt', url: endpoint + 'lang=en&kind=asr' }
    expect(
      collectSubtitleCandidates({
        id,
        subtitles: { live_chat: [original], ja: [autoTranslation] },
        automatic_captions: { ja: [autoTranslation], live_chat: [original] },
      }),
    ).toStrictEqual({ manual: emptyGroup, automatic: emptyGroup })
  })

  it(caseTitle(cases.noVtt), () => {
    const result = collectSubtitleCandidates({
      id,
      subtitles: {
        de: [
          { ext: 'srt', url: endpoint + 'lang=de' },
          { ext: 'vtt', url: null },
        ],
      },
      automatic_captions: { fr: [{ ext: 'srt', url: endpoint + 'kind=asr&lang=fr' }] },
    })
    expect(result).toStrictEqual({
      manual: {
        candidates: [
          {
            subtitleType: 'manual',
            tag: 'de',
            language: 'de',
            vttFormatCount: 1,
            vttFormats: [],
            download: { status: 'unavailable', unavailableReason: 'missingDownloadUrl' },
          },
        ],
        unresolvedTags: [],
      },
      automatic: {
        candidates: [
          {
            subtitleType: 'automatic',
            tag: 'fr',
            language: 'fr',
            vttFormatCount: 0,
            vttFormats: [],
            download: { status: 'unavailable', unavailableReason: 'noSupportedFormat' },
          },
        ],
        unresolvedTags: [],
      },
    })
  })

  it(caseTitle(cases.downloadSources), () => {
    const first = { ext: 'vtt', url: endpoint + 'lang=ja&variant=1' }
    const second = { ext: 'vtt', url: endpoint + 'lang=ja&variant=2' }
    const groups = collectSubtitleCandidates({
      id,
      subtitles: {
        'uploader-translation': [{ ext: 'vtt' }, first, { ext: 'vtt', url: null }, second],
        missing: [{ ext: 'vtt' }],
      },
      automatic_captions: {
        original: [
          { ext: 'srt', url: endpoint + 'kind=asr&lang=en' },
          { ext: 'vtt', url: endpoint + 'kind=asr&lang=en&tlang=ja' },
          { ext: 'vtt' },
        ],
        unknown: [{ ext: 'vtt', url: null }],
      },
    })
    expect(groups.manual).toStrictEqual({
      candidates: [
        {
          subtitleType: 'manual',
          tag: 'uploader-translation',
          language: 'ja',
          vttFormatCount: 4,
          vttFormats: [first, second],
          download: downloadable,
        },
        {
          subtitleType: 'manual',
          tag: 'missing',
          language: null,
          vttFormatCount: 1,
          vttFormats: [],
          download: { status: 'unavailable', unavailableReason: 'missingDownloadUrl' },
        },
      ],
      unresolvedTags: [],
    })
    expect(groups.automatic).toStrictEqual({
      candidates: [
        {
          subtitleType: 'automatic',
          tag: 'original',
          language: 'en',
          vttFormatCount: 0,
          vttFormats: [],
          download: { status: 'unavailable', unavailableReason: 'noSupportedFormat' },
        },
      ],
      unresolvedTags: ['unknown'],
    })
  })

  it(caseTitle(cases.unknownLanguage), () => {
    const provided = { ext: 'vtt', url: 'https://example.com/manual.vtt' }
    const asr = { ext: 'vtt', url: endpoint + 'kind=asr' }
    expect(
      collectSubtitleCandidates({
        id,
        subtitles: { ja: [provided] },
        automatic_captions: { 'en-orig': [asr] },
      }),
    ).toStrictEqual({
      manual: {
        candidates: [
          {
            subtitleType: 'manual',
            tag: 'ja',
            language: null,
            ...oneWebVtt,
            vttFormats: [provided],
          },
        ],
        unresolvedTags: [],
      },
      automatic: {
        candidates: [
          {
            subtitleType: 'automatic',
            tag: 'en-orig',
            language: null,
            ...oneWebVtt,
            vttFormats: [asr],
          },
        ],
        unresolvedTags: [],
      },
    })
  })

  it.each(
    caseRows(cases.normalizedLanguages, {
      capitalization: { codes: ['EN-us', 'en-US'], language: 'en-US' },
      alias: { codes: ['iw', 'he'], language: 'he' },
      knownAndUnknown: { codes: ['en_US', 'ja'], language: 'ja' },
      unknownOnly: { codes: ['en_US', 'und'], language: null },
    }),
  )('$name', ({ data }) => {
    const formats = data.codes.map((code) => ({
      ext: 'vtt',
      url: endpoint + 'kind=asr&lang=' + code,
    }))
    const result = collectSubtitleCandidates({
      id,
      subtitles: { track: formats },
      automatic_captions: { track: formats },
    })
    const candidate = {
      tag: 'track',
      language: data.language,
      vttFormatCount: 2,
      vttFormats: formats,
      download: downloadable,
    }
    expect(result).toStrictEqual({
      manual: { candidates: [{ ...candidate, subtitleType: 'manual' }], unresolvedTags: [] },
      automatic: { candidates: [{ ...candidate, subtitleType: 'automatic' }], unresolvedTags: [] },
    })
  })

  it(caseTitle(cases.unresolved), () => {
    const mixed = [
      { ext: 'vtt', url: endpoint + 'lang=en&tlang=ja' },
      { ext: 'vtt', url: 'https://example.com/manifest' },
    ]
    expect(
      collectSubtitleCandidates({
        id,
        subtitles: { ja: [{ ext: 'vtt', url: endpoint + 'tlang=' }], en: [] },
        automatic_captions: { mixed, empty: [], missing: [{ ext: 'vtt' }] },
      }),
    ).toStrictEqual({
      manual: { candidates: [], unresolvedTags: ['ja', 'en'] },
      automatic: { candidates: [], unresolvedTags: ['mixed', 'empty', 'missing'] },
    })
  })

  it.each([
    { name: caseTitle(cases.conflicting), first: 'en', second: 'fr' },
    { name: caseTitle(cases.conflictingRegions), first: 'en-US', second: 'en-GB' },
  ])('$name', ({ first, second }) => {
    const formats = [
      { ext: 'vtt', url: endpoint + 'kind=asr&lang=' + first },
      { ext: 'srt', url: endpoint + 'kind=asr&lang=' + second },
    ]
    const result = collectSubtitleCandidates({
      id,
      subtitles: { en: formats },
      automatic_captions: { en: formats },
    })
    expect(result).toStrictEqual({
      manual: { candidates: [], unresolvedTags: ['en'] },
      automatic: { candidates: [], unresolvedTags: ['en'] },
    })
  })
})
