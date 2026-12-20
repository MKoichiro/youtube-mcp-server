import { assert, describe, expect, it } from 'vitest'

import { parseSubscriptionsPage } from '#src/youtubeDataApi/subscriptions/parseSubscriptionsPage'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseSubscriptionsPageSuite } from '#test/cases/unit/youtubeDataApi/subscriptions/parseSubscriptionsPage'

const cases = parseSubscriptionsPageSuite.cases
const owner = 'UC0123456789012345678901'
const first = 'UCabcdefghijklmnopqrstuv'
const second = 'UCabcdefghijklmnopqrstu0'
const resourceId = { kind: 'youtube#channel', channelId: first }
const snippet = { channelId: owner, resourceId }
const row = { id: 'subscription-1', snippet }
const other = {
  id: 'subscription-2',
  snippet: { resourceId: { ...resourceId, channelId: second } },
  subscriberSnippet: { channelId: owner, title: 'Personal' },
}

describe('parseSubscriptionsPage', () => {
  it(caseTitle(cases.roles), () => {
    const result = parseSubscriptionsPage(
      {
        items: [
          other,
          {
            ...row,
            snippet: {
              ...snippet,
              thumbnails: { medium: { url: 'icon', height: 12, extra: 'ignored' } },
            },
          },
        ],
        pageInfo: { totalResults: 100 },
        nextPageToken: 'more',
      },
      owner,
      true,
    )
    assert(result.ok)
    expect(result.data.pageInfo).toStrictEqual({ totalResults: 100, resultsPerPage: null })
    expect(result.data.nextPageToken).toBe('more')
    expect(result.data.items).toStrictEqual([
      { channelId: second, subscription: { ok: true, data: other } },
      {
        channelId: first,
        subscription: {
          ok: true,
          data: {
            id: row.id,
            snippet: {
              ...snippet,
              thumbnails: { medium: { url: 'icon', height: 12, width: null } },
            },
          },
        },
      },
    ])
  })

  it.each(
    caseRows(cases.identity, {
      subscriber: { items: [row, { ...row, subscriberSnippet: { channelId: second } }] },
      source: { items: [{ ...other, snippet: { ...snippet, channelId: first } }] },
      earlier: {
        items: [null, {}, { snippet: { channelId: second } }],
        pageInfo: { totalResults: -1 },
      },
      sibling: { items: [{ snippet: { channelId: 3 }, subscriberSnippet: { channelId: second } }] },
    }),
  )('$name', ({ data }) => {
    const result = parseSubscriptionsPage(data, owner, true)
    expect(result).toMatchObject({ ok: false, error: { code: 3211 } })
    expect(result).not.toHaveProperty('data')
  })

  it.each(
    caseRows(cases.empty, {
      array: { body: { items: [] }, total: null, count: null },
      omitted: { body: { pageInfo: { totalResults: 0 } }, total: 0, count: null },
      counts: {
        body: { items: [], pageInfo: { resultsPerPage: 0, totalResults: null } },
        total: null,
        count: 0,
      },
    }),
  )('$name', ({ data }) => {
    const result = parseSubscriptionsPage(data.body, owner, true)
    assert(result.ok)
    expect(result.data).toStrictEqual({
      items: [],
      nextPageToken: null,
      pageInfo: {
        totalResults: data.total,
        resultsPerPage: data.count,
      },
    })
  })

  it.each(
    caseRows(cases.page, {
      missing: {},
      positive: { pageInfo: { totalResults: 1 } },
      more: { pageInfo: { totalResults: 0 }, nextPageToken: 'next' },
      nullItems: { items: null, pageInfo: { totalResults: 0 } },
      token: { items: [], nextPageToken: '' },
      negative: { items: [row], pageInfo: { totalResults: -1 } },
      fraction: { items: [row], pageInfo: { resultsPerPage: 1.5 } },
      kind: {
        items: [
          row,
          { snippet: { ...snippet, resourceId: { ...resourceId, kind: 'youtube#video' } } },
        ],
      },
      target: {
        items: [
          row,
          { snippet: { ...snippet, resourceId: { ...resourceId, channelId: 'invalid' } } },
        ],
      },
      badRow: { items: [row, null] },
    }),
  )('$name', ({ data }) => {
    const result = parseSubscriptionsPage(data, owner, true)
    expect(result).toMatchObject({ ok: false, error: { code: 3006 } })
    expect(result).not.toHaveProperty('data')
  })

  it.each(
    caseRows(cases.row, {
      owner: { snippet: { resourceId } },
      type: { subscriberSnippet: { channelId: 1 } },
      id: { id: '' },
      published: { snippet: { ...snippet, publishedAt: '2025-03-01T12:00:00' } },
      icon: { subscriberSnippet: { thumbnails: { medium: { url: '' } } } },
      items: { contentDetails: { totalItemCount: -1 } },
      newItems: { contentDetails: { newItemCount: '0' } },
      description: { snippet: { ...snippet, description: false } },
    }),
  )('$name', ({ data }) => {
    const result = parseSubscriptionsPage({ items: [{ ...row, ...data }, other] }, owner, true)
    assert(result.ok)
    expect(result.data.items).toMatchObject([
      { channelId: first, subscription: { ok: false, error: { code: 3006 } } },
      { channelId: second, subscription: { ok: true, data: other } },
    ])
    expect(result.data.items[0]!.subscription).not.toHaveProperty('data')
  })

  it(caseTitle(cases.ignored), () => {
    const result = parseSubscriptionsPage(
      {
        items: [
          {
            ...row,
            snippet: { ...snippet, description: 45 },
            subscriberSnippet: { title: 'Owner', description: false },
          },
        ],
      },
      owner,
      false,
    )
    assert(result.ok)
    const { subscription } = result.data.items[0]!
    assert(subscription.ok)
    expect(subscription.data.snippet.description).toBeUndefined()
    expect(subscription.data.subscriberSnippet?.description).toBeUndefined()
    expect(subscription.data.subscriberSnippet?.title).toBe('Owner')
  })
})
