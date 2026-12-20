import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { handleCheckMySubscriptions } from '#src/tools/checkMySubscriptions/handleCheckMySubscriptions'
import { checkMySubscriptionsInputSchema } from '#src/tools/checkMySubscriptions/schema/inputSchema'
import { checkMySubscriptionsOutputSchema } from '#src/tools/checkMySubscriptions/schema/structuredContentSchema'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleCheckMySubscriptionsSuite } from '#test/cases/unit/tools/checkMySubscriptions/handleCheckMySubscriptions'
import { subscriberId } from '#test/fixtures/subscriptions'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/youtubeDataApi/requestYoutubeApi')

const cases = handleCheckMySubscriptionsSuite.cases
const apiKeyClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const signal = new AbortController().signal
const request = vi.mocked(requestYoutubeApi)
const getClient = vi.fn<GetActiveChannelClient>()
const confirmStillActive = vi.fn<ActiveChannelClient['confirmStillActive']>()
const active = success({
  channelId: subscriberId,
  youtubeClient: createYoutubeClient(YTF.API_KEY.DUMMY),
  confirmStillActive,
})
const a = 'UCabcdefghijklmnopqrstuv'
const b = 'UC0123456789012345678902'
const c = 'UC0123456789012345678900'
const snippet = { channelId: subscriberId, resourceId: { kind: 'youtube#channel', channelId: a } }
const row = { id: 'registration', snippet, subscriberSnippet: { title: 'Personal' } }
const empty = success({ items: [] })
const handle = success({ items: [{ id: b }] })
const timeout = failure(EN.YOUTUBE_TIMEOUT, { params: { timeoutMs: 10000 } })
const network = failure(EN.YOUTUBE_NETWORK_ERROR)
const validator = new AjvJsonSchemaValidator()
const validateInput = validator.getValidator(
  checkMySubscriptionsInputSchema['~standard'].jsonSchema.input({ target: 'draft-2020-12' }),
)
const validateOutput = validator.getValidator(
  checkMySubscriptionsOutputSchema['~standard'].jsonSchema.output({ target: 'draft-2020-12' }),
)

/**
 * Calls the handler with the selected test account and a public client.
 *
 * @param channels - Input references in original order.
 * @param requestSignal - Optional cancellation signal, otherwise a fresh non-aborted test signal.
 * @returns A promise resolving to the result of the subscription check.
 */
const check = (channels: string[], requestSignal = signal) =>
  handleCheckMySubscriptions({ channels }, apiKeyClient, getClient, requestSignal)

beforeEach(() => {
  vi.resetAllMocks()
  request.mockResolvedValue(empty)
  getClient.mockResolvedValue(active)
  confirmStillActive.mockResolvedValue(success(undefined))
})

describe('check-my-subscriptions', () => {
  it(caseTitle(cases.input), () => {
    for (const input of [
      { channels: [a] },
      { channels: Array<string>(50).fill(a), descriptionMaxChars: 0 },
      { channels: ['@walk'], descriptionMaxChars: -1 },
    ]) {
      expect(checkMySubscriptionsInputSchema.parse(input)).toStrictEqual(input)
      expect(validateInput(input).valid).toBe(true)
    }
    for (const input of [
      {},
      { channels: [] },
      { channels: Array<string>(51).fill(a) },
      { channels: [1] },
      { channels: [a], cursor: 'next' },
      { channels: [a], includeLocalizations: false },
      { channels: [a], descriptionMaxChars: -2 },
      { channels: [a], descriptionMaxChars: null },
    ]) {
      expect(checkMySubscriptionsInputSchema.safeParse(input).success).toBe(false)
      expect(validateInput(input).valid).toBe(false)
    }
  })

  it(caseTitle(cases.output), async () => {
    request.mockResolvedValueOnce(success({ items: [row] })).mockResolvedValueOnce(handle)
    const response = await check([a, b, 'invalid'])
    assert(response.ok)
    const body = response.data
    expect(checkMySubscriptionsOutputSchema.parse(body)).toStrictEqual(body)
    expect(validateOutput(body).valid).toBe(true)
    const [yes, no, unknown] = body.results
    assert(
      yes?.status === 'subscribed' &&
        no?.status === 'notSubscribed' &&
        unknown?.status === 'unknown',
    )
    for (const bad of [
      { ...yes, subscription: null },
      { ...yes, error: unknown.error },
      { ...no, channelId: null },
      { ...no, subscription: yes.subscription },
      { ...unknown, error: null },
      { ...unknown, subscription: yes.subscription },
      { ...unknown, other: true },
    ]) {
      const invalid = { ...body, subscriber: null, results: [bad] }
      expect(checkMySubscriptionsOutputSchema.safeParse(invalid).success).toBe(false)
      expect(validateOutput(invalid).valid).toBe(false)
    }
    expect(
      checkMySubscriptionsOutputSchema.safeParse({ ...body, results: [{ ...yes, channelId: c }] })
        .success,
    ).toBe(false)
    expect(checkMySubscriptionsOutputSchema.safeParse({ ...body, results: [no] }).success).toBe(
      false,
    )
  })

  it(caseTitle(cases.limit), async () => {
    const result = await check(Array.from({ length: 11 }, (_, i) => '@walk' + i))
    expect(result).toMatchObject({ ok: false, error: { code: 2016 } })
    expect(result).not.toHaveProperty('data')
    expect(getClient).not.toHaveBeenCalled()
    expect(request).not.toHaveBeenCalled()
  })
  it(caseTitle(cases.disconnected), async () => {
    const error = failure(EN.AUTH_CONNECTION_REQUIRED, { params: { loginCommand: 'auth login' } })
    getClient.mockResolvedValueOnce(error)
    expect(await check(['@walk', a])).toBe(error)
    expect(getClient).toHaveBeenCalledExactlyOnceWith('read', signal)
    expect(request).not.toHaveBeenCalled()
    expect(confirmStillActive).not.toHaveBeenCalled()
  })
  it(caseTitle(cases.invalid), async () => {
    const channels = ['bad', 'youtube.com/user/walk']
    const result = await check(channels)
    assert(result.ok)
    expect(result.data.results).toMatchObject(
      channels.map((input) => ({
        input,
        channelId: null,
        status: 'unknown',
        subscription: null,
        error: { code: 2009 },
      })),
    )
    expect(result.data.subscriber).toBeNull()
    expect(request).not.toHaveBeenCalled()
    expect(confirmStillActive).toHaveBeenCalledTimes(1)
  })
  it(caseTitle(cases.mixed), async () => {
    request
      .mockResolvedValueOnce(handle)
      .mockResolvedValueOnce(success({ items: [row] }))
      .mockResolvedValueOnce(timeout)
    const response = await check([c, b, a, '@walk', c])
    assert(!response.ok && response.data)
    expect(response.error).toBe(timeout.error)
    expect(response.data.results).toMatchObject([
      { channelId: c, status: 'unknown', error: { code: 3001 } },
      { channelId: b, status: 'notSubscribed', error: null },
      { channelId: a, status: 'subscribed', subscription: { subscriptionId: 'registration' } },
      { channelId: b, status: 'notSubscribed', error: null },
      { channelId: c, status: 'unknown', error: { code: 3001 } },
    ])
    expect(response.data.subscriber?.title).toBe('Personal')
    expect(validateOutput(response.data).valid).toBe(true)
    expect(getClient).toHaveBeenCalledBefore(request)
    expect(request).toHaveBeenCalledTimes(3)
    expect(request).toHaveBeenCalledBefore(confirmStillActive)
    expect(confirmStillActive).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.priority), async () => {
    request.mockResolvedValueOnce(timeout).mockResolvedValueOnce(network)
    const response = await check(['bad', a, '@walk'])
    assert(!response.ok && response.data)
    expect(response.error).toBe(network.error)
    expect(response.data.results.map((r) => r.error?.code)).toEqual([2009, 3002, 3001])
    expect(request).toHaveBeenCalledTimes(2)
    expect(confirmStillActive).toHaveBeenCalledTimes(1)
  })
  it(caseTitle(cases.identified), async () => {
    request.mockResolvedValueOnce(success({ items: [{ snippet }] }))
    const response = await check([a])
    assert(!response.ok && response.data)
    expect(response.data.results).toMatchObject([
      { channelId: a, status: 'unknown', error: { code: 3006 } },
    ])
    expect(request).toHaveBeenCalledTimes(1)
  })
  it.each(
    caseRows(cases.changed, { complete: success({ items: [row] }), partial: network, empty }),
  )('$name', async ({ data }) => {
    const changed = failure(EN.AUTH_REGISTRATION_CHANGED)
    request.mockResolvedValueOnce(data).mockResolvedValueOnce(success({ items: [{ id: a }] }))
    confirmStillActive.mockResolvedValueOnce(changed)
    const result = await check([a])
    expect(result).toBe(changed)
    expect(result).not.toHaveProperty('data')
    expect(confirmStillActive).toHaveBeenCalledTimes(1)
  })
  it(caseTitle(cases.mismatch), async () => {
    request
      .mockResolvedValueOnce(success({ items: [row], nextPageToken: 'more' }))
      .mockResolvedValueOnce(success({ items: [{ ...row, subscriberSnippet: { channelId: c } }] }))
    const result = await check([a, b])
    expect(result).toMatchObject({ ok: false, error: { code: 3211 } })
    expect(result).not.toHaveProperty('data')
    expect(request).toHaveBeenCalledTimes(2)
    expect(confirmStillActive).not.toHaveBeenCalled()
  })
  it(caseTitle(cases.incomplete), async () => {
    request
      .mockResolvedValueOnce(success({ items: [row], nextPageToken: 'next' }))
      .mockResolvedValueOnce(network)
    const response = await check([a])
    assert(!response.ok && response.data)
    expect(response.error).toBe(network.error)
    expect(response.data.results[0]?.status).toBe('subscribed')
    expect(request).toHaveBeenCalledTimes(2)
    expect(confirmStillActive).toHaveBeenCalledTimes(1)
  })
  it.each(
    caseRows(cases.abort, { auth: 'auth', handle: 'handle', exists: 'exists', confirm: 'confirm' }),
  )('$name', async ({ data }) => {
    const caller = new AbortController()
    const reason = new Error('stop checking')
    if (data === 'auth') {
      getClient.mockImplementationOnce(() => {
        caller.abort(reason)
        return Promise.resolve(active)
      })
    } else if (data === 'confirm') {
      request.mockResolvedValueOnce(success({ items: [row] }))
      confirmStillActive.mockImplementationOnce(() => {
        caller.abort(reason)
        return Promise.resolve(success(undefined))
      })
    } else {
      if (data === 'exists') {
        request.mockResolvedValueOnce(empty)
      }
      request.mockImplementationOnce(() => {
        caller.abort(reason)
        return Promise.resolve(timeout)
      })
    }
    await expect(check(data === 'handle' ? ['@walk', a] : [a], caller.signal)).rejects.toBe(reason)
    expect(request).toHaveBeenCalledTimes(data === 'auth' ? 0 : data === 'exists' ? 2 : 1)
    expect(confirmStillActive).toHaveBeenCalledTimes(data === 'confirm' ? 1 : 0)
  })
})
