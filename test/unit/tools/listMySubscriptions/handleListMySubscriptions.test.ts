import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { handleListMySubscriptions } from '#src/tools/listMySubscriptions/handleListMySubscriptions'
import { listMySubscriptionsOutputSchema } from '#src/tools/listMySubscriptions/schema/structuredContentSchema'
import { encodeSubscriptionCursor } from '#src/tools/listMySubscriptions/subscriptionCursorCodec'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleListMySubscriptionsSuite } from '#test/cases/unit/tools/listMySubscriptions/handleListMySubscriptions'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/youtubeDataApi/requestYoutubeApi')

const cases = handleListMySubscriptionsSuite.cases
const channelId = 'UC0123456789012345678901'
const target = 'UCabcdefghijklmnopqrstuv'
const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const signal = new AbortController().signal
const request = vi.mocked(requestYoutubeApi)
const getClient = vi.fn<GetActiveChannelClient>()
const confirmStillActive = vi.fn<ActiveChannelClient['confirmStillActive']>()
const active = success({ channelId, youtubeClient, confirmStillActive })
const snippet = { channelId, resourceId: { kind: 'youtube#channel', channelId: target } }
const item = { id: 'sub-1', snippet, subscriberSnippet: { channelId, title: 'Personal' } }
const empty = { items: [], pageInfo: { totalResults: 0, resultsPerPage: 0 } }
const validate = new AjvJsonSchemaValidator().getValidator(
  listMySubscriptionsOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)

beforeEach(() => {
  vi.resetAllMocks()
  getClient.mockResolvedValue(active)
  request.mockResolvedValue(success(empty))
  confirmStillActive.mockResolvedValue(success(undefined))
})

describe('handleListMySubscriptions', () => {
  it(caseTitle(cases.empty), async () => {
    const result = await handleListMySubscriptions({}, getClient, signal)
    assert(result.ok)
    expect(result.data).toStrictEqual({
      activeChannelId: channelId,
      subscriber: null,
      subscriptions: [],
      pageInfo: empty.pageInfo,
      exceedsListingLimit: false,
      nextCursor: null,
    })
    expect(listMySubscriptionsOutputSchema.parse(result.data)).toStrictEqual(result.data)
    expect(validate(result.data).valid).toBe(true)
    expect(getClient).toHaveBeenCalledExactlyOnceWith('read', signal)
    expect(request).toHaveBeenCalledExactlyOnceWith(expect.any(Function), signal, {
      method: 'subscriptions.list',
      authMethod: 'oauth',
      purpose: 'list',
      hasPageToken: false,
    })
    expect(getClient).toHaveBeenCalledBefore(request)
    expect(request).toHaveBeenCalledBefore(confirmStillActive)
    expect(confirmStillActive).toHaveBeenCalledExactlyOnceWith()
  })

  it.each(
    caseRows(cases.limit, {
      unknown: { info: {}, flag: null },
      missing: { info: { resultsPerPage: 1 }, flag: null },
      below: { info: { totalResults: 999 }, flag: false },
      exact: { info: { totalResults: 1000 }, flag: false },
      over: { info: { totalResults: 1001 }, flag: true },
    }),
  )('$name', async ({ data }) => {
    for (const nextPageToken of [null, 'more']) {
      request.mockResolvedValueOnce(success({ items: [item], pageInfo: data.info, nextPageToken }))
      const result = await handleListMySubscriptions({}, getClient, signal)
      assert(result.ok)
      const { pageInfo, exceedsListingLimit, nextCursor } = result.data
      expect(pageInfo).toStrictEqual({ totalResults: null, resultsPerPage: null, ...data.info })
      expect(exceedsListingLimit).toBe(data.flag)
      expect(nextCursor === null).toBe(nextPageToken === null)
      expect(validate(result.data).valid).toBe(true)
      expect(listMySubscriptionsOutputSchema.parse(result.data)).toStrictEqual(result.data)
      for (const key of Object.keys(result.data)) {
        const missing = { ...result.data }
        Reflect.deleteProperty(missing, key)
        expect(listMySubscriptionsOutputSchema.safeParse(missing).success).toBe(false)
        expect(validate(missing).valid).toBe(false)
      }
    }
    expect(request).toHaveBeenCalledTimes(2)
    expect(confirmStillActive).toHaveBeenCalledTimes(2)
  })

  it.each(
    caseRows(cases.cursor, {
      invalid: '!',
      version: Buffer.from(JSON.stringify({ version: 2 })).toString('base64url'),
      other: Buffer.from(JSON.stringify({ tool: 'search-youtube' })).toString('base64url'),
    }),
  )('$name', async ({ data }) => {
    const result = await handleListMySubscriptions({ cursor: data }, getClient, signal)
    expect(result).toMatchObject({ ok: false, error: { code: 2017 } })
    expect(result).not.toHaveProperty('data')
    expect(getClient).not.toHaveBeenCalled()
    expect(request).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.channel), async () => {
    const cursor = encodeSubscriptionCursor({
      version: 1,
      tool: 'list-my-subscriptions',
      channelId: target,
      order: 'relevance',
      pageSize: 50,
      descriptionMaxChars: 500,
      pageToken: 'previous',
    })
    const result = await handleListMySubscriptions({ cursor }, getClient, signal)
    expect(result).toMatchObject({ ok: false, error: { code: 2017 } })
    expect(result).not.toHaveProperty('data')
    expect(getClient).toHaveBeenCalledExactlyOnceWith('read', signal)
    expect(request).not.toHaveBeenCalled()
    expect(confirmStillActive).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.disconnected), async () => {
    const error = failure(EN.AUTH_CONNECTION_REQUIRED, { params: { loginCommand: 'auth login' } })
    getClient.mockResolvedValueOnce(error)
    expect(await handleListMySubscriptions({}, getClient, signal)).toBe(error)
    expect(error.error.code).toBe(3201)
    expect(request).not.toHaveBeenCalled()
    expect(confirmStillActive).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.failed, {
      owner: {
        response: success({ items: [item, { ...item, subscriberSnippet: { channelId: target } }] }),
        code: 3211,
      },
      page: { response: success({ items: [item, {}] }), code: 3006 },
      row: {
        response: success({
          items: [
            item,
            {
              id: '',
              snippet: {
                channelId,
                resourceId: { kind: 'youtube#channel', channelId: 'UCabcdefghijklmnopqrstu0' },
              },
            },
          ],
        }),
        code: 3006,
      },
      request: { response: failure(EN.YOUTUBE_NETWORK_ERROR), code: 3002 },
    }),
  )('$name', async ({ data }) => {
    request.mockResolvedValueOnce(data.response)
    const result = await handleListMySubscriptions({}, getClient, signal)
    expect(result).toMatchObject({ ok: false, error: { code: data.code } })
    expect(result).not.toHaveProperty('data')
    expect(request).toHaveBeenCalledTimes(1)
    expect(confirmStillActive).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.confirm, {
      empty: { body: empty, error: failure(EN.AUTH_REGISTRATION_CHANGED) },
      switch: { body: { items: [item] }, error: failure(EN.AUTH_REGISTRATION_CHANGED) },
      store: { body: { items: [item] }, error: failure(EN.AUTH_STORE_UNAVAILABLE) },
    }),
  )('$name', async ({ data }) => {
    request.mockResolvedValueOnce(success(data.body))
    confirmStillActive.mockResolvedValueOnce(data.error)
    const result = await handleListMySubscriptions({}, getClient, signal)
    expect(result).toBe(data.error)
    expect(result).not.toHaveProperty('data')
    expect(request).toHaveBeenCalledBefore(confirmStillActive)
    expect(confirmStillActive).toHaveBeenCalledTimes(1)
  })

  it.each(caseRows(cases.abort, { provider: 0, response: 1, confirm: 2 }))(
    '$name',
    async ({ data }) => {
      const controller = new AbortController()
      const reason = new Error('stop')
      if (data === 0) {
        getClient.mockImplementationOnce(() => {
          controller.abort(reason)
          return Promise.resolve(active)
        })
      } else if (data === 1) {
        request.mockImplementationOnce(() => {
          controller.abort(reason)
          return Promise.resolve(failure(EN.YOUTUBE_NETWORK_ERROR))
        })
      } else {
        confirmStillActive.mockImplementationOnce(() => {
          controller.abort(reason)
          return Promise.resolve(success(undefined))
        })
      }
      await expect(handleListMySubscriptions({}, getClient, controller.signal)).rejects.toBe(reason)
      expect(request).toHaveBeenCalledTimes(data === 0 ? 0 : 1)
      expect(confirmStillActive).toHaveBeenCalledTimes(data === 2 ? 1 : 0)
    },
  )
})
