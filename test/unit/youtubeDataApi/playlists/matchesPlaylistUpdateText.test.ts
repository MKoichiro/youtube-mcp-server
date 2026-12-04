import { describe, expect, it } from 'vitest'

import { matchesPlaylistUpdateText } from '#src/youtubeDataApi/playlists/matchesPlaylistUpdateText'
import { caseRows } from '#test/cases/helpers'
import { matchesPlaylistUpdateTextSuite } from '#test/cases/unit/youtubeDataApi/playlists/matchesPlaylistUpdateText'

const cases = matchesPlaylistUpdateTextSuite.cases
const japanese = { title: ' 講義 ', description: '資料' }
const english = { title: 'Lectures' }
const french = { description: ' Notes\n' }
const snippet = { ...japanese, defaultLanguage: 'ja' }
const translations = { 'en-US': english, fr: french }
const switched = { snippet, localizations: translations }
const plain = { snippet: { title: 'Lectures' } }

describe('matchesPlaylistUpdateText', () => {
  it.each(
    caseRows(cases.match, {
      withoutLanguages: { sent: plain, response: { ...plain, localizations: {} } },
      withoutDictionary: { sent: { snippet }, response: { snippet } },
      switchedWithoutCopy: {
        sent: switched,
        response: { snippet, localizations: { fr: french, 'EN-us': english } },
      },
      switchedWithCopy: {
        sent: switched,
        response: {
          snippet: { ...japanese, defaultLanguage: 'JA', localized: { title: 'Display only' } },
          localizations: { FR: french, JA: japanese, 'en-US': english },
        },
      },
    }),
  )('$name', ({ data: { sent, response } }) => {
    expect(matchesPlaylistUpdateText(sent, response)).toBe(true)
  })

  it.each(
    caseRows(cases.mismatch, {
      oldOriginal: { ...switched, snippet: { ...english, defaultLanguage: 'en-US' } },
      displayOnly: { ...switched, snippet: { defaultLanguage: 'ja', localized: japanese } },
      missingDefault: { ...switched, snippet: japanese },
      changedTitle: { ...switched, snippet: { ...snippet, title: japanese.title.trim() } },
      missingPrevious: { snippet, localizations: { ja: japanese, fr: french } },
      missingDictionary: { snippet },
      extraLanguage: { snippet, localizations: { ...translations, de: english } },
      duplicateTranslation: { snippet, localizations: { ...translations, FR: french } },
      duplicateOriginal: {
        snippet,
        localizations: { ...translations, ja: japanese, JA: japanese },
      },
      staleCopy: { snippet, localizations: { ...translations, ja: english } },
      changedTranslation: {
        snippet,
        localizations: { ...translations, fr: { description: french.description.trim() } },
      },
      unexpectedField: {
        snippet,
        localizations: { ...translations, 'en-US': { ...english, description: '' } },
      },
      nullEntry: { snippet, localizations: { ...translations, fr: null } },
      invalidField: { snippet, localizations: { ...translations, fr: { description: 7 } } },
    }),
  )('$name', ({ data }) => {
    expect(matchesPlaylistUpdateText(switched, data)).toBe(false)
  })

  it.each(
    caseRows(cases.malformed, {
      nullResponse: null,
      arrayMap: { ...plain, localizations: [] },
      nullMap: { ...plain, localizations: null },
      addedDefault: { snippet: { ...plain.snippet, defaultLanguage: 'en' } },
    }),
  )('$name', ({ data }) => {
    expect(matchesPlaylistUpdateText(plain, data)).toBe(false)
  })

  it.each(
    caseRows(cases.duplicateSentLanguage, {
      twoTranslations: { snippet, localizations: { ...translations, FR: french } },
      originalAndTranslation: { snippet, localizations: { ...translations, JA: japanese } },
    }),
  )('$name', ({ data }) => {
    expect(matchesPlaylistUpdateText(data, switched)).toBe(false)
  })

  const blankOriginal = { ...snippet, description: '' }
  const withoutDescription = { title: japanese.title, defaultLanguage: 'ja' }
  const blankEnglish = { ...english, description: '' }
  const blankBoth = { snippet: blankOriginal, localizations: { 'en-US': blankEnglish } }

  it.each(
    caseRows(cases.clear, {
      noDefault: {
        sent: { snippet: { title: 'Lectures', description: '' } },
        response: plain,
        edit: { description: '' },
        matches: true,
      },
      explicitOriginal: {
        sent: blankBoth,
        response: {
          snippet: withoutDescription,
          localizations: { ...blankBoth.localizations, JA: { title: japanese.title } },
        },
        edit: { targetLanguage: 'JA', description: '' },
        matches: true,
      },
      explicitTranslation: {
        sent: blankBoth,
        response: { snippet: blankOriginal, localizations: { 'EN-us': english } },
        edit: { targetLanguage: 'en-US', description: '' },
        matches: true,
      },
      returnedEmpty: {
        sent: blankBoth,
        response: blankBoth,
        edit: { targetLanguage: 'en-US', description: '' },
        matches: true,
      },
      preservedOriginal: {
        sent: blankBoth,
        response: { ...blankBoth, snippet: withoutDescription },
        edit: undefined,
        matches: false,
      },
      preservedTranslation: {
        sent: blankBoth,
        response: { snippet: blankOriginal, localizations: { 'en-US': english } },
        edit: { description: '' },
        matches: false,
      },
      clearDoesNotCoverOriginal: {
        sent: blankBoth,
        response: { ...blankBoth, snippet: withoutDescription },
        edit: { targetLanguage: 'en-US', description: '' },
        matches: false,
      },
      nullAfterClear: {
        sent: blankBoth,
        response: { ...blankBoth, snippet: { ...blankOriginal, description: null } },
        edit: { description: '' },
        matches: false,
      },
      emptyEntryAfterClear: {
        sent: { snippet, localizations: { fr: { description: '' } } },
        response: { snippet, localizations: { fr: {} } },
        edit: { targetLanguage: 'fr', description: '' },
        matches: false,
      },
    }),
  )('$name', ({ data: { sent, response, edit, matches } }) => {
    expect(matchesPlaylistUpdateText(sent, response, edit)).toBe(matches)
  })

  const swap = {
    snippet: withoutDescription,
    localizations: { 'en-US': blankEnglish, fr: { title: 'Cours' } },
  }
  const savedSwap = {
    snippet: blankOriginal,
    localizations: {
      'EN-us': english,
      JA: { title: japanese.title, description: '' },
      fr: { title: 'Cours' },
    },
  }

  it.each(
    caseRows(cases.swappedDescriptions, {
      bothMoved: { sent: swap, response: savedSwap, matches: true },
      withoutDisplayCopy: {
        sent: {
          snippet: blankOriginal,
          localizations: { 'en-US': english, fr: { title: 'Cours' } },
        },
        response: { snippet: withoutDescription, localizations: swap.localizations },
        matches: true,
      },
      thirdLanguage: {
        sent: swap,
        response: {
          ...savedSwap,
          localizations: { ...savedSwap.localizations, fr: { title: 'Cours', description: '' } },
        },
        matches: false,
      },
      lostNewOriginal: {
        sent: { ...swap, snippet: { ...swap.snippet, description: ' \n ' } },
        response: savedSwap,
        matches: false,
      },
      lostFormerOriginal: {
        sent: {
          ...swap,
          localizations: { ...swap.localizations, 'en-US': { ...english, description: 'Notes' } },
        },
        response: savedSwap,
        matches: false,
      },
      missingFormerOriginal: {
        sent: swap,
        response: {
          ...savedSwap,
          localizations: { JA: savedSwap.localizations.JA, fr: { title: 'Cours' } },
        },
        matches: false,
      },
      staleDisplayTitle: {
        sent: swap,
        response: {
          ...savedSwap,
          localizations: { ...savedSwap.localizations, JA: { title: 'Other', description: '' } },
        },
        matches: false,
      },
      nullDescription: {
        sent: swap,
        response: { ...savedSwap, snippet: { ...blankOriginal, description: null } },
        matches: false,
      },
    }),
  )('$name', ({ data: { sent, response, matches } }) => {
    expect(matchesPlaylistUpdateText(sent, response, undefined, 'EN-US')).toBe(matches)
  })
})
