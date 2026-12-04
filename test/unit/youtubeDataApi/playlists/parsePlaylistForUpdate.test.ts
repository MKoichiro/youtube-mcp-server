import { describe, expect, it } from 'vitest'

import { parsePlaylistForUpdate } from '#src/youtubeDataApi/playlists/parsePlaylistForUpdate'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parsePlaylistForUpdateSuite } from '#test/cases/unit/youtubeDataApi/playlists/parsePlaylistForUpdate'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = parsePlaylistForUpdateSuite.cases
const playlistId = 'PLstudy'
const title = '  Study  '
const item = { id: playlistId, etag: 'revision-1', snippet: { title } }
const parsedItem = { ...item, etag: '"revision-1"' }

describe('parsePlaylistForUpdate', () => {
  it(caseTitle(cases.originalValues), () => {
    const snippet = { title, description: '  first line\nsecond line  ', defaultLanguage: 'ja' }
    const localizations = {
      ja: { title, description: snippet.description },
      'en-GB': { title: '  English title  ', description: ' First line\nnext line ' },
    }
    const resource = {
      ...item,
      snippet: { ...snippet, localized: { title: 'Display title' } },
      localizations,
      status: { podcastStatus: 'invalid' },
    }
    expect(
      parsePlaylistForUpdate({ etag: 'list-tag', items: [resource] }, playlistId, false),
    ).toStrictEqual({ ok: true, data: { ...parsedItem, snippet, localizations } })
  })

  it.each(
    caseRows(cases.translations, {
      emptyMap: { snippet: { title }, localizations: {} },
      titleOnly: { snippet: { title, defaultLanguage: 'en' }, localizations: { ja: { title } } },
      descriptionOnly: {
        snippet: { title, defaultLanguage: 'en' },
        localizations: { ja: { description: 'Notes' } },
      },
      clearedDescription: {
        snippet: { title, defaultLanguage: 'en' },
        localizations: { ja: { title, description: '' } },
      },
    }),
  )('$name', ({ data }) => {
    const resource = { ...item, ...data, status: { privacyStatus: 'private' } }
    expect(parsePlaylistForUpdate({ items: [resource] }, playlistId, true)).toStrictEqual({
      ok: true,
      data: { ...parsedItem, ...data, status: {} },
    })
  })

  it.each(
    caseRows(cases.description, {
      missing: { snippet: { title } },
      empty: { snippet: { title, description: '' } },
      spaces: { snippet: { title, description: '   ' } },
    }),
  )('$name', ({ data: { snippet } }) => {
    expect(
      parsePlaylistForUpdate({ items: [{ ...item, snippet }] }, playlistId, false),
    ).toStrictEqual({ ok: true, data: { ...parsedItem, snippet } })
  })

  it.each(
    caseRows(cases.status, {
      missingPodcast: { status: {} },
      enabled: { status: { podcastStatus: 'enabled' } },
      disabled: { status: { podcastStatus: 'disabled' } },
      unspecified: { status: { podcastStatus: 'unspecified' } },
    }),
  )('$name', ({ data: { status } }) => {
    const resource = { ...item, status: { ...status, privacyStatus: 'unlisted' } }
    expect(parsePlaylistForUpdate({ items: [resource] }, playlistId, true)).toStrictEqual({
      ok: true,
      data: { ...parsedItem, status },
    })
  })

  it.each(
    caseRows(cases.empty, {
      snippet: { includeStatus: false },
      withStatus: { includeStatus: true },
    }),
  )('$name', ({ data: { includeStatus } }) => {
    expect(parsePlaylistForUpdate({ items: [] }, playlistId, includeStatus)).toStrictEqual({
      ok: true,
      data: null,
    })
  })

  it.each(
    caseRows(cases.strongTag, {
      bare: { etag: 'version', expected: '"version"' },
      quoted: { etag: '"version"', expected: '"version"' },
      quotedStar: { etag: '"*"', expected: '"*"' },
      quotedWeakPrefix: { etag: '"W/version"', expected: '"W/version"' },
      emptyQuoted: { etag: '""', expected: '""' },
      validBytes: { etag: '!,~\u00ff', expected: '"!,~\u00ff"' },
    }),
  )('$name', ({ data: { etag, expected } }) => {
    expect(parsePlaylistForUpdate({ items: [{ ...item, etag }] }, playlistId, false)).toStrictEqual(
      { ok: true, data: { ...parsedItem, etag: expected } },
    )
  })

  it.each(
    caseRows(cases.badTag, {
      missing: { etag: undefined },
      nullTag: { etag: null },
      numeric: { etag: 1 },
      empty: { etag: '' },
      weak: { etag: 'W/"version"' },
      wildcard: { etag: '*' },
      multiple: { etag: '"one", "two"' },
      partial: { etag: '"broken' },
      space: { etag: 'bad tag' },
      newline: { etag: 'one\r\ntwo' },
      outsideByte: { etag: '版' },
    }),
  )('$name', ({ data: { etag } }) => {
    const resource = {
      id: playlistId,
      snippet: item.snippet,
      ...(etag === undefined ? {} : { etag }),
    }
    const error = expectFailureResult(
      parsePlaylistForUpdate({ etag: 'list-tag', items: [resource] }, playlistId, false),
    )
    expect(error.code).toBe(3006)
    expect(error.params.details).toMatchObject([{ path: '$.items.0.etag' }])
  })

  it.each(
    caseRows(cases.invalidResponse, {
      missingItems: { body: {}, path: '$.items' },
      nullItems: { body: { items: null }, path: '$.items' },
      multiple: { body: { items: [item, item] }, path: '$.items' },
      differentId: { body: { items: [{ ...item, id: 'PLother' }] }, path: '$.items.0.id' },
      missingTitle: {
        body: { items: [{ ...item, snippet: { localized: { title } } }] },
        path: '$.items.0.snippet.title',
      },
      blankTitle: {
        body: { items: [{ ...item, snippet: { title: ' \t' } }] },
        path: '$.items.0.snippet.title',
      },
      nullDescription: {
        body: { items: [{ ...item, snippet: { title, description: null } }] },
        path: '$.items.0.snippet.description',
      },
      missingDefaultWithTranslations: {
        body: { items: [{ ...item, localizations: { ja: { title } } }] },
        path: '$.items.0.snippet.defaultLanguage',
      },
      blankDefaultWithTranslations: {
        body: {
          items: [
            {
              ...item,
              snippet: { title, defaultLanguage: '  ' },
              localizations: { ja: { title } },
            },
          ],
        },
        path: '$.items.0.snippet.defaultLanguage',
      },
      numericLanguage: {
        body: { items: [{ ...item, snippet: { title, defaultLanguage: 1 } }] },
        path: '$.items.0.snippet.defaultLanguage',
      },
      nullLanguage: {
        body: { items: [{ ...item, snippet: { title, defaultLanguage: null } }] },
        path: '$.items.0.snippet.defaultLanguage',
      },
    }),
  )('$name', ({ data: { body, path } }) => {
    const error = expectFailureResult(parsePlaylistForUpdate(body, playlistId, false))
    expect(error.code).toBe(3006)
    expect(error.params.details).toMatchObject([{ path }])
  })

  it.each(
    caseRows(cases.badTranslations, {
      nullMap: { localizations: null, path: '$.items.0.localizations' },
      arrayMap: { localizations: [], path: '$.items.0.localizations' },
      emptyKey: { localizations: { '': { title } }, path: '$.items.0.localizations.' },
      spaceInKey: { localizations: { 'en GB': { title } }, path: '$.items.0.localizations.en GB' },
      nullEntry: { localizations: { ja: null }, path: '$.items.0.localizations.ja' },
      emptyEntry: { localizations: { ja: {} }, path: '$.items.0.localizations.ja' },
      numericTitle: {
        localizations: { ja: { title: 0 } },
        path: '$.items.0.localizations.ja.title',
      },
      nullDescription: {
        localizations: { ja: { title, description: null } },
        path: '$.items.0.localizations.ja.description',
      },
    }),
  )('$name', ({ data: { localizations, path } }) => {
    const resource = { ...item, snippet: { title, defaultLanguage: 'en' }, localizations }
    const error = expectFailureResult(
      parsePlaylistForUpdate({ items: [resource] }, playlistId, false),
    )
    expect(error.code).toBe(3006)
    expect(error.params.details).toMatchObject([{ path }])
  })

  it.each(
    caseRows(cases.badStatus, {
      missing: { value: {}, path: '$.items.0.status' },
      nullStatus: { value: { status: null }, path: '$.items.0.status' },
      nullPodcast: {
        value: { status: { podcastStatus: null } },
        path: '$.items.0.status.podcastStatus',
      },
      unknownPodcast: {
        value: { status: { podcastStatus: 'unexpected' } },
        path: '$.items.0.status.podcastStatus',
      },
    }),
  )('$name', ({ data: { value, path } }) => {
    const error = expectFailureResult(
      parsePlaylistForUpdate({ items: [{ ...item, ...value }] }, playlistId, true),
    )
    expect(error.code).toBe(3006)
    expect(error.params.details).toMatchObject([{ path }])
  })
})
