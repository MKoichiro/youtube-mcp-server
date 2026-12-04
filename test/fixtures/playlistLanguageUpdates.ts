/** Text returned for one language by the synthetic YouTube service. */
interface Text {
  title?: string
  description?: string
}

/** Exact writable parts expected in a playlist update. */
export interface LanguageUpdateBody {
  snippet: Text & { title: string; defaultLanguage?: string }
  localizations?: Record<string, Text>
  status?: { privacyStatus: string; podcastStatus: string }
}

/** Consecutive calls for a single playlist, with independent expectations for the Google SDK. */
interface LanguageScenario {
  id: string
  initial: LanguageUpdateBody
  steps: {
    edit: Record<string, string>
    result: LanguageUpdateBody | string
  }[]
}

const first = { title: 'Original lecture' }
const english = { ...first, defaultLanguage: 'en' }
const japanese = { title: 'fixture-translated-title' }
const german = { title: 'German lecture' }
const added = { ja: japanese, de: german }
const original = { title: 'fixture-original-title', description: 'Original notes' }
const renamed = { ...original, title: 'First lecture', defaultLanguage: 'en' }
const both = { title: 'Revised lecture', description: 'Revised notes', defaultLanguage: 'en' }
const cleared = { ...both, description: '' }
const french = { title: 'French lecture' }
const italian = { description: 'fixture-translated-notes' }
const translations = { ja: japanese, fr: french, it: italian }
const renamedJapanese = { title: 'Japanese lecture' }
const revisedJapanese = { title: 'Revised translation', description: 'Revised translation notes' }
const translated = { ...translations, ja: { ...revisedJapanese, description: '' } }
const oldEnglish = { title: cleared.title, description: '' }
const afterSwap = { ja: translated.ja, it: italian, en: oldEnglish }
const relabeled = { ...french, defaultLanguage: 'de' }
const promoted = {
  snippet: { ...italian, title: 'Italian lecture', defaultLanguage: 'it' },
  localizations: { ja: translated.ja, en: oldEnglish, de: french },
}

const editedOldOriginal = {
  snippet: relabeled,
  localizations: {
    ja: translated.ja,
    en: oldEnglish,
    it: { title: 'Italian lecture', description: 'Edited after the swap' },
  },
}

/** Each fixture process starts with these resources and persists each accepted PUT for its next GET. */
export const languageScenarios: LanguageScenario[] = [
  {
    id: 'PL-first-translation',
    initial: { snippet: first },
    steps: [
      {
        edit: { targetLanguage: 'ja', title: japanese.title },
        result: 'Specify originalLanguage before adding a translation to this playlist.',
      },
      {
        edit: { originalLanguage: 'en', targetLanguage: 'ja', title: japanese.title },
        result: { snippet: english, localizations: { ja: japanese } },
      },
      {
        edit: { targetLanguage: 'de', description: 'German notes' },
        result: 'Specify title when adding a translation in a new language.',
      },
      {
        edit: { targetLanguage: 'de', title: german.title },
        result: { snippet: english, localizations: added },
      },
      {
        edit: { targetLanguage: 'DE', description: 'German notes' },
        result: {
          snippet: english,
          localizations: { ...added, de: { ...german, description: 'German notes' } },
        },
      },
    ],
  },
  {
    id: 'PL-set-language',
    initial: { snippet: first },
    steps: [{ edit: { originalLanguage: 'en' }, result: { snippet: english } }],
  },
  {
    id: 'PL-language-edits',
    initial: { snippet: { ...original, defaultLanguage: 'en' }, localizations: translations },
    steps: [
      { edit: { title: renamed.title }, result: { snippet: renamed, localizations: translations } },
      {
        edit: { description: 'Updated notes' },
        result: {
          snippet: { ...renamed, description: 'Updated notes' },
          localizations: translations,
        },
      },
      {
        edit: { title: both.title, description: both.description },
        result: { snippet: both, localizations: translations },
      },
      {
        edit: { targetLanguage: 'EN', description: '' },
        result: { snippet: cleared, localizations: translations },
      },
      {
        edit: { targetLanguage: 'JA', title: renamedJapanese.title },
        result: { snippet: cleared, localizations: { ...translations, ja: renamedJapanese } },
      },
      {
        edit: { targetLanguage: 'ja', description: 'Japanese notes' },
        result: {
          snippet: cleared,
          localizations: {
            ...translations,
            ja: { ...renamedJapanese, description: 'Japanese notes' },
          },
        },
      },
      {
        edit: { targetLanguage: 'ja', ...revisedJapanese },
        result: { snippet: cleared, localizations: { ...translations, ja: revisedJapanese } },
      },
      {
        edit: { targetLanguage: 'ja', description: '' },
        result: { snippet: cleared, localizations: translated },
      },
      {
        edit: { originalLanguage: 'FR' },
        result: { snippet: { ...french, defaultLanguage: 'fr' }, localizations: afterSwap },
      },
      {
        edit: { originalLanguage: 'de' },
        result: { snippet: relabeled, localizations: afterSwap },
      },
      {
        edit: { originalLanguage: 'it' },
        result:
          'Supply a title with at least one non-whitespace character for the new original language. Omit targetLanguage or set it to originalLanguage.',
      },
      {
        edit: { originalLanguage: 'IT', targetLanguage: 'it', title: 'Italian lecture' },
        result: promoted,
      },
      {
        edit: {
          originalLanguage: 'DE',
          targetLanguage: 'it',
          description: 'Edited after the swap',
        },
        result: editedOldOriginal,
      },
      {
        edit: { targetLanguage: 'es', privacyStatus: 'unlisted' },
        result: {
          ...editedOldOriginal,
          status: { privacyStatus: 'unlisted', podcastStatus: 'enabled' },
        },
      },
    ],
  },
]
