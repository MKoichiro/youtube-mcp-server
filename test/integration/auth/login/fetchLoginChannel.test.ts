import { AuthClient, type OAuth2ClientOptions } from 'google-auth-library'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fetchLoginChannel } from '#src/auth/login/fetchLoginChannel'
import { AppError, ERROR_NAMES as EN, type ErrorName } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import * as youtubeApi from '#src/youtubeDataApi/requestYoutubeApi'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchLoginChannelSuite } from '#test/cases/integration/auth/login/fetchLoginChannel'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = fetchLoginChannelSuite.cases
const token = 'example-token'
const send = vi.hoisted(() => vi.fn<typeof fetch>())

// Exercise the SDK and its interceptors while redirecting HTTP from this test's authorization client.
vi.mock('google-auth-library', async (importOriginal) => {
  const sdk = await importOriginal<typeof import('google-auth-library')>()
  return {
    ...sdk,
    OAuth2Client: class extends sdk.OAuth2Client {
      /**
       * Configure the OAuth client to issue requests through the test's fetch mock.
       *
       * @param options - OAuth client options supplied by the application.
       */
      constructor(options: OAuth2ClientOptions) {
        super(options)
        this.transporter.defaults.fetchImplementation = send
      }
    },
  }
})

beforeEach(() => {
  send.mockReset()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

/**
 * Assert the public error fields and absence of private details.
 *
 * @param result - Channel lookup outcome under test.
 * @param name - Expected error name.
 * @param code - Expected numeric code.
 * @param params - Expected diagnostic fields, defaulting to an empty object.
 * @returns No value.
 * @throws If the result succeeds or its error fields differ from the expectation.
 */
const expectChannelFailure = (
  result: Result<unknown>,
  name: ErrorName,
  code: number,
  params: AppError['params'] = {},
) => {
  const error = expectFailureResult(result)
  expect(error).toBeInstanceOf(AppError)
  expect(error.name).toBe(name)
  expect(error.code).toBe(code)
  expect(error.params).toStrictEqual(params)
  expect(error).not.toHaveProperty('cause')
  expect(error.message).not.toContain('private')
}

describe('fetchLoginChannel', () => {
  it(caseTitle(cases.request), async () => {
    vi.stubEnv('GOOGLE_CLOUD_UNIVERSE_DOMAIN', 'alternative.invalid')
    using log = vi.spyOn(AuthClient.log, 'info')
    const channels = new Map([
      ['Bearer first-token', { id: 'channel-one', snippet: { title: 'First' } }],
      ['Bearer second-token', { id: 'channel-two' }],
    ])
    send.mockImplementation((_url, options) => {
      const bearer = new Headers(options?.headers).get('authorization')
      return Promise.resolve(Response.json({ items: [channels.get(bearer ?? '')] }))
    })
    const first = new AbortController()
    const second = new AbortController()
    expect(
      await Promise.all([
        fetchLoginChannel('first-token', first.signal),
        fetchLoginChannel('second-token', second.signal),
      ]),
    ).toStrictEqual([
      success({ channelId: 'channel-one', displayName: 'First' }),
      success({ channelId: 'channel-two', displayName: null }),
    ])

    expect(send).toHaveBeenCalledTimes(2)
    for (const [url, options] of send.mock.calls) {
      const target = new URL(url instanceof Request ? url.url : url)
      expect(target.origin).toBe('https://youtube.googleapis.com')
      expect(target.pathname).toBe('/youtube/v3/channels')
      expect(Object.fromEntries(target.searchParams)).toStrictEqual({
        mine: 'true',
        part: 'snippet',
        maxResults: '2',
        fields: 'items(id,snippet/title),nextPageToken,prevPageToken,pageInfo/totalResults',
      })
      expect(options?.method).toBe('GET')
      expect(options?.redirect).toBe('error')
    }
    expect(log).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.page, {
      continuation: {
        body: JSON.stringify({ items: [{ id: 'one' }], nextPageToken: 'more' }),
        name: EN.AUTH_CHANNEL_UNCONFIRMED,
        code: 3205,
      },
      invalid: {
        body: JSON.stringify({ items: {} }),
        name: EN.YOUTUBE_RESPONSE_INVALID,
        code: 3006,
      },
      unreadable: { body: 'private invalid JSON', name: EN.YOUTUBE_BODY_ERROR, code: 3004 },
    }),
  )('$name', async ({ data }) => {
    send.mockResolvedValue(new Response(data.body))
    const result = await fetchLoginChannel(token, new AbortController().signal)
    expectChannelFailure(result, data.name, data.code)
    expect(send).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.http, {
      unauthorized: {
        status: 401,
        reason: 'authError',
        name: EN.AUTH_CHANNEL_ACCESS_DENIED,
        code: 3229,
      },
      forbidden: {
        status: 403,
        reason: 'forbidden',
        name: EN.AUTH_CHANNEL_ACCESS_DENIED,
        code: 3229,
      },
      quota: { status: 403, reason: 'quotaExceeded', name: EN.YOUTUBE_QUOTA_EXCEEDED, code: 3007 },
      rate: { status: 403, reason: 'rateLimitExceeded', name: EN.YOUTUBE_RATE_LIMITED, code: 3011 },
      tooMany: { status: 429, reason: '', name: EN.YOUTUBE_RATE_LIMITED, code: 3011 },
      server: { status: 503, reason: '', name: EN.YOUTUBE_API_ERROR, code: 3010 },
    }),
  )('$name', async ({ data }) => {
    send.mockResolvedValue(
      Response.json(
        { error: { message: 'private diagnostic', errors: [{ reason: data.reason }] } },
        { status: data.status },
      ),
    )
    const result = await fetchLoginChannel(token, new AbortController().signal)
    expectChannelFailure(result, data.name, data.code, { httpStatus: data.status })
    expect(send).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.network), async () => {
    send.mockRejectedValue(new Error('private network diagnostic'))
    const result = await fetchLoginChannel(token, new AbortController().signal)
    expectChannelFailure(result, EN.YOUTUBE_NETWORK_ERROR, 3002)
    expect(send).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.beforeRequest), async () => {
    const result = await fetchLoginChannel(token, AbortSignal.abort('private reason'))
    expectChannelFailure(result, EN.AUTH_LOGIN_ABORTED, 3208)
    expect(send).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.stopped, {
      caller: { name: EN.AUTH_LOGIN_ABORTED, code: 3208, params: {} },
      timeout: { name: EN.YOUTUBE_TIMEOUT, code: 3001, params: { timeoutMs: 10_000 } },
    }),
  )('$name', async ({ data }) => {
    const caller = new AbortController()
    const deadline = new AbortController()
    using timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
    send.mockImplementation((_url, options) => {
      if (data.name === EN.YOUTUBE_TIMEOUT) {
        deadline.abort(new DOMException('private deadline', 'TimeoutError'))
      } else {
        caller.abort(new Error('private interruption'))
      }
      options?.signal?.throwIfAborted()
      return Promise.resolve(Response.json({ items: [{ id: 'unexpected' }] }))
    })
    const result = await fetchLoginChannel(token, caller.signal)
    expectChannelFailure(result, data.name, data.code, data.params)
    expect(timer).toHaveBeenCalledExactlyOnceWith(10_000)
    expect(send).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.propagation), async () => {
    const expected = failure(EN.YOUTUBE_QUOTA_EXCEEDED, { params: { httpStatus: 403 } })
    using request = vi.spyOn(youtubeApi, 'requestYoutubeApi').mockResolvedValueOnce(expected)
    expect(await fetchLoginChannel(token, new AbortController().signal)).toBe(expected)
    expect(request).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.unexpected), async () => {
    using request = vi
      .spyOn(youtubeApi, 'requestYoutubeApi')
      .mockRejectedValueOnce(new Error('private request diagnostic'))
    const result = await fetchLoginChannel(token, new AbortController().signal)
    expectChannelFailure(result, EN.UNEXPECTED_ERROR, 9001)
    expect(request).toHaveBeenCalledOnce()
  })
})
