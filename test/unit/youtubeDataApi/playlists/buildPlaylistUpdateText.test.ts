import { assert, describe, expect, it } from 'vitest'

import { failure, success } from '#lib/result/index'
import { buildPlaylistUpdateText } from '#src/youtubeDataApi/playlists/buildPlaylistUpdateText'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { buildPlaylistUpdateTextSuite } from '#test/cases/unit/youtubeDataApi/playlists/buildPlaylistUpdateText'

const cases = buildPlaylistUpdateTextSuite.cases
const english = { title: '  Lectures  ', description: 'Old notes' }
const japanese = { title: '講義', description: '' }
const french = { description: '  Notes\n  ' }
const snippet = { ...english, defaultLanguage: 'en-US' }
const translations = { ja: japanese, fr: french }
const withoutLanguage = { id: 'PLstudy', etag: '"revision"', snippet: { title: 'Study' } }
const original = {
  ...withoutLanguage,
  snippet,
  localizations: { 'EN-US': { title: 'Display copy' }, ...translations },
}
const ambiguous = { ...original, localizations: { ja: japanese, JA: { title: 'Other' } } }

describe('buildPlaylistUpdateText', () => {
  it.each(
    caseRows(cases.edit, {
      visibilityOnly: {
        original,
        edit: undefined,
        expected: { snippet, localizations: translations },
      },
      withoutDefault: {
        original: withoutLanguage,
        edit: { title: '  Revision  ' },
        expected: { snippet: { title: '  Revision  ' } },
      },
      originalText: {
        original,
        edit: {
          originalLanguage: 'EN-us',
          targetLanguage: 'EN-US',
          title: 'Revised',
          description: '   ',
        },
        expected: {
          snippet: { title: 'Revised', description: '   ', defaultLanguage: 'en-US' },
          localizations: translations,
        },
      },
      clearOriginal: {
        original,
        edit: { description: '' },
        expected: { snippet: { ...snippet, description: '' }, localizations: translations },
      },
      registered: {
        original,
        edit: { targetLanguage: 'JA', title: ' 新題 ', description: '  資料\n' },
        expected: {
          snippet,
          localizations: { ja: { title: ' 新題 ', description: '  資料\n' }, fr: french },
        },
      },
      clearTranslation: {
        original,
        edit: { targetLanguage: 'FR', description: '' },
        expected: { snippet, localizations: { ja: japanese, fr: { description: '' } } },
      },
      addTranslation: {
        original,
        edit: { targetLanguage: 'de', title: 'New title' },
        expected: { snippet, localizations: { ...translations, de: { title: 'New title' } } },
      },
      firstTranslation: {
        original: withoutLanguage,
        edit: { originalLanguage: 'en', targetLanguage: 'ja', title: '初回', description: '' },
        expected: {
          snippet: { title: 'Study', defaultLanguage: 'en' },
          localizations: { ja: { title: '初回', description: '' } },
        },
      },
    }),
  )('$name', ({ data }) => {
    const before = structuredClone(data)
    expect(buildPlaylistUpdateText(data.original, data.edit)).toStrictEqual(success(data.expected))
    expect(data).toStrictEqual(before)
  })

  it.each(
    caseRows(cases.changeLanguage, {
      setLanguage: {
        original: withoutLanguage,
        edit: { originalLanguage: 'en' },
        expected: { snippet: { title: 'Study', defaultLanguage: 'en' } },
      },
      unregistered: {
        original,
        edit: { originalLanguage: 'de' },
        expected: { snippet: { ...english, defaultLanguage: 'de' }, localizations: translations },
      },
      editPrevious: {
        original,
        edit: { originalLanguage: 'JA', targetLanguage: 'EN-us', description: '' },
        expected: {
          snippet: { ...japanese, defaultLanguage: 'ja' },
          localizations: { 'en-US': { title: english.title, description: '' }, fr: french },
        },
      },
      supplyOriginalTitle: {
        original,
        edit: { originalLanguage: 'FR', targetLanguage: 'fr', title: ' New title ' },
        expected: {
          snippet: { title: ' New title ', description: french.description, defaultLanguage: 'fr' },
          localizations: { 'en-US': english, ja: japanese },
        },
      },
      explicitOldLanguage: {
        original,
        edit: { originalLanguage: 'de', targetLanguage: 'EN-US', title: 'New translation' },
        expected: {
          snippet: { ...english, defaultLanguage: 'de' },
          localizations: { ...translations, 'EN-US': { title: 'New translation' } },
        },
      },
    }),
  )('$name', ({ data }) => {
    const before = structuredClone(data)
    expect(buildPlaylistUpdateText(data.original, data.edit)).toStrictEqual(success(data.expected))
    expect(data).toStrictEqual(before)
  })

  it.each(
    caseRows(cases.reject, {
      noOriginalLanguage: {
        original: withoutLanguage,
        edit: { targetLanguage: 'ja', title: '初回' },
        reason: 'originalLanguageRequired',
      },
      newWithoutTitle: {
        original,
        edit: { targetLanguage: 'de', description: '' },
        reason: 'translationTitleRequired',
      },
      ambiguousTarget: {
        original: ambiguous,
        edit: { targetLanguage: 'ja', title: '変更' },
        reason: 'ambiguousTranslation',
      },
      ambiguousDestination: {
        original: ambiguous,
        edit: { originalLanguage: 'jA' },
        reason: 'ambiguousTranslation',
      },
      promotionWithoutTitle: {
        original,
        edit: { originalLanguage: 'fr' },
        reason: 'originalTitleRequired',
      },
      titleForAnotherLanguage: {
        original: { ...original, localizations: { ja: { title: '  ' } } },
        edit: { originalLanguage: 'ja', targetLanguage: 'en-US', title: 'Replacement' },
        reason: 'originalTitleRequired',
      },
      unknownPreviousLanguage: {
        original: { ...withoutLanguage, localizations: { ja: japanese } },
        edit: { originalLanguage: 'ja' },
        reason: 'previousLanguageUnknown',
      },
    }),
  )('$name', ({ data }) => {
    const before = structuredClone(data)
    expect(buildPlaylistUpdateText(data.original, data.edit)).toStrictEqual(failure(data.reason))
    expect(data).toStrictEqual(before)
  })

  it(caseTitle(cases.roundTrip), () => {
    const previousText = { title: 'Former title' }
    const source = {
      ...original,
      snippet: { ...previousText, defaultLanguage: 'en-US' },
    }
    const before = structuredClone(source)
    const first = buildPlaylistUpdateText(source, { originalLanguage: 'JA' })
    assert(first.ok)
    expect(first.data).toStrictEqual({
      snippet: { ...japanese, defaultLanguage: 'ja' },
      localizations: { 'en-US': previousText, fr: french },
    })
    const second = buildPlaylistUpdateText(
      { ...withoutLanguage, ...first.data },
      { originalLanguage: 'en-us' },
    )
    expect(second).toStrictEqual(success({ snippet: source.snippet, localizations: translations }))
    expect(source).toStrictEqual(before)
  })
})
