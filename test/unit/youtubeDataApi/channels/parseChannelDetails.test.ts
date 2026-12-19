import { assert, describe, expect, it } from 'vitest'

import { success } from '#src/result/index'
import {
  parseChannelDetails,
  parseChannelDetailsForHandle,
  parseMyChannelDetails,
} from '#src/youtubeDataApi/channels/parseChannelDetails'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseChannelDetailsSuite } from '#test/cases/unit/youtubeDataApi/channels/parseChannelDetails'

const cases = parseChannelDetailsSuite.cases
const a = { id: 'UCabcdefghijklmnopqrstuv', snippet: { title: 'Walks' } }
const b = { id: 'UC0123456789012345678901' }
const third = 'UCabcdefghijklmnopqrstu0'
const ids = [a.id, b.id]
const fields = { includeDescription: true, includeLocalizations: true }

describe('parseChannelDetails', () => {
  it(caseTitle(cases.order), () => {
    const row = {
      ...b,
      snippet: { thumbnails: { medium: { url: 'a', width: 50 }, large: { url: 'b' } } },
    }
    const parsed = parseChannelDetails(
      { items: [row, a], pageInfo: { totalResults: 2 } },
      [...ids, third],
      fields,
    )
    assert(parsed.ok)
    expect(parsed.data.size).toBe(2)
    expect(parsed.data.has(third)).toBe(false)
    expect(parsed.data.get(a.id)).toStrictEqual(success(a))
    expect(parsed.data.get(b.id)).toStrictEqual(
      success({
        ...b,
        snippet: {
          thumbnails: {
            medium: { url: 'a', width: 50, height: null },
            large: { url: 'b', width: null, height: null },
          },
        },
      }),
    )
  })
  it.each(
    caseRows(cases.empty, { explicit: { items: [] }, omitted: { pageInfo: { totalResults: 0 } } }),
  )('$name', ({ data }) => {
    expect(parseChannelDetails(data, ids, fields)).toStrictEqual(success(new Map()))
    expect(parseChannelDetailsForHandle(data, fields)).toStrictEqual(success(null))
  })
  it.each(
    caseRows(cases.page, {
      missing: {},
      positive: { pageInfo: { totalResults: 1 } },
      nullRows: { items: null, pageInfo: { totalResults: 0 } },
      unknown: { items: [a, { id: third }] },
      duplicate: { items: [a, { ...a, snippet: 1 }] },
      noId: { items: [a, {}] },
      wrongId: { items: [{ id: 1 }] },
      more: { items: [a], nextPageToken: 'other' },
      prev: { items: [b], prevPageToken: 'other' },
      mismatch: { items: [a], pageInfo: { totalResults: 0 } },
      negative: { items: [], pageInfo: { totalResults: -1 } },
    }),
  )('$name', ({ data }) => {
    const result = parseChannelDetails(data, ids, fields)
    expect(result).toMatchObject({ ok: false, error: { code: 3006 } })
    expect(result).not.toHaveProperty('data')
  })
  it.each(
    caseRows(cases.row, {
      title: { snippet: { title: 1 } },
      published: { snippet: { publishedAt: '2020-01-01T10:00:00' } },
      thumbnail: { snippet: { thumbnails: { small: { url: 'a', width: -1 } } } },
      count: { statistics: { subscriberCount: 42 } },
      range: { statistics: { videoCount: '18446744073709551616' } },
      language: { localizations: { en: { description: 4 } } },
      topic: { topicDetails: { topicCategories: [1] } },
      status: { status: { madeForKids: 'true' } },
    }),
  )('$name', ({ data }) => {
    const bad = { ...b, ...data }
    const result = parseChannelDetails({ items: [bad, a] }, ids, fields)
    assert(result.ok)
    expect(result.data.get(a.id)).toStrictEqual(success(a))
    expect(result.data.get(b.id)).toMatchObject({ ok: false, error: { code: 3006 } })
    expect(parseChannelDetailsForHandle({ items: [bad] }, fields)).toMatchObject({
      ok: false,
      error: { code: 3006 },
    })
  })

  it(caseTitle(cases.ignored), () => {
    const row = {
      ...a,
      snippet: { ...a.snippet, description: 7 },
      localizations: 42,
      status: { longUploadsStatus: 4, selfDeclaredMadeForKids: 'false' },
      contentDetails: { relatedPlaylists: { likes: 42 } },
      privateValue: 'secret',
    }
    const parsed = parseChannelDetailsForHandle(
      { items: [row] },
      { includeDescription: false, includeLocalizations: false },
    )
    assert(parsed.ok && parsed.data)
    expect(parsed.data.snippet?.title).toBe('Walks')
    expect(parsed.data.snippet?.description).toBeUndefined()
    expect(parsed.data.localizations).toBeUndefined()
    expect(parsed.data.status?.longUploadsStatus).toBeUndefined()
    expect(parsed.data.status?.selfDeclaredMadeForKids).toBeUndefined()
    expect(parsed.data.contentDetails?.relatedPlaylists?.likes).toBeUndefined()
    expect(parsed.data).not.toHaveProperty('privateValue')
  })
  it(caseTitle(cases.handle), () => {
    const row = {
      ...a,
      snippet: { ...a.snippet, defaultLanguage: 'en' },
      localizations: { ja: { title: '散歩', description: '京都' } },
    }
    expect(parseChannelDetailsForHandle({ items: [row] }, fields)).toStrictEqual(success(row))
    expect(parseChannelDetailsForHandle({ items: [row, b] }, fields)).toMatchObject({
      ok: false,
      error: { code: 3006 },
    })
  })
  it.each(
    caseRows(cases.mine, {
      zero: { items: [], code: 3205 },
      multiple: { items: [a, b], code: 3205 },
      wrong: { items: [{ ...b, snippet: { title: 7 } }], code: 3211 },
      field: { items: [{ ...a, status: { longUploadsStatus: false } }], code: 3006 },
    }),
  )('$name', ({ data }) => {
    const result = parseMyChannelDetails({ items: data.items }, a.id, fields)
    expect(result).toMatchObject({ ok: false, error: { code: data.code } })
    expect(result).not.toHaveProperty('data')
  })
})
